/**
 * Vercel BotID (modo básico, sem custo) nas gravações do checkout.
 * Por padrão só observa e registra o resultado; com CHECKOUT_BOT_BLOCK=true passa a recusar robôs.
 * Falha na verificação nunca impede uma compra.
 */
import type { NextFunction, Request, Response } from "express";
import { checkBotId } from "botid/server";

export async function verificarRobo(req: Request, res: Response, next: NextFunction) {
  if (!process.env.VERCEL) return next();
  try {
    const { isBot } = await checkBotId({ advancedOptions: { headers: req.headers } });
    console.warn(`[checkout-bot] ${isBot ? "robô" : "humano"} ${req.route?.path || ""}`);
    if (isBot && process.env.CHECKOUT_BOT_BLOCK === "true") {
      return res.status(403).json({ error: "Não conseguimos confirmar o seu navegador. Atualize a página e tente de novo." });
    }
  } catch (e: any) {
    console.warn("[checkout-bot] verificação indisponível:", e?.message);
  }
  next();
}
