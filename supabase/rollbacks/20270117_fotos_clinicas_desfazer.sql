-- Desfaz 20270117_fotos_clinicas.sql. ATENÇÃO: só rode se não houver foto de paciente guardada (baixe antes).
drop table if exists public.paciente_fotos;
-- O depósito só pode ser apagado vazio (esvazie pelo painel do Supabase antes).
delete from storage.buckets where id = 'fotos-clinicas';
