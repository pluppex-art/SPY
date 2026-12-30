# Aurora e n8n — mapa de como as peças se ligam

Para quem vai mexer na Aurora, nos agentes de WhatsApp ou nos fluxos do n8n. Estado em 30/12/2026.
**Atenção:** a lista de fluxos abaixo vem do que foi registrado até dezembro; a conexão ao vivo com o n8n estava fora do ar quando este mapa foi escrito, então nenhum fluxo foi conferido na hora. Antes de mexer, liste os fluxos no n8n (a lista muda).

## Visão em 30 segundos
- **Aurora** = a assistente de IA do SPY. O "cérebro" é um fluxo no n8n (`AURORA CORE`); o SPY só guarda a tela, o login e as ferramentas que a Aurora chama.
- **Assessor Secreto** (antes "Agente Secreto") = agente que lê as conversas de WhatsApp. *De Vendas* classifica leads e move etapas; *Interno* lê os grupos da equipe e cria tarefas, conteúdo, tráfego e lançamentos.
- **n8n** (https://n8n.spycrm.com.br) roda esses fluxos. A IA roda na VPS própria: **não trocar provedor de IA da Aurora** e não propor IA paga.
- Isolamento entre empresas é do banco (RLS). O n8n usa chave de serviço, por isso cada ferramenta confere empresa e pessoa.

## Do lado do SPY (código)
| O quê | Onde |
|---|---|
| Janela flutuante da Aurora | `src/components/ui/AuroraWidget.tsx` (conversa só em memória, sem histórico) |
| Voz, reunião, medidor de uso | `AuroraJitsiVoice.tsx`, `useAuroraVoice.ts`, `useAuroraMeetingPresence.ts`, `AuroraTokenMeter.tsx` |
| Auditoria e consumo | `useAuroraAuditLog.ts`, `useAuroraTokenUsage.ts`, tabela `aurora_audit_log` |
| Chat da Aurora (servidor) | `POST /api/ai/aurora-chat` e `/api/ai/aurora-tenant-chat` em `server.ts` — fazem proxy para o webhook do `AURORA CORE` (a URL nunca vai ao navegador) |
| Aurora chamando o SPY | cabeçalho `x-internal-key` (`requireUserOrInternalService`) |
| Relatórios em PDF | `server/relatorioPdfAurora.ts`, rota `/api/relatorios/pdf/:token`, função `spy_relatorio_texto` no banco |
| Repescagem (Aurora chama cliente parado) | `server/repescagemNumero.ts`, `src/lib/repescagemAurora.ts`, tela Configurações › CRM › SLA; detalhes em `scripts/n8n/repescagem-aurora/LEIA.md` |
| Grupos → Assessor Interno | `server/gruposAgenteSecreto.ts`, `server/agenteInternoGrupos.ts` |
| Ligar/religar sessões de WhatsApp dos agentes | `server/agenteSecretoLigar.ts`, `server/sessaoAgentes.ts` |
| Chatbot por regras (motor no n8n) | `server/chatbot*.ts`; motor gerado por `scripts/build-chatbot-engine.mjs` |
| Radar (busca de empresas) | `server/radar*.ts`; cada empresa ganha o próprio webhook no n8n |
| Implantação de cliente novo | `server/agentesImplementacao.ts`: cria a pasta do cliente e duplica os agentes |

## Variáveis de ambiente que ligam ao n8n (só os nomes; valores ficam na Vercel)
`AURORA_WEBHOOK_URL`, `N8N_INTERNAL_KEY`, `N8N_AGENT_WEBHOOK_KEY`, `N8N_API_URL`, `N8N_API_KEY`, `N8N_WEBHOOK_BASE`, `N8N_CHATBOT_WEBHOOK_URL`, `AGENTE_SECRETO_GRUPOS_WEBHOOK_URL`, `TABLE_COMPARISON_AI_WEBHOOK_URL`, `N8N_INTERPRETAR_GATILHO_WEBHOOK_URL`, `N8N_EXECUTAR_GATILHO_WEBHOOK_URL`, `VOZ_WEBHOOK_URL`. Detalhe em [ENVIRONMENT.md](ENVIRONMENT.md) e `.env.example`.

## Fluxos do n8n (por função)
Nome com prefixo `[PLUPPEX AI OS]` = modelo da Pluppex (tag `padrao-cliente`); as cópias de clientes têm a tag `copia-cliente`.

| Função | Fluxo (id) | Observação |
|---|---|---|
| Aurora principal | `AURORA CORE` (`YHjULZeySJTpCXHO`) e `Aurora - Pluppex` (`tCKMHVeGJg8AYmv1`) | cópias de clientes nascem do `[MODELO] Aurora Core` |
| Relatório pronto | `Tool - SPY Relatorio Pronto` (`r3wFiMSdP4z9pJEs`) | ferramenta `Relatorio_Pronto_SPY`; anexa link de PDF |
| Relatório com filtro | `Gerar_Relatorio_SPY` (`Z7jBDnBMcDsLKdyC`) | só para lista com filtro |
| Assessor Secreto de Vendas | um fluxo por cliente (Pluppex é o modelo) | classificação de etapas, motivo de perda, estorno |
| Assessor Secreto Interno | `kmSucnVyQrTljzyX` | grupos por departamento; grava em `dev_sprint_tasks` e bucket `dev-anexos` |
| Repescagem | `AEL8wg1FYkkRrwHf` (empresa) e `6RXZzh1rK383yAYZ` (agendador, desligado) | nasce desligada |
| Chatbot (motor) | `dB608makeQsbO8MP` | chama `/api/chatbot/context` e `/api/chatbot/save-data` |

**Não mexer:** as cópias "[RODRIGO]", "Ricardo Milagre" e "[PRODUTO]" (pertencem a outra pessoa) e a `Aurora Equipe` (acesso limitado, de propósito).

## Regras de trabalho no n8n
1. Muda primeiro o fluxo da **Pluppex**, testa, e só então repassa a mesma mudança às cópias dos clientes, preservando o que é de cada um (webhook, credenciais, ids, textos).
2. `update_workflow` cria rascunho; `publish_workflow` entra no ar. **Pedir autorização antes de publicar.**
3. Pela API pública, um `PUT` em fluxo ativo **publica na hora**. Antes de gravar: baixe de novo, confira que `versionId` é igual a `activeVersionId` e compare os outros nós depois.
4. Outras sessões editam os mesmos fluxos: combine quem edita e parta sempre da versão no ar.
5. Nunca abra execuções em andamento (têm dados de clientes) e nunca coloque dado de cliente em documento.
6. Marcadores técnicos antigos ficam com o nome "Agente Secreto" de propósito (`source = 'Agente Secreto SPY'`, `[Agente Secreto]` no resumo): o banco confere esses textos.

## Como voltar uma versão
No n8n, abra o fluxo › Histórico de versões › escolha a anterior e publique. Pelo conector: `restore_workflow_version`. Anote sempre a versão **antes** e **depois** de publicar (as versões de dezembro estão registradas na memória da equipe; guarde-as no relato de cada mudança).

## O que está pendente
- Conferir ao vivo a lista de fluxos (conector do n8n precisa ser reautorizado no claude.ai).
- Aurora como espaço de trabalho (histórico de conversas, tela dividida, estilo "Muse"): hoje a janela é só um widget de 384 px sem histórico. Falta o usuário mostrar um exemplo do que quer.
- Relatórios que a Aurora ainda não gera: Desempenho SDR/IA (tela desligada de propósito).
- `whatsapp_instances.webhook_secret` legível por qualquer usuário da empresa e `chatbots.whatsapp_session` sem trava no banco (exigem migração autorizada).
