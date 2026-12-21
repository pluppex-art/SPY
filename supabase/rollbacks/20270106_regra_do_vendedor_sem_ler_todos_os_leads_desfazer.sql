-- Desfaz 20270106_regra_do_vendedor_sem_ler_todos_os_leads.sql: volta as regras exatamente como estavam em 21/12.
alter policy vendedor_escopo_select on public.tasks using (
  (NOT (SELECT usuario_restrito_aos_proprios_dados())) OR (lead_id IN (SELECT l.id FROM leads l))
  OR (creator_id = (SELECT auth.uid())) OR (assigned_to = (SELECT auth.uid()))
  OR ((assigned_to)::text IN (SELECT c.id FROM colaboradores c WHERE (c.user_id = (SELECT auth.uid())))));
alter policy vendedor_escopo_update on public.tasks using (
  (NOT (SELECT usuario_restrito_aos_proprios_dados())) OR (lead_id IN (SELECT l.id FROM leads l))
  OR (creator_id = (SELECT auth.uid())) OR (assigned_to = (SELECT auth.uid()))
  OR ((assigned_to)::text IN (SELECT c.id FROM colaboradores c WHERE (c.user_id = (SELECT auth.uid())))));
alter policy vendedor_escopo_delete on public.tasks using (
  (NOT (SELECT usuario_restrito_aos_proprios_dados())) OR (lead_id IN (SELECT l.id FROM leads l))
  OR (creator_id = (SELECT auth.uid())) OR (assigned_to = (SELECT auth.uid()))
  OR ((assigned_to)::text IN (SELECT c.id FROM colaboradores c WHERE (c.user_id = (SELECT auth.uid())))));

alter policy vendedor_escopo_select on public.lead_activities using ((NOT (SELECT usuario_restrito_aos_proprios_dados())) OR (lead_id IN (SELECT (l.id)::text AS id FROM leads l)));
alter policy vendedor_escopo_update on public.lead_activities using ((NOT (SELECT usuario_restrito_aos_proprios_dados())) OR (lead_id IN (SELECT (l.id)::text AS id FROM leads l)));
alter policy vendedor_escopo_delete on public.lead_activities using ((NOT (SELECT usuario_restrito_aos_proprios_dados())) OR (lead_id IN (SELECT (l.id)::text AS id FROM leads l)));

alter policy vendedor_escopo_select on public.reunioes using ((NOT (SELECT usuario_restrito_aos_proprios_dados())) OR ("leadId" IN (SELECT (l.id)::text AS id FROM leads l)) OR vendedor_confere_nome("closerName", (SELECT usuario_nome_atual())));
alter policy vendedor_escopo_update on public.reunioes using ((NOT (SELECT usuario_restrito_aos_proprios_dados())) OR ("leadId" IN (SELECT (l.id)::text AS id FROM leads l)) OR vendedor_confere_nome("closerName", (SELECT usuario_nome_atual())));
alter policy vendedor_escopo_delete on public.reunioes using ((NOT (SELECT usuario_restrito_aos_proprios_dados())) OR ("leadId" IN (SELECT (l.id)::text AS id FROM leads l)) OR vendedor_confere_nome("closerName", (SELECT usuario_nome_atual())));

drop function if exists public.leads_visiveis_ao_usuario();
