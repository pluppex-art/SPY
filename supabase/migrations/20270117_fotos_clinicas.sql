-- APLICADA em 24/12/2026 (banco compartilhado entre homologação e produção). Só ADICIONA um depósito privado e uma tabela.
-- Fotos clínicas: arquivo original, sem compressão, em depósito PRIVADO. Ver server/fotosClinicas.ts.
-- Não há política no depósito: o navegador só envia e abre por endereço temporário assinado pelo servidor.
-- Desfazer: supabase/rollbacks/20270117_fotos_clinicas_desfazer.sql

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-clinicas', 'fotos-clinicas', false, 26214400, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do nothing;

create table if not exists public.paciente_fotos (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references public.tenants(id) on delete cascade,
  paciente_id      text not null references public.pacientes(id) on delete cascade,
  caminho          text not null unique,
  nome             text not null default '',
  mime             text not null,
  tamanho          bigint not null,
  momento          text not null default 'outro' check (momento in ('antes', 'durante', 'depois', 'outro')),
  data_foto        date not null default current_date,
  observacao       text not null default '',
  pronta           boolean not null default false,
  consentimento_em timestamptz not null,
  criado_por       uuid,
  criado_em        timestamptz not null default now(),
  excluida_em      timestamptz,
  excluida_por     uuid
);
create index if not exists paciente_fotos_paciente_idx on public.paciente_fotos (paciente_id, data_foto desc) where excluida_em is null;

alter table public.paciente_fotos enable row level security;
drop policy if exists paciente_fotos_leitura on public.paciente_fotos;
create policy paciente_fotos_leitura on public.paciente_fotos for select using (has_tenant_access(tenant_id));
