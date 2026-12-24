-- Desfaz 20270113_confirmacao_consulta.sql (só apaga o que ela criou).
drop table if exists public.consulta_lembretes;
alter table public.appointments drop constraint if exists appointments_confirmacao_status_check;
alter table public.appointments drop column if exists confirmacao_em;
alter table public.appointments drop column if exists confirmacao_status;
