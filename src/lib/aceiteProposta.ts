// Dados que o cliente informa ao aceitar a proposta pública: os mesmos que o contrato precisa.
// Usado pela página (para avisar antes de enviar) e pelo servidor (que é quem decide).
import { documentoValido } from "./documentoBR.js";
import { telefoneWhatsApp } from "./mensagemAssinatura.js";

export type DadosAceite = {
  clientName: string; clientDoc: string; razaoSocial: string; email: string; telefone: string;
  cep: string; endereco: string; cidade: string; uf: string;
};

export function lerAceite(bruto: any): { ok: boolean; erro?: string; dados: DadosAceite } {
  const t = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
  const dados: DadosAceite = {
    clientName: t(bruto?.clientName, 120), clientDoc: t(bruto?.clientDoc, 30), razaoSocial: t(bruto?.razaoSocial, 200),
    email: t(bruto?.email, 254).toLowerCase(), telefone: telefoneWhatsApp(bruto?.telefone),
    cep: t(bruto?.cep, 10).replace(/\D/g, ""), endereco: t(bruto?.endereco, 250), cidade: t(bruto?.cidade, 100), uf: t(bruto?.uf, 2).toUpperCase(),
  };
  const empresa = dados.clientDoc.replace(/\D/g, "").length === 14;
  if (!empresa) dados.razaoSocial = "";
  const erro =
    dados.clientName.length < 3 ? "Informe o seu nome completo."
    : !documentoValido(dados.clientDoc) ? "Confira o CPF ou CNPJ."
    : empresa && dados.razaoSocial.length < 3 ? "Informe o nome (razão social) da empresa."
    : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email) ? "Informe um e-mail válido."
    : !dados.telefone ? "Informe o WhatsApp com DDD."
    : dados.cep.length !== 8 ? "Informe o CEP."
    : !dados.endereco ? "Informe o endereço com número."
    : !dados.cidade || !/^[A-Z]{2}$/.test(dados.uf) ? "Informe a cidade e o estado."
    : undefined;
  return { ok: !erro, erro, dados };
}
