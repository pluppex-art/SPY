# SPY · Inteligência Comercial — documentação geral

Estado verificado em **30/12/2026** contra o código e o banco vivo. Para a versão de uma página, veja [RESUMO.md](RESUMO.md).

> Quem usa este documento: quem entra na equipe (pessoa ou IA) e precisa entender o sistema inteiro antes de mexer. Os guias antigos em `docs/` continuam valendo como detalhe (lista na seção 13), mas este arquivo é o ponto de partida e vence em caso de conflito.

---

## 1. O que é o SPY

CRM/ERP **multiempresa** (cada cliente é um *tenant*), vendido como serviço. Um único sistema atende todas as empresas, isoladas entre si pelo banco. Cobre vendas (funis, propostas, assinatura), financeiro, marketing (landing pages, e-mail, tráfego), chat/WhatsApp, agenda, operações, RH e módulos por segmento (clínica, imobiliário, solar, automotivo, varejo/PDV, educação, dev).

A inteligência artificial existe **só dentro da Aurora** (assistente do sistema) e dos agentes de WhatsApp (Agente/Assessor Secreto). Decisão de produto: a IA roda na **VPS própria**, sem IA paga.

Nome oficial em texto novo: **"SPY · Inteligência Comercial"** (nunca "S.P.Y.").

## 2. Endereços e ambientes

| Ambiente | Endereço | Branch | Observação |
|---|---|---|---|
| Produção | https://www.spycrm.com.br | `main` | A Vercel publica sozinha a cada push na `main`. |
| Teste (homologação) | https://teste.spycrm.com.br | `homologacao` | Prévia da Vercel. **Usa o MESMO banco da produção.** Não tem WhatsApp, n8n nem rotinas agendadas. |
| n8n (automações) | https://n8n.spycrm.com.br | — | Servidor próprio na VPS. |

Repositório: GitHub `pluppex-art/SPY`. Hospedagem do site e do servidor: projeto `spy` na Vercel. Banco/Auth/Storage: Supabase.

**Consequência mais importante:** como teste e produção dividem o banco, **migração aplicada vale para os clientes na hora**, mesmo que o código ainda esteja só no teste. Ver seção 10.

## 3. Como o sistema é montado

```
Navegador (React + Vite, SPA)
   │  1) fala direto com o Supabase (chave pública + login do usuário)
   │  2) chama /api/* no servidor para o que não pode rodar no navegador
   ▼
Servidor (Express — server.ts + server/*.ts), uma função serverless na Vercel (api/index.ts)
   │  requireUser (login) · requireApiKey (chave de integração) · requireMaster (administrador da plataforma)
   ▼
Supabase (Postgres + Auth + Storage)  ← isolamento por empresa via RLS
   ▲
n8n (VPS) · Ollama (VPS) · Stripe · HeroSpark · Meta Ads · Google · WhatsApp · e-mail (Postal) …
```

- **Duas formas de acessar dados.** A maior parte das telas lê/grava direto no Supabase (`src/contexts/DataContext.tsx`). Quem protege é a **RLS**, não a tela. O servidor existe para segredos (IA, Stripe, e-mail), ações de plataforma (service role), webhooks, rotinas e rotas públicas (landing pages, propostas, formulários).
- **Servidor único.** `server.ts` (~7,8 mil linhas, ~150 rotas diretas) registra também dezenas de módulos em `server/` (cada um com seu router). `npm run build` gera `dist/server.cjs`. Função da Vercel com limite de 300 s (`vercel.json`).
- **Redis** é opcional (cache); sem ele tudo funciona.

## 4. Estrutura de pastas

```
server.ts            Entrada do servidor: middlewares, rotas diretas, registro dos módulos
server/              ~145 módulos, um por assunto (ver mapa na seção 8)
api/index.ts         Reexporta o servidor para a Vercel
dev-server.ts        Sobe tudo em desenvolvimento (porta 3002)
src/
  App.tsx            Todas as rotas (React Router)
  components/        layout (menu, topo), ui (componentes base) e blocos comuns
  contexts/          AuthContext (sessão, empresa ativa, papéis) e DataContext (dados do negócio)
  hooks/             Hooks compartilhados
  lib/               ~185 arquivos de regra de negócio SEM tela (cálculos, textos, validações) — onde ficam os testes mais simples
  pages/<módulo>/    Uma pasta por módulo (ver seção 5)
  data/              Dados fixos (ex.: municípios)
supabase/
  migrations/        ~310 migrações SQL (nem toda migração do repositório está aplicada no banco: ver seção 7)
  rollbacks/         Como desfazer migrações recentes
  functions/         Edge Functions (analyze-crm-call, repescagem-aurora)
  tests/             SQL de teste manual
tests/               ~165 arquivos de teste automatizado (sem banco real), por área
scripts/             Utilitários (marca, n8n, vídeos, geração de docs)
workers/connector-worker/  Worker Python dos conectores externos
docs/                Documentação (este arquivo é o ponto de partida)
extras/              Material auxiliar fora do build (backups, auditorias, conteúdo)
```

