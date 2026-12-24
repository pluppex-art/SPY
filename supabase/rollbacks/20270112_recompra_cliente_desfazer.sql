-- Desfaz 20270112: o índice de telefone volta a valer também para negócios ganhos e a recompra é desligada.
-- ATENÇÃO: só funciona se não houver negócio ganho e negócio aberto com o mesmo telefone (os que a recompra criou).
-- Antes de rodar, unir ou excluir os negócios de recompra (customFields.recompra = true) que tenham o mesmo telefone de um ganho.
delete from public.app_settings where key = 'recompra_cliente';

create unique index if not exists leads_tenant_phone_uniq_v1
  on public.leads (tenant_id, phone_digits)
  where deleted_at is null
    and phone_digits <> ''::text
    and (tenant_id <> '85917b01-b7c6-4ca6-95cb-6afe8393f72f'::uuid or source::text = 'Agente Secreto SPY'::text);

drop index if exists public.leads_tenant_phone_uniq;
alter index public.leads_tenant_phone_uniq_v1 rename to leads_tenant_phone_uniq;
