import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Eraser, Upload } from "lucide-react";
import { Button } from "../../../../components/ui/button";
import { Input } from "../../../../components/ui/input";
import { Modal } from "../../../../components/ui/modal";
import { useAuth } from "../../../../contexts/AuthContext";
import { useApiAssinaturas } from "./NovaAssinatura";

type Padrao = { agradecimento: string; mensagem: string; nome: string; email: string; assinatura: string; vendedoresTambem: boolean };

const [LARGURA, ALTURA] = [600, 200];
const rotulo = "block text-xs font-bold text-[var(--color-text-muted)] space-y-1.5";
const area = "w-full rounded-[var(--radius-control)] border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm font-normal text-[var(--color-text-primary)]";

/** Quadro para desenhar a assinatura com o dedo ou o mouse, ou enviar uma foto dela. */
function QuadroAssinatura({ valor, onChange }: { valor: string; onChange: (png: string) => void }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const desenhando = useRef(false);
  const atual = useRef("");

  // Só redesenha quando o valor vem de fora (carregado ou apagado), não a cada traço.
  useEffect(() => {
    if (valor === atual.current) return;
    atual.current = valor;
    const c = tela.current?.getContext("2d");
    if (!c) return;
    c.clearRect(0, 0, LARGURA, ALTURA);
    if (!valor) return;
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(LARGURA / img.width, ALTURA / img.height, 1);
      c.drawImage(img, (LARGURA - img.width * escala) / 2, (ALTURA - img.height * escala) / 2, img.width * escala, img.height * escala);
    };
    img.src = valor;
  }, [valor]);

  const ponto = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * LARGURA, ((e.clientY - r.top) / r.height) * ALTURA] as const;
  };
  const salvar = () => {
    atual.current = tela.current!.toDataURL("image/png");
    onChange(atual.current);
  };

  const enviarImagem = (arquivo?: File) => {
    if (!arquivo) return;
    const leitor = new FileReader();
    leitor.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = tela.current!.getContext("2d")!;
        const escala = Math.min(LARGURA / img.width, ALTURA / img.height);
        c.clearRect(0, 0, LARGURA, ALTURA);
        c.drawImage(img, (LARGURA - img.width * escala) / 2, (ALTURA - img.height * escala) / 2, img.width * escala, img.height * escala);
        salvar();
      };
      img.onerror = () => toast.error("Não foi possível abrir essa imagem.");
      img.src = String(leitor.result);
    };
    leitor.readAsDataURL(arquivo);
  };

  return (
    <div className="space-y-2">
      <canvas
        ref={tela}
        width={LARGURA}
        height={ALTURA}
        aria-label="Desenhe a assinatura"
        className="w-full rounded-[var(--radius-control)] border border-dashed border-[var(--color-border-default)] bg-white touch-none cursor-crosshair"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          desenhando.current = true;
          const c = e.currentTarget.getContext("2d")!;
          c.lineWidth = 3; c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = "#14101f";
          const [x, y] = ponto(e);
          c.beginPath(); c.moveTo(x, y);
        }}
        onPointerMove={(e) => {
          if (!desenhando.current) return;
          const c = e.currentTarget.getContext("2d")!;
          const [x, y] = ponto(e);
          c.lineTo(x, y); c.stroke();
        }}
        onPointerUp={() => { if (desenhando.current) { desenhando.current = false; salvar(); } }}
      />
      <div className="flex gap-3">
        <button type="button" className="inline-flex items-center gap-1.5 text-xs font-bold text-danger" onClick={() => onChange("")}><Eraser className="w-3.5 h-3.5" /> Apagar</button>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-primary-blue)] cursor-pointer">
          <Upload className="w-3.5 h-3.5" /> Enviar imagem
          <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => { enviarImagem(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      </div>
    </div>
  );
}

export function PadraoAssinatura({ aberto, onClose }: { aberto: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const { chamar, lerErro } = useApiAssinaturas();
  const [p, setP] = useState<Padrao | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!aberto) return setP(null);
    chamar("/padrao")
      .then(async (r) => {
        if (!r.ok) throw new Error(await lerErro(r));
        const d = await r.json();
        setP({ agradecimento: d.agradecimento || d.agradecimentoPadrao, mensagem: d.mensagem ?? "", nome: d.nome || user?.name || "", email: d.email || user?.email || "", assinatura: d.assinatura ?? "", vendedoresTambem: !!d.vendedoresTambem });
      })
      .catch((e) => { toast.error(e.message || "Sem conexão com o servidor."); onClose(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);

  const salvar = async () => {
    if (!p) return;
    setSalvando(true);
    try {
      const r = await chamar("/padrao", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(p) });
      if (!r.ok) return toast.error(await lerErro(r));
      toast.success("Padrões salvos. Valem para os próximos envios.");
      onClose();
    } catch {
      toast.error("Sem conexão com o servidor.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      isOpen={aberto}
      onClose={onClose}
      closeOnBackdrop={false}
      title="Padrões de assinatura"
      maxWidth="max-w-xl"
      footer={<><Button variant="outline" onClick={onClose}>Voltar</Button><Button onClick={salvar} disabled={!p || salvando}>{salvando ? "Salvando..." : "Salvar"}</Button></>}
    >
      {!p ? <p className="text-sm text-[var(--color-text-muted)]">Carregando...</p> : (
        <div className="space-y-4">
          <label className={rotulo}>
            <span>Mensagem que vai junto com o link (opcional)</span>
            <textarea rows={3} maxLength={1000} className={area} value={p.mensagem} onChange={(e) => setP({ ...p, mensagem: e.target.value })} />
          </label>
          <label className={rotulo}>
            <span>Agradecimento que o cliente vê depois de assinar</span>
            <textarea rows={3} maxLength={600} className={area} value={p.agradecimento} onChange={(e) => setP({ ...p, agradecimento: e.target.value })} />
          </label>
          <div className="space-y-2">
            <span className="block text-xs font-black uppercase tracking-wide text-[var(--color-text-primary)]">Assinatura da empresa</span>
            <p className="text-xs text-[var(--color-text-muted)]">Com ela salva, o documento já sai assinado pela empresa e só o cliente precisa assinar. Cadastre a assinatura apenas com a autorização do dono dela.</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <Input aria-label="Nome de quem assina" placeholder="Nome de quem assina" value={p.nome} onChange={(e) => setP({ ...p, nome: e.target.value })} />
              <Input aria-label="E-mail de quem assina" type="email" placeholder="E-mail" value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })} />
            </div>
            <QuadroAssinatura valor={p.assinatura} onChange={(assinatura) => setP((a) => a && { ...a, assinatura })} />
            <label className="flex items-center gap-2 text-xs text-[var(--color-text-primary)]">
              <input type="checkbox" checked={p.vendedoresTambem} onChange={(e) => setP({ ...p, vendedoresTambem: e.target.checked })} />
              Vendedores também podem enviar já assinado com essa assinatura
            </label>
          </div>
        </div>
      )}
    </Modal>
  );
}
