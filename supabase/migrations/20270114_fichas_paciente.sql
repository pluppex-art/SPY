-- APLICADA em 24/12/2026 (banco compartilhado entre homologação e produção). Só ADICIONA uma tabela; nada existente muda.
-- Fichas que o paciente preenche por link (anamnese, pré e pós-operatório). Ver server/fichaPaciente.ts.
-- São dados de saúde: a equipe da empresa só LÊ (RLS); criar e responder passa pelo servidor.
-- Desfazer: supabase/rollbacks/20270114_fichas_paciente_desfazer.sql

create table if not exists public.paciente_formularios (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references public.tenants(id) on delete cascade,
  paciente_id      text not null references public.pacientes(id) on delete cascade,
  tipo             text not null check (tipo in ('anamnese', 'pre_op', 'pos_op')),
  itens            jsonb not null,
  respostas        jsonb,
  status           text not null default 'aguardando' check (status in ('aguardando', 'respondido')),
  token            text not null unique,
  criado_por       uuid,
  criado_em        timestamptz not null default now(),
  expira_em        timestamptz not null,
  respondido_em    timestamptz,
  consentimento_em timestamptz
);
create index if not exists paciente_formularios_paciente_idx on public.paciente_formularios (paciente_id, criado_em desc);
create index if not exists paciente_formularios_tenant_idx on public.paciente_formularios (tenant_id);

alter table public.paciente_formularios enable row level security;
drop policy if exists paciente_formularios_leitura on public.paciente_formularios;
create policy paciente_formularios_leitura on public.paciente_formularios
  for select using (has_tenant_access(tenant_id));
