// Planilha de uma página de captação (Leads e Visitas), para mandar ao cliente.
import type { AbaXlsx } from "./exportXlsx";

interface Lead { name?: string | null; phone?: string | null; email?: string | null; quando: string; seller?: string | null }
interface Visita { criado_em: string; aparelho?: string | null; origem?: string | null; campanha?: string | null }

const dataHora = (d: string) => new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(",", "");

export function abasDaPagina(leads: Lead[], visitas: Visita[]): AbaXlsx[] {
  const abas: AbaXlsx[] = [{
    nome: "Leads",
    colunas: [{ titulo: "Nome", largura: 34 }, { titulo: "Telefone", largura: 18 }, { titulo: "E-mail", largura: 30 }, { titulo: "Entrou em", largura: 18 }, { titulo: "Responsável", largura: 22 }],
    linhas: leads.map((l) => [l.name, l.phone, l.email, dataHora(l.quando), l.seller || "Sem responsável"]),
  }];
  if (visitas.length) abas.push({
    nome: "Visitas",
    colunas: [{ titulo: "Data e hora", largura: 18 }, { titulo: "Aparelho", largura: 14 }, { titulo: "Origem", largura: 28 }, { titulo: "Campanha", largura: 28 }],
    linhas: visitas.map((v) => [dataHora(v.criado_em), v.aparelho, v.origem || "Acesso direto", v.campanha]),
  });
  return abas;
}

/** Nome de arquivo sem acento nem símbolo: "leads-convencao-empresarial-2026-12-14". */
export const nomeDaPlanilha = (pagina: string, dia: string) =>
  `leads-${pagina.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "pagina"}-${dia}`;
