import { test } from "node:test";
import assert from "node:assert/strict";
import { CADEADO_NO_MENU, secoesExtras } from "../../src/components/layout/menuBloqueado.js";

test("menu: colaborador não vê nada a mais", () => {
  assert.deepEqual(secoesExtras({ admin: false, ligado: () => false }), []);
});

test("menu: sem lista separada de bloqueados; cadastro de usuários aparece quando não há RH", () => {
  assert.deepEqual(secoesExtras({ admin: true, ligado: () => false }).map((s) => s.title), ["Equipe"]);
  assert.deepEqual(secoesExtras({ admin: true, ligado: () => true }), []);
  assert.ok(!CADEADO_NO_MENU.includes("engajamento") && !CADEADO_NO_MENU.includes("rh"));
});
