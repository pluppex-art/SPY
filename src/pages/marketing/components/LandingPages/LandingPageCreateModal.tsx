import { Button } from "../../../../components/ui/button";
import { Modal } from "../../../../components/ui/modal";

interface LandingPageCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  newName: string;
  setNewName: (v: string) => void;
  newSlug: string;
  setNewSlug: (v: string) => void;
  pixelId: string;
  setPixelId: (v: string) => void;
  gtagId: string;
  setGtagId: (v: string) => void;
  onSubmit: (e: { preventDefault(): void }) => void;
  /** Abre o cadastro de página de um cliente seu (agência). */
  onPaginaDeCliente?: () => void;
}

export function LandingPageCreateModal({
  isOpen, onClose, newName, setNewName, newSlug, setNewSlug,
  pixelId, setPixelId, gtagId, setGtagId, onSubmit, onPaginaDeCliente,
}: LandingPageCreateModalProps) {
  if (!isOpen) return null;
  return (
    <Modal isOpen={isOpen} onClose={onClose} maxWidth="max-w-lg" title={
      <div>
        <h3 className="text-lg font-black text-white flex items-center gap-2 uppercase tracking-wide">
          🚀 Cadastrar Landing Page
        </h3>
        <p className="text-xs text-slate-400 mt-1">Registre uma página que você já publicou (no seu site ou em outra ferramenta) para acompanhar visitas e contatos.</p>
      </div>
    }>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div>
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Título da Página</label>
            <input
              type="text" required
              placeholder="Ex: Campanha Black Friday, Captura Ebook"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
              }}
              className="w-full bg-[var(--color-surface-elevated)] text-white border border-white/10 rounded-xl h-11 px-4 text-sm focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>

          <div>
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Endereço da página</label>
            <div className="flex items-center bg-[var(--color-surface-elevated)] border border-white/10 rounded-xl h-11 overflow-hidden px-4 text-sm text-slate-400">
              <input
                type="text" required placeholder="www.seusite.com.br/black-friday"
                value={newSlug} onChange={(e) => setNewSlug(e.target.value)}
                className="flex-1 bg-transparent text-white focus:outline-none h-full text-sm font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Pixel ID (Meta)</label>
              <input type="text" placeholder="Ex: 1029384756" value={pixelId} onChange={(e) => setPixelId(e.target.value)}
                className="w-full bg-[var(--color-surface-elevated)] text-white border border-white/10 rounded-xl h-11 px-4 text-sm focus:outline-none focus:border-blue-500 transition-colors" />
            </div>
            <div>
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Google Analytics ID</label>
              <input type="text" placeholder="Ex: G-XXXXXXXXXX" value={gtagId} onChange={(e) => setGtagId(e.target.value)}
                className="w-full bg-[var(--color-surface-elevated)] text-white border border-white/10 rounded-xl h-11 px-4 text-sm focus:outline-none focus:border-blue-500 transition-colors" />
            </div>
          </div>

          {onPaginaDeCliente && <button type="button" onClick={onPaginaDeCliente} className="text-xs font-bold text-blue-400 hover:underline text-left">É a página de um cliente seu? Conectar como página de cliente</button>}

          <div className="flex gap-3 mt-4">
            <Button type="button" variant="outline" onClick={onClose} className="flex-1 h-11 rounded-xl uppercase text-xs font-black tracking-widest">
              Cancelar
            </Button>
            <Button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700 text-white h-11 rounded-xl uppercase text-xs font-black tracking-widest">
              Cadastrar Página
            </Button>
          </div>
        </form>
    </Modal>
  );
}
