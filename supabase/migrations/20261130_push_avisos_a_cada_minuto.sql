-- Manda para o celular, em até 1 minuto, os avisos que nascem no banco (SLA, cliente esperando, repescagem).
-- Só chama o servidor quando existe aviso recente ainda não enviado. Usa o mesmo segredo da rotina de e-mail.
-- Para desfazer: select cron.unschedule('spy-push-avisos');
select cron.schedule('spy-push-avisos', '* * * * *', $job$
  select net.http_get(
    url := 'https://www.spycrm.com.br/api/push/cron',
    headers := jsonb_build_object('Authorization', 'Bearer ' || s.segredo),
    timeout_milliseconds := 30000
  )
  from public.cron_segredos s
  where s.nome = 'email_continuar' and exists (
    select 1 from public.notifications n
    where n.created_at > now() - interval '30 minutes' and n.user_id is not null and n.is_read = false
      and n.title in ('SLA de primeiro contato estourado', 'Cliente esperando resposta', 'Cliente levantou a mão',
                      'Aurora chamou o cliente', 'Cliente pediu para não ser chamado', 'Novo contrato para fazer')
      -- só interessa quem tem aparelho inscrito
      and exists (select 1 from public.push_subscriptions p where p.user_id = n.user_id and p.tenant_id = n.tenant_id)
      and not exists (select 1 from public.notification_email_log l where l.tenant_id = n.tenant_id and l.dedupe_key = 'push:' || n.id)
  );
$job$);
