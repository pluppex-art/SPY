/** "Exportar PDF": salva a aba aberta do dashboard como ela está na tela. */
import { useState, type RefObject } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../../../components/ui/button";
import { dataBR } from "../../../lib/relatorio";
import { dataParaArquivo } from "../../../lib/exportXlsx";
import { friendlyError } from "../../../lib/friendlyError";

export function BotaoPdfDoDashboard({ alvo, aba, empresa, de, ate }: {
  alvo: RefObject<HTMLDivElement | null>;
  aba: { id: string; nome: string };
  empresa?: string;
  de: string | null;
  ate: string | null;
}) {
  const [gerando, setGerando] = useState(false);

  const exportar = async () => {
    if (!alvo.current) return;
    setGerando(true);
    try {
      const { baixarTelaEmPdf } = await import("../../../lib/pdfDaTela");
      const periodo = de || ate ? `Período: ${de ? dataBR(de) : "início"} a ${ate ? dataBR(ate) : "hoje"}` : "Período: tudo";
      await baixarTelaEmPdf(alvo.current, {
        titulo: `Dashboard · ${aba.nome}`,
        detalhe: [empresa, periodo, `gerado em ${new Date().toLocaleString("pt-BR")}`].filter(Boolean).join("  ·  "),
        arquivo: `dashboard-${aba.id}-${dataParaArquivo()}`,
      });
      toast.success("PDF do dashboard baixado.");
    } catch (e) {
      console.error("[dashboard pdf]", e);
      toast.error(`Não foi possível gerar o PDF. ${friendlyError(e)}`);
    } finally {
      setGerando(false);
    }
  };

  return (
    <Button type="button" variant="outline" onClick={exportar} disabled={gerando} className="h-9 px-3.5 text-xs font-bold gap-1.5">
      {gerando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5 text-[var(--color-primary-blue)]" />}
      {gerando ? "Gerando..." : "Exportar PDF"}
    </Button>
  );
}
