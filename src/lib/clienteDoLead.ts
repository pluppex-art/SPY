/**
 * Id fixo do cliente criado quando um lead é ganho: sai do id do lead, então o mesmo lead sempre gera o mesmo id.
 * Se duas abas (ou duas pessoas) ganham o mesmo lead ao mesmo tempo, o banco recusa o segundo cadastro (chave repetida)
 * em vez de criar o mesmo cliente 5 vezes.
 */
export async function idClienteDoLead(leadId: string): Promise<string> {
  const dados = new TextEncoder().encode(`spy-cliente-do-lead:${leadId}`);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-1", dados));
  const h = Array.from(hash.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
  // Formato de UUID versão 5 (variante RFC 4122).
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, "0")}${h.slice(18, 20)}-${h.slice(20, 32)}`;
}
