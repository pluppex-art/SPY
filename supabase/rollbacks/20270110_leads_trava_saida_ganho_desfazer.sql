-- Desfaz 20270110: remove o gatilho e a função da trava de Ganho e desliga a configuração do SPY | IA.
drop trigger if exists trg_00_leads_trava_saida_ganho on public.leads;
drop function if exists public.leads_trava_saida_ganho();
delete from public.app_settings where key = 'trava_ganho_justificada';
-- O histórico já gravado (customFields.historico_saidas_ganho) fica nos negócios.