Regra de organização: **regra de negócio vai em `src/lib/` ou `server/`** (testável), a tela só chama. Páginas grandes são quebradas em blocos em `components/<Página>/`.

## 5. Módulos (menu do sistema)

O menu vem de `src/components/layout/navData.ts`; cada empresa só vê os módulos contratados e permitidos ao cargo.

| Seção | Itens principais | Pasta |
|---|---|---|
| Visão Geral | Painel Geral | `dashboard` |
| Vendas | Central de Vendas (funis/Kanban), Radar, Propostas e Assinaturas, Base de Clientes, Parcerias e Indicações | `crm`, `vendas`, `partners` |
| Agenda & Reuniões | Calendário Geral, Tarefas & Projetos | `agenda`, `reunioes`, `operative` |
| Financeiro | Financeiro | `finance` |
| Chat | Chat Omnicanal (WhatsApp) | `chatbot`, `crm` |
| Comunicação & Mkt | Análises, Dados de Campanhas, Campanhas, Tráfego Pago, Landing Pages, Formulários, E-mail em massa e automáticos, Conteúdo & Social | `marketing`, `landing` |
| Operações & Catálogo | Arquivos de Clientes, Produtos, Ordens de Serviço, Fornecedores, Pedidos de Compra, Notas de Entrada | `operative`, `os`, `arquivos` |
| Agendamento | Agenda de Reservas | `agendamento` |
| Inteligência & BI | Desempenho SDR/IA, CPM e Indicadores, Relatórios Executivos | `ia`, `dashboard` |
| Segmentos | Imobiliário, Energia Solar, Automotivo, Frente de Caixa (PDV/varejo), Clínica & Saúde, Educação | `imobiliario`, `solar`, `automotivo`, `varejo`, `clinica`, `education` |
| Dev & Engenharia | Projetos, Sprints, Pendências, Repositórios, Ambientes | `dev` |
| Equipe & RH | Colaboradores, Calculadora trabalhista | `hr` |
| Configurações | Gerais, Central de Integrações, Webhooks SDR | `settings` |
| Administração Master | Painel SaaS & Infra, Parceiros, Base de Conhecimento, Implementações | `admin` |
| Páginas públicas | Landing pages, propostas, formulários, receita, portal do paciente, checkout | `public`, `landing` |

## 6. Multiempresa e permissões

- Toda tabela de negócio tem `tenant_id` e RLS com `has_tenant_access(tenant_id)`. Hoje são **238 tabelas, todas com RLS**.
- **Filtro na tela não é segurança.** A segurança é a RLS (e o servidor, para o que passa por ele).
- Papéis: **master** (equipe da plataforma, vê todas as empresas), **parceiro** (vê as empresas ligadas a ele), **admin da empresa** (`is_tenant_admin`) e **cargo** (define os módulos que o usuário enxerga). A "visão do gestor" mostra por padrão só os cards do próprio usuário, com botão "Todos".
- Funções `SECURITY DEFINER` novas: `set search_path`, checar a empresa dentro e revogar `EXECUTE` de `anon`/`PUBLIC`.
- Detalhe e pendências conhecidas: [AUTHORIZATION.md](AUTHORIZATION.md), [DATABASE_SECURITY.md](DATABASE_SECURITY.md).

## 7. Banco de dados

