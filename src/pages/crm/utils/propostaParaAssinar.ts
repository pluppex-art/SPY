import { downloadPropostaClientePdf, propostaParaDocumento, type PropostaClienteBranding } from "./proposalClientPdf";

/** PDF da proposta pronto para anexar no envio para assinatura; null quando não der para gerar. */
export async function propostaParaAssinar(proposta: any, itens: any[], branding: PropostaClienteBranding, contratante?: [string, string][]): Promise<File | null> {
  let blob: Blob | null = null;
  if (proposta.tipo === "arquivo" && proposta.link_pdf) {
    blob = await fetch(proposta.link_pdf).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
  } else {
    const doc = propostaParaDocumento(proposta, itens);
    const gerado = await downloadPropostaClientePdf({ ...doc.data, contratante }, doc.itens, branding, true);
    blob = gerado instanceof Blob ? gerado : null;
  }
  return blob && new File([blob], "proposta.pdf", { type: "application/pdf" });
}
