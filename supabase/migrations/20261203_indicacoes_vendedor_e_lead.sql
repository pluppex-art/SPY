-- Indicações em Vendas: guarda o vendedor que trouxe o parceiro e o lead que nasceu de cada indicação.
-- Autorizado e aplicado em 03/12/2026. Só acrescenta colunas.
alter table public.afiliados
  add column if not exists vendedor_id uuid,
  add column if not exists vendedor_nome text;

alter table public.indicacoes
  add column if not exists vendedor_id uuid,
  add column if not exists vendedor_nome text,
  add column if not exists lead_id text;

create index if not exists ix_indicacoes_lead_id on public.indicacoes (lead_id);
