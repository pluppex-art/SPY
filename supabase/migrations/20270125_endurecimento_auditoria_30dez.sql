-- Endurecimento do banco — auditoria de 30/12/2026 (SEG-02, BD-03, BD-05, BD-11, BD-13).
-- NÃO APLICADA: o banco é compartilhado com a produção. Aplicar só com autorização.
--
-- 1) Funções internas deixam de poder ser executadas SEM login (papel anon / PUBLIC).
--    Ficam de fora, de propósito: get_public_* e claim_next_form_sdr (páginas e formulário públicos) e os ajudantes usados
--    por políticas de acesso com papel anon/public (current_partner_id, empresas_acessiveis, tenant_ids_acessiveis,
--    usuario_e_master, has_tenant_access, is_super_admin, is_own_tenant_or_super_admin, current_tenant_id).
--    Funções de gatilho (trigger) não precisam de EXECUTE de quem dispara o gatilho: só ficam sem acesso direto.
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig, (p.prorettype = 'trigger'::regtype) as eh_trigger
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any (array[
        'registrar_venda_pdv', 'maxdata_estoque_valor', 'maxdata_panorama', 'maxdata_panorama_detalhe',
        'maxdata_vendas_para_funil', 'maxdata_vendas_resumo', 'maxdata_vendedores',
        'vendedor_nomes_do_usuario', 'finance_pago_liberado', 'pode_gerir_empresa',
        'vendas_atribuir_numero', 'leads_set_closed_at', 'trg_ads_conversion', 'guard_colaboradores_acesso',
        'guard_tenant_identidade', 'guard_users_email', 'leads_trava_saida_ganho', 'products_saldo_com_movimentacao'
      ])
  loop
    execute format('revoke execute on function %s from public, anon', r.sig);
    if not r.eh_trigger then
      execute format('grant execute on function %s to authenticated, service_role', r.sig);
    end if;
  end loop;
end $$;

-- 2) Índice duplicado em maxdata_vendas (idêntico a maxdata_vendas_tenant_data; o duplicado tem 0 usos e pesa 32 MB).
drop index if exists public.maxdata_vendas_data;

-- 3) Cópia de segurança antiga que ficou no schema público (sem política e com tenant_id anulável): vai para o schema privado.
do $$
begin
  if to_regclass('public.ai_usage_log_bkp_20261118') is not null then
    alter table public.ai_usage_log_bkp_20261118 set schema backups;
  end if;
end $$;

-- 4) Histórico do agendador (cron.job_run_details tem ~61 mil linhas e cresce 1 por minuto): guarda só 14 dias.
select cron.unschedule('limpar-cron-historico') where exists (select 1 from cron.job where jobname = 'limpar-cron-historico');
select cron.schedule('limpar-cron-historico', '40 3 * * 0', $$delete from cron.job_run_details where end_time < now() - interval '14 days'$$);

-- Como voltar: grant execute on function public.<nome>(...) to anon;  create index maxdata_vendas_data on public.maxdata_vendas (tenant_id, data_venda desc);
--              alter table backups.ai_usage_log_bkp_20261118 set schema public;  select cron.unschedule('limpar-cron-historico');
