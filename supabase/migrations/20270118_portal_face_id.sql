-- APLICADA em 24/12/2026 (banco compartilhado entre homologação e produção). Só ADICIONA duas tabelas.
-- Face ID no portal do paciente (passkey/WebAuthn). Ver server/portalPasskey.ts.
-- Guarda só a chave PÚBLICA do aparelho: rosto e digital nunca saem do celular.
-- Desfazer: supabase/rollbacks/20270118_portal_face_id_desfazer.sql

create table if not exists public.paciente_passkeys (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references public.tenants(id) on delete cascade,
  telefone       text not null,
  paciente_ids   text[] not null,
  credencial_id  text not null unique,
  chave_publica  text not null,
  contador       bigint not null default 0,
  criado_em      timestamptz not null default now(),
  usado_em       timestamptz
);
create index if not exists paciente_passkeys_telefone_idx on public.paciente_passkeys (tenant_id, telefone);

-- Desafio de uso único (apagado na hora em que é respondido).
create table if not exists public.paciente_passkey_desafios (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  desafio    text not null,
  telefone   text,
  expira_em  timestamptz not null
);
create index if not exists paciente_passkey_desafios_expira_idx on public.paciente_passkey_desafios (expira_em);

-- Só o servidor (chave de serviço) lê e grava; sem política, o navegador não enxerga as tabelas.
alter table public.paciente_passkeys enable row level security;
alter table public.paciente_passkey_desafios enable row level security;
