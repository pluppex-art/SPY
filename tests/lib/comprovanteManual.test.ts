import { describe, expect, it } from "vitest";
import { comComprovante, lerComprovantes } from "../../src/lib/comprovantes";

describe("comComprovante", () => {
  it("acrescenta sem apagar os do agente nem os outros campos", () => {
    const antes = { comprovantes: [{ valor: 300, path: "t/a.pdf" }], pessoal: true };
    const depois = comComprovante(antes, { path: "t/b.jpg", valor: 150 }, new Date("2026-12-06T12:00:00Z"));
    expect(depois.pessoal).toBe(true);
    const lista = lerComprovantes(depois);
    expect(lista.map((c) => c.valor)).toEqual([300, 150]);
    expect(lista[1].caminho).toBe("t/b.jpg");
  });
  it("campos vazios ou inválidos viram um comprovante só", () => {
    expect(lerComprovantes(comComprovante(null, { path: "t/c.png" }))).toHaveLength(1);
    expect(lerComprovantes(comComprovante([1], { path: "t/c.png", valor: 0 }))[0].valor).toBeNull();
  });
});
