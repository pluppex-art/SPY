-- APLICADA em 24/12/2026 (banco compartilhado entre homologação e produção). Só ADICIONA uma tabela.
-- Portal do paciente: entrada com código enviado ao WhatsApp cadastrado. Ver server/portalPaciente.ts.
-- O portal só abre em empresas que ligarem (app_settings 'portal_paciente' = {"ativo": true}).
-- Desfazer: supabase/rollbacks/20270116_portal_paciente_desfazer.sql

create table if not exists public.paciente_acessos (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references public.tenants(id) on delete cascade,
  telefone        text not null,
  codigo_hash     text not null,
  expira_em       timestamptz not null,
  tentativas      int not null default 0,
  criado_em       timestamptz not null default now(),
  usado_em        timestamptz,
  sessao_hash     text unique,
  sessao_expira_em timestamptz
);
create index if not exists paciente_acessos_telefone_idx on public.paciente_acessos (tenant_id, telefone, criado_em desc);

-- Só o servidor (chave de serviço) lê e grava; sem política, o navegador não enxerga a tabela.
alter table public.paciente_acessos enable row level security;