- Supabase/Postgres. Dicionário de dados (de setembro): [projeto/05-ESQUEMA-BACKEND.md](projeto/05-ESQUEMA-BACKEND.md). Convenções: [DATABASE.md](DATABASE.md).
- **Migrações**: arquivos em `supabase/migrations/` (nome `AAAAMMDD_assunto.sql`) com o desfazer em `supabase/rollbacks/`. O deploy **não** aplica migração: ela é aplicada à mão no Supabase, e **só com autorização explícita**, item por item. Algumas migrações ficam "preparadas, não aplicadas" no repositório; confira o banco antes de assumir.
- Escreva migração **aditiva e compatível com o código antigo e o novo** (o banco é compartilhado entre teste e produção).
- Tabela nova: `tenant_id` + RLS + política de isolamento. Conferir depois com os avisos de segurança do Supabase.
- Dentro de políticas e funções, use `(select função())` para a permissão não ser recalculada por linha (já causou lentidão).
- Rotinas do banco (pg_cron), todas apontando para a **produção**:

| Rotina | Quando | O que faz |
|---|---|---|
| `spy-push-avisos` | todo minuto | Avisos e lembretes no sino e no celular |
| `sla-primeiro-contato` | a cada 15 min | Cobrança de primeiro contato |
| `spy-email-continuar` | a cada 5 min | Continua campanhas de e-mail e e-mails automáticos |
| `spy-lp-sem-pagamento` | a cada 10 min | Leva quem não pagou para Repescagem |
| `rotina-diaria` | 06:30 UTC | Rotina diária dos negócios (sem IA) |
| `spy_billing_tick` | 06:15 UTC | Cobrança da assinatura do SPY |
| `atualizar_inadimplencia_mensalidades_diario` | 06:00 UTC | Inadimplência das mensalidades |
| `limpar-app-error-log` | 03:17 UTC | Limpa o log de erros |

Por isso, **recurso processado por rotina só funciona depois de chegar na `main`**.

## 8. Servidor: mapa dos módulos (`server/`)

| Assunto | Arquivos (exemplos) |
|---|---|
| Entrada de leads e funis | `leadUpsert.ts` (nunca duplica, só avança etapa), `classificadorEtapa.ts`, `rodizioLeads.ts`, `repescagemNumero.ts`, `recompraCliente.ts` |
| Checkout, planos e cobrança | `checkout.ts`, `stripe.ts`, `saas.ts`, `cobranca*.ts`, `catalogoStripe.ts`, `implantacaoDoPlano.ts`, `usuariosContratados.ts` |
| HeroSpark e pagamentos de fora | `herospark.ts`, `avisosPagamento.ts`, `precoPelaVenda.ts`, `marketingPublico.ts` (webhook por landing page) |
| Marketing | `marketingPublico.ts`, `marketingAds*.ts`, `emailCampaigns.ts`, `emailSequences.ts`, `emailRitmo.ts`, `emailTemplates.ts`, `landingIa.ts` |
| WhatsApp e chat | `whatsappProvider.ts` (WAHA), `whatsappOficial.ts`, `chatbot*.ts`, `agendamento.ts`, `confirmacaoConsulta.ts` |
| Aurora e agentes | `auroraWebhook.ts`, `agentFlow.ts`, `agenteSecretoLigar.ts`, `gruposAgenteSecreto.ts`, `agentesDoCliente.ts`, `consumoIa.ts` |
| Clínica | `receitas.ts` (receituário com assinatura digital), `fichaPaciente.ts`, `fotosClinicas.ts`, `posOperatorio.ts`, `portalPaciente.ts`, `portalPasskey.ts`, `vozProntuario.ts` |
| Assinatura eletrônica e propostas | `assinaturas.ts`, `assinaturaPadrao.ts`, `propostaAceita.ts` |
| Varejo/estoque | `varejoSupervisor.ts`, rotas de PDV |
| Integrações | `kommo*.ts`, `maxdata*.ts`, `pluggy.ts`, `googleCalendar.ts`, `voipbin.ts`, `apisBrasil.ts` |
| Plataforma | `empresaSelecionada.ts`, `exclusaoEmpresa.ts`, `backupEmpresa.ts`, `publicacao.ts`, `errorLog.ts`, `healthDeep.ts`, `cronAuth.ts` |
| Notificações | `webPush.ts`, `pushDoBanco.ts`, `lembretesNoSino.ts`, `notificationCron.ts`, `emailNotify.ts`, `mailer.ts` |

Grupos de rota: `/api/ai`, `/api/auth`, `/api/billing`, `/api/checkout`, `/api/evento`, `/api/herospark`, `/api/public*` (sem login), `/api/v1` (chave de API), `/api/whatsapp`, `/api/google-calendar`, `/api/integrations`, `/api/leads`, `/api/lgpd`, `/api/pluggy`, `/api/varejo`. Inventário completo (de setembro): [API.md](API.md).

