-- NÃO APLICADA (23/12/2026): aguarda autorização, porque o banco é o mesmo da homologação e da produção.
-- Disparos uma vez só. Tirar um negócio de uma etapa e colocar de novo não repete o que a regra já fez:
--  1) Ações das regras (tarefa, notificar, mensagem, api_call): cada ação roda no máximo uma vez por regra e origem
--     (negócio:regra). Conta pela tabela automacao_disparos_feitos (chave única, inserida na mesma transação da ação,
--     então se a regra falhar no meio nada fica marcado e dá para repetir). crm_update, mover_funil e criar_os já são
--     seguras (mesmo resultado se repetidas) e seguem como estavam.
--  2) Aviso ao agente de implementação (n8n) quando o negócio entra no funil de implementação: uma vez por negócio.
--     A senha do webhook sai do corpo da função e passa para o vault (secret 'n8n_implementacao_webhook_secret'),
--     copiada do próprio texto da função antiga, sem aparecer em arquivo nem em log.
-- Desfazer: supabase/rollbacks/20270111_disparos_uma_vez_so_desfazer.sql

create table if not exists public.automacao_disparos_feitos (
  chave text primary key,
  tenant_id uuid,
  criado_em timestamptz not null default now()
);
alter table public.automacao_disparos_feitos enable row level security; -- sem política: só as funções (security definer) mexem
revoke all on public.automacao_disparos_feitos from anon, authenticated;

-- 1) Ações das regras, uma vez só por regra e origem.
create or replace function public.executar_automacao_connection(p_connection_id uuid, p_tenant_id uuid, p_departamento_id uuid, p_nome_conexao text, p_origem_tipo text, p_origem_id text, p_lead_id uuid, p_cliente_nome text, p_os_id uuid DEFAULT NULL::uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_conexao record; v_acao record; v_inicio timestamptz := clock_timestamp();
  v_tem_acoes boolean; v_secret text; v_lead record;
  v_titulo text := coalesce(p_cliente_nome, 'Negócio');
  v_os_id uuid := p_os_id; v_dep uuid; v_novo uuid; v_link text; v_linhas int;
begin
  select * into v_conexao from public.automation_connections where id = p_connection_id;
  if v_conexao.id is null then return; end if;

  if not public.avaliar_condicao_automacao(v_conexao.condicao, p_lead_id) then
    insert into public.automation_connection_execucoes (tenant_id, connection_id, origem_tipo, origem_id, status, duracao_ms)
    values (p_tenant_id, p_connection_id, p_origem_tipo, p_origem_id, 'condicao_nao_atendida', extract(milliseconds from clock_timestamp() - v_inicio)::int);
    return;
  end if;

  select exists(select 1 from public.automation_connection_acoes where connection_id = p_connection_id) into v_tem_acoes;

  if not v_tem_acoes then
    perform public.criar_os_automacao(p_tenant_id, p_departamento_id, v_titulo,
      'Criada automaticamente pela regra "' || p_nome_conexao || '".', p_origem_tipo, p_origem_id, p_cliente_nome);
    insert into public.automation_connection_execucoes (tenant_id, connection_id, origem_tipo, origem_id, status, duracao_ms)
    values (p_tenant_id, p_connection_id, p_origem_tipo, p_origem_id, 'sucesso', extract(milliseconds from clock_timestamp() - v_inicio)::int);
    return;
  end if;

  if p_lead_id is not null then select * into v_lead from public.leads where id = p_lead_id; end if;

  for v_acao in select * from public.automation_connection_acoes where connection_id = p_connection_id order by ordem loop
    -- Ações com efeito que não se desfaz (tarefa, aviso, mensagem, chamada externa): só uma vez por regra e origem.
    if v_acao.tipo in ('tarefa', 'notificar', 'mensagem', 'api_call') then
      insert into public.automacao_disparos_feitos (chave, tenant_id)
      values (p_connection_id || ':' || p_origem_tipo || ':' || p_origem_id || ':' || v_acao.id, p_tenant_id)
      on conflict (chave) do nothing;
      get diagnostics v_linhas = row_count;
      if v_linhas = 0 then continue; end if;
    end if;

    if v_acao.tipo = 'criar_os' then
      v_dep := coalesce((v_acao.config->>'departamento_id')::uuid, p_departamento_id);
      v_novo := public.criar_os_automacao(p_tenant_id, v_dep, v_titulo,
        'Criada automaticamente pela regra "' || p_nome_conexao || '".', p_origem_tipo, p_origem_id, p_cliente_nome);
      if v_novo is not null then v_os_id := v_novo; end if;

    elsif v_acao.tipo = 'tarefa' then
      insert into public.tasks (tenant_id, lead_id, title, description, status, priority, due_date)
      values (p_tenant_id, p_lead_id, public.spy_render_vars(coalesce(v_acao.config->>'titulo', 'Tarefa automática: ' || p_nome_conexao), (case when p_lead_id is not null then to_jsonb(v_lead) else '{}'::jsonb end)),
        public.spy_render_vars(v_acao.config->>'descricao', (case when p_lead_id is not null then to_jsonb(v_lead) else '{}'::jsonb end)), 'A Fazer', coalesce(v_acao.config->>'prioridade', 'Média'),
        case when v_acao.config->>'prazo_dias' is not null then now() + ((v_acao.config->>'prazo_dias')::int || ' days')::interval else null end);

    elsif v_acao.tipo = 'notificar' then
      v_link := case
        when v_os_id is not null then '/app/ordens-servico/' || v_os_id
        when p_lead_id is not null then '/app/crm/pipeline?leadId=' || p_lead_id
        else null end;
      insert into public.notifications (tenant_id, user_id, title, description, type, link_url)
      select p_tenant_id, u.id, public.spy_render_vars(coalesce(v_acao.config->>'titulo', 'Automação disparada'), (case when p_lead_id is not null then to_jsonb(v_lead) else '{}'::jsonb end)),
        public.spy_render_vars(coalesce(v_acao.config->>'mensagem', p_nome_conexao || ' — ' || v_titulo), (case when p_lead_id is not null then to_jsonb(v_lead) else '{}'::jsonb end)), 'automation', v_link
      from public.users u
      where u.tenant_id = p_tenant_id and coalesce(u.active, true) = true
        and (v_acao.config->>'destinatario_id' is null or u.id = (v_acao.config->>'destinatario_id')::uuid);

    elsif v_acao.tipo = 'crm_update' and p_lead_id is not null and v_acao.config->>'chave' is not null then
      update public.leads set "customFields" = coalesce("customFields", '{}'::jsonb) || jsonb_build_object(v_acao.config->>'chave', v_acao.config->>'valor')
      where id = p_lead_id;

    elsif v_acao.tipo = 'mover_funil' and p_lead_id is not null and coalesce(v_acao.config->>'pipeline_id', v_acao.config->>'funil_id') is not null then
      update public.leads set "pipelineId" = coalesce(v_acao.config->>'pipeline_id', v_acao.config->>'funil_id'), "stageId" = v_acao.config->>'etapa_id'
      where id = p_lead_id;

    elsif v_acao.tipo = 'mensagem' and p_lead_id is not null and v_lead.phone is not null and v_lead.phone <> '' then
      select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'automation_internal_secret';
      perform net.http_post(
        url := 'https://www.spycrm.com.br/api/automations/enviar-mensagem',
        body := jsonb_build_object('tenantId', p_tenant_id, 'leadId', p_lead_id, 'telefone', v_lead.phone, 'texto', public.spy_render_vars(coalesce(v_acao.config->>'texto', 'Olá! Tudo bem?'), (case when p_lead_id is not null then to_jsonb(v_lead) else '{}'::jsonb end))),
        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || coalesce(v_secret, '')));

    elsif v_acao.tipo = 'api_call' then
      perform public.dispatch_external_integration_event(p_tenant_id, 'Automação: ' || p_nome_conexao,
        jsonb_build_object('conexao', p_nome_conexao, 'origemTipo', p_origem_tipo, 'origemId', p_origem_id, 'clienteNome', p_cliente_nome, 'leadId', p_lead_id));
    end if;
  end loop;

  insert into public.automation_connection_execucoes (tenant_id, connection_id, origem_tipo, origem_id, status, duracao_ms)
  values (p_tenant_id, p_connection_id, p_origem_tipo, p_origem_id, 'sucesso', extract(milliseconds from clock_timestamp() - v_inicio)::int);
