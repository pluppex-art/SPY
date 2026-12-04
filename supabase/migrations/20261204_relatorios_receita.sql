-- Quatro relatórios que faltavam em Vendas: Vazamentos de Receita, Oportunidades priorizadas,
-- Previsão & Decisão e Parcerias e Indicações. Só leitura: não cria tabela e não altera dado.
-- As contas seguem as telas (src/pages/dashboard/, src/lib/ultimoContato.ts e src/lib/indicacoes.ts).
-- spy_relatorio não muda: a função de Vendas passa a devolver as abas antigas mais as novas.
-- Atenção: rodar de novo o 20261226_spy_relatorios.sql desfaz a junção; rode este em seguida.
--
-- Para voltar:
--   drop function relatorios.vendas(uuid, date, date, text, boolean, date);
--   alter function relatorios.vendas_base(uuid, date, date, text, boolean, date) rename to vendas;
--   drop function relatorios.vendas_receita(uuid, date, date, text, boolean, date);

create or replace function relatorios.vendas_receita(p_tenant uuid, p_ini date, p_fim date, p_filial text, p_principal boolean, p_hoje date)
returns jsonb language sql stable set search_path = public as $$
  with n as materialized (select * from relatorios.negocios(p_tenant, p_filial, p_principal)),
  -- negócios com a nota, o valor digitado no card e os dias parados
  b as materialized (
    select n.id, n.nome, n.empresa, n.vendedor, n.etapa, n.estado, n.valor, n.dia_cadastro, n.dia_ganho,
      coalesce(l.value, 0) as valor_card,
      coalesce(l."scoreIA", l.score_ia, 50) as nota,
      lower(coalesce(l.temperature, '')) = 'quente' as marcado_quente,
      l.last_contact_at, l.created_at,
      greatest(0, floor(extract(epoch from now() - coalesce(l.updated_at, l.created_at, now())) / 86400))::int as parado
    from n join leads l on l.id = n.id
  ),
  atv as materialized (
    select a.lead_id, lower(trim(coalesce(a.type, ''))) as tipo, coalesce(a.title, '') as titulo,
      coalesce(a.description, '') as texto, a.created_at as quando
    from lead_activities a
    where a.tenant_id = p_tenant and a.lead_id is not null and a.id::text not like 'kommo-evt-%'
  ),
  contato as (select lead_id, max(quando) as ultimo from atv where tipo not in ('sistema', 'outro') group by 1),
  do_cliente as (
    select distinct on (lead_id) lead_id, quando as desde, texto from atv
    where tipo = 'whatsapp' and titulo ~* 'do cliente' order by lead_id, quando desc
  ),
  atendido as (
    select lead_id, max(quando) as ultimo from atv
    where tipo in ('whatsapp', 'ligação', 'ligacao', 'meeting', 'reunião', 'reuniao', 'email', 'e-mail')
      and not (tipo = 'whatsapp' and titulo ~* 'do cliente')
    group by 1
  ),
  espera as (
    select c.lead_id, c.desde from do_cliente c
    left join atendido t on t.lead_id = c.lead_id
    cross join lateral (select trim(regexp_replace(translate(lower(c.texto), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'), '[^a-z0-9]+', ' ', 'g')) as limpo) x
    where coalesce(t.ultimo, '-infinity') < c.desde
      -- "ok", "obrigado" ou só um emoji não pedem resposta
      and not (c.texto <> '' and position('?' in c.texto) = 0 and (
        (x.limpo = '' and c.texto ~ '[^[:ascii:]]')
        or (x.limpo ~ '\m(ok|okay|obg|obgd|obrigad[oa]|brigad[oa]|certo|certinho|entendi|entendido|valeu|vlw|blz|beleza|show|combinado|perfeito|agradeco|disponha|de nada|por nada|ta bom)\M'
            and not exists (select 1 from regexp_split_to_table(x.limpo, ' ') p(w) where w !~ '^k{2,}$' and w <> all (string_to_array(
              'ok okay obg obgd obrigado obrigada brigado brigada muito muitissimo certo certinho entendi entendido valeu vlw blz beleza show combinado perfeito otimo top massa joia amem tmj ta bom esta tudo bem de por nada eu que agradeco agradecido agradecida imagina disponha mas entao', ' '))))))
  ),
  aberto as materialized (
    select b.*,
      greatest(0, floor(extract(epoch from now() - coalesce(greatest(c.ultimo, b.last_contact_at), b.created_at, now())) / 86400))::int as sem_contato,
      case when coalesce(b.last_contact_at, '-infinity') <= e.desde then extract(epoch from now() - e.desde) / 3600 else 0 end as horas_esperando
    from b
    left join contato c on c.lead_id = b.id::text
    left join espera e on e.lead_id = b.id::text
    where b.estado = 'aberto'
  ),
  -- cada negócio entra em um grupo só, na mesma ordem da tela
  vaz as materialized (
    select a.*,
      case
        when coalesce(horas_esperando, 0) between 24 and 720 then 'Clientes esperando resposta'
        when (nota > 70 or marcado_quente) and sem_contato > 2 then 'Leads quentes sem contato'
        when sem_contato > 30 then 'Oportunidades paradas (+30d)'
      end as motivo,
      case when coalesce(horas_esperando, 0) between 24 and 720 then floor(horas_esperando / 24)::int else sem_contato end as dias
    from aberto a
  ),
  prop as materialized (
    select coalesce(p.titulo, '')::text as titulo, coalesce(p.cliente, '')::text as cliente, coalesce(p.vendedor, '')::text as vendedor,
      coalesce(p.status, '')::text as situacao, coalesce(p.valor, 0) as valor,
      round(extract(epoch from now() - p.created_at) / 86400)::int as dias
    from proposals p
    where p.tenant_id = p_tenant and p.arquivado_em is null and relatorios.na_filial(p.filial_id, p_filial, p_principal)
  ),
  ct as materialized (
    select coalesce(c.title, 'Contrato')::text as titulo, coalesce(c.status, '')::text as situacao,
      coalesce(c.mrr_value, c.value, 0) as mrr, greatest(coalesce(c.value, 0), coalesce(c.mrr_value, c.value, 0)) as total
    from contracts c
    where c.tenant_id = p_tenant and c.deleted_at is null and relatorios.na_filial(c.filial_id, p_filial, p_principal)
  ),
  grupos as (
    select motivo, count(*) as qtd, coalesce(sum(valor), 0) as valor from vaz where motivo is not null group by 1
    union all
    select 'Propostas sem retomada', count(*), coalesce(sum(valor), 0) from prop where situacao = 'Enviada' and dias > 5 having count(*) > 0
    union all
    select 'Clientes com risco de churn', count(*), coalesce(sum(mrr), 0) from ct where situacao = 'Inadimplente' having count(*) > 0
  ),
  -- Oportunidades e Previsão: abertos cadastrados no período, como na tela
  op as materialized (
    select a.*,
      case when parado > 10 then 'Estagnada' when parado > 5 then 'Em risco' when nota > 80 then 'Quente' else 'Em andamento' end as situacao
    from aberto a where a.dia_cadastro between p_ini and p_fim
  ),
  prev as (
    select
      (select coalesce(sum(mrr), 0) from ct where situacao not in ('Cancelado', 'Perdido')) as mrr,
      (select coalesce(sum(valor_card), 0) from op) as pipeline,
      (select coalesce(sum(valor_card * nota / 100.0), 0) from op) as ponderado,
      (select count(*) from b where estado = 'ganho' and dia_ganho between p_ini and p_fim) as vendas,
      (select coalesce(sum(total), 0) from ct where situacao not in ('Cancelado', 'Perdido')) as contratado
  ),
  ind as materialized (
    select i.date_indicated as data, coalesce(nullif(trim(i.vendedor_nome), ''), 'Sem vendedor') as vendedor,
      coalesce(i.referrer_name, '') as indicador, coalesce(i.referred_name, '') as indicado,
      coalesce(i.status, 'Pendente') as comissao_situacao,
      case when i.lead_id is null or x.id is null then 'Sem lead' when x.estado = 'ganho' then 'Virou cliente'
           when x.estado in ('perdido', 'desqualificado') then 'Não fechou' else 'Em negociação' end as venda,
      case when x.estado = 'ganho' then x.valor_card else 0 end as valor_venda,
      case
        when coalesce(i.commission_value, 0) > 0 then i.commission_value
        when f.id is null then 0
        when f.commission_type = 'fixo' then coalesce(f.commission_rate, 0)
        when x.estado = 'ganho' then round(x.valor_card * coalesce(f.commission_rate, 0) / 100.0, 2)
        else 0 end as comissao
    from indicacoes i
    left join afiliados f on f.id = i.affiliate_id and f.tenant_id = p_tenant
    left join b x on x.id::text = i.lead_id
    where i.tenant_id = p_tenant and i.arquivado_em is null and coalesce(i.status, '') <> 'Cancelada'
      and (p_filial is null or p_principal or x.id is not null)
      and coalesce(i.date_indicated, (i.created_at at time zone 'America/Sao_Paulo')::date) between p_ini and p_fim
  )
  select jsonb_build_array(
    relatorios.aba('vendas-vazamentos', 'Vazamentos de Receita',
      jsonb_build_array(
        relatorios.card('Receita potencial subaproveitada', (select coalesce(sum(valor), 0) from grupos), 'moeda', 'situação de agora',
          exists (select 1 from grupos)),
        relatorios.card('Casos encontrados', (select coalesce(sum(qtd), 0) from grupos), 'numero')),
      '[]',
      jsonb_build_array(
        relatorios.tabela('Por motivo', relatorios.colunas('motivo|Motivo', 'qtd|Casos|numero', 'valor|Valor|moeda'),
          (select jsonb_agg(to_jsonb(x)) from (select motivo, qtd, valor from grupos order by valor desc) x)),
        relatorios.tabela('Negócios', relatorios.colunas('motivo|Motivo', 'nome|Nome', 'vendedor|Vendedor', 'etapa|Etapa', 'dias|Dias|numero', 'valor|Valor|moeda'),
          (select jsonb_agg(to_jsonb(x)) from (select motivo, nome, vendedor, etapa, dias, valor from vaz where motivo is not null order by valor desc, dias desc limit 100) x),
          (select count(*) from vaz where motivo is not null)),
        relatorios.tabela('Propostas sem retomada', relatorios.colunas('titulo|Proposta', 'cliente|Cliente', 'vendedor|Vendedor', 'dias|Dias|numero', 'valor|Valor|moeda'),
          (select jsonb_agg(to_jsonb(x)) from (select titulo, cliente, vendedor, dias, valor from prop where situacao = 'Enviada' and dias > 5 order by valor desc limit 100) x)),
        relatorios.tabela('Clientes com risco de churn', relatorios.colunas('titulo|Contrato', 'mrr|Mensal|moeda'),
          (select jsonb_agg(to_jsonb(x)) from (select titulo, mrr from ct where situacao = 'Inadimplente' order by mrr desc limit 100) x))),
      'Retrato de agora: não depende do período escolhido.'),

    relatorios.aba('vendas-oportunidades', 'Oportunidades priorizadas',
      jsonb_build_array(
        relatorios.card('Oportunidades abertas', (select count(*) from op), 'numero', 'cadastradas no período'),
        relatorios.card('Prioritárias', (select count(*) from op where situacao in ('Estagnada', 'Em risco')), 'numero'),
        relatorios.card('Estagnadas', (select count(*) from op where situacao = 'Estagnada'), 'numero', 'mais de 10 dias paradas',
          exists (select 1 from op where situacao = 'Estagnada')),
        relatorios.card('Nota média', (select coalesce(round(avg(nota)), 0) from op), 'numero', 'de 0 a 100')),
      '[]',
      jsonb_build_array(
        relatorios.tabela('Fila de prioridade', relatorios.colunas('nome|Nome', 'vendedor|Vendedor', 'etapa|Etapa', 'situacao|Situação', 'recomendacao|O que fazer', 'nota|Nota|numero', 'parado|Dias parado|numero', 'valor|Valor|moeda'),
          (select jsonb_agg(to_jsonb(x) order by x.valor * x.nota desc) from (
            select nome, vendedor, etapa, situacao,
              case situacao when 'Estagnada' then 'Intervenção imediata' when 'Em risco' then 'Retomar contato' when 'Quente' then 'Acelerar fechamento' else 'Nova retomada' end as recomendacao,
              nota, parado, valor_card as valor
            from op order by valor_card * nota desc limit 100) x),
          (select count(*) from op))),
      ''),

    (select relatorios.aba('vendas-previsao', 'Previsão & Decisão',
      jsonb_build_array(
        relatorios.card('Previsão de receita (90 dias)', round(mrr + ponderado, 2), 'moeda', 'cenário base'),
        relatorios.card('Cenário conservador', round(mrr + ponderado * 0.6, 2), 'moeda'),
        relatorios.card('Cenário otimista', round(mrr + pipeline * 0.6, 2), 'moeda'),
        relatorios.card('Receita mensal atual (MRR)', mrr, 'moeda')),
      '[]',
      jsonb_build_array(
        relatorios.tabela('Indicadores', relatorios.colunas('indicador|Indicador', 'valor|Valor'),
          jsonb_build_array(
            jsonb_build_object('indicador', 'Conversão de proposta em fechamento', 'valor',
              replace((select relatorios.pct(count(*) filter (where situacao = 'Aceita'), count(*)) from prop)::text, '.', ',') || '%'),
            jsonb_build_object('indicador', 'Leads qualificados abertos (nota acima de 60)', 'valor', (select count(*) from op where nota > 60)::text),
            jsonb_build_object('indicador', 'Ticket médio dos negócios fechados', 'valor',
              relatorios.valor_texto(case when vendas > 0 then round(contratado / vendas, 2) else 0 end, 'moeda')),
            jsonb_build_object('indicador', 'Oportunidades paradas há mais de 30 dias', 'valor', (select count(*) from op where parado > 30)::text))),
        relatorios.tabela('Maior chance de fechar', relatorios.colunas('nome|Nome', 'vendedor|Vendedor', 'etapa|Etapa', 'nota|Nota|numero', 'valor|Valor|moeda'),
          (select jsonb_agg(to_jsonb(x)) from (select nome, vendedor, etapa, nota, valor_card as valor from op order by nota desc, valor_card desc limit 6) x))),
      'Simulação sobre os dados atuais, não é promessa de resultado.') from prev),

    relatorios.aba('vendas-indicacoes', 'Parcerias e Indicações',
      jsonb_build_array(
        relatorios.card('Indicações', (select count(*) from ind), 'numero', 'no período'),
        relatorios.card('Viraram clientes', (select count(*) from ind where venda = 'Virou cliente'), 'numero'),
        relatorios.card('Valor vendido', (select coalesce(sum(valor_venda), 0) from ind), 'moeda'),
        relatorios.card('Comissões a pagar', (select coalesce(sum(comissao), 0) from ind where comissao_situacao <> 'Paga'), 'moeda', 'pendentes e aprovadas')),
      '[]',
      jsonb_build_array(
        relatorios.tabela('Por vendedor e indicador', relatorios.colunas('vendedor|Vendedor', 'indicador|Indicador', 'indicados|Indicados|numero', 'vendas|Vendas|numero', 'valor|Valor vendido|moeda', 'comissao|Comissão|moeda'),
          (select jsonb_agg(to_jsonb(x)) from (select vendedor, indicador, count(*) as indicados, count(*) filter (where venda = 'Virou cliente') as vendas,
             sum(valor_venda) as valor, sum(comissao) as comissao from ind group by 1, 2 order by 5 desc, 4 desc, 3 desc limit 100) x)),
        relatorios.tabela('Comissões por situação', relatorios.colunas('situacao|Situação', 'qtd|Indicações|numero', 'valor|Comissão|moeda'),
          (select jsonb_agg(to_jsonb(x)) from (select comissao_situacao as situacao, count(*) as qtd, sum(comissao) as valor from ind group by 1 order by 3 desc) x)),
        relatorios.tabela('Indicados', relatorios.colunas('data|Data|data', 'indicado|Indicado', 'indicador|Indicador', 'vendedor|Vendedor', 'venda|Venda', 'comissao_situacao|Comissão', 'comissao|Valor|moeda'),
          (select jsonb_agg(to_jsonb(x)) from (select data, indicado, indicador, vendedor, venda, comissao_situacao, comissao from ind order by data desc nulls last limit 200) x),
          (select count(*) from ind))),
      '')
  )
$$;
grant execute on function relatorios.vendas_receita(uuid, date, date, text, boolean, date) to authenticated, service_role;

-- A função antiga de Vendas passa a se chamar vendas_base (só na primeira vez).
do $$
begin
  if to_regprocedure('relatorios.vendas_base(uuid,date,date,text,boolean,date)') is null then
    alter function relatorios.vendas(uuid, date, date, text, boolean, date) rename to vendas_base;
  end if;
end $$;

-- Vendas = abas antigas + novas. Se as novas falharem, as antigas continuam saindo.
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
  return v;
end $$;
grant execute on function relatorios.vendas(uuid, date, date, text, boolean, date) to authenticated, service_role;
