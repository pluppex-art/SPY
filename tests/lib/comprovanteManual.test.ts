import { describe, expect, it } from "../_compat/vitest.js";
import { comComprovante, conferirComVenda, editarComprovante, lerComprovantes, semComprovante } from "../../src/lib/comprovantes";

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

  it("guarda o que a IA leu e confere com o valor da venda (estorno não conta)", () => {
    const c = lerComprovantes(comComprovante({ comprovantes: [{ valor: 100, path: "a" }, { valor: 50, path: "b", estornado: true }] }, { path: "c", valor: 200, pagador: "Ana", quando: "06/12/2026 17:14" }));
    expect(c[2]).toMatchObject({ valor: 200, pagador: "Ana", quando: "06/12/2026 17:14" });
    expect(conferirComVenda(c, 300)).toEqual({ comprovado: 300, falta: 0, confere: true });
    expect(conferirComVenda(c, 500)).toMatchObject({ falta: 200, confere: false });
  });

  it("edita e apaga só o comprovante escolhido", () => {
    const cf = { x: 1, comprovantes: [{ path: "a" }, { path: "b", valor: 10, pagador: "Zé" }, { path: "c", valor: 5 }] };
    const e = lerComprovantes(editarComprovante(cf, 0, { valor: 300, pagador: " Ana ", quando: "06/12 17:14" }));
    expect(e[0]).toMatchObject({ valor: 300, pagador: "Ana", quando: "06/12 17:14" });
    expect(e[1].valor).toBe(10);
    expect(lerComprovantes(editarComprovante(cf, 1, { valor: null, pagador: "", quando: "" }))[1]).toMatchObject({ valor: null, pagador: "" });
    const s = semComprovante(cf, 1) as any;
    expect(s.x).toBe(1);
    expect(s.comprovantes.map((c: any) => c.path)).toEqual(["a", "c"]);
  });
});
