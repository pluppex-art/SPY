/** Origem de aquisição dos leads: guarda os parâmetros UTM da campanha e agrupa leads em canais legíveis (Meta, Google, E-mail…). */

const CHAVES_UTM = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;

const limpar = (v: unknown, max = 100) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

/** Lê UTM (e identificadores de clique de anúncio) de um objeto solto ou de `{ utm: {...} }`. Só chaves conhecidas, com limite de tamanho. */
export function sanitizarUtm(raw: any): Record<string, string> {
  const fonte = raw && typeof raw === "object" ? { ...(raw.utm && typeof raw.utm === "object" ? raw.utm : {}), ...raw } : {};
  const out: Record<string, string> = {};
  for (const k of CHAVES_UTM) { const v = limpar(fonte[k]); if (v) out[k] = v; }
  if (limpar(fonte.gclid)) out.veio_do_google_ads = "sim";
  if (limpar(fonte.fbclid)) out.veio_do_meta_ads = "sim";
  const pagina = limpar(fonte.pagina_origem, 120);
  if (pagina) out.pagina_origem = pagina;
  // Primeira página do site que a pessoa abriu na sessão (ex.: a VSL ou a página principal), antes de chegar ao formulário.
  const entrada = limpar(fonte.pagina_entrada, 120);
  const entradaId = limpar(fonte.pagina_entrada_id, 40).replace(/[^a-zA-Z0-9-]/g, "");
  if (entrada && entradaId) { out.pagina_entrada = entrada; out.pagina_entrada_id = entradaId; }
  return out;
}

const MAPA: Record<string, string> = {
  facebook: "Meta", fb: "Meta", instagram: "Meta", ig: "Meta", meta: "Meta", "facebook ads": "Meta", "meta ads": "Meta",
  google: "Google", adwords: "Google", "google ads": "Google", youtube: "YouTube", tiktok: "TikTok", linkedin: "LinkedIn",
  email: "E-mail", "e-mail": "E-mail", newsletter: "E-mail", whatsapp: "WhatsApp", wa: "WhatsApp", sms: "SMS",
};

/** Nome de canal padronizado a partir de um texto livre (utm_source ou a origem de um lançamento de gasto): "Facebook Ads" → "Meta". */
export function normalizarCanal(nome: unknown): string {
  const t = limpar(nome, 60);
  if (!t) return "";
  const k = t.toLowerCase();
  return MAPA[k] ?? MAPA[k.replace(/\s*(ads|anúncios|anuncios)$/i, "").trim()] ?? t.charAt(0).toUpperCase() + t.slice(1);
}

/** Canal do lead: utm_source quando existe (agrupando variações), senão a origem cadastrada, senão "Orgânico". */
export function canalDoLead(lead: { source?: string | null; customFields?: Record<string, any> | null }): string {
  const utm = normalizarCanal(lead.customFields?.utm_source);
  if (utm) return utm;
  if (lead.customFields?.veio_do_meta_ads === "sim") return "Meta";
  if (lead.customFields?.veio_do_google_ads === "sim") return "Google";
  // Cada página da empresa tinha virado um "canal" próprio ("Landing page: <nome>"); todas ficam juntas num canal só.
  if (/^landing page\s*:/i.test(String(lead.source ?? ""))) return "Landing page";
  return limpar(lead.source, 60) || "Orgânico";
}

/** Nome da página/formulário de onde veio o lead, quando a origem cadastrada é "Landing page: <nome>". */
export function paginaDoLead(lead: { source?: string | null; customFields?: Record<string, any> | null }): string {
  const origem = /^landing page\s*:\s*(.+)$/i.exec(String(lead.source ?? ""))?.[1];
  return limpar(origem || lead.customFields?.pagina_origem, 120);
}
