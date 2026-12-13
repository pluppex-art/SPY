import { useState } from "react";
import { Badge } from "../../../../components/ui/badge";
import { EmptyState } from "../../../../components/ui/empty-state";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "../../../../components/ui/table";
import {
  FileText, Clock, CheckCircle2, XCircle, Download, Trash2, History, Send, Link2, Eye, Edit3, ScanEye, PenLine,
} from "lucide-react";
import { toast } from "sonner";
import { downloadPropostaClientePdf, propostaParaDocumento } from "../../utils/proposalClientPdf";
import { usePropostaBranding } from "../../../../components/proposta/usePropostaBranding";
import { PropostaClienteViewModal } from "../../../../components/ui/modals/crm/PropostaClienteViewModal";
import { confirmDialog } from "../../../../components/ui/confirm-dialog";
import { useData } from "../../../../contexts/DataContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { useLocalization } from "../../../../contexts/LocalizationContext";
import { getProposalItemRealValue, getProposalItemMonthlyValue, getProposalDiscountRatio } from "../../../../lib/saleCalculator";
import {
  PropostaEditorWordModal,
  PropostaEditorData,
} from "../../../../components/ui/modals/crm/PropostaEditorWordModal";
import { NovaPropostaWizard } from "../../../../components/ui/modals/crm/NovaPropostaWizard";

import { HelpTip } from "../../../../components/ui/help-tip";
import { Exibicao } from "../../../../components/ui/exibicao";
interface Proposta {
  id: string;
  cliente: string;
  titulo: string;
  valor: number;
  created_at?: string;
  validade?: string;
  status: "Aceita" | "Enviada" | "Aberta" | "Recusada" | string;
  vendedor: string;
  tipo?: "itens" | "texto" | "arquivo";
  conteudo_texto?: string | null;
  link_pdf?: string | null;
  view_token?: string | null;
  view_count?: number;
  first_viewed_at?: string | null;
  last_viewed_at?: string | null;
  decisor_nome?: string | null;
  decisor_cargo?: string | null;
  lead_id?: string | null;
  [k: string]: any;
}

const STATUS_DOT: Record<string, string> = {
  Aceita: "bg-success", Enviada: "bg-info", Aberta: "bg-warning", Recusada: "bg-danger",
};

function diasDesde(iso?: string): number | null {
  if (!iso) return null;
  const d = new Date(iso).getTime();
  if (isNaN(d)) return null;
  return Math.max(0, Math.floor((Date.now() - d) / 86400000));
}

function initials(name?: string): string {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
}

// Etapa real da proposta, derivada de status + rastreio de visualização
// (first_viewed_at/view_count, campos reais já gravados pela própria
// proposta pública) — não existe um campo "etapa" granular no banco, então
// em vez de inventar categorias (Negociação/Documentação/etc., que não
// correspondem a nada real), usa só o que dá pra confirmar de verdade.
export function etapaDe(item: { status: string; first_viewed_at?: string | null }): { label: string; step: number } {
  if (item.status === "Aceita") return { label: "Proposta aceita", step: 4 };
  if (item.status === "Recusada") return { label: "Proposta recusada", step: 4 };
  if (item.first_viewed_at) return { label: "Visualizada pelo cliente", step: 3 };
  if (item.status === "Enviada" || item.status === "Aberta") return { label: "Aguardando retorno", step: 2 };
  return { label: "Rascunho", step: 1 };
}

const TIPO_LABEL: Record<string, string> = { itens: "Modelo", texto: "Texto", arquivo: "Arquivo" };

interface PropostaItem {
  proposal_id: string;
  product_id: string | null;
  product_name: string;
  quantidade: number;
  preco_unitario: number;
  billing_type?: string | null;
  contract_months?: number | null;
}

const fmtDate = (d?: string) => d ? new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const STATUS_CONFIG = {
  Aceita:   { variant: "success" as const, icon: CheckCircle2 },
  Enviada:  { variant: "info" as const, icon: Send },
  Aberta:   { variant: "warning" as const, icon: Clock },
  Recusada: { variant: "destructive" as const, icon: XCircle },
};
const DEFAULT_STATUS = { variant: "secondary" as const, icon: History };

