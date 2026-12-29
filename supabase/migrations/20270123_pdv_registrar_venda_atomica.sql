-- PDV: registrar a venda inteira (venda + pagamentos + itens + baixa de estoque + financeiro) numa chamada só.
--
-- Antes a tela fazia 3 inserts separados e depois chamava finalizar_venda. Se um deles falhasse no meio (rede
-- ruim da loja), sobrava uma venda "aberta" órfã, sem itens ou sem pagamento, e ninguém limpava.
-- Agora tudo roda na mesma transação: ou a venda sai completa, ou não sai nada.
-- Aditiva: função nova; finalizar_venda continua como está e é chamada por dentro.

create or replace function public.registrar_venda_pdv(
  p_venda_id uuid,
  p_venda jsonb,
  p_pagamentos jsonb,
  p_itens jsonb,
  p_permitir_sem_estoque boolean default false,
  p_prazo_dias integer default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_tenant uuid := nullif(p_venda->>'tenant_id', '')::uuid;
  v_resultado jsonb;
begin
  if v_tenant is null or not has_tenant_access(v_tenant) then
    raise exception 'Sem permissão para registrar vendas nesta empresa.';
  end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Venda sem itens — nada a registrar.';
  end if;

  insert into vendas (
    id, tenant_id, cliente_nome, cliente_id, valor_desconto, vendedor_id, vendedor_nome,
    operador_nome, valor_recebido, troco, comissao_valor, forma_pagamento, status
  ) values (
    p_venda_id, v_tenant,
    nullif(p_venda->>'cliente_nome', ''),
    nullif(p_venda->>'cliente_id', '')::uuid,
    nullif(p_venda->>'valor_desconto', '')::numeric,
    nullif(p_venda->>'vendedor_id', '')::uuid,
    nullif(p_venda->>'vendedor_nome', ''),
    nullif(p_venda->>'operador_nome', ''),
    nullif(p_venda->>'valor_recebido', '')::numeric,
    nullif(p_venda->>'troco', '')::numeric,
    nullif(p_venda->>'comissao_valor', '')::numeric,
    nullif(p_venda->>'forma_pagamento', ''),
    'aberta'
  );

  if p_pagamentos is not null and jsonb_typeof(p_pagamentos) = 'array' and jsonb_array_length(p_pagamentos) > 0 then
    insert into venda_pagamentos (tenant_id, venda_id, forma, valor)
    select v_tenant, p_venda_id, x.forma, x.valor
      from jsonb_to_recordset(p_pagamentos) as x(forma text, valor numeric);
  end if;

  insert into venda_items (
    tenant_id, venda_id, product_id, product_name, quantidade, preco_unitario, custo_unitario,
    valor_desconto, comissao_vendedor_id, comissao_vendedor_nome, comissao_pct, comissao_valor
  )
  select v_tenant, p_venda_id, x.product_id, x.product_name, x.quantidade, x.preco_unitario, x.custo_unitario,
         x.valor_desconto, x.comissao_vendedor_id, x.comissao_vendedor_nome, x.comissao_pct, x.comissao_valor
    from jsonb_to_recordset(p_itens) as x(
      product_id uuid, product_name text, quantidade integer, preco_unitario numeric, custo_unitario numeric,
      valor_desconto numeric, comissao_vendedor_id uuid, comissao_vendedor_nome text, comissao_pct numeric, comissao_valor numeric
    );

  v_resultado := finalizar_venda(p_venda_id, p_permitir_sem_estoque, p_prazo_dias);
  return v_resultado;
end;
$$;

grant execute on function public.registrar_venda_pdv(uuid, jsonb, jsonb, jsonb, boolean, integer) to authenticated;
