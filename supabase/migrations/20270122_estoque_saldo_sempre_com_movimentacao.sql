-- Estoque: o saldo (products."currentStock") só muda junto de uma linha em estoque_movimentacoes.
--
-- Achados da auditoria do estoque do PDV (29/12):
--  1. Editar o produto gravava o saldo direto, sem movimentação (saldo 28 com movimentações somando -2).
--  2. Proposta aceita baixava o estoque sem registrar movimentação, sem conferir saldo e sem devolver
--     se a proposta deixasse de estar aceita (saldo -5 com zero movimentações).
--  3. registrar_movimentacao_estoque aceitava quantidade negativa chamada direto.
--
-- Como fica:
--  * As funções que já registram movimentação (venda, estorno, nota de entrada, ajuste manual) avisam o banco
--    com set_config('spy.mov_ok', '1', true) enquanto mexem no saldo.
--  * Qualquer outra alteração de saldo (formulário do produto, importação, etc.) continua funcionando, mas um
--    gatilho grava sozinho a movimentação 'ajuste' com a diferença. O saldo nunca mais muda sem rastro.
--  * A proposta aceita passa a registrar movimentação e a devolver o estoque se sair de "Aceita".
-- Aditiva: não apaga nem altera dados existentes (sem backfill dos saldos antigos que já não batem).

-- ─── 1. Gatilho: toda mudança de saldo sem movimentação ganha uma movimentação 'ajuste' ──────────────────────
create or replace function public.products_saldo_com_movimentacao()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_delta integer;
begin
  if coalesce(current_setting('spy.mov_ok', true), '') = '1' then
    return NEW;
  end if;
  if NEW.tenant_id is null then
    return NEW;
  end if;

  if TG_OP = 'INSERT' then
    v_delta := coalesce(NEW."currentStock", 0);
    if v_delta <> 0 then
      insert into estoque_movimentacoes (tenant_id, product_id, tipo, quantidade, motivo, created_by)
      values (NEW.tenant_id, NEW.id, 'ajuste', v_delta, 'Saldo inicial do cadastro', auth.uid());
    end if;
  else
    v_delta := coalesce(NEW."currentStock", 0) - coalesce(OLD."currentStock", 0);
    if v_delta <> 0 then
      insert into estoque_movimentacoes (tenant_id, product_id, tipo, quantidade, motivo, created_by)
      values (NEW.tenant_id, NEW.id, 'ajuste', v_delta, 'Alteração direta do saldo no cadastro do produto', auth.uid());
    end if;
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_products_saldo_com_movimentacao_ins on public.products;
create trigger trg_products_saldo_com_movimentacao_ins
  after insert on public.products
  for each row
  when (coalesce(NEW."currentStock", 0) <> 0)
  execute function public.products_saldo_com_movimentacao();

drop trigger if exists trg_products_saldo_com_movimentacao on public.products;
create trigger trg_products_saldo_com_movimentacao
  after update of "currentStock" on public.products
  for each row
  when (OLD."currentStock" is distinct from NEW."currentStock")
  execute function public.products_saldo_com_movimentacao();

