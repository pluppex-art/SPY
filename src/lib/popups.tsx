import { toast } from "sonner";
import { formatBRL } from "./dinheiro";
import { useNavigate } from "react-router-dom";
import { AvisoCard, type AvisoCardProps } from "../components/ui/AvisoCard";
import { acaoDoAviso, destinoDoAviso } from "./linksDoAviso";
import { estadoDoAviso, estadoDoLeadNovo, temperaturaDoLead } from "./estadoDoAviso";
import { isSaleSoundEnabled, playSaleSound } from "./notifications";

// Pop-ups do S.P.Y. (modelo do manual da marca): cartão escuro com o Agente Secreto na expressão do aviso (piscando,
// alerta de repescagem, lead frio, mão levantada, venda), texto e uma ação principal. Renderizados pela <PilhaDeAvisos />
// do Layout via toast.custom (dentro do Router, então useNavigate funciona).

// Importação em massa: centenas de leads novos chegam pelo tempo real de uma vez e não podem virar centenas de pop-ups.
let suppressedUntil = 0;
export function suppressPopups(ms: number) { suppressedUntil = Math.max(suppressedUntil, Date.now() + ms); }
const popupsSuppressed = () => Date.now() < suppressedUntil;

export type PopupKind = "success" | "info" | "warning" | "error";

type CardProps = Omit<AvisoCardProps, "onAbrir" | "onFechar"> & { toastId: string | number; linkUrl?: string | null };

function PopupCard({ toastId, linkUrl, ...aviso }: CardProps) {
  const navigate = useNavigate();
  // Só segue links internos do app (nunca um endereço externo vindo de uma notificação).
  const internalLink = linkUrl && linkUrl.startsWith("/") && !linkUrl.startsWith("//") ? linkUrl : null;
  const fechar = () => toast.dismiss(toastId);
  return <AvisoCard {...aviso} onFechar={fechar} onAbrir={internalLink ? () => { navigate(internalLink); fechar(); } : undefined} />;
}

type Aviso = { title: string; description?: string | null; type?: string | null; link_url?: string | null; estado?: AvisoCardProps["estado"]; temperatura?: AvisoCardProps["temperatura"] };

export function showNotificationPopup(n: Aviso) {
  if (popupsSuppressed()) return;
  const kind: PopupKind = n.type === "success" || n.type === "warning" || n.type === "error" ? n.type : "info";
  const estado = n.estado ?? estadoDoAviso(n.title, kind);
  // Alerta pede ação de alguém: fica mais tempo na tela.
  const duracao = estado === "levantou" || estado === "repescagem" || estado === "quente" ? 12000 : kind === "error" || estado === "alerta" ? 9000 : 6500;
  toast.custom(
    (id) => <PopupCard toastId={id} duracao={duracao} estado={estado} titulo={n.title} descricao={n.description || undefined} temperatura={n.temperatura}
      cor={kind === "error" ? "var(--color-danger)" : undefined} linkUrl={destinoDoAviso(n.title, n.link_url)} rotuloAcao={acaoDoAviso(n.title)} />,
    { duration: duracao },
  );
}

// Leads novos em sequência (IA, webhook, sincronização) viram UM aviso: o primeiro sai na hora; os que chegarem
// nos 5 s seguintes são somados e saem juntos ("N novos leads"), em vez de uma fila de pop-ups.
const LEAD_BATCH_MS = 5000;
let leadBatch: { names: string[]; lastId: string; lastScore?: unknown; timer: ReturnType<typeof setTimeout> } | null = null;
let leadBatchOpenedAt = 0;

const leadLink = (id: string) => `/app/crm/pipeline?leadId=${encodeURIComponent(id)}`;

/** Um lead só: o agente mostra a temperatura em que ele chegou e a etiqueta traz a nota. */
function avisoDeUmLead(nome: string, id: string, nota: unknown): Aviso {
  const temperatura = temperaturaDoLead(nota);
  return { title: `Novo lead: ${nome}`, description: "Recebido agora", type: "info", link_url: leadLink(id), temperatura, estado: estadoDoLeadNovo(temperatura) };
}

function flushLeadBatch() {
  const b = leadBatch;
  leadBatch = null;
  if (!b || b.names.length === 0) return;
  if (b.names.length === 1) return showNotificationPopup(avisoDeUmLead(b.names[0], b.lastId, b.lastScore));
  showNotificationPopup({
    title: `${b.names.length} novos leads`,
    description: b.names.slice(0, 3).join(", ") + (b.names.length > 3 ? "…" : ""),
    type: "info",
    link_url: "/app/crm/pipeline",
  });
}

