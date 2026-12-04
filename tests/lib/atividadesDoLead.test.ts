import { test } from "node:test";
import assert from "node:assert/strict";
import { atividadesDoLead } from "../../src/lib/atividades";

test("nota do lead: só as atividades dele, limitadas, com a recém-criada primeiro", () => {
  const dia = (n: number) => `2026-11-${String(n).padStart(2, "0")}T10:00:00Z`;
  const lista = [
    ...Array.from({ length: 28 }, (_, i) => ({ leadId: "a", type: "Nota", title: `n${i}`, created_at: dia(i + 1) })),
    { lead_id: "a", type: "Reunião", title: "x".repeat(900), description: "y".repeat(900), created_at: dia(30), files: ["pesado"] },
    { leadId: "b", type: "Nota", title: "de outro lead", created_at: dia(30) },
    { leadId: "a", type: "Nota", title: "agora" },
  ];
  const r = atividadesDoLead(lista, "a", 3);
  assert.deepEqual(r.map((a) => a.title.slice(0, 5)), ["agora", "xxxxx", "n27"]);
  assert.equal(r[1].description.length, 500);
  assert.ok(!("files" in r[1]));
  assert.equal(atividadesDoLead(lista, "a").length, 30);
  assert.deepEqual(atividadesDoLead(undefined, "a"), []);
});
