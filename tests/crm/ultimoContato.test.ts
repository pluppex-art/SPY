import { test } from "node:test";
import assert from "node:assert/strict";
import { diasSemContato, ehSoEncerramento, mapaDeUltimoContato, separarLeadsVazando } from "../../src/lib/ultimoContato.js";

const AGORA = Date.parse("2026-11-28T12:00:00Z");
const ha = (dias: number) => new Date(AGORA - dias * 86_400_000).toISOString();

test("vale a atividade de contato mais recente, nas duas formas de nome do campo", () => {
  const m = mapaDeUltimoContato([
    { leadId: "a", type: "WhatsApp", created_at: ha(10) },
    { lead_id: "a", type: "Ligação", created_at: ha(3) },
  ]);
  assert.equal(diasSemContato({ id: "a", created_at: ha(90) }, m, AGORA), 3);
});

test("mudança de etapa e cards unificados não contam como contato", () => {
  const m = mapaDeUltimoContato([
    { leadId: "a", type: "Sistema", created_at: ha(0) },
    { leadId: "a", type: "Outro", created_at: ha(0) },
  ]);
  assert.equal(diasSemContato({ id: "a", created_at: ha(45), updated_at: ha(0) }, m, AGORA), 45);
});

test("edição recente do negócio não zera os dias sem contato", () => {
  const m = mapaDeUltimoContato([]);
  assert.equal(diasSemContato({ id: "a", last_contact_at: ha(40), created_at: ha(60), updated_at: ha(0) }, m, AGORA), 40);
});

test("last_contact_at antigo (importado) perde para a conversa nova", () => {
  const m = mapaDeUltimoContato([{ leadId: "a", type: "WhatsApp", created_at: ha(1) }]);
  assert.equal(diasSemContato({ id: "a", last_contact_at: ha(300), created_at: ha(400) }, m, AGORA), 1);
});

test("sem nenhuma data, não inventa dias parados", () => {
  assert.equal(diasSemContato({ id: "a" }, new Map(), AGORA), 0);
});

test("separa quentes e paradas sem repetir negócio e ignora ganho e perdido", () => {
  const { quentes, paradas } = separarLeadsVazando([
    { id: "quente", status: "Novo", temperature: "Quente", created_at: ha(50) },
    { id: "nota", status: "Novo", scoreIA: 90, created_at: ha(5) },
    { id: "parada", status: "Em Aberto", scoreIA: 50, created_at: ha(31) },
    { id: "no-limite", status: "Em Aberto", scoreIA: 50, created_at: ha(30) },
    { id: "ganho", status: "Fechado", temperature: "quente", created_at: ha(90) },
    { id: "perdido", status: "Perdido", created_at: ha(90) },
    { id: "falou-ontem", status: "Novo", temperature: "quente", created_at: ha(90) },
  ], [{ leadId: "falou-ontem", type: "WhatsApp", created_at: ha(1) }], AGORA);
  assert.deepEqual(quentes.map((l) => l.id), ["quente", "nota"]);
  assert.deepEqual(paradas.map((l) => l.id), ["parada"]);
  assert.equal(quentes[0].diasSemContato, 50);
});

test("agradecimento e emoji encerram; pergunta e pedido não", () => {
  for (const m of ["obg", "Muito obrigada ☺️", "certinho, obrigada", "Eu que agradeço", "Ok!", "👍", "de nada"]) assert.equal(ehSoEncerramento(m), true, m);
  for (const m of ["sim", "pode", "e valor ?", "tudo bem", "ok, qual o preço", "certo?", "me manda o link", "", "...", null]) assert.equal(ehSoEncerramento(m), false, String(m));
});

const msg = (leadId: string, quem: "cliente" | "responsavel", dias: number, description = "quanto custa") =>
  ({ leadId, type: "WhatsApp", title: `Mensagem do ${quem} (WhatsApp)`, description, created_at: ha(dias) });

test("cliente esperando resposta: de 24 horas a 30 dias, sem atendimento depois", () => {
  const abertos = ["espera", "respondido", "recente", "antigo", "obrigado", "anotado", "ligou", "por-fora"].map((id) =>
    ({ id, status: "Novo", temperature: "quente", created_at: ha(90), last_contact_at: id === "por-fora" ? ha(1) : null }));
  const r = separarLeadsVazando(abertos, [
    msg("espera", "responsavel", 5), msg("espera", "cliente", 3),
    msg("respondido", "cliente", 5), msg("respondido", "responsavel", 4),
    msg("recente", "cliente", 0.5),
    msg("antigo", "cliente", 45),
    msg("obrigado", "cliente", 3, "muito obrigado"),
    msg("anotado", "cliente", 3), { leadId: "anotado", type: "Nota", created_at: ha(1) },
    msg("ligou", "cliente", 3), { leadId: "ligou", type: "Ligação", created_at: ha(1) },
    msg("por-fora", "cliente", 3),
  ], AGORA);
  assert.deepEqual(r.esperando.map((l) => l.id), ["espera", "anotado"]);
  assert.equal(r.esperando[0].diasSemContato, 3);
  assert.equal(r.esperando[0].ultimaMensagem, "quanto custa");
  assert.ok(!r.quentes.some((l) => l.id === "espera"));
});
