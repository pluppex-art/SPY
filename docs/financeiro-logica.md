# Financeiro: como a lógica funciona (24/12/2026)

## Um lançamento (`finance_entries`)
- **Tipo:** `Receber` ou `Pagar`. (O PDV/varejo grava `Receita`/`Recebido`; o app converte para `Receber`/`Pago` ao ler: `DataContext.tsx` ~331.)
- **Status:** `A Vencer` ou `Pago`. "Atrasado" não é gravado: é um `A Vencer` com vencimento no passado.
- **Datas:** `date` = vencimento; `competencia_date` = quando o resultado conta (DRE); `data_pagamento` = quando o dinheiro se moveu (caixa).
- **Origem (`origem_registro`):** nula = antigo; `spy` = criado na tela; `api` = criado por rotina/n8n/Pix. Só `spy`/`api` seguem a regra nova.

## De onde nascem lançamentos
1. Na tela (Receber/Pagar, Transações, importação de planilha).
2. Proposta aceita (`server/propostaAceita.ts`, só com o interruptor `proposta_aceita_automatica`) e Ganho de lead (`DataContext`).
3. Cobrança Pix do Mercado Pago (`server/cobrancaPix.ts`): o webhook dá baixa sozinho.
4. Venda do PDV (RPC `finalizar_venda`).
5. Folha, comissões, indicações.

## Regras no banco (valem para todas as origens)
| Regra | Onde |
|---|---|
| Conta principal preenchida quando falta | `trg_finance_entries_conta_principal` |
| Pagamento confirmado não se edita/exclui: estorna | `trg_finance_entries_regra_v2`, `trg_finance_entries_nao_apagar_pago` |
| **Exceção:** administrador de empresa com `financeiro_editar_excluir_pago` ligado (hoje SPY \| IA) | função `finance_pago_liberado` |
| Período fechado: nada pago muda nele (sem exceção) | `trg_guard_finance_period_lock` |
| Histórico de quem mexeu | `writeFinanceAuditLog` (tela) e `trg_permission_log_financeiro` |

## Números (um lugar só)
Todo total, DRE e relatório vem de `src/pages/finance/lib/financeEngine.ts`.
- **Caixa** (só `Pago`): saldo de conta, extrato, resultado atual.
- **Competência** (todos): DRE, previsto × realizado.
Nunca somar na tela por conta própria.

## Estorno
Cria lançamento oposto ligado ao original (`estorno_de`), categoria "Devoluções e estornos de vendas". Pagamento já estornado não estorna de novo.

## Menu
Modo "resumo" (curto, no menu lateral) e "avançado" (as ~40 telas), em `financeiroMenu.ts`.