export function showNewLeadPopup(lead: { id: string; name?: string | null; score?: unknown }) {
  if (popupsSuppressed()) return;
  const label = lead.name || "Sem nome";
  if (leadBatch) { leadBatch.names.push(label); leadBatch.lastId = lead.id; leadBatch.lastScore = lead.score; return; }
  const now = Date.now();
  if (now - leadBatchOpenedAt > LEAD_BATCH_MS * 2) {
    // Primeiro da rajada: avisa na hora.
    showNotificationPopup(avisoDeUmLead(label, lead.id, lead.score));
    leadBatch = { names: [], lastId: lead.id, timer: setTimeout(flushLeadBatch, LEAD_BATCH_MS) };
  } else {
    leadBatch = { names: [label], lastId: lead.id, lastScore: lead.score, timer: setTimeout(flushLeadBatch, LEAD_BATCH_MS) };
  }
  leadBatchOpenedAt = now;
}

/** "R$ 1.500,00" a partir de número ou texto livre do campo `value` do lead (que não é padronizado). */
export function formatLeadValue(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return formatBRL(value);
  }
  if (typeof value === "string") {
    const text = value.trim();
    if (!/\d/.test(text)) return undefined;
    const digits = Number(text.replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", "."));
    if (Number.isFinite(digits) && digits === 0) return undefined; // "R$ 0,00" não vale um destaque
    return /^R\$/i.test(text) ? text : Number.isFinite(digits) ? formatBRL(digits) : undefined;
  }
  return undefined;
}

async function celebrate() {
  if (typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  try {
    const { default: confetti } = await import("canvas-confetti");
    const brand = getComputedStyle(document.documentElement).getPropertyValue("--color-primary-blue").trim() || "#7C3AED";
    confetti({ particleCount: 120, spread: 70, origin: { y: 0.3 }, colors: [brand, "#10B981", "#FBBF24"], disableForReducedMotion: true });
  } catch { /* confete é enfeite: nunca pode atrapalhar o aviso */ }
}

export function showSalePopup(sale: { leadId: string; name: string; company?: string | null; seller?: string | null; value?: unknown }) {
  if (popupsSuppressed()) return;
  toast.custom(
    (id) => (
      <PopupCard
        toastId={id}
        estado="venda"
        duracao={10000}
        titulo="Venda realizada!"
        descricao={[sale.name, sale.company].filter(Boolean).join(" · ")}
        meta={sale.seller ? `Vendedor: ${sale.seller}` : undefined}
        destaque={formatLeadValue(sale.value)}
        linkUrl={`/app/crm/pipeline?leadId=${encodeURIComponent(sale.leadId)}`}
      />
    ),
    { duration: 10000 },
  );
  void celebrate();
  if (isSaleSoundEnabled()) playSaleSound();
}

// Notificações em tempo real nunca viram metralhadora: as que chegam em até 3 s saem juntas num único aviso.
const NOTIF_BATCH_MS = 3000;
type NotifPopup = Parameters<typeof showNotificationPopup>[0];
let notifBatch: { items: NotifPopup[]; timer: ReturnType<typeof setTimeout> } | null = null;

export function queueNotificationPopup(n: NotifPopup) {
  if (popupsSuppressed()) return;
  if (notifBatch) { notifBatch.items.push(n); return; }
  notifBatch = {
    items: [n],
    timer: setTimeout(() => {
      const items = notifBatch?.items ?? [];
      notifBatch = null;
      if (items.length === 1) showNotificationPopup(items[0]);
      else if (items.length > 1) showPendingSummaryPopup(items.length, "novas");
    }, NOTIF_BATCH_MS),
  };
}

/** Aviso único de resumo: "Você tem N notificações pendentes" (clicar abre as tarefas). */
export function showPendingSummaryPopup(total: number, tipo: "pendentes" | "novas" = "pendentes") {
  if (popupsSuppressed()) return;
  showNotificationPopup({
    title: total === 1 ? `Você tem 1 notificação ${tipo === "novas" ? "nova" : "pendente"}` : `Você tem ${total} notificações ${tipo}`,
    description: "Abra o sino para ver o que precisa da sua atenção.",
    type: "info",
    link_url: null,
    estado: "piscadinha",
  });
}
