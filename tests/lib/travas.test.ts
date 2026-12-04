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
