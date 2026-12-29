-- Desfazer 20270121_rotina_diaria_nao_cancela_ganho.sql: volta à regra anterior, que cancelava também as tarefas
-- de lead Fechado (ganho). NÃO recomendado: foi o erro corrigido. Para voltar, reaplique o "create or replace
-- function public.rotina_diaria()" de supabase/migrations/20270114_rotina_diaria.sql.
-- As 140 tarefas reabertas estão salvas em backups.tasks_ganho_rotina_20261229 (estado de antes, "Cancelado").
select 1;
