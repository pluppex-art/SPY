// Regras da migração de clínica (histórico do prontuário e agenda). Sem banco, para poder testar.
// O ponto sensível é ligar cada linha ao paciente certo: na dúvida, a linha é recusada, nunca adivinhada.
import { normalizeDate, normalizePhone, stripText, type BuiltRow } from "./importer";

export interface PacienteRef { id: string; nome: string; cpf?: string | null; telefone?: string | null }

const soDigitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");
/** DDD + 8 últimos: o mesmo número com ou sem 55 e com ou sem o 9. */
const fone = (v: unknown) => { const t = normalizePhone(v).replace(/^55(?=\d{10,11}$)/, ""); return t.length >= 10 ? t.slice(0, 2) + t.slice(-8) : ""; };
const nomeBate = (a: string, b: string) => { const x = stripText(a), y = stripText(b); return !!x && !!y && (x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `)); };

export function acharPaciente(v: { paciente?: string; cpf?: string; telefone?: string }, pacientes: PacienteRef[]): { paciente: PacienteRef } | { motivo: string } {
  const cpf = soDigitos(v.cpf), tel = fone(v.telefone), nome = String(v.paciente || "").trim();
  const um = (l: PacienteRef[], varios: string) => (l.length === 1 ? { paciente: l[0] } : { motivo: varios });
  if (cpf.length === 11) {
    const porCpf = pacientes.filter((p) => soDigitos(p.cpf) === cpf);
    if (porCpf.length) return um(porCpf, "Há mais de um paciente com este CPF");
  }
  // Com CPF na planilha, quem tem OUTRO CPF no cadastro é outra pessoa.
  const possiveis = cpf.length === 11 ? pacientes.filter((p) => !soDigitos(p.cpf)) : pacientes;
  if (tel) {
    const porFone = possiveis.filter((p) => fone(p.telefone) === tel && (!nome || nomeBate(p.nome, nome)));
    if (porFone.length) return um(porFone, "Mais de um paciente com este telefone (informe o CPF ou o nome completo)");
  }
  if (nome) {
    const porNome = possiveis.filter((p) => stripText(p.nome) === stripText(nome));
    // Telefone diferente do cadastro não desempata, mas um único homônimo ainda vale.
    if (porNome.length) return um(porNome, "Há mais de um paciente com este nome (informe o CPF ou o telefone)");
  }
  return { motivo: "Paciente não encontrado (importe os pacientes antes e confira nome ou CPF)" };
}

/** Data que existe de verdade, como "aaaa-mm-dd". */
export function dataValida(raw: unknown): string {
  const d = normalizeDate(raw);
  return d && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d && d >= "1900-01-01" ? d : "";
}

/** "14:30", "14h", "14h30", "01/02/2026 14:30" ou fração do dia do Excel → "14:30". */
export function lerHora(raw: unknown): string {
  const s = String(raw ?? "").trim();
  if (/^0?\.\d+$/.test(s)) { const m = Math.round(Number(s) * 1440); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; }
  const m = s.match(/(?:^|[\sT])(\d{1,2})\s*(?::|h)\s*(\d{2})?/i);
  if (!m) return "";
  const h = Number(m[1]), min = Number(m[2] || 0);
  return h < 24 && min < 60 ? `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}` : "";
}

// ─── Histórico do prontuário ─────────────────────────────────────────────────

export const CAMPOS_CLINICOS = ["queixa_principal", "historico", "diagnostico", "prescricao", "exames_solicitados", "observacoes"] as const;

export const chaveDoRegistro = (r: Record<string, any>) => [r.paciente_id, String(r.data).slice(0, 10), ...CAMPOS_CLINICOS.map((c) => stripText(r[c] || ""))].join("|");

export function prepararHistorico(rows: BuiltRow[], pacientes: PacienteRef[], jaGravados: Set<string>) {
  const ok: BuiltRow[] = [], rejected: { line: number; reason: string }[] = [];
  const vistos = new Set(jaGravados);
  let repetidas = 0;
  for (const r of rows) {
    const recusar = (reason: string) => rejected.push({ line: r.line, reason });
    const data = dataValida(r.values.data);
    if (!data) { recusar("Sem data válida do atendimento"); continue; }
    const extras = r.extras.map((e) => `${e.header}: ${e.value}`).join("\n");
    const registro: Record<string, any> = { data, profissional: r.values.profissional || "" };
    for (const c of CAMPOS_CLINICOS) registro[c] = String(r.values[c] || "");
    registro.observacoes = [registro.observacoes, extras].filter(Boolean).join("\n");
    if (!CAMPOS_CLINICOS.some((c) => registro[c].trim())) { recusar("Linha sem nenhuma informação clínica"); continue; }
    const achado = acharPaciente(r.values, pacientes);
    if ("motivo" in achado) { recusar(achado.motivo); continue; }
    registro.paciente_id = achado.paciente.id;
    const chave = chaveDoRegistro(registro);
    if (vistos.has(chave)) { repetidas++; continue; }
    vistos.add(chave);
    ok.push({ ...r, values: { ...r.values, __registro: registro } });
  }
  return { rows: ok, rejected, notes: repetidas ? [`${repetidas.toLocaleString("pt-BR")} registro(s) já estavam no prontuário (ou repetidos na planilha) e foram pulados.`] : [] };
}

// ─── Agenda ──────────────────────────────────────────────────────────────────

export const chaveDaConsulta = (r: Record<string, any>) => [String(r.date).slice(0, 10), r.time, stripText(r.patient || ""), stripText(r.dr_name || "")].join("|");

export function prepararAgenda(rows: BuiltRow[], pacientes: PacienteRef[], jaGravadas: Set<string>, hoje: string) {
  const ok: BuiltRow[] = [], rejected: { line: number; reason: string }[] = [];
  const vistos = new Set(jaGravadas);
  let repetidas = 0, semCadastro = 0;
  for (const r of rows) {
    const recusar = (reason: string) => rejected.push({ line: r.line, reason });
    const date = dataValida(r.values.data), time = lerHora(r.values.hora) || lerHora(r.values.data);
    if (!date) { recusar("Sem data válida"); continue; }
    if (!time) { recusar("Sem a hora da consulta"); continue; }
    const situacao = stripText(r.values.status || "");
    if (/cancel|falt|desmarc/.test(situacao)) { recusar("Consulta cancelada ou falta: não entra na agenda"); continue; }
    const achado = acharPaciente(r.values, pacientes);
    const paciente = "paciente" in achado ? achado.paciente : null;
    const patient = String(r.values.paciente || paciente?.nome || "").trim();
    if (!patient) { recusar("Sem o nome do paciente"); continue; }
    const extras = r.extras.map((e) => `${e.header}: ${e.value}`).join("\n");
    const registro = {
      date, time, patient,
      patient_id: paciente?.id ?? null,
      phone: r.values.telefone || paciente?.telefone || "",
      dr_name: String(r.values.profissional || ""),
      type: r.values.tipo || "Consulta",
      room: r.values.sala || "",
      specialty: r.values.especialidade || "",
      // O que já passou fica como finalizado, para não parecer consulta em aberto.
      status: date < hoje || /finaliz|realizad|atendid|concluid/.test(situacao) ? "Finalizado" : /^confirmad/.test(situacao) ? "Confirmado" : "Aguardando",
      notes: [r.values.observacoes, extras].filter(Boolean).join("\n") || null,
    };
    const chave = chaveDaConsulta(registro);
    if (vistos.has(chave)) { repetidas++; continue; }
    vistos.add(chave);
    if (!paciente) semCadastro++;
    ok.push({ ...r, values: { ...r.values, __registro: registro } });
  }
  const notes: string[] = [];
  if (repetidas) notes.push(`${repetidas.toLocaleString("pt-BR")} consulta(s) já estavam na agenda (ou repetidas na planilha) e foram puladas.`);
  if (semCadastro) notes.push(`${semCadastro.toLocaleString("pt-BR")} consulta(s) entraram sem ligação com um paciente cadastrado (só o nome).`);
  return { rows: ok, rejected, notes };
}
