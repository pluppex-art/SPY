-- Ruptura > Estoque (empresas com Max Data): produtos que VENDERAM e hoje estão zerados ou abaixo do mínimo.
-- Só leitura. 150 mil produtos e 900 mil itens não cabem no navegador, então a conta é feita no banco.
-- A janela de cada conexão conta a partir da última venda importada dela (a importação pode estar atrasada).
create or replace function public.maxdata_estoque_ruptura(
  p_tenant uuid, p_origem text default null, p_dias int default 90, p_limite int default 100
)
returns jsonb
language plpgsql stable security definer
set search_path = public
set statement_timeout = '30s'
as $$
declare
  dias int := greatest(1, least(coalesce(p_dias, 90), 365));
  r jsonb;
begin
  if not exists (select 1 from public.tenant_ids_acessiveis() x(id) where x.id = p_tenant) then
    raise exception 'sem acesso a este tenant' using errcode = '42501';
  end if;

  with ref as (
    select externo_sistema, max(data_venda) as ultima
    from public.maxdata_vendas
    where tenant_id = p_tenant and status = 'paga' and data_venda <= now()
      and (p_origem is null or externo_sistema = p_origem)
    group by externo_sistema
  ), vendas as (
    select v.id, v.data_venda
    from ref
    join public.maxdata_vendas v
      on v.tenant_id = p_tenant and v.externo_sistema is not distinct from ref.externo_sistema
     and v.data_venda > ref.ultima - make_interval(days => dias) and v.data_venda <= ref.ultima
    where v.status = 'paga' and v.valor_total <= 1000000 -- acima disso é erro de cadastro na origem
  ), vendido as (
    select i.product_id,
           sum(coalesce(i.quantidade_decimal, i.quantidade)) as quantidade,
           sum(coalesce(i.quantidade_decimal, i.quantidade) * i.preco_unitario) as receita,
           max(v.data_venda) as ultima_venda
    from vendas v
    join public.maxdata_venda_itens i on i.venda_id = v.id
    where i.tenant_id = p_tenant and i.product_id is not null and i.preco_unitario * i.quantidade <= 100000
    group by i.product_id
  ), linhas as (
    select p.id, p.name, p.sku, p.externo_sistema, p.stock, p.stock_min, s.quantidade, s.receita, s.ultima_venda,
           case when coalesce(p.stock, 0) <= 0 then 'ruptura'
                when p.stock_min > 0 and p.stock <= p.stock_min then 'abaixo'
                else 'ok' end as situacao,
           greatest(coalesce(p.stock_min, 0) - greatest(coalesce(p.stock, 0), 0), 0)
             * case when p.cost > 0 and p.cost < 1000000 then p.cost else 0 end as custo_repor
    from vendido s
    join public.maxdata_produtos p on p.id = s.product_id and p.tenant_id = p_tenant
    where p.active is not false
  ), criticos as (
    select * from linhas where situacao <> 'ok'
    order by receita desc, quantidade desc, name
    limit greatest(1, least(coalesce(p_limite, 100), 500))
  )
  select jsonb_build_object(
    'vendidos', count(*),
    'ruptura', count(*) filter (where situacao = 'ruptura'),
    'abaixo', count(*) filter (where situacao = 'abaixo'),
    'ok', count(*) filter (where situacao = 'ok'),
    'receita_zerados', coalesce(sum(receita) filter (where situacao = 'ruptura'), 0),
    'custo_repor', coalesce(sum(custo_repor) filter (where situacao <> 'ok'), 0),
    'ate', (select max(ultima) from ref),
    'dias', dias,
    'produtos', (select coalesce(jsonb_agg(to_jsonb(c) order by c.receita desc, c.quantidade desc, c.name), '[]'::jsonb) from criticos c)
  ) into r
  from linhas;
  return r;
end $$;

revoke all on function public.maxdata_estoque_ruptura(uuid, text, int, int) from public, anon;
grant execute on function public.maxdata_estoque_ruptura(uuid, text, int, int) to authenticated;
