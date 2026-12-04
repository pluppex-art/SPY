-- 1) Configurações gerais (tenant_id nulo): só o master altera ou apaga. A leitura continua igual.
-- 2) Preferências da Aurora: cada pessoa liga/desliga as suas, mesmo sem o módulo RH no cargo.
--
-- Desfazer:
--   drop policy globais_so_master_apaga on public.app_settings;
--   drop policy globais_so_master_edita on public.app_settings;
--   e remover de log_module_permission_check() o bloco "preferências da própria pessoa".

create policy globais_so_master_apaga on public.app_settings as restrictive for delete to authenticated
  using (tenant_id is not null or public.usuario_e_master());
create policy globais_so_master_edita on public.app_settings as restrictive for update to authenticated
  using (tenant_id is not null or public.usuario_e_master());

create or replace function public.log_module_permission_check()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
DECLARE
  v_module text := TG_ARGV[0];
  v_tenant_id uuid;
  v_user_id uuid := auth.uid();
  v_role text;
  v_is_master boolean;
  v_modulos text[];
  v_prefs text[] := array['recebe_briefing_diario','aurora_responde_audio','updated_at'];
BEGIN
  SELECT tenant_id, role, is_master INTO v_tenant_id, v_role, v_is_master FROM users WHERE id = v_user_id;
  -- Sem usuario resolvido (chamada via service role/job) ou usuario master
  -- (sempre ignora a gate de cargo, igual ao frontend): nada a bloquear.
  IF v_tenant_id IS NULL OR v_is_master THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  -- preferências da própria pessoa
  IF TG_TABLE_NAME = 'colaboradores' AND TG_OP = 'UPDATE' THEN
    IF (to_jsonb(OLD)->>'tenant_id') = v_tenant_id::text
       AND ((to_jsonb(OLD)->>'user_id') = v_user_id::text
            OR lower(to_jsonb(OLD)->>'email') = (SELECT lower(email::text) FROM users WHERE id = v_user_id))
       AND (to_jsonb(NEW) - v_prefs) = (to_jsonb(OLD) - v_prefs) THEN
      RETURN NEW;
    END IF;
  END IF;
  SELECT modulos INTO v_modulos FROM cargos WHERE nome = v_role AND tenant_id = v_tenant_id;
  -- cargo sem registro ou modulos vazio = sem restricao (mesmo fallback do frontend)
  IF v_modulos IS NOT NULL AND array_length(v_modulos,1) > 0 AND NOT (v_module = ANY(v_modulos)) THEN
    RAISE EXCEPTION 'Acesso negado: seu cargo (%) nao tem permissao para o modulo %.', v_role, v_module
      USING ERRCODE = '42501';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$function$;
