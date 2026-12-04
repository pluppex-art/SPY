-- Link do relatório em PDF para a Aurora. Cria uma tabela de links (24 horas) e a função que gera o link.
-- Só a chave de serviço (Aurora/n8n e o servidor) lê a tabela e executa a função.
--
--   select public.spy_relatorio_pdf_link('<empresa>');                                   -- geral, mês atual
--   select public.spy_relatorio_pdf_link('<empresa>', 'vendas', '2026-11-01', '2026-11-30');
--
-- Para voltar: drop function public.spy_relatorio_pdf_link(uuid, text, date, date); drop table public.relatorio_links;

create table if not exists public.relatorio_links (
  token uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  areas text not null,
  inicio date not null,
  fim date not null,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '24 hours'
);
alter table public.relatorio_links enable row level security; -- sem políticas: ninguém logado acessa
revoke all on public.relatorio_links from anon, authenticated;
grant select, insert, delete on public.relatorio_links to service_role;

create or replace function public.spy_relatorio_pdf_link(p_tenant uuid, p_area text default 'geral', p_inicio date default null, p_fim date default null)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  r jsonb;
  t uuid;
begin
  -- A própria spy_relatorio confere empresa, áreas e datas, e devolve o período que vai valer.
  r := public.spy_relatorio(p_tenant, coalesce(nullif(trim(p_area), ''), 'geral'), p_inicio, p_fim, null);
  delete from public.relatorio_links where expira_em < now();
  insert into public.relatorio_links (tenant_id, areas, inicio, fim)
  values (p_tenant, coalesce(nullif(trim(p_area), ''), 'geral'), (r->'periodo'->>'inicio')::date, (r->'periodo'->>'fim')::date)
  returning token into t;
  return jsonb_build_object('sucesso', true, 'empresa', r->>'empresa', 'periodo', r->'periodo',
    'url', 'https://www.spycrm.com.br/api/relatorios/pdf/' || t, 'valido_por', '24 horas');
end $$;
revoke all on function public.spy_relatorio_pdf_link(uuid, text, date, date) from public, anon, authenticated;
grant execute on function public.spy_relatorio_pdf_link(uuid, text, date, date) to service_role;
