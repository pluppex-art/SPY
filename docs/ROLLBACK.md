# Como voltar atrás (rollback)

Regra de ouro: **homologação e produção usam o MESMO banco Supabase**. Voltar o código não desfaz o banco; voltar o banco não desfaz o código. Sempre pense nos dois.

## 1. Voltar o código (produção)
- **Mais rápido:** painel da Vercel → projeto `spy` → Deployments → o último deploy bom → "Promote to Production" (ou "Instant Rollback"). Leva segundos e não refaz o build.
- **Pela linha de comando:** `vercel rollback <url-do-deploy-bom>`.
- Depois, **reverta o commit na `main`** (`git revert <sha>` e push), senão o próximo push traz o problema de volta.
- Deploys de produção anteriores aparecem como candidatos a rollback (`isRollbackCandidate`).

## 2. Voltar uma migração do banco
O projeto **não tem arquivos "down"**. Cada migração que muda dados ou estrutura precisa trazer o seu "Como voltar" no comentário final do arquivo (a de 20270125 traz).
1. Antes de aplicar: copie as linhas que serão alteradas para o schema `backups` (`create table backups.<nome>_<data> as select ...`).
2. Aplique a migração.
3. Para voltar: rode o "Como voltar" do arquivo e, se houve dado alterado, restaure da tabela em `backups`.
4. Migração escrita para valer com o código **antigo e o novo** (compatível nos dois sentidos): assim o rollback de código não quebra.

### Mudanças de 30/12/2026 e como desfazer
| Mudança | Para voltar |
|---|---|
| `20270125_endurecimento_auditoria_30dez` (funções internas sem acesso do `anon`) | `grant execute on function public.<nome>(...) to anon;` |
| Índice `maxdata_vendas_data` removido | `create index maxdata_vendas_data on public.maxdata_vendas (tenant_id, data_venda desc);` |
| `ai_usage_log_bkp_20261118` movida | `alter table backups.ai_usage_log_bkp_20261118 set schema public;` |
| Limpeza semanal do cron | `select cron.unschedule('limpar-cron-historico');` |
| Atividades órfãs (apagadas e já devolvidas) | cópia em `backups.lead_activities_orfas_20261230` |

## 3. Restaurar o banco inteiro
- O Supabase tem backups automáticos; **point-in-time recovery (PITR) só existe em alguns planos**. Confirme no painel (Database → Backups) qual vale para este projeto e a retenção. **Não foi verificado.**
- Restaurar o projeto volta TODAS as empresas ao mesmo ponto. Só em último caso, e avisando os clientes.
- Para recuperar uma tabela ou empresa específica, prefira as cópias em `backups` (exclusão de empresa e migrações deixam cópia lá).

## 4. Firewall da Vercel
Regras criadas em 30/12/2026 têm id `rule_limite_*` e `rule_bloqueio_*`. Para remover uma:
`echo '{"action":"rules.remove","id":"<id>","value":null}' > r.json && vercel api "/v1/security/firewall/config?projectId=<projeto>&teamId=<time>" --method PATCH --input r.json`

## 5. n8n
Cada alteração de fluxo guarda a versão anterior; volte pela história de versões do próprio fluxo. Mudança de fluxo vai primeiro para o Pluppex e depois para as cópias dos clientes.

## 6. Depois de qualquer rollback
1. Abra `/api/health/deep` (Supabase, n8n, WAHA, Redis).
2. Veja Admin → Operação → Erros do app.
3. Confira uma venda de teste e um aviso de pagamento (Configurações → Integrações → HeroSpark → Avisos recebidos).
