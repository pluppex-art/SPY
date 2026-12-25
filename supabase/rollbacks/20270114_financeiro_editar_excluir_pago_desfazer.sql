delete from public.app_settings where key = 'financeiro_editar_excluir_pago';
-- Com a chave removida, finance_pago_liberado devolve false e a regra do estorno volta sozinha. As funções podem ficar.
