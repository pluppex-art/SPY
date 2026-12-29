-- Desfaz 20270120_cargos_padrao_empresa_nova.sql. Os cargos já criados em empresas novas permanecem.
drop trigger if exists trg_provision_tenant_cargos_padrao on public.tenants;
drop function if exists public.provision_tenant_cargos_padrao();
