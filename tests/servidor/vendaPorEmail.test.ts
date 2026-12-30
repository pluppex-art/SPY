import { describe, expect, it } from "../_compat/vitest.js";
import { destinatariosDaVenda } from "../../server/vendaPorEmail";

const usuarios = [
  { id: "1", name: "FREDERICO SILVA", email: "fred@x.com", active: true, is_tenant_admin: true },
  { id: "2", name: "Gustavo Oliveira", email: "gus@x.com", active: true, is_tenant_admin: true },
  { id: "3", name: "Paulo Victor", email: "paulo@x.com", active: true, is_tenant_admin: false },
  { id: "4", name: "Israel", email: "isr@x.com", active: false, is_tenant_admin: false },
  { id: "5", name: "Atendimento", email: "at@x.com", active: true, is_tenant_admin: false },
];

describe("destinatariosDaVenda", () => {
  it("administradores + vendedor, sem os inativos nem os outros", () => {
    const r = destinatariosDaVenda(usuarios, { seller: "paulo victor" }).map((d) => d.email);
    expect(r).toEqual(["fred@x.com", "gus@x.com", "paulo@x.com"]);
  });
  it("vendedor que também é administrador não repete", () => {
    expect(destinatariosDaVenda(usuarios, { seller: "GUSTAVO OLIVEIRA" })).toHaveLength(2);
  });
  it("vendedor inativo não recebe; achar pelo id também vale", () => {
    expect(destinatariosDaVenda(usuarios, { seller: "Israel" })).toHaveLength(2);
    expect(destinatariosDaVenda(usuarios, { seller_id: "3" }).map((d) => d.email)).toContain("paulo@x.com");
  });
});