exception when others then
  insert into public.automation_connection_execucoes (tenant_id, connection_id, origem_tipo, origem_id, status, duracao_ms, erro)
  values (p_tenant_id, p_connection_id, p_origem_tipo, p_origem_id, 'erro', extract(milliseconds from clock_timestamp() - v_inicio)::int, sqlerrm);
end;
$function$;

-- 2) Aviso ao agente de implementação: senha no vault e uma vez só por negócio.
do $$
declare v_fonte text; v_senha text;
begin
  if not exists (select 1 from vault.secrets where name = 'n8n_implementacao_webhook_secret') then
    select prosrc into v_fonte from pg_proc where proname = 'notify_lead_entrou_implementacao' and pronamespace = 'public'::regnamespace;
    v_senha := (regexp_match(coalesce(v_fonte, ''), 'X-Webhook-Secret''\s*,\s*''([0-9a-fA-F]+)'''))[1];
    if v_senha is not null then
      perform vault.create_secret(v_senha, 'n8n_implementacao_webhook_secret', 'Senha do webhook do agente de implementação (n8n)');
    end if;
  end if;
end $$;

create or replace function public.notify_lead_entrou_implementacao()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_request_id bigint; v_senha text; v_linhas int;
begin
  if NEW."pipelineId" = '6a5bfd557a1' and (OLD."pipelineId" is distinct from NEW."pipelineId") then
    -- Uma vez por negócio: sair e voltar para o funil não avisa o agente de novo.
    insert into public.automacao_disparos_feitos (chave, tenant_id)
    values ('impl_webhook:' || NEW.id, NEW.tenant_id) on conflict (chave) do nothing;
    get diagnostics v_linhas = row_count;
    if v_linhas = 0 then return NEW; end if;

    select decrypted_secret into v_senha from vault.decrypted_secrets where name = 'n8n_implementacao_webhook_secret';
    if v_senha is null then return NEW; end if; -- sem senha no cofre não dispara (e não derruba a atualização do negócio)
    select net.http_post(
      url := 'https://n8n.spycrm.com.br/webhook/spy-agente-implementacao-lead-ganho',
      body := jsonb_build_object(
        'lead_id', NEW.id, 'tenant_id', NEW.tenant_id, 'name', NEW.name, 'company', NEW.company,
        'phone', NEW.phone, 'email', NEW.email, 'productIds', NEW."productIds"),
      headers := jsonb_build_object('Content-Type', 'application/json', 'X-Webhook-Secret', v_senha)
    ) into v_request_id;
  end if;
  return NEW;
end;
$function$;
