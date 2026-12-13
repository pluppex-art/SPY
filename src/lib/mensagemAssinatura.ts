// Texto do WhatsApp com o link para assinar. Usado pela tela (envio manual) e pelo servidor (envio automático).

export function mensagemDeAssinatura(nome: string, titulo: string, link: string, mensagem?: string): string {
  const primeiro = nome.trim().split(/\s+/)[0] || "";
  const recado = mensagem?.trim() || `Segue o documento "${titulo}" para assinatura.`;
  return `Olá${primeiro ? `, ${primeiro}` : ""}! ${recado}\nÉ só abrir o link, ler e assinar pelo celular:\n${link}`;
}

/** Só dígitos, com o 55 na frente; vazio quando não parece um telefone. */
export function telefoneWhatsApp(bruto: unknown): string {
  const d = String(bruto ?? "").replace(/\D/g, "");
  if (d.length < 10 || d.length > 15) return "";
  return d.length >= 12 ? d : `55${d}`;
}
