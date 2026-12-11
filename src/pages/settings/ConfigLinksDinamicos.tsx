import { PageContainer } from "../../components/PageContainer";
import { useState } from "react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { FormField } from "../../components/ui/form-field";
import { Badge } from "../../components/ui/badge";
import { EmptyState } from "../../components/ui/empty-state";
import { Link2, X } from "lucide-react";
import { toast } from "sonner";
import { confirmDialog } from "../../components/ui/confirm-dialog";
import { useTenantDynamicLinks, type DynamicLinkType } from "../../hooks/useTenantDynamicLinks";

const LINK_TYPE_LABELS: Record<DynamicLinkType, string> = {
  payment: "Pagamento",
  scheduling: "Agendamento",
  checkout: "Checkout",
  contract: "Contrato",
};

export function ConfigLinksDinamicos() {
  const { links, loading, saving, create, update, remove } = useTenantDynamicLinks();
  const [form, setForm] = useState<{ link_type: DynamicLinkType; label: string; url: string }>({
    link_type: "payment",
    label: "",
    url: "",
  });

  const isUrlValid = form.url === "" || form.url.startsWith("https://");

  const handleCreate = async () => {
    if (!form.label || !form.url) {
      toast.error("Preencha um nome e a URL.");
      return;
    }
    if (!form.url.startsWith("https://")) {
      toast.error("Por segurança, a URL deve usar HTTPS.");
      return;
    }
    const { error } = await create(form);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success("Link cadastrado. A Aurora e a IA já podem consultá-lo ao vivo.");
    setForm({ link_type: "payment", label: "", url: "" });
  };

  const handleToggleActive = async (id: string, active: boolean) => {
    const { error } = await update(id, { active: !active });
    if (error) toast.error(error);
  };

  const handleDelete = async (id: string, label: string) => {
    if (!(await confirmDialog({ title: "Excluir link", description: `Excluir o link "${label}"? Essa ação não pode ser desfeita.` }))) return;
    const { error } = await remove(id);
    if (error) toast.error(error);
    else toast.success("Link removido.");
  };

  return (
    <PageContainer
      title="Links dos assistentes"
      description="Cadastre os links que a sua empresa já usa (pagamento, agenda, contrato). A IA envia o link certo ao cliente. O SPY não cria o link nem processa o pagamento."
    >
    <div className="max-w-4xl space-y-4 pb-12">
      <Card className="p-6 space-y-4 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] shadow-sm">
        <h3 className="text-sm font-bold text-[var(--color-text-primary)]">Novo link</h3>
        <div className="grid md:grid-cols-3 gap-4">
          <FormField label="Tipo">
            <select
              value={form.link_type}
              onChange={(e) => setForm((f) => ({ ...f, link_type: e.target.value as DynamicLinkType }))}
              className="w-full bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] rounded-[var(--radius-control)] px-3 py-2 text-xs font-bold text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-blue)] h-10"
            >
              {Object.entries(LINK_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Nome">
            <Input value={form.label} onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))} placeholder="Ex.: Link de pagamento padrão" />
          </FormField>
          <FormField label="Endereço (https://)" required error={!isUrlValid ? "A URL deve usar HTTPS." : undefined}>
            <Input
              type="url"
              value={form.url}
              onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
              placeholder="https://..."
              className="font-mono text-xs"
            />
          </FormField>
        </div>
        <Button onClick={handleCreate} disabled={saving || !isUrlValid} className="font-bold text-xs h-10">
          Cadastrar link
        </Button>
      </Card>

      <Card className="p-5 space-y-4 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] shadow-sm">
        <h3 className="text-sm font-bold text-[var(--color-text-primary)] flex items-center justify-between">
          <span>Links cadastrados</span>
          <Badge variant="secondary">{links.length}</Badge>
        </h3>
        <div className="space-y-2.5">
          {loading ? (
            <div className="text-center py-8 text-[var(--color-text-faint)] text-xs">Carregando...</div>
          ) : links.length === 0 ? (
            <EmptyState icon={Link2} title="Nenhum link cadastrado" description="Cadastre um link acima para a Aurora e a IA usarem." className="py-8" />
          ) : (
            links.map((link) => (
              <div key={link.id} className="bg-[var(--color-surface-sunken)] p-3.5 rounded-[var(--radius-control)] border border-[var(--color-border-subtle)] flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{LINK_TYPE_LABELS[link.linkType]}</Badge>
                    <span className="font-bold text-[var(--color-text-primary)] truncate">{link.label}</span>
                  </div>
                  <div className="text-[11px] font-mono text-[var(--color-text-muted)] truncate mt-1">{link.url}</div>
                </div>
                <div className="flex gap-2 items-center shrink-0">
                  <button onClick={() => handleToggleActive(link.id, link.active)} className="cursor-pointer">
                    <Badge variant={link.active ? "success" : "neutral"} dot dotPulse={link.active}>{link.active ? "Ativo" : "Pausado"}</Badge>
                  </button>
                  <button onClick={() => handleDelete(link.id, link.label)} className="text-[var(--color-text-faint)] hover:text-danger p-1 transition-colors" title="Remover link">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
    </PageContainer>
  );
}
