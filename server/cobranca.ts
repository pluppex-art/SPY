// Quem cobra o SPY: o Stripe, se a chave dele estiver no servidor; senão o Asaas (legado, só com chave e token); senão ninguém.
import { asaasPixDoAmbiente, type AsaasPix } from "./asaasPix.js";
import { asaasDoAmbiente, type AsaasApi } from "./recorrencia.js";
import { stripeDoServidor, stripePix, stripeRecorrencia } from "./stripe.js";

export function pixDoAmbiente(env: NodeJS.ProcessEnv = process.env): AsaasPix | null {
  const s = stripeDoServidor(env);
  return s ? stripePix(s, env.STRIPE_PUBLISHABLE_KEY?.trim() || "") : asaasPixDoAmbiente(env);
}

export function recorrenciaDoAmbiente(env: NodeJS.ProcessEnv = process.env): AsaasApi | null {
  const s = stripeDoServidor(env);
  return s ? stripeRecorrencia(s, env.STRIPE_PUBLISHABLE_KEY?.trim() || "") : asaasDoAmbiente(env);
}

/** Nome para falar com a equipe e com o cliente. */
export const nomeDoCobrador = (c: { nome?: string } | null | undefined) => (c?.nome === "stripe" ? "Stripe" : "Asaas");