-- ─── 2. Ajuste manual: valida a quantidade e avisa o gatilho ─────────────────────────────────────────────────
create or replace function public.registrar_movimentacao_estoque(p_product_id uuid, p_tipo text, p_quantidade integer, p_motivo text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_product record;
  v_delta integer;
begin
  if p_tipo not in ('entrada','saida','ajuste') then
    raise exception 'Tipo de movimentação inválido: %', p_tipo;
  end if;
  if p_quantidade is null then
    raise exception 'Informe a quantidade.';
  end if;
  if p_tipo in ('entrada','saida') and p_quantidade <= 0 then
    raise exception 'A quantidade de % precisa ser maior que zero.', p_tipo;
  end if;
  if p_tipo = 'ajuste' and p_quantidade < 0 then
    raise exception 'O novo saldo do ajuste não pode ser negativo.';
  end if;

  select * into v_product from products where id = p_product_id for update;
  if v_product.id is null then
    raise exception 'Produto não encontrado.';
  end if;
  if not has_tenant_access(v_product.tenant_id) then
    raise exception 'Sem permissão para este produto.';
  end if;

  if p_tipo = 'entrada' then
    v_delta := p_quantidade;
  elsif p_tipo = 'saida' then
    if coalesce(v_product."currentStock", 0) < p_quantidade then
      raise exception 'Estoque insuficiente.';
    end if;
    v_delta := -p_quantidade;
  else
    -- ajuste: p_quantidade é o novo valor absoluto do estoque
    v_delta := p_quantidade - coalesce(v_product."currentStock", 0);
  end if;

  perform set_config('spy.mov_ok', '1', true);
  update products set "currentStock" = coalesce("currentStock", 0) + v_delta where id = p_product_id;
  insert into estoque_movimentacoes (tenant_id, product_id, tipo, quantidade, motivo, created_by)
  values (v_product.tenant_id, p_product_id, p_tipo, v_delta, p_motivo, auth.uid());
  perform set_config('spy.mov_ok', '', true);

  return jsonb_build_object('success', true, 'novo_estoque', coalesce(v_product."currentStock", 0) + v_delta);
end;
$$;

-- ─── 3. Venda: mesma função de hoje, só avisando o gatilho ───────────────────────────────────────────────────
create or replace function public.finalizar_venda(p_venda_id uuid, p_permitir_sem_estoque boolean default false, p_prazo_dias integer default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_venda record;
  v_item record;
  v_estoque_atual integer;
  v_total numeric := 0;
  v_finance_id text;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_cliente_ok boolean;
  v_rotulo text;
begin
  select * into v_venda from vendas where id = p_venda_id for update;
  if v_venda.id is null then
    raise exception 'Venda não encontrada.';
  end if;
  if not has_tenant_access(v_venda.tenant_id) then
    raise exception 'Sem permissão para esta venda.';
  end if;
  if v_venda.status <> 'aberta' then
    raise exception 'Venda já processada ou cancelada.';
  end if;

  perform set_config('spy.mov_ok', '1', true);

  for v_item in select * from venda_items where venda_id = p_venda_id and tenant_id = v_venda.tenant_id loop
    if v_item.quantidade is null or v_item.quantidade <= 0 then
      raise exception 'Quantidade inválida para o produto %.', v_item.product_name;
    end if;
    if v_item.product_id is null then
      v_total := v_total + (v_item.quantidade * v_item.preco_unitario);
      continue;
    end if;

    select "currentStock" into v_estoque_atual from products
      where id = v_item.product_id and tenant_id = v_venda.tenant_id for update;
    if not found then
      raise exception 'Produto não encontrado: %.', v_item.product_name;
    end if;
    if not coalesce(p_permitir_sem_estoque, false) and coalesce(v_estoque_atual, 0) < v_item.quantidade then
      raise exception 'Estoque insuficiente para o produto %.', v_item.product_name;
    end if;
    update products set "currentStock" = coalesce("currentStock", 0) - v_item.quantidade
      where id = v_item.product_id and tenant_id = v_venda.tenant_id;
    insert into estoque_movimentacoes (tenant_id, product_id, tipo, quantidade, motivo, referencia_venda_id, created_by)
    values (v_venda.tenant_id, v_item.product_id, 'venda', -v_item.quantidade, 'Baixa automática por venda', p_venda_id, auth.uid());
    v_total := v_total + (v_item.quantidade * v_item.preco_unitario);
  end loop;

  if v_total <= 0 then
    raise exception 'Venda sem itens — nada a finalizar.';
  end if;

  v_cliente_ok := v_venda.cliente_id is not null
    and exists (select 1 from clientes where id = v_venda.cliente_id::text and tenant_id = v_venda.tenant_id);
  v_rotulo := coalesce('#' || lpad(v_venda.numero::text, 4, '0'), '#' || substr(p_venda_id::text, 1, 8));

  v_finance_id := 'venda_' || replace(p_venda_id::text, '-', '');
  insert into finance_entries (
    id, tenant_id, description, category, status, value, type, date,
    payment_method, contato_id, counterparty, numero_documento, created_at
  ) values (
    v_finance_id, v_venda.tenant_id,
    'Venda ' || v_rotulo || coalesce(' · ' || nullif(v_venda.cliente_nome, ''), ''),
    'Vendas',
    case when p_prazo_dias is not null then 'A Vencer' else 'Pago' end,
    v_total, 'Receber',
    to_char(case when p_prazo_dias is not null then v_hoje + p_prazo_dias else v_hoje end, 'YYYY-MM-DD'),
    v_venda.forma_pagamento,
    case when v_cliente_ok then v_venda.cliente_id::text else null end,
    v_venda.cliente_nome,
    v_venda.numero::text,
    now()
  );

  update vendas
    set status = 'paga',
        valor_total = v_total,
        paid_at = case when p_prazo_dias is null then now() else null end,
        finance_entry_id = v_finance_id
    where id = p_venda_id;

  perform set_config('spy.mov_ok', '', true);
  return jsonb_build_object('success', true, 'venda_id', p_venda_id, 'numero', v_venda.numero, 'valor_total', v_total);
end;
$$;

-- ─── 4. Estorno: mesma função de hoje, só avisando o gatilho ─────────────────────────────────────────────────
create or replace function public.estornar_venda(p_venda_id uuid, p_motivo text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_venda record;
  v_item record;
  v_fin record;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_rotulo text;
begin
  select * into v_venda from vendas where id = p_venda_id for update;
  if v_venda.id is null then
    raise exception 'Venda não encontrada.';
  end if;
  if not has_tenant_access(v_venda.tenant_id) then
    raise exception 'Sem permissão para esta venda.';
  end if;
  if v_venda.externo_sistema is not null then
    raise exception 'Vendas importadas do ERP não podem ser estornadas pelo PDV.';
  end if;
  if v_venda.status <> 'paga' then
    raise exception 'Esta venda já foi estornada ou não está paga.';
  end if;

  v_rotulo := coalesce('#' || lpad(v_venda.numero::text, 4, '0'), '#' || substr(p_venda_id::text, 1, 8));

  perform set_config('spy.mov_ok', '1', true);

  for v_item in select product_id, quantidade from venda_items
    where venda_id = p_venda_id and tenant_id = v_venda.tenant_id and product_id is not null loop
    update products set "currentStock" = coalesce("currentStock", 0) + v_item.quantidade
      where id = v_item.product_id and tenant_id = v_venda.tenant_id;
    insert into estoque_movimentacoes (tenant_id, product_id, tipo, quantidade, motivo, referencia_venda_id, created_by)
    values (v_venda.tenant_id, v_item.product_id, 'entrada', v_item.quantidade, 'Estorno da venda ' || v_rotulo, p_venda_id, auth.uid());
  end loop;

  perform set_config('spy.mov_ok', '', true);

  if v_venda.finance_entry_id is not null then
    select * into v_fin from finance_entries where id = v_venda.finance_entry_id and tenant_id = v_venda.tenant_id;
    if found then
      if v_fin.status in ('Pago', 'Recebido') then
        insert into finance_entries (
          id, tenant_id, description, category, status, value, type, date,
          payment_method, counterparty, numero_documento, created_at
        ) values (
          'estorno_' || replace(p_venda_id::text, '-', ''), v_venda.tenant_id,
          'Estorno da venda ' || v_rotulo || coalesce(' · ' || nullif(v_venda.cliente_nome, ''), ''),
          'Estornos', 'Pago', v_fin.value, 'Pagar', to_char(v_hoje, 'YYYY-MM-DD'),
          v_fin.payment_method, v_fin.counterparty, v_venda.numero::text, now()
        )
        on conflict (id) do nothing;
      else
        delete from finance_entries where id = v_fin.id and tenant_id = v_venda.tenant_id;
      end if;
    end if;
  end if;

  update vendas
    set status = 'cancelada', cancelada_em = now(), cancelada_motivo = nullif(btrim(p_motivo), '')
    where id = p_venda_id;

  update varejo_pedidos set status = 'Cancelado'
    where venda_id = p_venda_id and tenant_id = v_venda.tenant_id;

  insert into pdv_auditoria (tenant_id, venda_id, acao, usuario_id, usuario_nome, motivo, detalhes)
  values (
    v_venda.tenant_id, p_venda_id, 'estornar_venda', auth.uid(),
    (select name from users where id = auth.uid()),
    nullif(btrim(p_motivo), ''),
    jsonb_build_object('numero', v_venda.numero, 'valor_total', v_venda.valor_total, 'cliente', v_venda.cliente_nome)
  );

  return jsonb_build_object('success', true, 'venda_id', p_venda_id, 'numero', v_venda.numero);
end;
$$;

-- ─── 5. Nota de entrada: mesma função de hoje, só avisando o gatilho ─────────────────────────────────────────
create or replace function public.lancar_nota_entrada_estoque(p_nota_id uuid, p_atualizar_custo boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_nota record;
  v_item record;
  v_prod record;
  v_qtd integer;
  v_itens integer := 0;
  v_unidades integer := 0;
begin
  select * into v_nota from notas_entrada where id = p_nota_id for update;
  if v_nota.id is null then raise exception 'Nota não encontrada.'; end if;
  if not has_tenant_access(v_nota.tenant_id) then raise exception 'Sem permissão para esta nota.'; end if;
  if v_nota.status = 'Cancelada' then raise exception 'Nota cancelada não pode dar entrada no estoque.'; end if;
  if v_nota.status = 'No estoque' then raise exception 'Esta nota já deu entrada no estoque.'; end if;

  if not exists (select 1 from nota_entrada_itens where nota_id = p_nota_id) then
    raise exception 'A nota não tem itens.';
  end if;

  for v_item in select * from nota_entrada_itens where nota_id = p_nota_id order by numero_item loop
    if v_item.product_id is null then
      raise exception 'O item % (%) ainda não está ligado a um produto.', v_item.numero_item, v_item.descricao;
    end if;
    if coalesce(v_item.qtd_estoque, 0) <= 0 or v_item.qtd_estoque <> trunc(v_item.qtd_estoque) then
      raise exception 'O item % (%) precisa de uma quantidade de entrada inteira e maior que zero.', v_item.numero_item, v_item.descricao;
    end if;
  end loop;

  perform set_config('spy.mov_ok', '1', true);

  for v_item in select * from nota_entrada_itens where nota_id = p_nota_id order by numero_item loop
    select * into v_prod from products where id = v_item.product_id and tenant_id = v_nota.tenant_id for update;
    if v_prod.id is null then
      raise exception 'O produto do item % não existe neste ambiente.', v_item.numero_item;
    end if;
    v_qtd := v_item.qtd_estoque::integer;

    update products
       set "currentStock" = coalesce("currentStock", 0) + v_qtd,
           cost = case when p_atualizar_custo and v_item.valor_total > 0 then round(v_item.valor_total / v_qtd, 2) else cost end
     where id = v_item.product_id;

    insert into estoque_movimentacoes (tenant_id, product_id, tipo, quantidade, motivo, created_by, referencia_nota_id)
    values (v_nota.tenant_id, v_item.product_id, 'entrada', v_qtd,
            'NF ' || coalesce(v_nota.numero, 's/n') || coalesce(' — ' || v_nota.fornecedor_nome, ''), auth.uid(), p_nota_id);

    update nota_entrada_itens set estoque_lancado = true where id = v_item.id;
    v_itens := v_itens + 1;
    v_unidades := v_unidades + v_qtd;
  end loop;

  perform set_config('spy.mov_ok', '', true);

  update notas_entrada
     set status = 'No estoque', stock_posted_at = now(), erro_mensagem = null,
         data_entrada = coalesce(data_entrada, current_date)
   where id = p_nota_id;

  return jsonb_build_object('success', true, 'itens', v_itens, 'unidades', v_unidades);
end;
$$;

-- ─── 6. Proposta aceita: registra a movimentação e devolve o estoque se deixar de estar aceita ───────────────
-- Não bloqueia por falta de saldo (o cliente já aceitou): baixa e deixa o rastro. O saldo pode ficar negativo e
-- a movimentação mostra de onde veio.
create or replace function public.baixar_estoque_proposta_aceita()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_item record;
  v_sinal integer;
  v_motivo text;
begin
  if NEW.status = 'Aceita' and OLD.status is distinct from 'Aceita' then
    v_sinal := -1;
    v_motivo := 'Baixa por proposta aceita';
  elsif OLD.status = 'Aceita' and NEW.status is distinct from 'Aceita' then
    v_sinal := 1;
    v_motivo := 'Devolução: a proposta deixou de estar aceita';
  else
    return NEW;
  end if;

  perform set_config('spy.mov_ok', '1', true);

  for v_item in
    select pi.product_id, sum(pi.quantidade)::integer as qtd
      from public.proposal_items pi
      join public.products p on p.id = pi.product_id and p.tenant_id = NEW.tenant_id
     where pi.proposal_id = NEW.id
       and pi.tenant_id = NEW.tenant_id
       and pi.product_id is not null
       and pi.quantidade > 0
     group by pi.product_id
  loop
    update public.products
       set "currentStock" = coalesce("currentStock", 0) + (v_sinal * v_item.qtd)
     where id = v_item.product_id and tenant_id = NEW.tenant_id;
    insert into public.estoque_movimentacoes (tenant_id, product_id, tipo, quantidade, motivo, created_by)
    values (NEW.tenant_id, v_item.product_id, case when v_sinal < 0 then 'saida' else 'entrada' end,
            v_sinal * v_item.qtd, v_motivo || ' ' || coalesce(NEW.titulo, NEW.id::text), auth.uid());
  end loop;

  perform set_config('spy.mov_ok', '', true);
  return NEW;
end;
$$;
