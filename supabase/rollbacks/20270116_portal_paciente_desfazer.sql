-- Desfaz 20270116_portal_paciente.sql (só derruba os acessos; nenhum dado do paciente é apagado).
drop table if exists public.paciente_acessos;
