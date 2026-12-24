-- Desfaz 20270109: volta a criar uma OS por negócio e regra, sem conferir o cliente.
create or replace function public.criar_os_automacao(p_tenant_id uuid, p_departamento_id uuid, p_titulo text, p_descricao text, p_origem_tipo text, p_origem_id text, p_cliente_nome text)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_funil record; v_etapa jsonb; v_etapa_id text; v_id uuid;
begin
  select id into v_id from public.ordens_servico where tenant_id = p_tenant_id and origem_tipo = p_origem_tipo and origem_id = p_origem_id;
  if v_id is not null then return v_id; end if;

  select id, etapas into v_funil from public.os_funis
    where departamento_id = p_departamento_id and ativo = true order by padrao desc, created_at limit 1;
  if v_funil.id is null then return null; end if;

  select e into v_etapa from jsonb_array_elements(v_funil.etapas) e where e->>'tipo' = 'aberta' limit 1;
  if v_etapa is null then select e into v_etapa from jsonb_array_elements(v_funil.etapas) e limit 1; end if;
  if v_etapa is null then return null; end if;
  v_etapa_id := v_etapa->>'id';

  insert into public.ordens_servico (tenant_id, titulo, descricao, status, prioridade, cliente_nome, data_abertura, departamento_id, funil_id, etapa_id, origem_tipo, origem_id)
  values (p_tenant_id, p_titulo, p_descricao, 'Aberta', 'Normal', p_cliente_nome, current_date, p_departamento_id, v_funil.id, v_etapa_id, p_origem_tipo, p_origem_id)
  returning id into v_id;
  return v_id;
exception when others then
  -- Nunca derruba a transação real (update do lead/OS) por causa disso.
  return null;
end;
$function$;
