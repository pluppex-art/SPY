-- Auditoria de segurança (19/12): dois fechamentos sem apagar nenhum dado.
--
-- 1) subscription_plans: qualquer usuário logado lia TODOS os planos, inclusive os personalizados
--    (ent-<empresa>) com preço e usuários negociados com outro cliente. Agora cada um vê os planos do
--    site, o plano da própria empresa (ou de empresas que já pode acessar) e, se for master, todos.
--    O app não lê essa tabela direto do navegador; o servidor usa a chave de serviço (não passa por RLS).
-- 2) Tabelas de backup antigas ficavam expostas na API: tira o acesso de anon e authenticated
--    (os dados continuam lá). Para desfazer: GRANT SELECT ON <tabela> TO authenticated;
--
-- Desfazer o item 1:
--   DROP POLICY plans_read ON public.subscription_plans;
--   CREATE POLICY plans_read ON public.subscription_plans FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS plans_read ON public.subscription_plans;
CREATE POLICY plans_read ON public.subscription_plans FOR SELECT TO authenticated
USING (
  show_on_site IS TRUE
  OR (SELECT is_super_admin())
  OR code IN (SELECT t.plan FROM public.tenants t WHERE t.plan IS NOT NULL)
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    '_bkp_leads_vendedores_20261103', '_bkp_leads_vendedores2_20261103', '_bkp_leads_vendedores3_20261103',
    'backup_leads_dedup_20261024', 'backup_leads_interesse_20260924', 'leads_productids_backup_20261030',
    'ai_usage_log_bkp_20261118'
  ] LOOP
    IF to_regclass('public.' || quote_ident(t)) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t);
    END IF;
  END LOOP;
END $$;
