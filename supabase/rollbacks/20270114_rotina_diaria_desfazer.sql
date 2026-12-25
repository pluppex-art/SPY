select cron.unschedule('rotina-diaria');
delete from public.app_settings where key = 'rotina_diaria';
-- Devolver o que a rotina mexeu (ajuste o status original se não for "Em Aberto"):
--   update tasks set status = 'Em Aberto' where id::text in (select jsonb_array_elements_text(ids) from rotina_diaria_log where acao = 'tarefas_de_lead_encerrado');
--   update proposals set status = 'Enviada' where id in (select jsonb_array_elements_text(ids) from rotina_diaria_log where acao = 'propostas_expiradas');
drop function if exists public.rotina_diaria();
-- A tabela rotina_diaria_log pode ficar como histórico.
