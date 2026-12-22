-- Desfaz 20270108_maxdata_clientes_esconder_repetidos.sql. Não apaga cadastro nenhum (só tira as marcas).
-- Antes de rodar, tire o filtro repetido_fonte/repetido_geral de src/lib/useMaxdataPage.ts e a chamada em server/maxdataSync.ts.
drop function if exists public.marcar_repetidos_maxdata_clientes(uuid);
drop index if exists public.maxdata_clientes_visiveis;
alter table public.maxdata_clientes drop column if exists repetido_fonte, drop column if exists repetido_geral;
