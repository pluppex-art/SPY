-- Proposta aceita (assinatura concluída ou aceite pelo link): o servidor cria o contrato, gera as cobranças e leva o negócio
-- para Ganho na hora, sem esperar alguém abrir o sistema (server/propostaAceita.ts). Só vale para empresas com
-- app_settings 'proposta_aceita_automatica' = {"ativa": true}; esta migração liga só o SPY | IA. As demais seguem como antes.
-- NÃO APLICADA. Desfazer: supabase/rollbacks/20270113_proposta_aceita_automatica_desfazer.sql
insert into public.app_settings (id, tenant_id, key, value)
values (gen_random_uuid()::text, '27ef95ee-84dd-499e-9f25-cd9baecb5fe4', 'proposta_aceita_automatica', '{"ativa": true}'::jsonb)
on conflict do nothing;
