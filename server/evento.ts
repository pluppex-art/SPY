/**
 * Checkout do treinamento (/treinamento) e primeiro acesso (/primeiro-acesso).
 * SPY de 1 usuário por R$ 300, sem implantação. O comprovante libera sozinho (decisão do dono em 04/12/2026):
 * por isso a página tem data para fechar, teto de pedidos e avisa a equipe de cada comprovante.
 * A empresa só é criada quando a pessoa define a senha; aí o agente de implantação é acionado.
 * Limites próprios e fora de /api/checkout: a turma inteira usa o mesmo Wi-Fi.
 */
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { randomBytes } from "crypto";
import { LINK_CADASTRO, pixBrCode } from "./checkout.js";
import { sendPlatformEmail } from "./mailer.js";
import { compraTreinamentoEmail } from "./emailTemplates.js";
import { upsertLead } from "./leadUpsert.js";
import { formatBRLCentavos } from "../src/lib/dinheiro.js";

export const EVENTO = {
  marca: "evento-2026-12",
  valorCents: 30000,
  plano: "individual",
  /** 06/12/2026 23:59 (Brasília): depois disso não entram pedidos nem comprovantes. */
  fecha: Date.parse("2026-12-07T02:59:59Z"),
  /** Prazo para criar o acesso, contado do envio do comprovante. */
  prazoAcessoMs: 7 * 24 * 3600_000,
  maxPedidos: 400,
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const likeEsc = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
const TIPOS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

export function arquivoValido(type: string, bytes: Buffer): boolean {
  const ini = bytes.subarray(0, 4);
  return (type === "application/pdf" && ini.toString() === "%PDF") || (type === "image/png" && ini.toString("hex") === "89504e47") ||
    (type === "image/jpeg" && ini.toString("hex").startsWith("ffd8ff")) || (type === "image/webp" && ini.toString() === "RIFF");
}

export function createEventoRouter({ db, base, publicAppUrl }: {
  db: any; publicAppUrl: string;
  base: { config: () => Promise<any>; fulfill: (o: any, by: null, res: any, opts: { senha: string; semEmail: boolean }) => Promise<any>; avisarEquipe: (...a: any[]) => Promise<any>; authIdByEmail: (e: string) => Promise<string | null> };
}) {
  const router = Router();
  const limite = rateLimit({ windowMs: 60_000, limit: 200, standardHeaders: true, legacyHeaders: false });
  router.use(limite, (_req, res, next) => (db ? next() : res.status(503).json({ error: "Indisponível." })));
  const aberto = () => Date.now() < EVENTO.fecha;
  const FECHADO = "As inscrições do treinamento já encerraram. Fale com a nossa equipe.";

  const emailEmUso = async (email: string) => {
    const { data } = await db.from("users").select("id").ilike("email", likeEsc(email)).limit(1).maybeSingle();
    return !!data || !!(await base.authIdByEmail(email));
  };
  const pedidoDoEvento = async (token: unknown) => {
    const { data } = await db.from("checkout_orders").select("*").eq("token", String(token || "").slice(0, 80)).in("consent_version", [EVENTO.marca, LINK_CADASTRO]).maybeSingle();
    return data;
  };
  const dto = (o: any) => ({ token: o.token, status: o.status, totalCents: o.total_cents, pixPayload: o.pix_payload });

  router.get("/info", (_req, res) => res.json({ aberto: aberto(), valorCents: EVENTO.valorCents }));

  router.post("/pedido", async (req, res) => {
    if (!aberto()) return res.status(410).json({ error: FECHADO });
    const b = req.body || {};
    const nome = String(b.nome || "").trim().slice(0, 120);
    const empresa = String(b.empresa || "").trim().slice(0, 160);
    const email = String(b.email || "").trim().toLowerCase().slice(0, 200);
    const telefone = String(b.telefone || "").trim().slice(0, 30);
    if (nome.length < 3) return res.status(400).json({ error: "Informe seu nome completo." });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: "Informe um e-mail válido." });
    if (telefone.replace(/\D/g, "").length < 10) return res.status(400).json({ error: "Informe o telefone com DDD." });
    if (empresa.length < 2) return res.status(400).json({ error: "Informe o nome da empresa." });
    if (b.consentimento !== true) return res.status(400).json({ error: "Para continuar, aceite o uso dos seus dados." });
    if (await emailEmUso(email)) return res.status(409).json({ error: "Este e-mail já tem acesso ao SPY. Use outro e-mail ou fale com a nossa equipe." });

    const { data: anterior } = await db.from("checkout_orders").select("*").eq("email", email).eq("kind", "new").in("status", ["pending", "awaiting_confirmation"])
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (anterior) {
      // Só devolve o pedido a quem informa o mesmo telefone (o código do pedido dá direito a criar o acesso).
      const mesmo = anterior.consent_version === EVENTO.marca && anterior.telefone.replace(/\D/g, "") === telefone.replace(/\D/g, "");
      if (mesmo) return res.json(dto(anterior));
      return res.status(409).json({ error: "Já existe um pedido em aberto com este e-mail. Fale com a nossa equipe." });
    }
    const { count } = await db.from("checkout_orders").select("id", { count: "exact", head: true }).eq("consent_version", EVENTO.marca);
    if ((count ?? 0) >= EVENTO.maxPedidos) return res.status(429).json({ error: "Limite de inscrições atingido. Fale com a nossa equipe." });

    const [cfg, { data: plano }] = await Promise.all([base.config(), db.from("subscription_plans").select("id,code").eq("code", EVENTO.plano).maybeSingle()]);
    if (!cfg?.pix_key || !plano) return res.status(503).json({ error: "O pagamento ainda não está disponível. Fale com a nossa equipe." });

    const token = randomBytes(18).toString("hex");
    const txid = `SPY${token.slice(0, 20).toUpperCase()}`;
    const vendedor = process.env.SPY_FORM_TENANT_ID || process.env.AXIS_FORM_TENANT_ID;
    let leadId: string | null = null;
    if (vendedor) {
      try {
        leadId = (await upsertLead(db, vendedor, { name: nome, email, phone: telefone, company: empresa, source: "Treinamento", priority: "Alta", scoreIA: 80,
          value: EVENTO.valorCents / 100, papel: "proposta", nota: "Checkout do treinamento: SPY por R$ 300. Gerou o pagamento e ainda não enviou o comprovante." })).id;
      } catch (e: any) { console.error("[evento] lead:", e?.message); }
    }
    const novo = {
      token, kind: "new", status: "pending", plan_id: plano.id, plan_code: plano.code, plan_name: "SPY", nome, telefone, email, documento: "", empresa,
      price_cents: EVENTO.valorCents, setup_cents: 0, discount_cents: 0, total_cents: EVENTO.valorCents, txid, lead_id: leadId,
      pix_payload: pixBrCode({ key: cfg.pix_key, name: cfg.receiver_name, city: cfg.receiver_city, amountCents: EVENTO.valorCents, txid }),
      expires_at: new Date(EVENTO.fecha).toISOString(), consent_at: new Date().toISOString(), consent_ip: String(req.headers["x-forwarded-for"] || req.ip || "").split(",")[0].trim().slice(0, 64) || null,
      consent_version: EVENTO.marca, ciclo: "monthly", itens: [],
    };
    const { error } = await db.from("checkout_orders").insert(novo);
    if (error) { console.error("[evento] pedido:", error.message); return res.status(500).json({ error: "Não foi possível gerar o pagamento. Tente de novo." }); }
    res.json(dto(novo));
  });

  router.get("/pedido/:token", async (req, res) => {
    const o = await pedidoDoEvento(req.params.token);
    if (!o) return res.status(404).json({ error: "Pedido não encontrado." });
    res.json({ ...dto(o), nome: o.nome, email: o.email, empresa: o.empresa, acessoCriado: !!o.fulfilled_at });
  });

  router.post("/pedido/:token/comprovante", async (req, res) => {
    const o = await pedidoDoEvento(req.params.token);
    if (!o) return res.status(404).json({ error: "Pedido não encontrado." });
    if (o.status === "awaiting_confirmation" || o.status === "paid") return res.json({ status: o.status });
    if (o.status !== "pending" || !aberto()) return res.status(410).json({ error: FECHADO });
    const c = req.body?.comprovante;
    if (!c || typeof c.data !== "string" || !TIPOS[c.type]) return res.status(400).json({ error: "Anexe o comprovante (foto ou PDF)." });
    const bytes = Buffer.from(c.data, "base64");
    if (bytes.length < 500 || !arquivoValido(c.type, bytes)) return res.status(400).json({ error: "O arquivo não parece ser uma imagem ou PDF válido." });
    if (bytes.length > 3 * 1024 * 1024) return res.status(400).json({ error: "O comprovante precisa ter até 3 MB." });
    const path = `${o.id}/${Date.now()}.${TIPOS[c.type]}`;
    const up = await db.storage.from("checkout-comprovantes").upload(path, bytes, { contentType: c.type, upsert: false });
    if (up.error) { console.error("[evento] comprovante:", up.error.message); return res.status(500).json({ error: "Não foi possível salvar o comprovante. Tente de novo." }); }
    const { data: movido } = await db.from("checkout_orders").update({ status: "awaiting_confirmation", informed_paid_at: new Date().toISOString(), comprovante_path: path })
      .eq("id", o.id).eq("status", "pending").select("id").maybeSingle();
    if (!movido) return res.json({ status: "awaiting_confirmation" });

    let emailEnviado = true;
    try {
      await sendPlatformEmail({ to: o.email, ...compraTreinamentoEmail({
        name: o.nome, empresa: o.empresa, email: o.email, valor: formatBRLCentavos(o.total_cents),
        acessoUrl: `${publicAppUrl}/primeiro-acesso?pedido=${o.token}`, loginUrl: `${publicAppUrl}/login`,
      }) });
    } catch (e: any) { emailEnviado = false; console.error("[evento] e-mail:", e?.message); }
    await db.from("checkout_orders").update({ acesso_email_ok: emailEnviado }).eq("id", o.id);
    await base.avisarEquipe("checkout_comprovante", "warning", `Treinamento: comprovante recebido — ${o.empresa}`,
      `${o.nome} enviou o comprovante de ${formatBRLCentavos(o.total_cents)}. O acesso é liberado sozinho: confira o pagamento. Se for falso, cancele o pedido em Planos › Checkout (ou desative a empresa, se o acesso já foi criado). Não precisa clicar em Confirmar.${emailEnviado ? "" : " O E-MAIL COM O LINK NÃO SAIU."}`,
      [{ label: "Cliente", value: o.nome }, { label: "Empresa", value: o.empresa }, { label: "E-mail", value: o.email }], o.telefone);
    res.json({ status: "awaiting_confirmation", emailEnviado });
  });

  /** Link geral (/primeiro-acesso sem pedido): a pessoa digita o e-mail da compra e o link PESSOAL chega nesse e-mail.
   *  A resposta é sempre a mesma, para ninguém descobrir quais e-mails são clientes; o e-mail digitado nunca cria acesso sozinho. */
  const limiteReenvio = rateLimit({ windowMs: 15 * 60_000, limit: 5, standardHeaders: true, legacyHeaders: false });
  router.post("/reenviar-acesso", limiteReenvio, async (req, res) => {
    const resposta = { ok: true, mensagem: "Se este e-mail tem uma compra aguardando acesso, o link para criar a senha foi enviado agora. Confira também o spam." };
    const email = String(req.body?.email || "").trim().toLowerCase().slice(0, 200);
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: "Informe um e-mail válido." });
    try {
      const { data: o } = await db.from("checkout_orders").select("*").ilike("email", likeEsc(email))
        .in("consent_version", [EVENTO.marca, LINK_CADASTRO]).eq("status", "awaiting_confirmation").is("fulfilled_at", null)
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (o && o.informed_paid_at && Date.now() - new Date(o.informed_paid_at).getTime() <= EVENTO.prazoAcessoMs && !(await emailEmUso(email))) {
        await sendPlatformEmail({ to: o.email, ...compraTreinamentoEmail({
          name: o.nome, empresa: o.empresa, email: o.email, valor: formatBRLCentavos(o.total_cents),
          acessoUrl: `${publicAppUrl}/primeiro-acesso?pedido=${o.token}`, loginUrl: `${publicAppUrl}/login`,
        }) });
      }
    } catch (e: any) { console.error("[evento] reenviar-acesso:", e?.message); }
    res.json(resposta);
  });

  router.post("/pedido/:token/acesso", async (req, res) => {
    const o = await pedidoDoEvento(req.params.token);
    if (!o) return res.status(404).json({ error: "Link inválido." });
    if (o.fulfilled_at || o.status === "paid") return res.status(409).json({ error: "O acesso deste pedido já foi criado. Entre pela tela de login; se não lembrar a senha, use “Esqueci a senha”." });
    if (o.status === "canceled") return res.status(410).json({ error: "Este link foi cancelado. Fale com a nossa equipe." });
    if (o.status !== "awaiting_confirmation") return res.status(409).json({ error: "Envie o comprovante antes de criar o acesso." });
    if (Date.now() - new Date(o.informed_paid_at).getTime() > EVENTO.prazoAcessoMs) return res.status(410).json({ error: "Este link expirou. Fale com a nossa equipe." });
    // O e-mail é sempre o da compra (o que vier no pedido do navegador é ignorado): o link repassado não cria acesso para outro e-mail.
    const email = String(o.email || "").trim().toLowerCase();
    const senha = String(req.body?.senha || "");
    if (senha.length < 8 || senha.length > 72) return res.status(400).json({ error: "A senha precisa ter de 8 a 72 caracteres." });
    if (await emailEmUso(email)) return res.status(409).json({ error: "Este e-mail já tem acesso ao SPY. Fale com a nossa equipe." });

    // Nome de empresa repetido confundiria os módulos: diferencia com um número.
    let empresa = o.empresa;
    const { data: iguais } = await db.from("tenants").select("id").ilike("name", likeEsc(empresa)).limit(1);
    if (iguais?.length) empresa = `${empresa} (${o.token.slice(0, 4)})`;
    await db.from("checkout_orders").update({ empresa }).eq("id", o.id);

    const out: { status: number; body?: any } = { status: 200 };
    const cap: any = { status: (s: number) => { out.status = s; return cap; }, json: (b: any) => { out.body = b; return cap; } };
    await base.fulfill({ ...o, email, empresa }, null, cap, { senha, semEmail: true });
    if (out.body?.ok !== true) return res.status(out.status).json({ error: out.body?.error || "Não foi possível criar o acesso." });
    if (out.body.jaConfirmado) return res.status(409).json({ error: "O acesso deste pedido já foi criado. Entre pela tela de login." });
    res.json({ ok: true, email });
  });

  return router;
}
