-- APLICADA em 24/12/2026 (banco compartilhado entre homologação e produção). Só ADICIONA coluna e tabela; nada existente muda.
-- Confirmação de consulta pelo WhatsApp: o servidor (server/confirmacaoConsulta.ts) manda o lembrete ao paciente e lê a
-- resposta "1" (confirmo) ou "2" (não vou poder). Só roda em empresas com app_settings 'confirmacao_consulta' = {"ativa": true};
-- nenhuma empresa é ligada por esta migração.
-- Desfazer: supabase/rollbacks/20270113_confirmacao_consulta_desfazer.sql

alter table public.appointments add column if not exists confirmacao_status text;
alter table public.appointments add column if not exists confirmacao_em timestamptz;
alter table public.appointments drop constraint if exists appointments_confirmacao_status_check;
alter table public.appointments add constraint appointments_confirmacao_status_check
  check (confirmacao_status is null or confirmacao_status in ('pendente', 'confirmada', 'cancelada_paciente'));

-- Um registro por lembrete enviado. A chave única (consulta, tipo) garante um lembrete de cada tipo por consulta,
-- mesmo que a rotina rode duas vezes ao mesmo tempo.
create table if not exists public.consulta_lembretes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  appointment_id text not null,
  tipo text not null check (tipo in ('24h', '2h')),
  telefone text,
  enviado_em timestamptz not null default now(),
  ok boolean,
  erro text,
  unique (appointment_id, tipo)
);
create index if not exists consulta_lembretes_tenant_idx on public.consulta_lembretes (tenant_id, enviado_em desc);

-- Só o servidor (chave de serviço) lê e grava aqui; sem política, o navegador não enxerga a tabela.
alter table public.consulta_lembretes enable row level security;
