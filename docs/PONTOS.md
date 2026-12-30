# Pontos — o que existe, onde fica e o que está em aberto

Você pediu "organizar pontos" sem dizer qual; este documento junta **os quatro sentidos** que a palavra pode ter no SPY. Estado em 30/12/2026, só leitura: nenhuma regra foi mudada.

## 1. Pontuação do lead (nota, temperatura, probabilidade)
- Cálculo em `src/lib/leadScore.ts` (`calculateLeadScore`): considera a etapa do funil, as notas do cliente (interesse, objeção, decisor) e a prioridade. Devolve nota, temperatura (Quente/Morno/Frio) e probabilidade.
- A temperatura mostrada na tela vem da **nota** do lead (`temperaturaDaNota`, `src/lib/estadoDoAviso.ts`), aplicada em `DataContext.tsx` e em `lead-details/useLeadDetails.ts`.
- Regra de produto: a nota e o valor do ganho foram corrigidos só na tela em 30/11; a regra no banco foi recusada (ver memória do projeto).
- Ponto de atenção: existem **dois caminhos** que calculam temperatura (`leadScore.ts` e `estadoDoAviso.ts`). Confira se mostram o mesmo resultado antes de mudar qualquer regra.

## 2. Ranking de vendedores e de médicos
- Vendas: `src/pages/dashboard/components/CommercialView/SalesRankingPodium.tsx` (pódio dos 3 primeiros e lista do resto), alimentado por `useDashboard.ts`.
- Clínica: `src/pages/clinica/components/PainelGeral/PainelRanking.tsx`.
- Visão do gestor: padrão "Só os meus", com botão "Todos".
- O dashboard abre sempre em "Este mês".

## 3. Pontos do Sprint (módulo Dev)
- Cada tarefa tem pontos (padrão 1, máximo 21) e o sprint pode ter capacidade em pontos (0 = sem limite). Configuração em `src/lib/modules/devConfig.ts`; telas `src/pages/dev/Sprints.tsx` e `NovaTarefaSprintModal.tsx`.
- O Assessor Secreto Interno grava tarefas em `dev_sprint_tasks` a partir dos grupos de WhatsApp.

## 4. Fidelidade do cliente (Bronze, Prata, Ouro)
- Não é acúmulo de pontos para trocar por benefício: o nível vem do **número de compras** na janela escolhida (mês, 12 meses ou total). Padrão: Bronze a partir de 1, Prata a partir de 3, Ouro a partir de 6.
- Servidor `server/loyalty.ts`, tela Configurações › CRM › Fidelidade, selo `FidelidadeBadge.tsx`.
- **Não existe** programa de pontos/cashback para o cliente trocar. Se for isso que você quer, é recurso novo.

## 5. Ponto eletrônico da equipe
- **Não existe** no SPY: não há tela nem tabela de batida de ponto, jornada ou banco de horas. A calculadora trabalhista (`src/pages/hr/CalculadoraTrabalhista.tsx`) é outra coisa. Se for isso que você quer, é recurso novo.

## Pendências abertas do projeto (reunidas em um lugar)
**Esperando você**
- Testar no navegador as janelas padronizadas (Fases 0 a 3) em https://teste.spycrm.com.br.
- Decidir se algo da homologação vai para a `main` (janelas, documentação e arquivos apagados estão só na homologação).
- Mostrar o exemplo do chat "Muse" para planejar o espaço de trabalho da Aurora.
- Reautorizar o conector do n8n no claude.ai para conferir os fluxos ao vivo.
- HeroSpark: configurar o teste real (corpo em JSON, gatilho "Pagamento confirmado"), apagar o card de teste no funil Kommo e arrastar as 3 compras antigas para Ganho. O nome do produto na HeroSpark deve conter "Nova Profissão" para o preço atualizar sozinho.
- E-mail de repescagem por falta de pagamento: só deve disparar depois de o webhook de pagamento confirmar.

**Esperando autorização (banco ou publicação)**
- Migração de segurança preparada da auditoria de 30/12.
- Correções e repescagem da auditoria da Aurora de 04/12.
- Travas pendentes no banco: `whatsapp_instances.webhook_secret` e `chatbots.whatsapp_session`.
- Medição de consumo da Aurora no n8n (a atual está errada).

**Esperando testes reais**
- Push no celular (iPhone), Stripe (compra real e produção), checkout do treinamento, assinatura eletrônica (Padrões e jurídico), receita médica com certificado real, WhatsApp da implantação.
- Telefonia VoIPBin: falta servidor, operadora e transcrição (código só na homologação).

**Ideias da sua lista ainda não começadas**
- Esteira de conteúdo, IA "mais forte" (só na VPS), app do SPY no celular, placas de comemoração, melhorar o visual (em andamento pelas janelas), Aurora como espaço de trabalho.

**Limpeza técnica sugerida**
- Rodar de novo a varredura de arquivos sem uso (a remoção de 30/12 pode ter deixado outros órfãos) e, se quiser, quebrar `server.ts` (7.780 linhas) por partes. Ver [ORGANIZACAO.md](ORGANIZACAO.md).
