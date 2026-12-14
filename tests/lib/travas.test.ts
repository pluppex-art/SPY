import { produtoBloqueadoNaRota, telasParaMarcar, marcarCadeado, mostraCadeado, rotaEscondida } from "../../src/lib/travas";
import { aplicarAcesso, bloqueioIncompleto } from "../../src/lib/travas";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ITENS_SPY } from "../../src/lib/catalogoSpy";
import { MODULOS_NO_MENU, PRODUTOS_E_TRAVAS, empresaTem } from "../../src/lib/travas";

test("travas: todo produto do checkout está na lista, uma vez", () => {
  assert.deepEqual(PRODUTOS_E_TRAVAS.map((p) => p.sku).sort(), Object.keys(ITENS_SPY).sort());
});

test("travas: o que a lista diz sobre o endereço confere com o App.tsx", () => {
  const app = readFileSync("src/App.tsx", "utf8");
  for (const p of PRODUTOS_E_TRAVAS) {
    for (const tela of p.telas.filter((t) => !t.includes("?"))) {
      const trecho = tela.replace(/^\/app\//, "").split("/")[0];
      const protegida = new RegExp(`path="${trecho}" element=\\{<ProtectedRoute requireModule=`).test(app);
      assert.equal(protegida, p.trava === "endereco", `${p.sku} ${tela}`);
    }
  }
});

test("travas: contratado conforme os módulos da empresa", () => {
  assert.equal(empresaTem({ aurora: true }, "SPY-ADD-USUARIO"), false);
  assert.equal(empresaTem({ automotivo: true }, "SPY-MOD-AUTOMOTIVO"), true);
  assert.equal(empresaTem(null, "SPY-MOD-BI"), false);
  assert.deepEqual(MODULOS_NO_MENU, ["agente_secreto", "aurora", "financeiro", "marketing", "engajamento", "agendamento", "bi", "rh", "chatbot", "radar", "agente_interno"]);
});

test("bloquear marca as telas sem trava como ocultas e liberar desfaz", () => {
  const bloqueado = aplicarAcesso({ engajamento: true, crm: true }, ["engajamento"], ["/app/mensageria"], false);
  assert.deepEqual(bloqueado, { engajamento: false, crm: true, "pg:/app/mensageria": false });
  assert.equal(bloqueioIncompleto(bloqueado, ["/app/mensageria"]), false);
  assert.equal(bloqueioIncompleto({ engajamento: false }, ["/app/mensageria"]), true);
  assert.deepEqual(aplicarAcesso(bloqueado, ["engajamento"], ["/app/mensageria"], true), { engajamento: true, crm: true });
});

test("tela de produto não contratado tranca; o Radar nunca fecha inteiro; chat e RH só com a marca", () => {
  assert.deepEqual(telasParaMarcar("SPY-ADD-RADAR"), []);
  assert.equal(produtoBloqueadoNaRota({ radar: false }, "/app/crm/radar"), null);
  assert.equal(produtoBloqueadoNaRota({ crm: true }, "/app/agendamento/configuracoes"), "agendamento");
  assert.equal(produtoBloqueadoNaRota({ bi: false }, "/app/relatorios"), "bi");
  assert.equal(produtoBloqueadoNaRota({ bi: true }, "/app/relatorios"), null);
  assert.equal(produtoBloqueadoNaRota({}, "/app/relatorios"), null);
  assert.equal(produtoBloqueadoNaRota({ engajamento: false }, "/app/mensageria"), null);
  assert.equal(produtoBloqueadoNaRota({ rh: false }, "/app/equipe"), null);
  assert.equal(produtoBloqueadoNaRota({ rh: false, "pg:/app/equipe": false }, "/app/equipe/calculadora"), "rh");
  assert.equal(produtoBloqueadoNaRota({ "pg:/app/crm/propostas": false }, "/app/crm/propostas"), null);
});

test("produto que falta fica escondido; o cadeado só aparece onde for ligado", () => {
  const semBi = { bi: false, crm: true };
  assert.equal(mostraCadeado(semBi, "bi"), false);
  assert.equal(rotaEscondida(semBi, "/app/relatorios"), true);
  const comCadeado = marcarCadeado(semBi, "SPY-MOD-BI", true);
  assert.equal(mostraCadeado(comCadeado, "bi"), true);
  assert.equal(rotaEscondida(comCadeado, "/app/relatorios"), false);
  assert.deepEqual(marcarCadeado(comCadeado, "SPY-MOD-BI", false), semBi);
});

test("esconder o RH não tira o cadastro de usuários", () => {
  const semRh = { rh: false, "pg:/app/equipe": false };
  assert.equal(rotaEscondida(semRh, "/app/equipe"), false);
  assert.equal(rotaEscondida(semRh, "/app/equipe/calculadora"), true);
});
