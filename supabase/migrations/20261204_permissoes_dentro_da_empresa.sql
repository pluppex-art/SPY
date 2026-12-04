-- Fecha quatro brechas dentro da própria empresa (varredura de 04/12/2026):
-- apagar usuários, editar colegas, trocar o próprio cargo e alterar dados da empresa.
-- Chamadas do servidor (service role, auth.uid() nulo) continuam livres.
--
-- Desfazer:
--   drop policy so_gestor_apaga on public.users;
--   drop policy so_gestor_edita_colega on public.users;
--   drop policy so_gestor_cadastra on public.colaboradores;
--   drop policy so_gestor_apaga on public.colaboradores;
--   drop policy so_gestor_edita on public.tenants;
--   drop trigger b_guard_users_email on public.users;
--   drop trigger b_guard_colaboradores on public.colaboradores;
--   drop trigger b_guard_tenant_identidade on public.tenants;
--   drop function public.guard_users_email(), public.guard_colaboradores_acesso(),
--     public.guard_tenant_identidade(), public.pode_gerir_empresa(uuid);

create or replace function public.pode_gerir_empresa(p_tenant uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((
    select coalesce(u.is_master, false) or (coalesce(u.is_tenant_admin, false) and u.tenant_id = p_tenant)
    from public.users u where u.id = auth.uid()
  ), false)
$$;

-- users: apagar só gestor; editar só a própria ficha ou gestor.
create policy so_gestor_apaga on public.users as restrictive for delete to authenticated
  using (public.pode_gerir_empresa(tenant_id));
create policy so_gestor_edita_colega on public.users as restrictive for update to authenticated
  using (id = (select auth.uid()) or public.pode_gerir_empresa(tenant_id));

-- E-mail do cadastro serve para casar a pessoa com o colaborador (e com o cargo dele).
create or replace function public.guard_users_email()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is not null
     and (new.email is distinct from old.email or new.deleted_at is distinct from old.deleted_at)
     and not public.pode_gerir_empresa(old.tenant_id) then
    raise exception 'Sem permissão: só um administrador altera o e-mail do cadastro.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger b_guard_users_email before update on public.users
  for each row execute function public.guard_users_email();

-- colaboradores: cadastrar e apagar só gestor; os dados de identidade e cargo também.
-- Rodízio de leads e preferências da Aurora seguem como estavam.
create policy so_gestor_cadastra on public.colaboradores as restrictive for insert to authenticated
  with check (public.pode_gerir_empresa(tenant_id));
create policy so_gestor_apaga on public.colaboradores as restrictive for delete to authenticated
  using (public.pode_gerir_empresa(tenant_id));

create or replace function public.guard_colaboradores_acesso()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is not null
     and (new.cargo, new.cargos, new.user_id, new.email, new.tenant_id, new.nome, new.phone, new.status, new.departamento)
         is distinct from
         (old.cargo, old.cargos, old.user_id, old.email, old.tenant_id, old.nome, old.phone, old.status, old.departamento)
     and not public.pode_gerir_empresa(old.tenant_id) then
    raise exception 'Sem permissão: só um administrador altera cargo e dados do colaborador.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger b_guard_colaboradores before update on public.colaboradores
  for each row execute function public.guard_colaboradores_acesso();

-- tenants: editar só gestor; nome, situação e exclusão só o operador da plataforma.
create policy so_gestor_edita on public.tenants as restrictive for update to authenticated
  using (public.pode_gerir_empresa(id));

create or replace function public.guard_tenant_identidade()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is not null
     and (new.name, new.status, new.deleted_at) is distinct from (old.name, old.status, old.deleted_at)
     and not public.usuario_e_master() then
    raise exception 'Acesso negado: apenas o operador da plataforma altera nome e situação da empresa.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger b_guard_tenant_identidade before update on public.tenants
  for each row execute function public.guard_tenant_identidade();
