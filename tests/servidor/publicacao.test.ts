import { describe, expect, it } from "../_compat/vitest.js";
import { resumirPendencias } from "../../server/publicacao";

const c = (message: string, pais = 1) => ({ commit: { message, author: { date: "2026-12-07T10:00:00Z" } }, parents: Array(pais).fill({}) });

describe("resumirPendencias", () => {
  it("só o título, sem commit vazio nem junção, mais novas primeiro", () => {
    const r = resumirPendencias([c("chore(homologacao): primeira"), c("feat: a\n\ndetalhe"), c("Merge", 2), c("fix: b")], 3);
    expect(r.map((x) => x.titulo)).toEqual(["fix: b", "feat: a"]);
  });
  it("sem arquivo diferente não há o que subir", () => expect(resumirPendencias([c("feat: a")], 0)).toEqual([]));
});
