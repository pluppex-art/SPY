-- NÃO APLICADA (23/12/2026): aguarda autorização, porque o banco é o mesmo da homologação e da produção.
-- Recompra: cliente (negócio ganho) que pede outro produto ganha um negócio novo, aberto, no mesmo telefone.
-- Hoje o índice único de telefone barra isso para qualquer empresa. Passa a valer só entre negócios que NÃO estão ganhos:
-- continua existindo no máximo UM negócio aberto por telefone, mas o ganho antigo deixa de ocupar o telefone.
-- Quem decide abrir o negócio é o servidor (server/recompraCliente.ts), só em empresas com app_settings 'recompra_cliente'
-- = {"ativa": true}; esta migração liga só o SPY | IA. As demais empresas não mudam de comportamento: o código delas
-- nunca cria dois negócios com o mesmo telefone.
-- Desfazer: supabase/rollbacks/20270112_recompra_cliente_desfazer.sql

create unique index if not exists leads_tenant_phone_uniq_v2
  on public.leads (tenant_id, phone_digits)
  where deleted_at is null
    and phone_digits <> ''::text
    and status::text not in ('Fechado', 'Ganho', 'Ganhou')
    and (tenant_id <> '85917b01-b7c6-4ca6-95cb-6afe8393f72f'::uuid or source::text = 'Agente Secreto SPY'::text);

drop index if exists public.leads_tenant_phone_uniq;
alter index public.leads_tenant_phone_uniq_v2 rename to leads_tenant_phone_uniq;

insert into public.app_settings (id, tenant_id, key, value)
values (gen_random_uuid()::text, '27ef95ee-84dd-499e-9f25-cd9baecb5fe4', 'recompra_cliente', '{"ativa": true}'::jsonb)
on conflict do nothing;
