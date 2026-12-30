import test from "node:test";
import assert from "node:assert/strict";
import { KANBAN_DEFAULTS, KANBAN_KEYS, readKanbanConfig } from "../../src/hooks/useKanbanConfig";

const ids = (c: { id: string }[]) => c.map((x) => x.id);

test("esteira: colunas padrão do conteúdo seguem a ordem ideia → publicado", () => {
  assert.deepEqual(ids(KANBAN_DEFAULTS[KANBAN_KEYS.marketing]), ["ideia", "roteiro", "producao", "revisao", "agendado", "publicado"]);
});

test("esteira: empresa sem colunas próprias recebe as padrão; com colunas próprias, nada muda", () => {
  assert.deepEqual(ids(readKanbanConfig({}, KANBAN_KEYS.marketing)), ["ideia", "roteiro", "producao", "revisao", "agendado", "publicado"]);
  const propria = [{ id: "a", nome: "A", cor: "blue", iniciarMinimizado: false }];
  assert.deepEqual(readKanbanConfig({ [KANBAN_KEYS.marketing]: propria }, KANBAN_KEYS.marketing), propria);
});

test("esteira: ids das colunas antigas continuam existindo (cartões gravados não somem)", () => {
  for (const antigo of ["ideia", "producao", "revisao", "agendado", "publicado"]) {
    assert.ok(ids(KANBAN_DEFAULTS[KANBAN_KEYS.marketing]).includes(antigo));
  }
});
