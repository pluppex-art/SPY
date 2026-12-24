# Teste da confirmação de consulta pelo WhatsApp (empresa SPY | IA)

Estado em 24/12/2026: código na `homologacao` (commit `a800b1f0`), banco já com a migração `20270113_confirmacao_consulta`.
**Ainda não roda de verdade**: a rotina de 1 minuto (`spy-push-avisos`) e o webhook do WhatsApp apontam para a PRODUÇÃO,
que ainda não tem este código. O teste só funciona depois que o commit chegar à `main` (promoção só com pedido explícito).

Empresa do teste: `SPY | IA` — `27ef95ee-84dd-499e-9f25-cd9baecb5fe4` (5 números de WhatsApp conectados, 2 deles da empresa, sem colaborador).

## Antes de testar
1. Código na produção (promoção da `main` com este commit).
2. Escolher o telefone que receberá o lembrete (com DDD, só números).

## Montar
```sql
-- 1) Liga a função só nesta empresa.
insert into app_settings (id, tenant_id, key, value)
values (gen_random_uuid()::text, '27ef95ee-84dd-499e-9f25-cd9baecb5fe4', 'confirmacao_consulta', '{"ativa": true}'::jsonb)
on conflict do nothing;

-- 2) Consulta de teste para daqui a ~3 h (lembrete de 2 h sai entre 2 h e 20 min antes; o de 24 h só se faltarem mais de 4 h).
--    Use horário entre 8h e 20h de Brasília. Troque TELEFONE e a data/hora.
insert into appointments (id, tenant_id, patient, phone, dr_id, dr_name, specialty, room, type, status, date, time)
values ('teste-confirmacao-1', '27ef95ee-84dd-499e-9f25-cd9baecb5fe4', 'Teste Confirmação', 'TELEFONE',
        'teste', 'Dr. Teste', 'Teste', 'Sala 1', 'Consulta', 'Aguardando', '2026-12-DD', 'HH:MM');
```

## Conferir
- Em até 1 minuto depois de entrar na janela: chega o lembrete no WhatsApp e a agenda mostra "aguarda resposta".
- Responder `1`: status vira Confirmado e chega "Presença confirmada!".
- Repetir com uma segunda consulta e responder `2`: aparece "não vai" na agenda, a equipe recebe o aviso no sino e o paciente recebe a mensagem de remarcação.
- Responder uma frase qualquer (ex.: "quanto custa?"): nada é tratado; a conversa segue normal.
- Conferir `select tipo, ok, erro from consulta_lembretes where appointment_id like 'teste-%'` (um registro por tipo, `ok = true`).

## Desfazer o teste
```sql
delete from consulta_lembretes where appointment_id like 'teste-%';
delete from appointments where id like 'teste-%';
delete from app_settings where tenant_id = '27ef95ee-84dd-499e-9f25-cd9baecb5fe4' and key = 'confirmacao_consulta';
```
Desfazer a migração inteira: `supabase/rollbacks/20270113_confirmacao_consulta_desfazer.sql`.
