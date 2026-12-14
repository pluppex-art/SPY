import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "../../../../components/ui/button";
import { Input } from "../../../../components/ui/input";
import { aplicarValores, lerValores, reais, VALORES_PADRAO, type ValoresContrato } from "../../../../lib/valoresContrato";

export type ModeloContrato = { id: string; nome: string; clausulas: { id: string; titulo: string; texto: string; editavel: boolean }[] };
type Contratante = { razaoSocial: string; cnpj: string; responsavel: string; cpf: string; endereco: string; cidadeUf: string; email: string; telefone: string };
export type Contrato = {
  contratante: Contratante;
  contratada: { nome: string; email: string };
  testemunhas: { nome: string; email: string; cpf: string }[];
  data: string;
  /** Texto como está no campo (pode estar vazio enquanto a pessoa digita). */
  valores: Record<keyof ValoresContrato, string>;
  /** Só as cláusulas alteradas: id → texto. */
  clausulas: Record<string, string>;
};

/** Preenche o contratante com o que já existe no cadastro do cliente. */
export function contratanteDe(cliente: any, assinante?: { nome: string; email: string }): Contratante {
  const juridica = String(cliente?.documento ?? "").replace(/\D/g, "").length !== 11;
  return {
    razaoSocial: cliente?.name ?? assinante?.nome ?? "",
    cnpj: juridica ? cliente?.documento ?? "" : "",
    responsavel: "",
    cpf: juridica ? "" : cliente?.documento ?? "",
    endereco: [cliente?.logradouro, cliente?.numero, cliente?.complemento, cliente?.bairro, cliente?.cep && `CEP ${cliente.cep}`].filter(Boolean).join(", "),
    cidadeUf: [cliente?.city, cliente?.state].filter(Boolean).join(" - "),
    email: cliente?.email ?? assinante?.email ?? "",
    telefone: cliente?.phone ?? cliente?.telefone ?? "",
  };
}

export const contratoVazio = (contratada: { nome: string; email: string }, contratante: Contratante, mensalidade?: number): Contrato => ({
  contratante,
  contratada,
  testemunhas: [],
  data: new Date().toLocaleDateString("en-CA"),
  valores: Object.fromEntries(Object.entries({ ...VALORES_PADRAO, mensalidade: mensalidade || VALORES_PADRAO.mensalidade }).map(([k, v]) => [k, String(v)])) as Contrato["valores"],
  clausulas: {},
});

const rotulo = "block text-xs font-bold text-[var(--color-text-muted)] space-y-1.5";
const titulo = "block text-xs font-black uppercase tracking-wide text-[var(--color-text-primary)]";

