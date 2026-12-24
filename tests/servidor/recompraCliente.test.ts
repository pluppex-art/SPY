import test from "node:test";
import assert from "node:assert/strict";
import { decidirRecompra, type LeadResumo } from "../../server/recompraCliente.js";

const L = (id: string, status: string, extra: Partial<LeadResumo> = {}): LeadResumo => ({ id, status, created_at: "2026-01-01T00:00:00Z", ...extra });
const P = ["prod-1"];

test("desligada ou sem produto do catálogo: nada acontece", () => {
  assert.equal(decidirRecompra({ ativa: false, produtoIds: P, leads: [L("g", "Fechado")] }).acao, "nada");
  assert.equal(decidirRecompra({ ativa: true, produtoIds: [], leads: [L("g", "Fechado")] }).acao, "nada");
});

test("quem não é cliente (nenhum negócio ganho) segue o fluxo normal", () => {
  assert.equal(decidirRecompra({ ativa: true, produtoIds: P, leads: [] }).acao, "nada");
  assert.equal(decidirRecompra({ ativa: true, produtoIds: P, leads: [L("a", "Em Aberto")] }).acao, "nada");
  assert.equal(decidirRecompra({ ativa: true, produtoIds: P, leads: [L("p", "Perdido")] }).acao, "nada");
});

test("cliente sem negócio aberto: abre um novo a partir do ganho mais recente", () => {
  const d = decidirRecompra({ ativa: true, produtoIds: P, leads: [L("g1", "Fechado", { closed_at: "2026-02-01T00:00:00Z" }), L("g2", "Fechado", { closed_at: "2026-06-01T00:00:00Z" })] });
  assert.deepEqual(d.acao === "abrir" && d.baseId, "g2");
});

test("sinônimos de ganho contam como cliente", () => {
  for (const s of ["Fechado", "Ganho", "Ganhou"]) assert.equal(decidirRecompra({ ativa: true, produtoIds: P, leads: [L("g", s)] }).acao, "abrir");
});

test("já existe negócio aberto: só soma o interesse nele (um aberto por cliente)", () => {
  const d = decidirRecompra({ ativa: true, produtoIds: P, leads: [L("g", "Fechado"), L("a1", "Em Aberto", { updated_at: "2026-03-01T00:00:00Z" }), L("a2", "Novo", { updated_at: "2026-05-01T00:00:00Z" })] });
  assert.equal(d.acao, "somar_interesse");
  assert.equal(d.acao === "somar_interesse" && d.leadId, "a2");
});

test("negócio perdido e nenhum aberto: reabre o perdido em vez de criar outro", () => {
  const d = decidirRecompra({ ativa: true, produtoIds: P, leads: [L("g", "Fechado"), L("p1", "Perdido", { updated_at: "2026-02-01T00:00:00Z" }), L("p2", "Desqualificado", { updated_at: "2026-04-01T00:00:00Z" })] });
  assert.equal(d.acao, "reabrir");
  assert.equal(d.acao === "reabrir" && d.leadId, "p2");
  assert.equal(d.acao === "reabrir" && d.baseId, "g");
});

test("aberto vence perdido; cópia visual e excluído não contam", () => {
  const d = decidirRecompra({ ativa: true, produtoIds: P, leads: [L("g", "Fechado"), L("p", "Perdido"), L("a", "Em Aberto")] });
  assert.equal(d.acao, "somar_interesse");
  const so = decidirRecompra({ ativa: true, produtoIds: P, leads: [L("g", "Fechado"), L("c", "Em Aberto", { customFields: { copia_visual: true } }), L("x", "Em Aberto", { deleted_at: "2026-01-02T00:00:00Z" })] });
  assert.equal(so.acao, "abrir");
  const copiaGanha = decidirRecompra({ ativa: true, produtoIds: P, leads: [L("c", "Fechado", { customFields: { copia_visual: true } })] });
  assert.equal(copiaGanha.acao, "nada");
});

test("varredura: nunca devolve mais de uma ação e nunca abre havendo negócio aberto", () => {
  const status = ["Fechado", "Ganho", "Em Aberto", "Novo", "Perdido", "Desqualificado"];
  let n = 0;
  for (const a of status) for (const b of status) for (const c of status) for (const ativa of [true, false]) for (const prods of [[], P]) {
    const leads = [L("1", a), L("2", b), L("3", c)];
    const d = decidirRecompra({ ativa, produtoIds: prods, leads });
    n++;
    const abertos = leads.filter((l) => !["Fechado", "Ganho", "Ganhou", "Perdido", "Desqualificado"].includes(l.status!));
    const temGanho = leads.some((l) => ["Fechado", "Ganho", "Ganhou"].includes(l.status!));
    if (!ativa || !prods.length || !temGanho) assert.equal(d.acao, "nada");
    else if (abertos.length) assert.equal(d.acao, "somar_interesse");
    else assert.notEqual(d.acao, "somar_interesse");
    if (d.acao === "abrir") assert.equal(abertos.length, 0);
  }
  assert.equal(n, 6 * 6 * 6 * 4);
});
