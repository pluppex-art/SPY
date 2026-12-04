-- Quatro relatórios que ainda faltavam: Inteligência Aurora, Receita por produto, Receita por segmento e
-- CPM & Indicadores. Só leitura: não cria tabela e não altera dado.
-- Contas das telas: InteligenciaAurora.tsx, produtosMetrics.ts, segmentosMetrics.ts, saleCalculator.ts e useIndicadores.ts.
-- Rodar depois do 20261204_relatorios_receita.sql.
--
-- Para voltar: rode de novo só o trecho final (create or replace function relatorios.vendas) do
-- 20261204_relatorios_receita.sql e depois: drop function relatorios.vendas_analises(uuid, date, date, text, boolean, date);

create or replace function relatorios.vendas_analises(p_tenant uuid, p_ini date, p_fim date, p_filial text, p_principal boolean, p_hoje date)
returns jsonb language sql stable set search_path = public as $$
  with n as materialized (select * from relatorios.negocios(p_tenant, p_filial, p_principal)),
  b as materialized (
    select n.id, n.nome, n.empresa, n.estado, n.dia_cadastro, n.dia_ganho,
      coalesce(l.value, 0) as valor_card, coalesce(l."scoreIA", l.score_ia, 50) as nota_gravada,
      coalesce(nullif(trim(l.source), ''), 'Outros') as origem, l.created_at,
      greatest(0, floor(extract(epoch from now() - coalesce(l.updated_at, l.created_at, now())) / 86400))::int as parado
    from n join leads l on l.id = n.id
  ),
  -- negócios do período: ganho conta no dia em que foi ganho, os demais no dia do cadastro (venda ganha tem nota 100)
  lp as materialized (
    select b.*, case when estado = 'ganho' then 100 else nota_gravada end as nota
    from b where (case when estado = 'ganho' then dia_ganho else dia_cadastro end) between p_ini and p_fim
  ),
  prop as materialized (
    select p.id, coalesce(p.status, '')::text as situacao, coalesce(p.valor, 0) as valor, p.created_at,
      (p.created_at at time zone 'America/Sao_Paulo')::date as dia
    from proposals p
    where p.tenant_id = p_tenant and p.arquivado_em is null and relatorios.na_filial(p.filial_id, p_filial, p_principal)
  ),
  ct as materialized (
    select c.id, c.proposal_id, coalesce(c.title, 'Contrato')::text as titulo, coalesce(c.status, '')::text as situacao,
      c.signed_date as dia, coalesce(c.mrr_value, c.value, 0) as mrr,
      greatest(coalesce(c.value, 0), coalesce(c.mrr_value, c.value, 0)) as total
    from contracts c
    where c.tenant_id = p_tenant and c.deleted_at is null and relatorios.na_filial(c.filial_id, p_filial, p_principal)
  ),
  -- ── Inteligência Aurora ──
  canais as (select origem, count(*) as leads, count(*) filter (where estado = 'ganho') as ganhos,
      relatorios.pct(count(*) filter (where estado = 'ganho'), count(*)) as conversao,
      coalesce(sum(valor_card) filter (where estado = 'ganho'), 0) as valor
    from lp group by 1),
  nota as (
    select count(*) filter (where nota > 80) as altos, count(*) filter (where nota <= 80) as baixos,
      relatorios.pct(count(*) filter (where nota > 80 and estado = 'ganho'), count(*) filter (where nota > 80)) as taxa_alta,
      relatorios.pct(count(*) filter (where nota <= 80 and estado = 'ganho'), count(*) filter (where nota <= 80)) as taxa_baixa
    from lp
  ),
  dias_semana as (
    select (array['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'])[extract(dow from dia)::int + 1] as dia,
      count(*) as qtd, relatorios.pct(count(*), sum(count(*)) over ()) as parte
    from prop where situacao = 'Aceita' group by 1
  ),
  primeiro as (
    select a.lead_id, min(a.created_at) as quando from lead_activities a
    where a.tenant_id = p_tenant and a.lead_id is not null and a.id::text not like 'kommo-evt-%' group by 1
  ),
  rapidez as (
    select ordem, faixa, count(*) as leads, relatorios.pct(count(*) filter (where estado = 'ganho'), count(*)) as conversao
    from (
      select lp.estado,
        case when d < 1 then 1 when d < 3 then 2 else 3 end as ordem,
        case when d < 1 then 'Mesmo dia' when d < 3 then '1 a 3 dias' else 'Acima de 3 dias' end as faixa
      from (select lp.estado, greatest(0, extract(epoch from p.quando - lp.created_at) / 86400) as d
            from lp join primeiro p on p.lead_id = lp.id::text) lp
    ) x group by 1, 2
  ),
  abertos as (select * from lp where estado = 'aberto'),
  acoes as (
    select * from (
      select 1 as ordem, 'Retomar negociação com ' || coalesce(nullif(empresa, ''), nome) as acao,
        'Parado há ' || parado || ' dias' as motivo, valor_card as valor
      from abertos where parado > 5 and valor_card > 0 order by valor_card desc limit 1) um
    union all
    select 2, 'Apresentar proposta para ' || count(*) || ' lead(s) de alta intenção', 'Sinal de compra identificado', sum(valor_card)
      from abertos where nota > 70 and parado > 3 and valor_card > 0 having count(*) > 0
    union all
    select * from (select 3, 'Evitar perda: ' || titulo, 'Sinal de inadimplência', mrr from ct where situacao = 'Inadimplente' order by mrr desc limit 1) tres
    union all
    select 4, count(*) || ' proposta(s) sem retomada', 'Enviadas há mais de 5 dias', sum(valor)
      from prop where situacao = 'Enviada' and round(extract(epoch from now() - created_at) / 86400) > 5 having count(*) > 0
  ),
  itens_aceitos as (
    select coalesce(nullif(i.product_name, ''), 'Outros')::text as produto,
      sum(coalesce(i.preco_unitario, 0) * coalesce(nullif(i.quantidade, 0), 1)) as valor
    from proposal_items i join prop p on p.id = i.proposal_id and p.situacao = 'Aceita'
    where i.tenant_id = p_tenant group by 1
  ),
  insights as (
    select 1 as ordem, 'Leads de ' || c.origem || ' convertem mais' as padrao,
        'Fecham ' || c.conversao || '% contra ' || m.media || '% de média geral' as detalhe
      from (select * from canais where leads >= 3 order by conversao desc limit 1) c,
           (select relatorios.pct(sum(ganhos), sum(leads)) as media from canais) m
      where c.conversao > m.media
    union all
    select 2, 'Nota alta antecipa fechamento', 'Nota acima de 80 fecha ' || taxa_alta || '%, os demais ' || taxa_baixa || '%'
      from nota where altos >= 3 and taxa_alta > taxa_baixa
    union all
    select * from (select 3, 'Propostas aceitas concentram-se em ' || dia, parte || '% das aceitas foram criadas nesse dia'
      from dias_semana where qtd >= 2 order by qtd desc limit 1) d
    union all
    select 4, 'Contato rápido aumenta a conversão', 'No mesmo dia fecha ' || r.conversao || '%, acima de 3 dias ' || l.conversao || '%'
      from rapidez r, rapidez l where r.ordem = 1 and l.ordem = 3 and r.leads >= 3 and l.leads >= 3 and r.conversao > l.conversao
    union all
    select * from (select 5, produto || ' lidera em receita', relatorios.pct(valor, sum(valor) over ()) || '% do valor das propostas aceitas'
      from itens_aceitos order by valor desc limit 1) p
  ),
  -- ── Receita por produto e por segmento (período atual e o anterior de mesmo tamanho) ──
  faixa as (
    select p_ini as ini, least(p_fim, greatest(p_hoje, p_ini)) as fim,
      p_ini - (least(p_fim, greatest(p_hoje, p_ini)) - p_ini + 1) as ini_ant, p_ini - 1 as fim_ant
  ),
  itens as materialized (
    select i.proposal_id, i.product_id::text as product_id,
      trim(regexp_replace(coalesce(nullif(i.product_name, ''), 'Produto'), '\s*\((Assinatura|Taxa)[^)]*\)\s*$', '', 'i')) as nome,
      -- valor real: venda recorrente sem prazo gravada em lote de 12 ciclos volta a um ciclo
      coalesce(i.preco_unitario, 0) * coalesce(i.quantidade, 0)
        / case when i.billing_type is distinct from 'one_time' and coalesce(i.contract_months, 0) <= 0
                and coalesce(i.quantidade, 0) > 0 and i.quantidade % 12 = 0 then 12 else 1 end as real,
      case
        when i.billing_type = 'one_time' then null
        when coalesce(i.contract_months, 0) > 1 then coalesce(i.preco_unitario, 0) * coalesce(i.quantidade, 0) / i.contract_months
        when i.contract_months = 1 then null
        else coalesce(i.preco_unitario, 0) * coalesce(i.quantidade, 0)
          / case when coalesce(i.quantidade, 0) > 0 and i.quantidade % 12 = 0 then 12 else 1 end
      end as mensal
    from proposal_items i where i.tenant_id = p_tenant
  ),
  -- desconto negociado: valor da proposta comparado com a mensalidade ou com o total dos itens
  desconto as (
    select p.id,
      case when p.valor <= 0 then 1
           when s.mensal > 0 and p.valor <= s.mensal + 0.01 then least(1, p.valor / s.mensal)
           when s.total > 0 then least(1, p.valor / s.total)
           else 1 end as razao
    from prop p join (select proposal_id, coalesce(sum(mensal), 0) as mensal, sum(real) as total from itens group by 1) s on s.proposal_id = p.id
  ),
  vendido as materialized (
    select c.id as contrato, c.dia,
      case when i.proposal_id is null then 'Sem produto vinculado' else coalesce(pr.name::text, i.nome) end as produto,
      coalesce(nullif(trim(pr.category), ''), 'Sem categoria')::text as segmento,
      case when i.proposal_id is null then (case when c.mrr > 0 then c.mrr else c.total end) else coalesce(i.mensal, i.real) * d.razao end as receita,
      case when i.proposal_id is null then c.mrr else coalesce(i.mensal, 0) * d.razao end as mrr,
      case when i.proposal_id is null then c.total else i.real * d.razao end as total
    from ct c
    left join desconto d on d.id = c.proposal_id
    left join itens i on i.proposal_id = d.id
    left join products pr on pr.tenant_id = p_tenant and pr.arquivado_em is null
      and (pr.id::text = i.product_id or (i.product_id is null and lower(trim(pr.name)) = lower(i.nome)))
    where c.situacao not in ('Cancelado', 'Perdido') and c.dia is not null
  ),
  por_produto as (
    select v.produto,
      coalesce(sum(receita) filter (where dia between f.ini and f.fim), 0) as receita,
      coalesce(sum(mrr) filter (where dia between f.ini and f.fim), 0) as mrr,
      coalesce(sum(total) filter (where dia between f.ini and f.fim), 0) as total,
      count(distinct contrato) filter (where dia between f.ini and f.fim) as vendas,
      coalesce(sum(receita) filter (where dia between f.ini_ant and f.fim_ant), 0) as anterior
    from vendido v cross join faixa f group by 1
  ),
  por_segmento as (
    select v.segmento,
      coalesce(sum(receita) filter (where dia between f.ini and f.fim), 0) as receita,
      coalesce(sum(mrr) filter (where dia between f.ini and f.fim), 0) as mrr,
      coalesce(sum(total) filter (where dia between f.ini and f.fim), 0) as total,
      count(distinct contrato) filter (where dia between f.ini and f.fim) as negocios,
      coalesce(sum(receita) filter (where dia between f.ini_ant and f.fim_ant), 0) as anterior
    from vendido v cross join faixa f group by 1
  ),
  conversao_segmento as (
    select segmento, relatorios.pct(count(*) filter (where situacao = 'Aceita'), count(*)) as conversao
    from (
      select distinct p.id, p.situacao, coalesce(nullif(trim(pr.category), ''), 'Sem categoria')::text as segmento
      from prop p cross join faixa f
      join itens i on i.proposal_id = p.id
      left join products pr on pr.tenant_id = p_tenant and pr.arquivado_em is null and pr.id::text = i.product_id
      where p.dia between f.ini and f.fim
    ) x group by 1
  ),
  metas as (
    select m.key::text as segmento, case when m.value ~ '^\d+(\.\d+)?$' then m.value::numeric else 0 end as meta
    from app_settings s cross join lateral jsonb_each_text(case when jsonb_typeof(s.value) = 'object' then s.value else '{}'::jsonb end) m
    where s.tenant_id = p_tenant and s.key = 'metas_segmento'
  ),
  -- ── CPM & Indicadores (a tela olha todo o histórico) ──
  ind as (
    select
      (select count(*) from b where estado = 'ganho') as ganhos,
      (select coalesce(avg(valor_card), 0) from b where estado = 'ganho') as ticket,
      (select coalesce(sum(mrr), 0) from ct where situacao not in ('Cancelado', 'Perdido')) as mrr
  ),
  recebido as (
    select date_trunc('month', coalesce(date_normalized, relatorios.dia_texto(date::text)))::date as mes, sum(value) as valor
    from finance_entries
    where tenant_id = p_tenant and type = 'Receber' and status = 'Pago' and relatorios.na_filial(filial_id, p_filial, p_principal)
    group by 1
  ),
  meta_mes as (
    select date_trunc('month', valid_month)::date as mes, sum(monthly_goal) as meta
    from financial_goals where tenant_id = p_tenant and arquivado_em is null group by 1
  ),
  mensal as (
    select m::date as mes, coalesce(r.valor, 0) as receita, coalesce(g.meta, 0) as meta
    from generate_series(date_trunc('month', p_fim) - interval '11 months', date_trunc('month', p_fim), interval '1 month') m
    left join recebido r on r.mes = m::date
    left join meta_mes g on g.mes = m::date
  )
  select jsonb_build_array(
    relatorios.aba('vendas-inteligencia', 'Inteligência Aurora',
      jsonb_build_array(
        relatorios.card('Padrões identificados', (select count(*) from insights), 'numero'),
        relatorios.card('Ações sinalizadas', (select count(*) from acoes), 'numero'),
        relatorios.card('Impacto potencial', (select coalesce(sum(valor), 0) from acoes), 'moeda', 'soma das ações')),
      '[]',
      jsonb_build_array(
        relatorios.tabela('Ações prioritárias', relatorios.colunas('acao|Ação', 'motivo|Por quê', 'valor|Valor|moeda'),
          (select jsonb_agg(to_jsonb(x)) from (select acao, motivo, valor from acoes order by ordem) x)),
        relatorios.tabela('Padrões encontrados', relatorios.colunas('padrao|Padrão', 'detalhe|Detalhe'),
          (select jsonb_agg(to_jsonb(x)) from (select padrao, detalhe from insights order by ordem) x)),
        relatorios.tabela('Conversão por tempo até o primeiro contato', relatorios.colunas('faixa|Primeiro contato', 'leads|Leads|numero', 'conversao|Conversão|percentual'),
          (select jsonb_agg(to_jsonb(x)) from (select faixa, leads, conversao from rapidez order by ordem) x)),
        relatorios.tabela('Canais', relatorios.colunas('origem|Origem', 'leads|Leads|numero', 'ganhos|Ganhos|numero', 'conversao|Conversão|percentual', 'valor|Valor ganho|moeda'),
          (select jsonb_agg(to_jsonb(x)) from (select origem, leads, ganhos, conversao, valor from canais order by valor desc, leads desc limit 20) x))),
      'Padrões calculados sobre os dados do período, não é previsão.'),

    relatorios.aba('vendas-produtos-receita', 'Receita por produto',
      jsonb_build_array(
        relatorios.card('Receita no período', (select coalesce(sum(receita), 0) from por_produto), 'moeda', 'mensalidade + pontual'),
        relatorios.card('Recorrente (MRR)', (select coalesce(sum(mrr), 0) from por_produto), 'moeda'),
        relatorios.card('Período anterior', (select coalesce(sum(anterior), 0) from por_produto), 'moeda', 'mesmo número de dias')),
      '[]',
      jsonb_build_array(
        relatorios.tabela('Produtos', relatorios.colunas('produto|Produto', 'vendas|Vendas|numero', 'receita|Receita|moeda', 'mrr|MRR|moeda', 'total|Total do contrato|moeda', 'participacao|Participação|percentual'),
          (select jsonb_agg(to_jsonb(x)) from (select produto, vendas, round(receita, 2) as receita, round(mrr, 2) as mrr, round(total, 2) as total,
             relatorios.pct(receita, sum(receita) over ()) as participacao from por_produto where vendas > 0 order by receita desc limit 100) x))),
      'Conta os contratos assinados no período.'),

    relatorios.aba('vendas-segmentos', 'Receita por segmento',
      jsonb_build_array(
        relatorios.card('Receita no período', (select coalesce(sum(receita), 0) from por_segmento), 'moeda'),
        relatorios.card('Segmentos com venda', (select count(*) from por_segmento where negocios > 0), 'numero'),
        relatorios.card('Soma das metas', (select coalesce(sum(meta), 0) from metas), 'moeda')),
      '[]',
      jsonb_build_array(
        relatorios.tabela('Segmentos', relatorios.colunas('segmento|Segmento', 'negocios|Negócios|numero', 'receita|Receita|moeda', 'mrr|MRR|moeda', 'conversao|Conversão|percentual', 'participacao|Participação|percentual', 'meta|Meta|moeda'),
          (select jsonb_agg(to_jsonb(x)) from (
             select coalesce(s.segmento, m.segmento) as segmento, coalesce(s.negocios, 0) as negocios, round(coalesce(s.receita, 0), 2) as receita,
               round(coalesce(s.mrr, 0), 2) as mrr, coalesce(c.conversao, 0) as conversao,
               relatorios.pct(coalesce(s.receita, 0), sum(s.receita) over ()) as participacao, coalesce(m.meta, 0) as meta
             from por_segmento s
             full join metas m on m.segmento = s.segmento
             left join conversao_segmento c on c.segmento = coalesce(s.segmento, m.segmento)
             where coalesce(s.negocios, 0) > 0 or coalesce(m.meta, 0) > 0
             order by 3 desc limit 100) x))),
      'Segmento é a categoria do produto no catálogo.'),

    (select relatorios.aba('vendas-indicadores', 'CPM & Indicadores',
      jsonb_build_array(
        relatorios.card('Ticket médio', round(ticket, 2), 'moeda', 'todos os negócios ganhos'),
        relatorios.card('LTV projetado (1 ano)', round(coalesce(nullif(mrr, 0), ticket / 12) * 12, 2), 'moeda'),
        relatorios.card('Negócios ganhos', ganhos, 'numero', 'todo o histórico')),
      '[]',
      jsonb_build_array(
        relatorios.tabela('Receita recebida e meta (12 meses)', relatorios.colunas('mes|Mês', 'receita|Receita|moeda', 'meta|Meta|moeda'),
          (select jsonb_agg(to_jsonb(x)) from (select to_char(mes, 'MM/YYYY') as mes, receita, meta from mensal where receita > 0 or meta > 0 order by mensal.mes) x)),
        relatorios.tabela('Leads por origem', relatorios.colunas('origem|Origem', 'leads|Leads|numero'),
          (select jsonb_agg(to_jsonb(x)) from (select origem, count(*) as leads from b group by 1 order by 2 desc limit 20) x))),
      '') from ind)
  )
$$;
grant execute on function relatorios.vendas_analises(uuid, date, date, text, boolean, date) to authenticated, service_role;

-- Vendas = abas antigas + receita + análises. Cada bloco falha sozinho, sem derrubar os outros.
create or replace function relatorios.vendas(p_tenant uuid, p_ini date, p_fim date, p_filial text, p_principal boolean, p_hoje date)
returns jsonb language plpgsql stable set search_path = public as $$
declare
  v jsonb := relatorios.vendas_base(p_tenant, p_ini, p_fim, p_filial, p_principal, p_hoje);
begin
  begin
    v := v || relatorios.vendas_receita(p_tenant, p_ini, p_fim, p_filial, p_principal, p_hoje);
  exception when others then
    raise warning 'relatorios.vendas_receita: %', sqlerrm;
  end;
  begin
    v := v || relatorios.vendas_analises(p_tenant, p_ini, p_fim, p_filial, p_principal, p_hoje);
  exception when others then
    raise warning 'relatorios.vendas_analises: %', sqlerrm;
  end;
  return v;
end $$;
