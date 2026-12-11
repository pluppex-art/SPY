// Cidades de cada estado, guardadas no próprio sistema (lista oficial do IBGE, 5.571 municípios).
// Os filtros de estado e cidade não dependem de nenhuma API: a lista aparece na hora e nunca falha.

export type Municipio = { id: string; nome: string };

let dados: Promise<Record<string, [string, string][]>> | null = null;

/** Cidades do estado (sigla), em ordem alfabética. Carrega o arquivo uma única vez, sob demanda. */
export async function municipiosDaUf(uf: string): Promise<Municipio[]> {
  dados ||= import("../data/municipios.json").then((m) => m.default as unknown as Record<string, [string, string][]>);
  return ((await dados)[uf.toUpperCase()] ?? []).map(([id, nome]) => ({ id, nome }));
}
