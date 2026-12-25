-- Rotina diária do SPY (sem IA). Só age em empresas com app_settings 'rotina_diaria' = {"ativa": true}.
--  1) tarefa aberta de lead já Ganho/Perdido/Desqualificado vira "Cancelado" (guarda os ids para desfazer);
--  2) proposta Enviada/Visualizada com validade vencida vira "Expirada" (guarda os ids);
--  3) cobrança a receber em atraso: 1 aviso por dia para os administradores (não cancela nem altera nada);
--  4) lead aberto sem contato há 7+ dias: aviso ao vendedor (ou aos administradores), no máximo 1 a cada 7 dias por lead e 50 por empresa por rodada.
-- Roda às 06:30 UTC (03:30 de Brasília). Ligada só para SPY | IA. Desfazer: supabase/rollbacks/20270114_rotina_diaria_desfazer.sql.

create table if not exists public.rotina_diaria_log (
  id bigserial primary key,
  tenant_id uuid not null,
  rodada date not null default current_date,
  acao text not null,
  qtd integer not null,
  ids jsonb,
  created_at timestamptz not null default now()
);
alter table public.rotina_diaria_log enable row level security;  -- sem política: só a função (security definer) e o service role leem/gravam

create or replace function public.rotina_diaria()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  cfg record; v_ids uuid[]; v_ids_txt text[]; v_n int; v_total numeric; v_dest uuid[]; v_uid uuid; ld record; v_link text; v_cnt int;
  v_resumo jsonb := '{}'::jsonb; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  for cfg in select s.tenant_id from app_settings s where s.key = 'rotina_diaria' and coalesce((s.value->>'ativa')::boolean, false) loop

    -- 1) tarefas de lead já encerrado
    with alvo as (
      select k.id from tasks k join leads l on l.id = k.lead_id
      where k.tenant_id = cfg.tenant_id and k.deleted_at is null and k.status not in ('Concluída', 'Cancelado')
        and l.status in ('Fechado', 'Perdido', 'Desqualificado')
    ), upd as (
      update tasks t set status = 'Cancelado', updated_at = now() from alvo where t.id = alvo.id returning t.id
    ) select coalesce(array_agg(id), '{}') into v_ids from upd;
    v_n := coalesce(array_length(v_ids, 1), 0);
    if v_n > 0 then insert into rotina_diaria_log (tenant_id, acao, qtd, ids) values (cfg.tenant_id, 'tarefas_de_lead_encerrado', v_n, to_jsonb(v_ids)); end if;
    v_resumo := v_resumo || jsonb_build_object(cfg.tenant_id::text || ':tarefas', v_n);

    -- 2) propostas vencidas
    with upd as (
      update proposals p set status = 'Expirada', updated_at = now()
      where p.tenant_id = cfg.tenant_id and p.status in ('Enviada', 'Visualizada') and p.validade < v_hoje returning p.id
    ) select coalesce(array_agg(id), '{}') into v_ids_txt from upd;
    v_n := coalesce(array_length(v_ids_txt, 1), 0);
    if v_n > 0 then insert into rotina_diaria_log (tenant_id, acao, qtd, ids) values (cfg.tenant_id, 'propostas_expiradas', v_n, to_jsonb(v_ids_txt)); end if;
    v_resumo := v_resumo || jsonb_build_object(cfg.tenant_id::text || ':propostas', v_n);

    -- 3) cobranças em atraso: um aviso por dia aos administradores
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

    -- 4) leads parados há 7+ dias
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
end $$;

revoke all on function public.rotina_diaria() from public, anon, authenticated;

-- Agenda: todo dia 06:30 UTC.
select cron.schedule('rotina-diaria', '30 6 * * *', $cron$ select public.rotina_diaria(); $cron$);

-- Liga só para SPY | IA.
insert into public.app_settings (tenant_id, key, value)
select '27ef95ee-84dd-499e-9f25-cd9baecb5fe4', 'rotina_diaria', '{"ativa": true}'::jsonb
where not exists (select 1 from public.app_settings where tenant_id = '27ef95ee-84dd-499e-9f25-cd9baecb5fe4' and key = 'rotina_diaria');
