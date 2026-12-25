-- Desfaz 20270113: o aceite de proposta volta a depender do navegador (contrato e cobranças saem quando alguém abre o sistema).
delete from public.app_settings where key = 'proposta_aceita_automatica';