Regra de rota nova: decidir explicitamente o middleware (`requireUser`, `requireApiKey` ou `requireMaster`); rota pública precisa de limite de requisições; erro ao cliente é sempre genérico (detalhe só no log).

## 9. Integrações e automações

| O quê | Como entra |
|---|---|
| **n8n** (VPS) | Aurora (chat/IA do sistema), Agente/Assessor Secreto (atendimento no WhatsApp), rodízio, repescagem. Fluxo **modelo** fica na empresa dona (Pluppex); **cada cliente tem uma cópia**. Toda mudança de fluxo vai primeiro ao modelo e depois às cópias. Salvar um fluxo cria rascunho; **publicar** é que vale. |
| **IA** | Ollama na VPS. Não propor IA paga. Na Aurora, não trocar de provedor. |
| **HeroSpark** | Aviso de venda em `/api/herospark/webhook` (senha por empresa). Venda paga cai em **Ganho** no funil escolhido da empresa e atualiza o preço do produto. Cada aviso fica registrado em Integrações › HeroSpark. |
| **Landing pages** | Webhook por página (`/api/public/lp/:id/webhook`) com regras por evento (pagou, abandonou, Pix gerado, reembolso). |
| **Stripe** | Cobrança do SPY (substituiu o Asaas). Ver [stripe.md](stripe.md). |
| **Meta Ads** | Campanhas e leads por UTM (`utm_campaign` liga o lead à campanha). |
| **WhatsApp** | WAHA e API oficial; só existe em produção. |
| **E-mail** | Servidor próprio (Postal) para envio e automáticos por gatilho (cadastro, mudança de etapa, manual). |
| **Assinatura eletrônica** | Documenso. |
| **Outros** | Kommo (migração de funis), MaxData (estoque), Pluggy (open finance), Google Calendar/Tasks, VoIPBin (telefonia, só na homologação), Web Push (celular). |

## 10. Fluxo de trabalho (como mudar e publicar)

1. **Sempre comece na `homologacao`.** Commit e push nela são livres.
2. Antes de publicar, rode: `npm test`, `npm run lint` e `npm run build`. Ajuste que mexe no servidor principal (`server.ts`) não é coberto por teste: faça uma prova rápida.
3. **`main` só com pedido explícito** e **só os commits pedidos**. Nunca faça merge da `homologacao` inteira: ela carrega coisas não aprovadas (telefonia, cobrança, migrações preparadas). Caminho usado: criar uma cópia de trabalho (`git worktree`) a partir de `origin/main`, aplicar só os commits com `cherry-pick`, rodar os testes de novo e enviar.
4. Depois de enviar: conferir o deploy na Vercel, abrir o site e testar a rota nova sem login (deve dar 401/404, não 500).
5. **Banco**: só com autorização explícita (seção 7).
6. **Avisos a clientes** (e-mail, WhatsApp, comunicados): nunca sem pedido explícito.
7. **n8n**: mudou o modelo → repassar às cópias dos clientes; publicar é um passo à parte e precisa de OK.
8. Mensagens de commit em português; termine com a linha `Co-Authored-By` da ferramenta usada. Não commitar segredos (`.env`, chaves, tokens): valores ficam na Vercel/VPS.
9. Dado de cliente nunca vai para log, commit ou documento. Em consultas de diagnóstico, só números agregados.

Rodar localmente: `npm install`, `cp .env.example .env` (preencher com um Supabase de desenvolvimento), `npm run dev` (porta 3002, sem recarga automática: recarregue a página). Variáveis: [ENVIRONMENT.md](ENVIRONMENT.md).

Testes: `npm test` (unitários, sem banco real, usa o executor nativo do Node com `tsx`). Pastas em `tests/` por área: `crm`, `marketing`, `servidor`, `financeiro`, `clinica…`, `lib`, `ui`, `varejo`, `chatbot`, `agendamento`. Dois bancos de brincadeira servem de molde: `criarFakeDb` (`tests/marketing/publico.test.ts`) e `bancoDeMentira` (`tests/servidor/_bancoPortal.ts`). O `npm run lint` pode mostrar erros de tipo antigos dentro de `extras/` (fora do build); quem não mexeu ali não precisa corrigi-los. Em cópia de trabalho de outra branch, confira se o erro é novo comparando com a `main`.

