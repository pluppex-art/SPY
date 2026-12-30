import { uniqueSellers } from "../../../../lib/sellerNames";
import React, { useState, useMemo } from "react";
import { FileText, User, DollarSign, Calendar, Briefcase, Loader2 } from "lucide-react";
import { Button } from "../../button";
import { Modal } from "../../modal";
import { useData } from "../../../../contexts/DataContext";
import { useAuth } from "../../../../contexts/AuthContext";

interface NovaPropostaRapidaModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: {
    cliente: string;
    titulo: string;
    valor: string;
    vencimento: string;
    vendedor: string;
  }) => void;
}

const inputClass =
  "w-full bg-white/[0.04] text-white border border-white/10 rounded-xl h-12 px-4 text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30 transition-all placeholder:text-slate-600";

export function NovaPropostaRapidaModal({ isOpen, onClose, onSubmit }: NovaPropostaRapidaModalProps) {
  const { colaboradores, clienteBase } = useData();
  const { user } = useAuth();
  const vendedores = useMemo(() => {
    const nomes = colaboradores.filter((c: any) => c.status === "Ativo").map((c: any) => c.nome);
    const unique = uniqueSellers([user?.name, ...nomes], [{ nome: user?.name }]);
    return unique.length > 0 ? unique : ["Sem colaboradores cadastrados"];
  }, [colaboradores, user?.name]);

  const [cliente, setCliente] = useState("");
  const [titulo, setTitulo] = useState("");
  const [valor, setValor] = useState("");
  const [vencimento, setVencimento] = useState("");
  const [vendedor, setVendedor] = useState(user?.name || "");
  const [loading, setLoading] = useState(false);

  const reset = () => {
    setCliente(""); setTitulo(""); setValor(""); setVencimento(""); setVendedor(user?.name || "");
  };

  const handleClose = () => { reset(); onClose(); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cliente || !titulo || !valor) return;
    setLoading(true);
    await new Promise(r => setTimeout(r, 300));
    onSubmit({ cliente, titulo, valor, vencimento, vendedor });
    setLoading(false);
    reset();
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} maxWidth="max-w-lg" title={
      <div className="flex items-center gap-4">
        <div className="w-11 h-11 rounded-2xl bg-blue-500/15 text-blue-400 flex items-center justify-center border border-blue-500/20 shrink-0">
          <FileText className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-base font-black text-white tracking-tight">Nova Proposta Comercial</h3>
          <p className="text-xs text-slate-400 mt-0.5">Preencha os dados da oferta ao cliente</p>
        </div>
      </div>
    }>

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Cliente */}
        <div>
          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2 flex items-center gap-1.5">
            <User className="w-3 h-3" /> Nome do Cliente
          </label>
          <input
            type="text"
            required
            list="nova-proposta-rapida-clientes"
            placeholder="Busque ou digite o nome do cliente"
            value={cliente}
            onChange={(e) => setCliente(e.target.value)}
            className={inputClass}
          />
          <datalist id="nova-proposta-rapida-clientes">
            {clienteBase.map((c: any) => (
              <option key={c.id} value={c.name} />
            ))}
          </datalist>
        </div>

        {/* Título */}
        <div>
          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2 flex items-center gap-1.5">
            <Briefcase className="w-3 h-3" /> Projeto / Título
          </label>
          <input
            type="text"
            required
            placeholder="Ex: Consultoria Vendas, Migração de Sistema"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          {/* Valor */}
          <div>
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2 flex items-center gap-1.5">
              <DollarSign className="w-3 h-3" /> Valor (R$)
            </label>
            <input
              type="text"
              required
              placeholder="Ex: 15000"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              className={inputClass}
            />
          </div>

          {/* Vencimento */}
          <div>
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2 flex items-center gap-1.5">
              <Calendar className="w-3 h-3" /> Validade
            </label>
            <input
              type="date"
              value={vencimento}
              onChange={(e) => setVencimento(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        {/* Vendedor */}
        <div>
          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2">
            Vendedor Responsável
          </label>
          <select
            value={vendedor}
            onChange={(e) => setVendedor(e.target.value)}
            className={inputClass}
          >
            {vendedores.map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
        </div>

        {/* Footer */}
        <div className="flex gap-3 pt-2">
          <Button
            type="button"
            onClick={handleClose}
            className="flex-1 h-12 bg-white/5 hover:bg-white/10 text-white rounded-xl border border-white/10 text-[10px] font-black uppercase tracking-widest"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={loading}
            className="flex-1 h-12 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-[10px] font-black uppercase tracking-widest shadow-lg shadow-blue-600/20 disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Criar Proposta"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
