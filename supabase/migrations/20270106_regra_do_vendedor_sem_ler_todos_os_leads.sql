-- NÃO APLICADA. Preparada em 21/12 para revisão; só aplicar com autorização do dono.
--
-- Problema (medido em 21/12): para o vendedor "restrito aos próprios dados", as regras de tarefas, atividades e
-- reuniões fazem `lead_id IN (SELECT l.id FROM leads l)`. Essa sub-consulta passa pela regra da própria tabela
-- leads, que mistura "é master OU empresa acessível" num OR e não consegue usar índice: o banco lê a tabela
-- de leads INTEIRA (de todas as empresas) a cada consulta. Hoje são 28 mil linhas (~70 ms por consulta);
-- o custo cresce em linha reta com o total de leads da plataforma.
--
-- Correção: uma função que devolve só os leads visíveis ao usuário, partindo do índice de tenant_id, com a
-- MESMA condição da regra de leads. As regras passam a usar a função. Quem não é restrito continua passando
-- pelo primeiro termo (NOT restrito), sem custo. O significado das regras não muda.
--
-- Desfazer: supabase/rollbacks/20270106_regra_do_vendedor_sem_ler_todos_os_leads_desfazer.sql

create or replace function public.leads_visiveis_ao_usuario()
returns setof uuid
language sql
stable
security definer
set search_path to 'public'
as $$
  -- Mesma condição da regra de leads: (master OU empresa acessível) E (não restrito OU é dele pelo id/nome).
  -- Duas ramas para o banco poder usar o índice de tenant_id na dos usuários comuns.
  select l.id
  from public.leads l
  where l.tenant_id = any (public.empresas_acessiveis())
    and (
      not public.usuario_restrito_aos_proprios_dados()
      or l.seller_id = auth.uid()
      or l.seller = any (public.vendedor_nomes_do_usuario())
    )
  union all
  select l.id
  from public.leads l
  where public.usuario_e_master()
    and not (l.tenant_id = any (public.empresas_acessiveis()))
    and (
      not public.usuario_restrito_aos_proprios_dados()
      or l.seller_id = auth.uid()
      or l.seller = any (public.vendedor_nomes_do_usuario())
    )
$$;

revoke all on function public.leads_visiveis_ao_usuario() from public, anon;
grant execute on function public.leads_visiveis_ao_usuario() to authenticated;

-- ── tarefas (lead_id uuid) ─────────────────────────────────────────────────────────────────────────────────────
alter policy vendedor_escopo_select on public.tasks using (
  (NOT (SELECT usuario_restrito_aos_proprios_dados()))
  OR (lead_id IN (SELECT public.leads_visiveis_ao_usuario()))
  OR (creator_id = (SELECT auth.uid()))
  OR (assigned_to = (SELECT auth.uid()))
  OR ((assigned_to)::text IN (SELECT c.id FROM colaboradores c WHERE (c.user_id = (SELECT auth.uid()))))
);
alter policy vendedor_escopo_update on public.tasks using (
  (NOT (SELECT usuario_restrito_aos_proprios_dados()))
  OR (lead_id IN (SELECT public.leads_visiveis_ao_usuario()))
  OR (creator_id = (SELECT auth.uid()))
  OR (assigned_to = (SELECT auth.uid()))
  OR ((assigned_to)::text IN (SELECT c.id FROM colaboradores c WHERE (c.user_id = (SELECT auth.uid()))))
);
alter policy vendedor_escopo_delete on public.tasks using (
  (NOT (SELECT usuario_restrito_aos_proprios_dados()))
  OR (lead_id IN (SELECT public.leads_visiveis_ao_usuario()))
  OR (creator_id = (SELECT auth.uid()))
  OR (assigned_to = (SELECT auth.uid()))
  OR ((assigned_to)::text IN (SELECT c.id FROM colaboradores c WHERE (c.user_id = (SELECT auth.uid()))))
);

-- ── atividades de leads (lead_id text) ─────────────────────────────────────────────────────────────────────────
alter policy vendedor_escopo_select on public.lead_activities using (
  (NOT (SELECT usuario_restrito_aos_proprios_dados()))
  OR (lead_id IN (SELECT (public.leads_visiveis_ao_usuario())::text))
);
alter policy vendedor_escopo_update on public.lead_activities using (
  (NOT (SELECT usuario_restrito_aos_proprios_dados()))
  OR (lead_id IN (SELECT (public.leads_visiveis_ao_usuario())::text))
);
alter policy vendedor_escopo_delete on public.lead_activities using (
  (NOT (SELECT usuario_restrito_aos_proprios_dados()))
  OR (lead_id IN (SELECT (public.leads_visiveis_ao_usuario())::text))
);

-- ── reuniões ("leadId" text) ───────────────────────────────────────────────────────────────────────────────────
alter policy vendedor_escopo_select on public.reunioes using (
  (NOT (SELECT usuario_restrito_aos_proprios_dados()))
  OR ("leadId" IN (SELECT (public.leads_visiveis_ao_usuario())::text))
  OR vendedor_confere_nome("closerName", (SELECT usuario_nome_atual()))
);
alter policy vendedor_escopo_update on public.reunioes using (
  (NOT (SELECT usuario_restrito_aos_proprios_dados()))
  OR ("leadId" IN (SELECT (public.leads_visiveis_ao_usuario())::text))
  OR vendedor_confere_nome("closerName", (SELECT usuario_nome_atual()))
);
alter policy vendedor_escopo_delete on public.reunioes using (
  (NOT (SELECT usuario_restrito_aos_proprios_dados()))
  OR ("leadId" IN (SELECT (public.leads_visiveis_ao_usuario())::text))
  OR vendedor_confere_nome("closerName", (SELECT usuario_nome_atual()))
);
