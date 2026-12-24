-- APLICADA em 24/12/2026. Só ADICIONA um depósito privado e uma tabela.
-- Receituário com assinatura ICP-Brasil. Ver server/receitas.ts.
-- Não há política no depósito: só o servidor lê e grava os arquivos.
-- Desfazer: supabase/rollbacks/20270119_receitas_desfazer.sql

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receitas', 'receitas', false, 4194304, array['application/pdf'])
on conflict (id) do nothing;

create table if not exists public.paciente_receitas (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references public.tenants(id) on delete cascade,
  paciente_id      text not null references public.pacientes(id) on delete cascade,
  texto            text not null,
  profissional     text not null,
  registro         text not null,
  caminho          text not null,
  caminho_assinado text,
  token            text not null unique,
  criado_por       uuid,
  criado_em        timestamptz not null default now(),
  assinada_em      timestamptz,
  enviada_em       timestamptz,
  cancelada_em     timestamptz
);
create index if not exists paciente_receitas_paciente_idx on public.paciente_receitas (paciente_id, criado_em desc);

alter table public.paciente_receitas enable row level security;
drop policy if exists paciente_receitas_leitura on public.paciente_receitas;
create policy paciente_receitas_leitura on public.paciente_receitas for select using (has_tenant_access(tenant_id));
