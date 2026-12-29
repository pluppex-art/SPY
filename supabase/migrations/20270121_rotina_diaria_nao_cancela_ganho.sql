-- Rotina diária: tarefa de cliente GANHO não é cancelada.
--
-- Erro da versão anterior: cancelava as tarefas abertas de leads "Fechado", "Perdido" e "Desqualificado".
-- No SPY "Fechado" é o Ganho, e o cliente ganho segue com trabalho a fazer (implantação, treinamento,
-- recompra). Em 25 a 29/12 foram canceladas 140 tarefas de clientes ganhos por causa disso.
-- Agora só lead Perdido ou Desqualificado tem as tarefas abertas canceladas.
-- (O aviso de "Lead parado" continua ignorando leads Fechado/Perdido/Desqualificado.)
-- Desfazer: supabase/rollbacks/20270121_rotina_diaria_nao_cancela_ganho_desfazer.sql

create or replace function public.rotina_diaria()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  cfg record; v_ids uuid[]; v_ids_txt text[]; v_n int; v_total numeric; v_dest uuid[]; v_uid uuid; ld record; v_link text; v_cnt int;
  v_resumo jsonb := '{}'::jsonb; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  for cfg in select s.tenant_id from app_settings s where s.key = 'rotina_diaria' and coalesce((s.value->>'ativa')::boolean, false) loop
    with alvo as (
      select k.id from tasks k join leads l on l.id = k.lead_id
      where k.tenant_id = cfg.tenant_id and k.deleted_at is null and k.status not in ('Concluída', 'Cancelado')
        and l.status in ('Perdido', 'Desqualificado')
    ), upd as (
      update tasks t set status = 'Cancelado', updated_at = now() from alvo where t.id = alvo.id returning t.id
    ) select coalesce(array_agg(id), '{}') into v_ids from upd;
    v_n := coalesce(array_length(v_ids, 1), 0);
    if v_n > 0 then insert into rotina_diaria_log (tenant_id, acao, qtd, ids) values (cfg.tenant_id, 'tarefas_de_lead_encerrado', v_n, to_jsonb(v_ids)); end if;
    v_resumo := v_resumo || jsonb_build_object(cfg.tenant_id::text || ':tarefas', v_n);

    with upd as (
      update proposals p set status = 'Expirada', updated_at = now()
      where p.tenant_id = cfg.tenant_id and p.status in ('Enviada', 'Visualizada') and p.validade < v_hoje returning p.id
    ) select coalesce(array_agg(id), '{}') into v_ids_txt from upd;
    v_n := coalesce(array_length(v_ids_txt, 1), 0);
    if v_n > 0 then insert into rotina_diaria_log (tenant_id, acao, qtd, ids) values (cfg.tenant_id, 'propostas_expiradas', v_n, to_jsonb(v_ids_txt)); end if;
    v_resumo := v_resumo || jsonb_build_object(cfg.tenant_id::text || ':propostas', v_n);

    select count(*), coalesce(sum(value), 0) into v_n, v_total from finance_entries
      where tenant_id = cfg.tenant_id and type = 'Receber' and status = 'A Vencer' and date_normalized < v_hoje;
    if v_n > 0 then
      for v_uid in select u.id from users u where u.tenant_id = cfg.tenant_id and coalesce(u.active, true) and u.deleted_at is null and coalesce(u.is_tenant_admin, false) loop
        continue when exists (select 1 from notifications n where n.user_id = v_uid and n.title = 'Cobranças em atraso' and (n.created_at at time zone 'America/Sao_Paulo')::date = v_hoje);
        insert into notifications (tenant_id, user_id, title, description, type, link_url)
        values (cfg.tenant_id, v_uid, 'Cobranças em atraso', v_n || ' cobrança(s) a receber em atraso, somando R$ ' || to_char(v_total, 'FM999G999G990D00'), 'warning', '/app/financeiro');
      end loop;
    end if;
    v_resumo := v_resumo || jsonb_build_object(cfg.tenant_id::text || ':atrasadas', v_n);

    v_cnt := 0;
    for ld in
      select l.id::text as lead_id, l.name, l.seller from leads l
      where l.tenant_id = cfg.tenant_id and l.deleted_at is null and coalesce(l.status, '') not in ('Fechado', 'Perdido', 'Desqualificado')
        and coalesce(l.last_contact_at, l.created_at) < now() - interval '7 days'
      order by coalesce(l.last_contact_at, l.created_at) desc
    loop
      exit when v_cnt >= 50;
      v_link := '/app/crm/pipeline?leadId=' || ld.lead_id;
      continue when exists (select 1 from notifications n where n.link_url = v_link and n.title = 'Lead parado' and n.created_at > now() - interval '7 days');
      v_dest := null;
      if ld.seller is not null and trim(ld.seller) <> '' then
        select array_agg(u.id) into v_dest from users u where u.tenant_id = cfg.tenant_id and coalesce(u.active, true) and u.deleted_at is null
          and (lower(trim(u.name)) = lower(trim(ld.seller)) or lower(trim(ld.seller)) like '%' || lower(trim(u.name)) || '%');
      end if;
      if v_dest is null then
        select array_agg(u.id) into v_dest from users u where u.tenant_id = cfg.tenant_id and coalesce(u.active, true) and u.deleted_at is null and coalesce(u.is_tenant_admin, false);
      end if;
      foreach v_uid in array coalesce(v_dest, '{}'::uuid[]) loop
        insert into notifications (tenant_id, user_id, title, description, type, link_url)
        values (cfg.tenant_id, v_uid, 'Lead parado', 'O lead "' || coalesce(ld.name, 'sem nome') || '" está há 7 dias ou mais sem contato.', 'warning', v_link);
      end loop;
      v_cnt := v_cnt + 1;
    end loop;
    v_resumo := v_resumo || jsonb_build_object(cfg.tenant_id::text || ':parados', v_cnt);
  end loop;
  return v_resumo;
end $function$;