export function FormContratoSpy({ modelo, valor, clientes, onChange }: { modelo: ModeloContrato; valor: Contrato; clientes: any[]; onChange: (c: Contrato) => void }) {
  const c = valor.contratante;
  const mudar = (campo: keyof Contratante, v: string) => {
    // Escolheu um cliente já cadastrado: completa o resto dos dados.
    const achado = campo === "razaoSocial" ? clientes.find((x) => x.name === v) : null;
    onChange({ ...valor, contratante: achado ? contratanteDe(achado) : { ...c, [campo]: v } });
  };
  const campo = (nome: keyof Contratante, texto: string, extra?: string) => (
    <label className={`${rotulo} ${extra ?? ""}`}>
      <span>{texto}</span>
      <Input value={c[nome]} onChange={(e) => mudar(nome, e.target.value)} list={nome === "razaoSocial" ? "clientes-contrato" : undefined} />
    </label>
  );
  const testemunha = (i: number, k: "nome" | "email" | "cpf", v: string) => onChange({ ...valor, testemunhas: valor.testemunhas.map((t, j) => (j === i ? { ...t, [k]: v } : t)) });
  const liberadas = modelo.clausulas.filter((x) => x.editavel);

  const v = lerValores(valor.valores);
  const numero = (nome: keyof ValoresContrato, texto: string, step = "1") => (
    <label className={rotulo}>
      <span>{texto}</span>
      <Input type="number" min="0" step={step} inputMode="decimal" value={valor.valores[nome]} onChange={(e) => onChange({ ...valor, valores: { ...valor.valores, [nome]: e.target.value } })} />
    </label>
  );

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <span className={titulo}>Dados do contratante</span>
        <datalist id="clientes-contrato">{clientes.slice(0, 500).map((x) => <option key={x.id} value={x.name} />)}</datalist>
        <div className="grid sm:grid-cols-2 gap-2">
          {campo("razaoSocial", "Razão social", "sm:col-span-2")}
          {campo("cnpj", "CNPJ")}
          {campo("responsavel", "Nome do responsável")}
          {campo("cpf", "CPF")}
          {campo("telefone", "WhatsApp de quem assina")}
          {campo("email", "E-mail de quem assina")}
          {campo("endereco", "Endereço", "sm:col-span-2")}
          {campo("cidadeUf", "Cidade/UF")}
          <label className={rotulo}>
            <span>Data do contrato</span>
            <Input type="date" value={valor.data} onChange={(e) => onChange({ ...valor, data: e.target.value })} />
          </label>
        </div>
      </div>

      <div className="space-y-2">
        <span className={titulo}>Valores</span>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {numero("mensalidade", "Mensalidade (R$)", "0.01")}
          {numero("meses", "Meses de contrato")}
          {numero("usuarios", "Usuários")}
          {numero("implementacao", "Implementação isenta (R$)", "0.01")}
          {numero("vencimento", "Dia do vencimento")}
        </div>
        <p className="text-xs text-[var(--color-text-muted)]">Total do contrato: {reais(Math.round(v.mensalidade * 100) * v.meses / 100)}</p>
      </div>

      <div className="space-y-2">
        <span className={titulo}>Quem assina pela contratada (NFC)</span>
        <div className="flex flex-col sm:flex-row gap-2">
          <Input aria-label="Nome" placeholder="Nome" value={valor.contratada.nome} onChange={(e) => onChange({ ...valor, contratada: { ...valor.contratada, nome: e.target.value } })} />
          <Input aria-label="E-mail" type="email" placeholder="E-mail" value={valor.contratada.email} onChange={(e) => onChange({ ...valor, contratada: { ...valor.contratada, email: e.target.value } })} />
        </div>
      </div>

      <div className="space-y-2">
        <span className={titulo}>Testemunhas (opcional)</span>
        {valor.testemunhas.map((t, i) => (
          <div key={i} className="flex flex-col sm:flex-row gap-2">
            <Input aria-label="Nome da testemunha" placeholder="Nome" value={t.nome} onChange={(e) => testemunha(i, "nome", e.target.value)} />
            <Input aria-label="E-mail da testemunha" type="email" placeholder="E-mail" value={t.email} onChange={(e) => testemunha(i, "email", e.target.value)} />
            <Input aria-label="CPF da testemunha" placeholder="CPF" value={t.cpf} onChange={(e) => testemunha(i, "cpf", e.target.value)} />
            <Button variant="outline" aria-label="Remover testemunha" onClick={() => onChange({ ...valor, testemunhas: valor.testemunhas.filter((_, j) => j !== i) })}><Trash2 className="w-4 h-4" /></Button>
          </div>
        ))}
        {valor.testemunhas.length < 2 && (
          <Button variant="outline" className="gap-2" onClick={() => onChange({ ...valor, testemunhas: [...valor.testemunhas, { nome: "", email: "", cpf: "" }] })}>
            <Plus className="w-4 h-4" /> Testemunha
          </Button>
        )}
      </div>

      <div className="space-y-2">
        <span className={titulo}>Cláusulas que você pode ajustar</span>
        <p className="text-xs text-[var(--color-text-faint)]">Cada linha vira um item numerado (1.1, 1.2…); comece a linha com "- " para um subitem (4.1.1). O que não for alterado sai igual ao texto do jurídico.</p>
        {liberadas.map((cl) => {
          const mudada = valor.clausulas[cl.id] !== undefined;
          return (
            <details key={cl.id} className="rounded-[var(--radius-control)] border border-[var(--color-border-default)] px-3 py-2">
              <summary className="cursor-pointer text-xs font-bold text-[var(--color-text-primary)]">
                {cl.titulo}
                {mudada && <span className="ml-2 text-warning">alterada</span>}
              </summary>
              <textarea
                aria-label={cl.titulo}
                rows={9}
                maxLength={8000}
                value={valor.clausulas[cl.id] ?? aplicarValores(cl.id, cl.texto, valor.valores)}
                onChange={(e) => onChange({ ...valor, clausulas: { ...valor.clausulas, [cl.id]: e.target.value } })}
                className="mt-2 w-full rounded-[var(--radius-control)] border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
              />
              {mudada && <p className="text-xs text-warning">Cláusula reescrita: os campos de valores não mudam mais este texto.</p>}
              {mudada && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-primary-blue)]"
                  onClick={() => { const { [cl.id]: _, ...resto } = valor.clausulas; onChange({ ...valor, clausulas: resto }); }}
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Voltar ao texto original
                </button>
              )}
            </details>
          );
        })}
      </div>
    </div>
  );
}
