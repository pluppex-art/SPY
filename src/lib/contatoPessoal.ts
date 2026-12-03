/**
 * Etiqueta "Pessoal": contato que não é de negócio (família, amigo, particular).
 * Fica em leads.customFields.contato_pessoal. O Assessor Secreto (n8n) ignora o telefone
 * de todo card marcado, mesmo que o card seja apagado depois.
 */
import { buildStagesForFunil, etapaSistemaDe } from "./funilStages.js";

export const CHAVE_CONTATO_PESSOAL = "contato_pessoal";

type Campos = Record<string, unknown>;

const campos = (customFields: unknown): Campos =>
  customFields && typeof customFields === "object" && !Array.isArray(customFields) ? (customFields as Campos) : {};

export const ehContatoPessoal = (customFields: unknown): boolean => campos(customFields)[CHAVE_CONTATO_PESSOAL] === true;

/** Devolve os campos com a etiqueta ligada ou desligada, sem mexer no resto. */
export function comContatoPessoal(customFields: unknown, marcado: boolean): Campos {
  return { ...campos(customFields), [CHAVE_CONTATO_PESSOAL]: marcado };
}

/** Etapa "Desqualificado" do funil em que o lead está: marcar como Pessoal manda o card para lá. */
export function destinoDoPessoal(funis: any[], stageId: unknown): { status: "Desqualificado"; stageId?: string } {
  for (const f of funis || []) {
    const etapas = buildStagesForFunil(f);
    if (!etapas.some((e) => e.id === stageId)) continue;
    const destino = etapas.find((e) => etapaSistemaDe(e.name)?.id === "desqualificado");
    return { status: "Desqualificado", ...(destino ? { stageId: destino.id } : {}) };
  }
  return { status: "Desqualificado" };
}
