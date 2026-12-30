# Organização do projeto — levantamento de 30/12/2026

Só leitura: nada abaixo foi apagado. Serve para decidir, com calma, o que limpar.

## Já feito
- Nove arquivos soltos na raiz (auditorias, guias antigos, TODO) foram para [historico/](historico/) e os links foram corrigidos. A raiz ficou só com o que o projeto usa.

## Arquivos que nenhum outro arquivo importa (35)
Achados por varredura automática de imports em `src/`, `server/` e `tests/`. **Candidatos** a remoção, não certeza: confirme com o dono antes. Se um deles for reativado no futuro, o git guarda o histórico.

- `src/components/ui/lead-details/ChatSection.tsx`
- `src/components/ui/lead-details/MessagingSection.tsx`
- `src/components/ui/lead-details/ProfileHeroCard.tsx`
- `src/components/ui/lead-details/SdrReportSection.tsx`
- `src/components/ui/modals/crm/ClienteDetalhesModal.tsx`
- `src/components/ui/modals/crm/NovaPropostaRapidaModal.tsx`
- `src/components/ui/modals/crm/NovoFunilModal.tsx`
- `src/components/ui/modals/marketing/NovaRegraIAAutomacaoModal.tsx`
- `src/components/ui/modals/settings/NovoPerfilPermissaoModal.tsx`
- `src/components/ui/select.tsx`
- `src/pages/common/GenericPlaceholder.tsx`
- `src/pages/common/NovoClienteModal.tsx`
- `src/pages/crm/components/Pipeline/PipelineKanbanContainer.tsx`
- `src/pages/crm/components/Pipeline/PipelineViewShell.tsx`
- `src/pages/crm/components/RevenueIntelligenceModal.tsx`
- `src/pages/crm/useLeadsList.ts`
- `src/pages/dashboard/Dashboard.tsx`
- `src/pages/education/components/Alunos/AlunosFilters.tsx`
- `src/pages/education/components/Alunos/AlunosKPIs.tsx`
- `src/pages/education/components/Certificados/CertificadosFilters.tsx`
- `src/pages/education/components/Certificados/CertificadosKPIs.tsx`
- `src/pages/education/components/Conteudo/ConteudoFilters.tsx`
- `src/pages/education/components/Conteudo/ConteudoKPIs.tsx`
- `src/pages/education/components/Turmas/TurmasFilters.tsx`
- `src/pages/education/components/Turmas/TurmasKPIs.tsx`
- `src/pages/hr/components/Squads/NovoSquadFormModal.tsx`
- `src/pages/hr/components/Squads/PerfilColabModal.tsx`
- `src/pages/imobiliario/components/LeadsPipelineBoard.tsx`
- `src/pages/imobiliario/components/VeiculoFinanciamentoModal.tsx`
- `src/pages/operative/Equipe.tsx`
- `src/pages/operative/components/Produtos/ProdutosKPIs.tsx`
- `src/pages/operative/tarefas/PerformanceMetrics.tsx`
- `src/pages/settings/SettingsGenericForm.tsx`
- `src/pages/settings/sections/AgentPromptControls.tsx`

Observação: `LeadsPipelineBoard.tsx` (imobiliário), `PerfilColabModal.tsx` e `NovoSquadFormModal.tsx` (RH) estão nesta lista — janelas dentro deles já foram padronizadas, mas nenhuma tela os abre hoje.

## Arquivos muito grandes (difíceis de manter)
| Linhas | Arquivo |
|---|---|
| 7.780 | `server.ts` (≈180 rotas num arquivo só; `server/*.ts` já recebe o que é novo) |
| 4.080 | `src/contexts/DataContext.tsx` |
| 2.938 | `src/pages/varejo/Vendas.tsx` |
| 2.102 | `src/pages/settings/sections/integracoes/ConfigIntegracoesApps.tsx` |
| 1.887 | `src/pages/finance/GenericFinanceiroList.tsx` |
| 1.636 | `server/checkout.ts` |
| 1.451 | `src/components/ui/modals/crm/NovaPropostaWizard.tsx` |

Quebrar esses arquivos é trabalho de risco: fazer um por vez, com testes, sem mudar comportamento.

## Pastas e arquivos de raiz a decidir
- `extras/` (145 MB, não versionada) e `dist/` (gerada): ignoradas pelo git; podem ser apagadas localmente.
- `plain_test.mjs`, `metadata.json`, `schema.sql`, `skills-lock.json`: sem uso conhecido no código; `schema.sql` está desatualizado (ver `projeto/05-ESQUEMA-BACKEND.md`).
- `api/` (1 arquivo) e `workers/` (14): em uso pelo deploy e pelos serviços auxiliares; manter.
