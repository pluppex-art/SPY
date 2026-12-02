/**
 * Em qual funil nasce um lead cadastrado à mão. Vai para o de pré-venda (SDR) só quando o responsável tem cargo de SDR
 * E a empresa tem funil de SDR ativo. Sem esse funil, o lead gravado como "sdr" não aparece em tela nenhuma — parecia
 * que o cadastro "não salvava".
 */
export function pipelineDoNovoLead(cargoDoResponsavel: string | null | undefined, empresaTemFunilSdr: boolean): "sdr" | "comercial" {
  return empresaTemFunilSdr && String(cargoDoResponsavel ?? "").toLowerCase().includes("sdr") ? "sdr" : "comercial";
}
