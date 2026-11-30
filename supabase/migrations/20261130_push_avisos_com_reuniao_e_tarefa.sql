-- Amplia a rotina de 1 minuto: chama o servidor também quando há reunião ou tarefa nos próximos 30 minutos
-- (ou reunião recém-registrada). O servidor garante um aviso só por compromisso.
-- Para desfazer: reaplicar 20261130_push_avisos_a_cada_minuto.sql, ou select cron.unschedule('spy-push-avisos');
select cron.schedule('spy-push-avisos', '* * * * *', $job$
  select net.http_get(
    url := 'https://www.spycrm.com.br/api/push/cron',
    headers := jsonb_build_object('Authorization', 'Bearer ' || s.segredo),
    timeout_milliseconds := 30000
  )
  from public.cron_segredos s
  where s.nome = 'email_continuar' and (
    exists (
      select 1 from public.notifications n
      where n.created_at > now() - interval '30 minutes' and n.user_id is not null and n.is_read = false
        and n.title in ('SLA de primeiro contato estourado', 'Cliente esperando resposta', 'Cliente levantou a mão',
                        'Aurora chamou o cliente', 'Cliente pediu para não ser chamado', 'Novo contrato para fazer')
        and exists (select 1 from public.push_subscriptions p where p.user_id = n.user_id and p.tenant_id = n.tenant_id)
        and not exists (select 1 from public.notification_email_log l where l.tenant_id = n.tenant_id and l.dedupe_key = 'push:' || n.id)
    )
    or exists (
      select 1 from public.reunioes r
      where r.status not ilike '%cancel%' and r.status not ilike '%conclu%' and coalesce(r.pauta, '') !~* '^\s*reserva'
        and (r."scheduledAt" between now() and now() + interval '30 minutes'
             or (r."createdAt" > now() - interval '30 minutes' and r."scheduledAt" > now() + interval '30 minutes'))
    )
    or exists (
      select 1 from public.tasks t
      where t.deleted_at is null and t.completed_at is null and t.status is distinct from 'Done' and t.assigned_to is not null
        and t.due_date between now() and now() + interval '30 minutes'
    )
  );
$job$);
