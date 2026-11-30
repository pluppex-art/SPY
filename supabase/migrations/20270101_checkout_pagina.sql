-- Textos e opções da página pública de checkout, editados em Planos > Checkout (aplicado em 30/11/2026).
-- Só acrescenta a coluna; a tabela já é restrita ao super admin (policy checkout_config_admin).
alter table public.checkout_config add column if not exists pagina jsonb;
comment on column public.checkout_config.pagina is 'Textos e opções da página pública de checkout, editados em Planos > Checkout. Vazio = padrão do sistema.';
