-- Desfaz 20270118_portal_face_id.sql. O paciente volta a entrar só com o código; nenhum dado dele é apagado.
drop table if exists public.paciente_passkey_desafios;
drop table if exists public.paciente_passkeys;
