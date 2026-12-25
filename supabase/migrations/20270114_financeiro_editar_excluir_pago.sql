-- Financeiro: administrador de empresa com a liberação ligada pode editar e excluir pagamento confirmado.
-- A liberação é por empresa (app_settings.financeiro_editar_excluir_pago = {"ativa": true}); sem ela, nada muda.
-- Período bloqueado continua valendo (trigger guard_finance_period_lock não é tocado). A tela grava o histórico (auditoria).

create or replace function public.finance_pago_liberado(p_tenant uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select (value->>'ativa')::boolean from public.app_settings
                    where tenant_id = p_tenant and key = 'financeiro_editar_excluir_pago' limit 1), false)
     and coalesce(public.is_tenant_admin_or_master(), false);
$$;

create or replace function public.finance_entries_nao_apagar_pago()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if current_user = 'postgres' and current_setting('spy.excluindo_empresa', true) = old.tenant_id::text then
    return old;
  end if;
  if old.origem_registro is not null and old.status = 'Pago' and not public.finance_pago_liberado(old.tenant_id) then
    raise exception 'Pagamento confirmado não se apaga: faça o estorno.' using errcode = '42501';
  end if;
  return old;
end $$;

-- Edição de pagamento confirmado: mesma liberação (só o trecho do bloqueio muda).
do $$
declare v text;
begin
  select pg_get_functiondef(oid) into v from pg_proc where proname = 'finance_entries_regra_v2' and pronamespace = 'public'::regnamespace;
  if v like '%if tg_op = ''UPDATE'' and old.status = ''Pago'' then%' then
    v := replace(v, 'if tg_op = ''UPDATE'' and old.status = ''Pago'' then',
                    'if tg_op = ''UPDATE'' and old.status = ''Pago'' and not public.finance_pago_liberado(old.tenant_id) then');
    execute v;
  else
    raise exception 'finance_entries_regra_v2 mudou: revisar antes de aplicar.';
  end if;
end $$;

-- Liga só para SPY | IA.
insert into public.app_settings (tenant_id, key, value)
select '27ef95ee-84dd-499e-9f25-cd9baecb5fe4', 'financeiro_editar_excluir_pago', '{"ativa": true}'::jsonb
where not exists (select 1 from public.app_settings where tenant_id='27ef95ee-84dd-499e-9f25-cd9baecb5fe4' and key='financeiro_editar_excluir_pago');
