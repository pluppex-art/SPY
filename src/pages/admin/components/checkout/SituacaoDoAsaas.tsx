import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Card } from "../../../../components/ui/card";
import { Button } from "../../../../components/ui/button";
import { Badge } from "../../../../components/ui/badge";
import { call } from "./comum";

interface Situacao { ligado: boolean; chave: boolean; token: boolean; teste: boolean; webhook: string; aceita: boolean | null }

/** Diz se o Pix do checkout está passando pelo Asaas e, se não, o que falta fazer. */
export function SituacaoDoAsaas() {
  const [s, setS] = useState<Situacao | null>(null);
  const [erro, setErro] = useState("");
  const carregar = useCallback(async () => {
    setErro("");
    try { setS(await call<Situacao>("GET", "/api/checkout/admin/asaas")); } catch (e: any) { setErro(e.message); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  const [rotulo, cor] = !s ? ["Conferindo…", "neutral" as const] : !s.ligado ? ["Não conectado", "neutral" as const]
    : s.aceita === false ? ["Chave recusada", "neutral" as const] : s.teste ? ["Ambiente de testes", "neutral" as const] : ["Conectado", "success" as const];
  const item = (ok: boolean, texto: React.ReactNode) => <li className="flex gap-2"><span aria-label={ok ? "feito" : "falta"} className={ok ? "text-emerald-500 font-black" : "text-amber-500 font-black"}>{ok ? "✓" : "•"}</span><span>{texto}</span></li>;

  return (
    <Card className="p-5 space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h3 className="font-black text-sm flex items-center gap-2">Asaas <Badge variant={cor}>{rotulo}</Badge></h3>
        <Button size="sm" variant="outline" onClick={() => void carregar()}><RefreshCw className="w-3.5 h-3.5 mr-1" /> Conferir de novo</Button>
      </div>
      {erro && <p className="text-xs text-rose-500">{erro}</p>}
      {s && (
        <>
          <p className="text-xs text-[var(--color-text-muted)]">
            {s.ligado && s.aceita
              ? "O Pix do checkout é cobrado pelo Asaas e o acesso é liberado sozinho quando o pagamento cai."
              : "Enquanto não estiver conectado, o checkout usa o Pix abaixo, com comprovante e conferência manual."}
          </p>
          {s.teste && s.ligado && <p className="text-xs font-semibold text-amber-500">Em ambiente de testes o cliente não consegue pagar de verdade. Troque pela chave de produção antes de vender.</p>}
          {!(s.ligado && s.aceita && !s.teste) && (
            <ul className="text-xs space-y-1.5">
              {item(s.chave && s.aceita !== false, <>Na Vercel, a variável <code>ASAAS_API_KEY</code> com a chave de produção do Asaas.</>)}
              {item(s.token, <>Na Vercel, a variável <code>ASAAS_WEBHOOK_TOKEN</code> com uma senha longa criada por você.</>)}
              {item(false, <>No Asaas, um webhook para <code className="break-all">{s.webhook}</code>, com a mesma senha no token de autenticação e os eventos de cobrança (confirmada e recebida).</>)}
              {item(false, <>No Asaas, uma chave Pix cadastrada. Depois, publique de novo na Vercel.</>)}
            </ul>
          )}
        </>
      )}
      <p className="text-[11px] text-[var(--color-text-muted)]">A chave fica só no servidor. A que for salva em Integrações não vale para o checkout.</p>
    </Card>
  );
}