Automações do GitHub (`.github/workflows/`): `ci.yml` (tipos, auditoria de dependências, build), `isolation-test.yml` (teste diário de isolamento entre empresas), `uptime.yml` (saúde a cada 5 min), `google-sync.yml` e `notifications-cron.yml`.

## 11. Segurança (resumo)

- Isolamento entre empresas na RLS; segredos só no servidor (`SUPABASE_SERVICE_ROLE_KEY`, chaves de IA, Stripe); `VITE_*` é público.
- Rotas públicas com limite de requisições; links públicos usam token aleatório com prazo (ex.: receita 90 dias).
- Webhooks de entrada protegidos por senha ou assinatura; erro ao cliente sem detalhe interno.
- Cabeçalhos de segurança no `vercel.json`. Pendências e histórico: [SECURITY.md](SECURITY.md), [SECURITY_AUDIT.md](historico/SECURITY_AUDIT.md), [POST_HARDENING_AUDIT.md](POST_HARDENING_AUDIT.md).
- Exclusão de empresa tem fluxo próprio (`exclusaoEmpresa.ts`) com backup; nunca apagar dado sem pedido explícito.

## 12. Receitas rápidas

| Quero… | Faça |
|---|---|
| Adicionar uma tela | Pasta em `src/pages/<módulo>/`, rota em `App.tsx`, item em `navData.ts`; regra de negócio em `src/lib/`. Se tiver `<form>`, registre também em Marketing › Formulários. |
| Adicionar uma rota | Módulo novo em `server/<assunto>.ts` com seu router; registrar em `server.ts`; escolher o middleware; teste em `tests/servidor/`. |
| Adicionar uma tabela | Migração aditiva com `tenant_id` + RLS + política; desfazer em `rollbacks/`; **não aplicar sem autorização**. |
| Receber um webhook | Rota pública com limite, senha/token, resposta rápida e registro do que chegou (modelo: `herospark.ts` + `avisosPagamento.ts`). |
| Mexer num fluxo do n8n | Modelo da Pluppex primeiro, rascunho, conferir execuções, depois cópias dos clientes. |
| Descobrir por que algo falha em produção | Erros e logs de execução na Vercel; tabela de erros do app; para e-mail, diagnosticar por partes (aceito × entregue). Ver [TROUBLESHOOTING.md](TROUBLESHOOTING.md). |

## 13. Onde achar o detalhe

Documentos mais novos e confiáveis: [stripe.md](stripe.md), [SAAS.md](SAAS.md), [ENVIRONMENT.md](ENVIRONMENT.md), [WEBHOOKS.md](WEBHOOKS.md), [financeiro-logica.md](financeiro-logica.md), [regra-de-datas.md](regra-de-datas.md), [CONEXOES_GOOGLE_AURORA.md](CONEXOES_GOOGLE_AURORA.md), [telefonia-voipbin-fase2.md](telefonia-voipbin-fase2.md).

Úteis, mas de **setembro/2026** (a estrutura geral vale; números e listas ficaram para trás): [ARCHITECTURE.md](ARCHITECTURE.md), [API.md](API.md), [DATABASE.md](DATABASE.md), [DEPLOYMENT.md](DEPLOYMENT.md), [AUTHENTICATION.md](AUTHENTICATION.md), [AUTHORIZATION.md](AUTHORIZATION.md), [DATABASE_SECURITY.md](DATABASE_SECURITY.md), [projeto/](projeto/) (PRD, TRD, fluxos, UI/UX, esquema, plano).

Históricos (não são guia de uso): auditorias e relatórios de segurança em [historico/](historico/), [asaas-recorrencia.md](asaas-recorrencia.md) (substituído pelo Stripe), [historico/TODO.md](historico/TODO.md) (plano antigo de refatoração em blocos).

## 14. Regras do produto (não negociáveis)

- O cartão de indicador (KPI) do Financeiro mantém o modelo atual; só se reutiliza.
- Dashboard sempre abre em "Este mês".
- Cliente é chamado pelo **nome da empresa**, não pelo nome do dono.
- Toda página com `<form>` também fica registrada em Marketing › Formulários.
- Cliente que virou Ganho não sai de Ganho; "Pessoal" vai para Desqualificado.
- Produto único: R$ 197 por usuário, com faixas 1/3/5/10/Enterprise.
- Aviso a cliente, e-mail em massa e mudança de banco: só com pedido explícito.
