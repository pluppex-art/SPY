-- NÃO APLICADA (23/12/2026): aguarda autorização, porque o banco é o mesmo da homologação e da produção.
-- Trava de Ganho no banco: negócio ganho (status Fechado/Ganho/Ganhou, ou na coluna Ganho) não sai de Ganho por nenhum
-- caminho (tela, n8n, integração, SQL) sem justificativa. Quem pode: administrador/gestor da empresa, com a marca
-- customFields.saidaGanho = {motivo (8+ letras), por, tipo, em}. Exceção: tipo 'venda_desfeita' (proposta excluída),
-- que qualquer usuário logado faz pela tela. A marca vira registro permanente em customFields.historico_saidas_ganho
-- (de/para de status e etapa, usuário, quando) e sai de saidaGanho, então a próxima saída exige nova justificativa.
-- Só vale para empresas com app_settings 'trava_ganho_justificada' = {"ativa": true}; esta migração liga só o SPY | IA.
-- Manutenção por SQL: dentro da transação, `select set_config('spy.permitir_saida_ganho','on',true)` libera.
-- Desfazer: supabase/rollbacks/20270110_leads_trava_saida_ganho_desfazer.sql

create or replace function public.leads_trava_saida_ganho()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  etapa_old text; etapa_new text; ganho_old boolean; saiu boolean; marca jsonb; motivo text; ok boolean;
  ganhos text[] := array['Fechado','Ganho','Ganhou'];
begin
  if TG_OP <> 'UPDATE' then return NEW; end if;
  if NEW.status is not distinct from OLD.status and NEW."stageId" is not distinct from OLD."stageId" then return NEW; end if;
  if not exists (
    select 1 from public.app_settings s
    where s.tenant_id = NEW.tenant_id and s.key = 'trava_ganho_justificada' and s.value->>'ativa' = 'true'
  ) then return NEW; end if;
  if coalesce(current_setting('spy.permitir_saida_ganho', true), '') = 'on' then return NEW; end if;

  select f.etapas[nullif(regexp_replace(OLD."stageId", '^.*-', ''), '')::int + 1] into etapa_old
    from crm_funis f where f.tenant_id = OLD.tenant_id and OLD."stageId" like f.id || '-%' limit 1;
  select f.etapas[nullif(regexp_replace(NEW."stageId", '^.*-', ''), '')::int + 1] into etapa_new
    from crm_funis f where f.tenant_id = NEW.tenant_id and NEW."stageId" like f.id || '-%' limit 1;

  ganho_old := OLD.status = any (ganhos) or coalesce(etapa_old ~* 'ganho', false);
  if not ganho_old then return NEW; end if;

  saiu := not (NEW.status = any (ganhos))
       or (coalesce(etapa_old ~* 'ganho', false)
           and NEW."stageId" is distinct from OLD."stageId"
           and not coalesce(etapa_new ~* 'ganho', false));
  if not saiu then return NEW; end if;

  marca := NEW."customFields"->'saidaGanho';
  motivo := btrim(coalesce(marca->>'motivo', ''));
  ok := coalesce(jsonb_typeof(marca) = 'object' and length(motivo) >= 8 and (
          (marca->>'tipo' = 'venda_desfeita' and auth.uid() is not null)
          or coalesce(public.is_tenant_admin_or_master(), false)
        ), false);
  if not ok then
    raise exception 'leads: negócio ganho não sai de Ganho sem justificativa de administrador' using errcode = '42501';
  end if;

  NEW."customFields" := (NEW."customFields" - 'saidaGanho') || jsonb_build_object(
    'historico_saidas_ganho',
    coalesce(OLD."customFields"->'historico_saidas_ganho', '[]'::jsonb) || jsonb_build_array(
      marca || jsonb_build_object(
        'de_status', OLD.status, 'de_etapa', OLD."stageId", 'para_status', NEW.status, 'para_etapa', NEW."stageId",
        'usuario_id', auth.uid(), 'registrado_em', now())));
  return NEW;
end;
$function$;

drop trigger if exists trg_00_leads_trava_saida_ganho on public.leads;
create trigger trg_00_leads_trava_saida_ganho
  before update of status, "stageId" on public.leads
  for each row execute function public.leads_trava_saida_ganho();

-- Liga só o SPY | IA. As demais empresas seguem como estavam até a configuração ser ligada.
insert into public.app_settings (id, tenant_id, key, value)
values (gen_random_uuid()::text, '27ef95ee-84dd-499e-9f25-cd9baecb5fe4', 'trava_ganho_justificada', '{"ativa": true}'::jsonb)
on conflict do nothing;
