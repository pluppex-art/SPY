-- Venda do SPY pela HeroSpark: senha do webhook e produto -> plano (aplicado em 01/12/2026).
-- Só acrescenta a coluna; a tabela já é restrita ao super admin (policy checkout_config_admin).
alter table public.checkout_config add column if not exists herospark jsonb;
comment on column public.checkout_config.herospark is 'Venda do SPY pelo HeroSpark: senha do webhook e qual produto libera qual plano (Planos > Checkout > HeroSpark).';
