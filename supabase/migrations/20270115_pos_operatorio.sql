-- APLICADA em 24/12/2026 (banco compartilhado entre homologação e produção). Só ADICIONA tabela, colunas e índices.
-- Pós-operatório automático: a equipe registra a cirurgia e o servidor (server/posOperatorio.ts) manda o checklist
-- pós-operatório nos dias combinados. Sem registro feito pela equipe, nada é enviado.
-- Desfazer: supabase/rollbacks/20270115_pos_operatorio_desfazer.sql

create table if not exists public.pos_operatorio (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references public.tenants(id) on delete cascade,
  paciente_id      text not null references public.pacientes(id) on delete cascade,
  cirurgia_em      date not null,
  procedimento     text not null default '',
  dias             int[] not null default '{1,3,7,30}',
  ativo            boolean not null default true,
  criado_por       uuid,
  criado_em        timestamptz not null default now(),
  alerta_avisado_em timestamptz
);
create index if not exists pos_operatorio_ativos_idx on public.pos_operatorio (cirurgia_em) where ativo;
create index if not exists pos_operatorio_paciente_idx on public.pos_operatorio (paciente_id);

alter table public.pos_operatorio enable row level security;
drop policy if exists pos_operatorio_leitura on public.pos_operatorio;
create policy pos_operatorio_leitura on public.pos_operatorio for select using (has_tenant_access(tenant_id));

alter table public.paciente_formularios add column if not exists acompanhamento_id uuid references public.pos_operatorio(id) on delete set null;
alter table public.paciente_formularios add column if not exists dia int;
alter table public.paciente_formularios add column if not exists sem_resposta_avisado_em timestamptz;
-- Uma ficha por dia de cada acompanhamento, mesmo que a rotina rode duas vezes ao mesmo tempo.
create unique index if not exists paciente_formularios_dia_uniq on public.paciente_formularios (acompanhamento_id, dia) where acompanhamento_id is not null;
