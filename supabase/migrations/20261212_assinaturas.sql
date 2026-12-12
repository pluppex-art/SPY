-- Assinatura eletrônica (Documenso): o vínculo entre o documento enviado e a empresa que enviou. Aditivo.
-- Só o servidor lê e escreve (service role): guarda os links de assinatura, que não podem ir a qualquer usuário.
create table if not exists public.assinaturas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  titulo text not null,
  contrato_id text,
  envelope_id text not null unique,
  status text not null default 'enviado' check (status in ('enviado','parcial','concluido','recusado','cancelado')),
  signatarios jsonb not null default '[]'::jsonb,
  criado_por uuid,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  concluido_em timestamptz
);
create index if not exists idx_assinaturas_tenant on public.assinaturas (tenant_id, criado_em desc);
alter table public.assinaturas enable row level security;
revoke all on public.assinaturas from anon, authenticated;
 