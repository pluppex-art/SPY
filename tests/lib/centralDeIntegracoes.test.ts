import test from "node:test";
import assert from "node:assert/strict";
import { INTEGRACOES, integracaoPorRota, procurar, progresso, situacaoDe } from "../../src/lib/centralDeIntegracoes.js";

test("cada integração tem passos, rota única e texto em linguagem simples", () => {
  assert.equal(new Set(INTEGRACOES.map((i) => i.rota)).size, INTEGRACOES.length);
  for (const i of INTEGRACOES) {
    assert.ok(i.passos.length >= 3, i.id);
    assert.ok(i.paraQue && i.exemplo && i.deuCerto && i.antes.length, i.id);
  }
});

test("a página aberta acha o guia certo", () => {
  assert.equal(integracaoPorRota("/app/configuracoes/integracoes/smtp")?.id, "smtp");
  assert.equal(integracaoPorRota("/app/configuracoes/integracoes/visao-geral"), undefined);
});

test("situação vem do que está salvo", () => {
  assert.equal(situacaoDe("smtp", { appSettings: {} }), "desligada");
  assert.equal(situacaoDe("smtp", { appSettings: { integracoes_smtp: { smtpServer: "smtp.x.com", smtpUser: "a" } } }), "preenchida");
  assert.equal(situacaoDe("herospark", { appSettings: { integracoes_herospark: { token: "t" } } }), "aguardando");
  assert.equal(situacaoDe("herospark", { appSettings: { integracoes_herospark: { token: "t", ultimo: { evento: "x" } } } }), "ligada");
  assert.equal(situacaoDe("webhooks", { globalWebhooks: [{ active: false }] }), "preenchida");
  assert.equal(situacaoDe("apps", { appSettings: { integracoes_payments: { asaas: { connected: true } } } }), "ligada");
  assert.equal(situacaoDe("links", {}), "desconhecida");
});

test("busca acha por assunto e o progresso ignora o que não mostra estado", () => {
  assert.ok(procurar(INTEGRACOES, "pix").some((i) => i.id === "herospark"));
  assert.equal(procurar(INTEGRACOES, "").length, INTEGRACOES.length);
  const p = progresso(INTEGRACOES, { appSettings: { integracoes_herospark: { ultimo: {} } } });
  assert.equal(p.ligadas, 1);
  assert.equal(p.total, INTEGRACOES.length - 3); // conexoes, conectores, links
});
