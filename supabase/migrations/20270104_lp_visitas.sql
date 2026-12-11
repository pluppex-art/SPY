-- Cada visita de landing page: quando, de que aparelho e de onde veio. Não guarda IP nem identifica a pessoa.
create table if not exists public.marketing_lp_visitas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  pagina_id text not null,
  criado_em timestamptz not null default now(),
  aparelho text,
  origem text,
  campanha text
);
create index if not exists marketing_lp_visitas_pagina on public.marketing_lp_visitas (tenant_id, pagina_id, criado_em desc);
alter table public.marketing_lp_visitas enable row level security;
-- Só leitura para a própria empresa; quem grava é o servidor.
create policy "lp_visitas_leitura" on public.marketing_lp_visitas for select to authenticated using (public.has_tenant_access(tenant_id));
