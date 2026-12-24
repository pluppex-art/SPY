// Importadores da migração de clínica (histórico do prontuário e agenda) sobre o motor do ImportadorPlanilha.
// Os pacientes vêm primeiro (pacientesSpec). Tudo dentro da empresa da sessão; o banco confere o acesso (RLS).
import { supabase } from "./supabase";
import { friendlyError } from "./friendlyError";
import type { ImportField, ImportSpec } from "./importer";
import { chaveDaConsulta, chaveDoRegistro, prepararAgenda, prepararHistorico, type PacienteRef } from "./importClinicaRegras";

async function ler<T = any>(tabela: string, colunas: string, tenantId: string): Promise<T[]> {
  if (!supabase) throw new Error("Sem conexão com o banco.");
  const out: T[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await supabase.from(tabela).select(colunas).eq("tenant_id", tenantId).order("id").range(de, de + 999);
    if (error) throw new Error(friendlyError(error));
    out.push(...((data || []) as T[]));
    if (!data || data.length < 1000) return out;
  }
}

async function gravar(tabela: string, linhas: Record<string, any>[]) {
  if (!supabase) return "Sem conexão com o banco.";
  const { error } = await supabase.from(tabela).insert(linhas);
  return error ? friendlyError(error) : null;
}

const QUEM: ImportField[] = [
  { key: "paciente", label: "Paciente", aliases: ["nome do paciente", "paciente", "nome completo", "nome", "cliente"] },
  { key: "cpf", label: "CPF", kind: "digits", aliases: ["cpf", "documento"] },
  { key: "telefone", label: "Telefone / WhatsApp", kind: "phone", aliases: ["whatsapp", "telefone", "celular", "fone"] },
];
const PROFISSIONAL: ImportField = { key: "profissional", label: "Profissional", aliases: ["profissional", "medico", "dentista", "doutor"] };

export function historicoSpec(ctx: { tenantId: string; onDone?: () => void }): ImportSpec {
  return {
    entity: "historico_prontuario",
    title: "Importar o histórico do prontuário",
    hint: "Cada linha vira uma entrada no prontuário. Importe os pacientes antes. Linha sem paciente certo é recusada, para nunca ir para a pessoa errada.",
    keepExtras: true,
    fields: [
      ...QUEM,
      { key: "data", label: "Data do atendimento", required: true, aliases: ["data do atendimento", "data da consulta", "data do registro", "data"] },
      PROFISSIONAL,
      { key: "queixa_principal", label: "Queixa principal", aliases: ["queixa principal", "queixa", "motivo"] },
      { key: "historico", label: "Histórico / Evolução", aliases: ["evolucao", "historico", "anotacoes", "anotacao", "descricao", "prontuario"] },
      { key: "diagnostico", label: "Diagnóstico", aliases: ["diagnostico", "hipotese", "cid"] },
      { key: "prescricao", label: "Prescrição", aliases: ["prescricao", "receita", "medicamentos"] },
      { key: "exames_solicitados", label: "Exames solicitados", aliases: ["exames solicitados", "exames", "exame"] },
      { key: "observacoes", label: "Observações", aliases: ["observacoes", "observacao", "obs"] },
    ],
    needOne: ["paciente", "cpf", "telefone"],
    resolve: async (rows) => {
      const [pacientes, registros] = await Promise.all([
        ler<PacienteRef>("pacientes", "id, nome, cpf, telefone", ctx.tenantId),
        ler("prontuarios", "id, paciente_id, data, queixa_principal, historico, diagnostico, prescricao, exames_solicitados, observacoes", ctx.tenantId),
      ]);
      return prepararHistorico(rows, pacientes, new Set(registros.map(chaveDoRegistro)));
    },
    build: (v) => ({ ...v.__registro, tenant_id: ctx.tenantId }),
    insertBatch: (rows) => gravar("prontuarios", rows),
    template: [
      ["Paciente", "CPF", "Data do atendimento", "Profissional", "Queixa principal", "Evolução", "Diagnóstico", "Prescrição"],
      ["Ana Souza", "12345678901", "10/03/2025", "Dra. Paula", "Dor de cabeça", "Melhora após 7 dias", "Enxaqueca", "Dipirona 500 mg"],
    ],
    onDone: ctx.onDone,
  };
}

export function agendaSpec(ctx: { tenantId: string; filialId?: string | null; onDone?: () => void }): ImportSpec {
  return {
    entity: "agenda",
    title: "Importar a agenda de uma planilha",
    hint: "Cada linha vira uma consulta. Importe os pacientes antes. Datas passadas entram como finalizadas; canceladas e faltas ficam de fora. Se a confirmação por WhatsApp estiver ligada, as consultas futuras recebem o lembrete.",
    keepExtras: true,
    fields: [
      { ...QUEM[0], required: true }, QUEM[1], QUEM[2],
      { key: "data", label: "Data (ou data e hora)", required: true, aliases: ["data e hora", "data da consulta", "data do agendamento", "data", "inicio"] },
      { key: "hora", label: "Hora", aliases: ["hora", "horario"] },
      PROFISSIONAL,
      { key: "especialidade", label: "Especialidade", aliases: ["especialidade"] },
      { key: "tipo", label: "Tipo de consulta", aliases: ["tipo", "procedimento", "servico"] },
      { key: "sala", label: "Sala", aliases: ["sala", "consultorio"] },
      { key: "status", label: "Situação", aliases: ["situacao", "status"] },
      { key: "observacoes", label: "Observações", aliases: ["observacoes", "observacao", "obs"] },
    ],
    needOne: ["paciente"],
    resolve: async (rows) => {
      const [pacientes, consultas] = await Promise.all([
        ler<PacienteRef>("pacientes", "id, nome, cpf, telefone", ctx.tenantId),
        ler("appointments", "id, date, time, patient, dr_name", ctx.tenantId),
      ]);
      return prepararAgenda(rows, pacientes, new Set(consultas.map(chaveDaConsulta)), new Date().toLocaleDateString("en-CA"));
    },
    build: (v) => ({ ...v.__registro, tenant_id: ctx.tenantId, filial_id: ctx.filialId ?? null }),
    insertBatch: (rows) => gravar("appointments", rows),
    template: [
      ["Paciente", "CPF", "WhatsApp", "Data", "Hora", "Profissional", "Tipo", "Situação"],
      ["Ana Souza", "12345678901", "(11) 99999-8888", "15/02/2027", "14:30", "Dra. Paula", "Retorno", "Confirmado"],
    ],
    onDone: ctx.onDone,
  };
}
