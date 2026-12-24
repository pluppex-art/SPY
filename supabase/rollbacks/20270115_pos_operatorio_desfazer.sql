-- Desfaz 20270115_pos_operatorio.sql. As fichas respondidas continuam (só perdem a ligação com o acompanhamento).
drop index if exists public.paciente_formularios_dia_uniq;
alter table public.paciente_formularios drop column if exists sem_resposta_avisado_em;
alter table public.paciente_formularios drop column if exists dia;
alter table public.paciente_formularios drop column if exists acompanhamento_id;
drop table if exists public.pos_operatorio;
