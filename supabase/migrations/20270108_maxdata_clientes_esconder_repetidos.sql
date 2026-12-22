-- APLICADA em 23/12/2026 (banco compartilhado; a marcação rodou uma vez). Desfazer: ver o arquivo em rollbacks.
--
-- Clientes finais da Max Data (maxdata_clientes) repetidos: em 22/12, na Casa São Paulo, 3.072 grupos de
-- 75.587 cadastros repetem o CPF/CNPJ (1.090 deles entre as duas conexões, "estoque" e "notas").
-- A tabela é espelho da Max Data e a sincronização regrava tudo por (tenant, fonte, externo_id), então apagar
-- não resolve: voltaria na próxima rodada. Em vez de apagar, marcamos o repetido e as telas escondem.
--
--   repetido_fonte : repete outro cadastro DA MESMA conexão (esconde em qualquer visão)
--   repetido_geral : repete outro cadastro de QUALQUER conexão (esconde só na visão "todas as conexões")
--
-- Regra de "repetido": mesmo CPF/CNPJ (11 ou 14 dígitos, sem dígito repetido tipo 00000000000) E mesmo primeiro
-- nome. Documento igual com primeiro nome diferente fica como está (são 747 grupos: família/empresa dividindo o
-- documento), para não esconder pessoa diferente. Fica visível o cadastro da conexão principal ("estoque"),
-- depois o mais antigo. Nada é apagado; vendas e ligações com a Max Data seguem nos cadastros originais.
--
-- A função é chamada no fim da sincronização de clientes (server/maxdataSync.ts) e roda agora uma vez.
-- Desfazer: supabase/rollbacks/20270108_maxdata_clientes_esconder_repetidos_desfazer.sql

set local lock_timeout = '5s';

alter table public.maxdata_clientes
  add column if not exists repetido_fonte boolean not null default false,
  add column if not exists repetido_geral boolean not null default false;

create index if not exists maxdata_clientes_visiveis on public.maxdata_clientes (tenant_id, repetido_geral, repetido_fonte);

create or replace function public.marcar_repetidos_maxdata_clientes(p_tenant uuid default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  with base as (
    select id, tenant_id, externo_sistema, created_at,
           regexp_replace(coalesce(documento,''), '\D', '', 'g') doc,
           split_part(lower(translate(trim(coalesce(name,'')),'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc')), ' ', 1) pn
      from public.maxdata_clientes
     where (p_tenant is null or tenant_id = p_tenant)
  ), valido as (
    select * from base
     where length(doc) in (11,14) and doc !~ '^(\d)\1+$' and pn <> ''
  ), ranq as (
    select id,
           row_number() over (partition by tenant_id, doc, pn order by (externo_sistema = 'maxdata:estoque') desc, created_at, id) rn_geral,
           row_number() over (partition by tenant_id, doc, pn, externo_sistema order by created_at, id) rn_fonte
      from valido
  ), alvo as (
    select m.id, coalesce(r.rn_geral > 1, false) geral, coalesce(r.rn_fonte > 1, false) fonte
      from public.maxdata_clientes m
      left join ranq r on r.id = m.id
     where (p_tenant is null or m.tenant_id = p_tenant)
  )
  update public.maxdata_clientes m
     set repetido_geral = a.geral, repetido_fonte = a.fonte
    from alvo a
   where a.id = m.id and (m.repetido_geral is distinct from a.geral or m.repetido_fonte is distinct from a.fonte);
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.marcar_repetidos_maxdata_clientes(uuid) from public, anon, authenticated;
grant execute on function public.marcar_repetidos_maxdata_clientes(uuid) to service_role;

select public.marcar_repetidos_maxdata_clientes(null);