interface PropostasTableProps {
  propostas: Proposta[];
  proposalItems: PropostaItem[];
  onUpdateStatus: (id: string, status: Proposta["status"]) => void;
  onDelete: (id: string) => void | Promise<boolean>;
  updateProposal?: (id: string, updates: any) => Promise<void> | void;
  /** Recarrega a lista depois que o modal de edição salva/exclui. */
  onRefetch?: () => void;
  onAssinar?: (proposta: Proposta, itens: PropostaItem[], mensalidade: number) => void;
  onEnviarContrato?: (proposta: Proposta, itens: PropostaItem[]) => void;
}

// `propostas` já chega paginada/filtrada do servidor (ver
// src/pages/crm/usePropostasList.ts) — este componente só renderiza a
// página atual, sem filtrar/paginar de novo no cliente. Busca e filtros
// ficam na barra unificada de Propostas.tsx, não aqui.
export function PropostasTable({ propostas, proposalItems, onUpdateStatus, onDelete, updateProposal, onRefetch, onAssinar, onEnviarContrato }: PropostasTableProps) {
  const [editingProposal, setEditingProposal] = useState<PropostaEditorData | null>(null);
  const [isWordModalOpen, setIsWordModalOpen] = useState(false);
  // Editar proposta = tela única de revisão (NovaPropostaWizard em modo edição).
  // O editor de cláusulas (Modo Word) só abre por cima, pelo card "Contrato e cláusulas".
  const [editingRow, setEditingRow] = useState<{ row: Proposta; itens: any[] } | null>(null);
  const { appSettings, contracts, products, leads } = useData();
  const { activeTenantName } = useAuth();
  const { formatCurrency } = useLocalization();
  const empresaDados = appSettings?.empresa_dados || {};
  const branding = usePropostaBranding();
  const [viewingRow, setViewingRow] = useState<{ row: Proposta; itens: any[] } | null>(null);

  const paged = propostas;

  return (
    <>
      {paged.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Nenhuma proposta encontrada"
          description="Ajuste a busca ou crie uma nova proposta"
        />
      ) : (
        <Exibicao id="crm-propostas-propostastable" natural="lista"><Table>
          <TableHeader>
            <TableRow>
              <TableHead>Cliente / Título</TableHead>
              <TableHead>Valor</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Etapa atual</TableHead>
              <TableHead>Datas</TableHead>
              <TableHead>Vendedor</TableHead>
              <TableHead className="text-right"><span className="inline-flex items-center gap-1">Ações<HelpTip label="O que cada botão faz">Ver como cliente: mostra a proposta exatamente como o cliente a recebe. Editar proposta: altera a proposta. Enviar para assinatura: manda o PDF da proposta para o cliente assinar. Enviar contrato (proposta aceita): abre o contrato já preenchido com os dados do cliente e os valores. Deletar: exclui a proposta.</HelpTip></span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.map((item) => {
              const status = STATUS_CONFIG[item.status as keyof typeof STATUS_CONFIG] || DEFAULT_STATUS;
              const etapa = etapaDe(item);
              const dias = diasDesde(item.created_at);
              const itens = proposalItems.filter(pi => pi.proposal_id === item.id);
              // `preco_unitario`/`quantidade` guardam o preço de catálogo CHEIO
              // (quantidade já é meses × unidades num item recorrente — ver
              // AddProdutoLeadModal); um desconto negociado (permuta, cortesia)
              // só existe no total da proposta (`item.valor`), então sem essa
              // proporção o resumo de produto mostrava o valor cheio mesmo numa
              // venda com desconto — inconsistente com a coluna "Valor" ao lado.
              // `getProposalItemRealValue` já desfaz o lote de
              // OPEN_ENDED_BATCH_CYCLES ciclos que item recorrente SEM PRAZO
              // recebe (preco_unitario*quantidade sozinho superestimava esse
              // item em até 12x — mesmo bug corrigido na origem em
              // AddProdutoLeadModal.tsx) — sem isso, `undiscountedTotal`
              // ficava inflado e o `discountRatio` saía errado pra proposta
              // inteira, mesmo pros itens não-recorrentes dela.
              const discountRatio = getProposalDiscountRatio(item.valor, itens);
              // Achado real (pedido do usuário): a coluna "Valor" só mostrava o
              // TOTAL da proposta — pra proposta com item recorrente, o valor
              // do CICLO (a cobrança que se repete de verdade) não aparecia em
              // lugar nenhum aqui, só escondido no resumo truncado dos itens.
              // Mesmo cálculo já usado ali, só somado no nível da proposta
              // inteira (pode ter mais de 1 item recorrente). Cobre item com
              // prazo fechado (total ÷ contract_months) E item sem prazo
              // (getProposalItemMonthlyValue já cai pro lote/12 nesse caso).
              let valorCiclo = 0;
              let valorUnico = 0;
              const itensResumo = itens.map((i) => {
                const itemTotal = getProposalItemRealValue(i) * discountRatio;
                const months = Number(i.contract_months) || 0;
                const monthlyRaw = getProposalItemMonthlyValue(i);
                const monthly = monthlyRaw !== null ? monthlyRaw * discountRatio : null;
                if (monthly !== null) valorCiclo += monthly;
                else valorUnico += itemTotal;
                // Recorrente: só a mensalidade e o prazo — o total do contrato não é
                // dinheiro que entra de uma vez. (`quantidade` em item recorrente é
                // ciclos × unidades, então também não aparece como "6x".)
                return monthly
                  ? (months > 0
                      ? `${i.product_name} — ${formatCurrency(monthly)}/mês (${months} meses)`
                      : `${i.product_name} — ${formatCurrency(monthly)}/mês (sem prazo)`)
                  : `${i.quantidade}x ${i.product_name} — ${formatCurrency(itemTotal)}`;
              });
              return (
                <TableRow key={item.id} className="group">
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[var(--color-surface-sunken)] flex items-center justify-center text-[var(--color-text-muted)] group-hover:text-[var(--color-primary-blue)] transition-colors">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <div className="text-sm font-bold text-[var(--color-text-primary)] uppercase tracking-tight">{item.cliente}</div>
                          {item.tipo && item.tipo !== "itens" && (
                            <span className="text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded bg-[var(--color-surface-sunken)] text-[var(--color-text-faint)]">
                              {TIPO_LABEL[item.tipo]}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--color-text-muted)] italic">{item.titulo}</div>
                        {itensResumo.length > 0 && (
                          <div
                            className="text-[10px] text-[var(--color-text-faint)] mt-0.5 truncate max-w-[280px]"
                            title={itensResumo.join(" • ")}
                          >
                            {itensResumo.join(" • ")}
                          </div>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    {valorCiclo > 0 ? (
                      <>
                        <div className="text-sm font-black text-[var(--color-text-primary)]" title="Cobrança recorrente: o mesmo valor todo mês (soma dos itens recorrentes da proposta)">
                          {formatCurrency(valorCiclo)}
                        </div>
                        <div className="text-[10px] font-bold text-[var(--color-primary-blue)] mt-0.5">Recorrente</div>
                        {valorUnico > 0 && (
                          <div className="text-[10px] font-bold text-[var(--color-text-muted)] font-mono mt-0.5" title="Itens pontuais (implantação etc.), cobrados uma vez">
                            + {formatCurrency(valorUnico)} único
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="text-sm font-black text-[var(--color-text-primary)]">{formatCurrency(item.valor || 0)}</div>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT[item.status] || "bg-[var(--color-text-faint)]"}`} />
                      <div>
                        <Badge variant={status.variant} className="font-black uppercase tracking-widest text-[9px] px-2 py-0.5 w-fit">{item.status}</Badge>
                        {dias !== null && <div className="text-[9px] text-[var(--color-text-faint)] mt-0.5">Há {dias} dia{dias === 1 ? "" : "s"}</div>}
                      </div>
                      {/* Achado real: esses 2 botões ficavam sempre no DOM (só escondidos
                          pelo hover da linha), mesmo numa proposta já Aceita/Recusada —
                          dava pra "Recusar" uma proposta já aceita (ou vice-versa) sem
                          nenhum aviso. Uma decisão já tomada é definitiva; some os dois
                          assim que o status sair de Enviada/Aberta. */}
                      {item.status !== "Aceita" && item.status !== "Recusada" && (
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                          <button onClick={() => onUpdateStatus(item.id, "Aceita")} className="px-1.5 py-0.5 text-[8px] font-extrabold uppercase bg-success/10 text-success rounded hover:bg-success/20">Aceitar</button>
                          <button onClick={() => onUpdateStatus(item.id, "Recusada")} className="px-1.5 py-0.5 text-[8px] font-extrabold uppercase bg-danger/10 text-danger rounded hover:bg-danger/20">Recusar</button>
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">{etapa.label}</div>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4].map((s) => (
                        <span key={s} className={`h-1.5 w-5 rounded-full ${s <= etapa.step ? (item.status === "Recusada" ? "bg-danger" : "bg-[var(--color-primary-blue)]") : "bg-[var(--color-surface-sunken)]"}`} />
                      ))}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="text-[11px] font-bold text-[var(--color-text-muted)] whitespace-nowrap">Criada: {fmtDate(item.created_at)}</div>
                    <div className="text-[11px] font-bold text-danger whitespace-nowrap">Venc: {fmtDate(item.validade)}</div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-[var(--color-primary-blue)]/10 flex items-center justify-center shrink-0">
                        <span className="text-[9px] font-black text-[var(--color-primary-blue)]">{initials(item.vendedor)}</span>
                      </div>
                      <span className="text-xs font-bold text-[var(--color-text-muted)] min-w-[110px] break-words">{item.vendedor}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      {item.view_token && (
                        <button
                          onClick={() => {
                            const url = `${window.location.origin}/proposta/${item.view_token}`;
                            navigator.clipboard.writeText(url);
                            toast.success("Link público copiado! Envie para o cliente acompanhar a proposta.");
                          }}
                          title={item.view_count ? `Link público — visualizado ${item.view_count}x` : "Copiar link público"}
                          className="p-2 bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)] hover:text-[var(--color-primary-blue)] hover:bg-[var(--color-primary-blue)]/10 rounded-lg transition-colors relative"
                        >
                          <Link2 className="w-4 h-4" />
                          {!!item.view_count && (
                            <span className="absolute -top-1 -right-1 flex items-center gap-0.5 text-[8px] font-black bg-[var(--color-primary-blue)] text-white rounded-full px-1">
                              <Eye className="w-2 h-2" />{item.view_count}
                            </span>
                          )}
                        </button>
                      )}
                        <button
                          onClick={() => setViewingRow({ row: item, itens })}
                          title="Ver como cliente"
                          aria-label="Ver como cliente"
                          className="p-2 bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)] hover:text-success hover:bg-success/10 rounded-lg transition-colors"
                        >
                          <ScanEye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setEditingRow({ row: item, itens })}
                          title="Editar proposta"
                          aria-label="Editar proposta"
                          className="p-2 bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)] hover:text-[var(--color-primary-blue)] hover:bg-[var(--color-primary-blue)]/10 rounded-lg transition-colors"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => item.tipo === "arquivo" && item.link_pdf
                            ? window.open(item.link_pdf, "_blank", "noopener,noreferrer")
                            : (() => {
                                const doc = propostaParaDocumento(item, itens);
                                void downloadPropostaClientePdf(doc.data, doc.itens, branding);
                              })()}
                          title={item.tipo === "arquivo" ? "Abrir Arquivo Anexado" : "Baixar Proposta (PDF)"}
                          className="p-2 bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)] hover:text-[var(--color-primary-blue)] hover:bg-[var(--color-primary-blue)]/10 rounded-lg transition-colors"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        {onEnviarContrato && item.status === "Aceita" && (
                          <button
                            onClick={() => onEnviarContrato(item, itens)}
                            className="flex items-center gap-1.5 px-2.5 py-2 bg-[var(--color-primary-blue)] text-white text-[10px] font-black uppercase tracking-wide rounded-lg whitespace-nowrap hover:brightness-110 transition"
                          >
                            <PenLine className="w-3.5 h-3.5" /> Enviar contrato
                          </button>
                        )}
                        {onAssinar && item.status !== "Recusada" && item.status !== "Aceita" && (
                          <button
                            onClick={() => onAssinar(item, itens, valorCiclo)}
                            title="Enviar para assinatura"
                            aria-label="Enviar para assinatura"
                            className="p-2 bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)] hover:text-[var(--color-primary-blue)] hover:bg-[var(--color-primary-blue)]/10 rounded-lg transition-colors"
                          >
                            <PenLine className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={async () => {
                            // Achado real: proposta Aceita que já gerou contrato não dava pra excluir
                            // (FK contracts.proposal_id bloqueava, e o usuário só via um erro genérico
                            // sem entender por quê). Agora avisa de antemão que o contrato — e a receita
                            // vinculada a ele — também será removido, em vez de falhar sem explicação.
                            const contratoVinculado = (contracts as any[])?.find((c: any) => c.proposalId === item.id);
                            if (await confirmDialog({
                              title: "Excluir proposta",
                              description: contratoVinculado
                                ? `Essa proposta já gerou o contrato de "${contratoVinculado.client}". Excluir a proposta também vai excluir esse contrato e os lançamentos financeiros ligados a ele. Essa ação não pode ser desfeita.`
                                : `Excluir a proposta "${item.titulo}" (${item.cliente})? Essa ação não pode ser desfeita.`,
                              confirmText: "Excluir",
                            })) onDelete(item.id);
                          }}
                          title="Deletar Proposta"
                          aria-label="Deletar Proposta"
                          className="p-2 bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)] hover:text-danger hover:bg-danger/10 rounded-lg transition-colors"
                        >

                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table></Exibicao>
        )}
      {viewingRow && (() => {
        const doc = propostaParaDocumento(viewingRow.row, viewingRow.itens);
        return (
          <PropostaClienteViewModal
            isOpen
            onClose={() => setViewingRow(null)}
            data={doc.data}
            itens={doc.itens}
            viewToken={(viewingRow.row as any).view_token}
          />
        );
      })()}
      {editingRow && (() => {
        const r = editingRow.row;
        const lead = r.lead_id ? (leads as any[] || []).find((l: any) => l.id === r.lead_id) : null;
        return (
          <NovaPropostaWizard
            isOpen
            onClose={() => setEditingRow(null)}
            availableProducts={products || []}
            existingProposal={r as any}
            existingItems={editingRow.itens}
            leadId={r.lead_id || undefined}
            leadName={lead?.name}
            companyName={lead?.company || r.cliente}
            seller={r.vendedor}
            onDone={() => onRefetch?.()}
            onEditContract={() => {
              setEditingProposal({
                id: r.id,
                cliente: r.cliente,
                titulo: r.titulo,
                valor: r.valor,
                validade: r.validade,
                status: r.status,
                vendedor: r.vendedor,
                conteudo_texto: r.conteudo_texto,
                view_token: r.view_token,
                decisor_nome: r.decisor_nome,
                decisor_cargo: r.decisor_cargo,
                pagamento: r.pagamento ?? null,
                itens: editingRow.itens.map((i: any) => ({
                  product_name: i.product_name,
                  quantidade: i.quantidade,
                  preco_unitario: i.preco_unitario,
                  billing_type: i.billing_type,
                  contract_months: i.contract_months ?? null,
                })),
              });
              setIsWordModalOpen(true);
            }}
          />
        );
      })()}
      <PropostaEditorWordModal
        isOpen={isWordModalOpen}
        onClose={() => setIsWordModalOpen(false)}
        proposalData={editingProposal}
        onSaveProposal={async (updated) => {
          setEditingProposal(updated);
          // Mantém o card "Contrato e cláusulas" do modal de revisão em dia
          // (a linha da lista só é recarregada depois) — sem sobrescrita velha.
          setEditingRow((cur) => cur ? { ...cur, row: { ...cur.row, conteudo_texto: updated.conteudo_texto } } : cur);
          if (updated.id && updateProposal) {
            await updateProposal(updated.id, {
              titulo: updated.titulo,
              cliente: updated.cliente,
              vendedor: updated.vendedor,
              valor: updated.valor,
              validade: updated.validade,
              status: updated.status,
              decisor_nome: updated.decisor_nome,
              decisor_cargo: updated.decisor_cargo,
              conteudo_texto: updated.conteudo_texto,
            });
          }
        }}
      />
    </>
  );
}
