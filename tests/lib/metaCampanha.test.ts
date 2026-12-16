import { test } from "node:test";
import assert from "node:assert/strict";
import { explicarErroGestao, montarPedidos, paraUnidadeMenor, validarForm, type FormCampanha, urlTagsDaCampanha, situacaoDoAnuncio, criativoParaCopia } from "../../src/lib/metaCampanha";

const base: FormCampanha = {
  nome: "Black Friday", objetivo: "trafego", orcamentoDiario: 50, idadeMin: 25, idadeMax: 45, genero: "todos",
  paginaId: "123456789", texto: "Aproveite as ofertas", titulo: "Até 50% off", link: "https://loja.exemplo.com.br/oferta", botao: "SHOP_NOW",
};
const agora = new Date("2026-12-11T15:00:00Z");

test("formulário correto não tem erros", () => {
  assert.deepEqual(validarForm(base, { temPixel: false, agora }), []);
});

test("leads e vendas exigem o Pixel; tráfego não", () => {
  assert.equal(validarForm({ ...base, objetivo: "leads" }, { temPixel: false, agora }).length, 1);
  assert.deepEqual(validarForm({ ...base, objetivo: "leads" }, { temPixel: true, agora }), []);
  assert.deepEqual(validarForm({ ...base, objetivo: "vendas" }, { temPixel: true, agora }), []);
});

test("recusa dados inválidos", () => {
  const e = validarForm({ ...base, nome: "a", orcamentoDiario: 0, idadeMin: 40, idadeMax: 30, link: "http://sem-https.com", botao: "X", paginaId: "abc", inicio: "2020-01-01" }, { temPixel: false, agora });
  assert.ok(e.length >= 6, e.join(" | "));
  assert.ok(validarForm({ ...base, inicio: "2026-12-20", fim: "2026-12-15" }, { temPixel: false, agora }).some((m) => /antes do início/.test(m)));
});

test("valor vai na menor unidade da moeda", () => {
  assert.equal(paraUnidadeMenor(50, "BRL"), 5000);
  assert.equal(paraUnidadeMenor(19.9, "BRL"), 1990);
  assert.equal(paraUnidadeMenor(500, "JPY"), 500);
});

test("tudo nasce pausado, com o orçamento na campanha", () => {
  const p = montarPedidos(base, { moeda: "BRL", imageHash: "abc123" });
  assert.equal(p.campanha.status, "PAUSED");
  assert.equal(p.conjunto.status, "PAUSED");
  assert.equal(p.anuncio.status, "PAUSED");
  assert.equal(p.campanha.objective, "OUTCOME_TRAFFIC");
  assert.equal(p.campanha.daily_budget, 5000);
  assert.equal(p.conjunto.optimization_goal, "LINK_CLICKS");
  assert.equal((p.conjunto as any).promoted_object, undefined);
  assert.equal((p.criativo as any).object_story_spec.link_data.image_hash, "abc123");
});

test("leads e vendas usam o Pixel; público por gênero e datas em Brasília", () => {
  const l = montarPedidos({ ...base, objetivo: "leads", genero: "mulheres", inicio: "2026-12-20", fim: "2026-12-31" }, { moeda: "BRL", pixelId: "999", imageHash: "h" });
  assert.equal(l.campanha.objective, "OUTCOME_LEADS");
  assert.deepEqual(l.conjunto.promoted_object, { pixel_id: "999", custom_event_type: "LEAD" });
  assert.deepEqual((l.conjunto.targeting as any).genders, [2]);
  assert.equal(l.conjunto.start_time, "2026-12-20T00:00:00-0300");
  assert.equal(l.conjunto.end_time, "2026-12-31T23:59:00-0300");
  const v = montarPedidos({ ...base, objetivo: "vendas" }, { moeda: "BRL", pixelId: "999", imageHash: "h" });
  assert.deepEqual(v.conjunto.promoted_object, { pixel_id: "999", custom_event_type: "PURCHASE" });
  assert.equal((v.conjunto.targeting as any).genders, undefined);
});

test("erros da Meta viram orientação", () => {
  assert.match(explicarErroGestao({ error: { code: 200, message: "Permissions error" } }), /ads_management/);
  assert.match(explicarErroGestao({ error: { code: 190, message: "expired" } }), /token expirou/);
  assert.match(explicarErroGestao({ error: { code: 100, message: "x", error_user_msg: "Orçamento muito baixo" } }), /Orçamento muito baixo/);
});

test("anúncio criado no SPY já leva o utm_campaign que liga o lead à campanha", () => {
  const p = montarPedidos({ ...base, nome: "Black Friday — Convenção" } as any, { pixelId: "1", imageHash: "h", moeda: "BRL" } as any);
  assert.equal((p.criativo as any).url_tags, "utm_source=facebook&utm_medium=cpc&utm_campaign=black_friday_convencao");
});

test("parâmetros do anúncio: mantém os que já existem e só acrescenta os que faltam", () => {
  assert.equal(urlTagsDaCampanha("Convenção 2026", "ref=abc&utm_source=instagram"), "ref=abc&utm_source=instagram&utm_medium=cpc&utm_campaign=convencao_2026");
  assert.equal(urlTagsDaCampanha("X", "utm_campaign={{campaign.name}}"), "utm_campaign={{campaign.name}}&utm_source=facebook&utm_medium=cpc");
});

test("anúncio que já existe: já tem, o SPY altera (link) ou fica para a pessoa (post, vídeo)", () => {
  assert.equal(situacaoDoAnuncio({ url_tags: "a=1&utm_campaign=x" }), "ja_tem");
  assert.equal(situacaoDoAnuncio({ object_story_spec: { link_data: { link: "https://x.com" } } }), "pode");
  assert.equal(situacaoDoAnuncio({ object_story_spec: { video_data: {} } }), "pode", "vídeo também é copiado");
  const camp = { id: "55", nome: "[ TIAGO ] [ C. LEADS ] CONVENÇAO 11/12" };
  const link = { link: "https://x.com" };
  assert.equal(situacaoDoAnuncio({ url_tags: "utm_campaign=blindagem-30-11", object_story_spec: { link_data: link } }, camp), "trocar", "utm copiado de outra campanha");
  assert.equal(situacaoDoAnuncio({ url_tags: "utm_campaign=tiago_c_leads_convencao_11_12", object_story_spec: { link_data: link } }, camp), "ja_tem");
  assert.equal(situacaoDoAnuncio({ url_tags: "utm_campaign={{campaign.name}}", object_story_spec: { link_data: link } }, camp), "ja_tem");
  assert.equal(situacaoDoAnuncio({ url_tags: "utm_campaign=outro", object_story_spec: { video_data: {} } }, camp), "trocar");
  assert.equal(urlTagsDaCampanha(camp.nome, "utm_source=meta&utm_campaign=blindagem-30-11&utm_term={{placement}}", true), "utm_source=meta&utm_campaign=tiago_c_leads_convencao_11_12&utm_term={{placement}}&utm_medium=cpc");
  assert.equal(situacaoDoAnuncio({ object_story_id: "1_2" }), "pode", "post impulsionado");
  assert.deepEqual(criativoParaCopia({ object_story_id: "1_2", effective_object_story_id: "1_2" }), { object_story_id: "1_2" });
  assert.deepEqual(criativoParaCopia({ effective_object_story_id: "9_9" }), { object_story_id: "9_9" });
  assert.deepEqual(criativoParaCopia({ effective_object_story_id: "9_9", object_story_spec: { video_data: {} } }), { object_story_id: "9_9" }, "anúncio que já tem post reaproveita o post");
  const video = { object_story_spec: { page_id: "p", video_data: { video_id: "v", image_url: "https://cdn/x.jpg", image_hash: "abc", message: "m" } } };
  const copiaVideo: any = criativoParaCopia(video);
  assert.equal(copiaVideo.object_story_spec.video_data.image_url, undefined, "vídeo: só image_hash, o Meta recusa os dois juntos");
  assert.equal(copiaVideo.object_story_spec.video_data.image_hash, "abc");
  assert.equal((video.object_story_spec.video_data as any).image_url, "https://cdn/x.jpg", "o original não é alterado");
  const soUrl: any = criativoParaCopia({ object_story_spec: { video_data: { video_id: "v", image_url: "https://cdn/x.jpg" } } });
  assert.equal(soUrl.object_story_spec.video_data.image_url, "https://cdn/x.jpg");
  const catalogo = { object_story_spec: { page_id: "p", template_data: {} }, asset_feed_spec: { bodies: [{ text: "a" }] } };
  assert.deepEqual(criativoParaCopia(catalogo), catalogo, "catálogo/dinâmico leva os dois blocos");
  assert.equal(situacaoDoAnuncio(catalogo), "pode");
  assert.equal(situacaoDoAnuncio({ id: "c" }), "manual", "sem nada para copiar");
});
