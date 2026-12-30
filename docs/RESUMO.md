# SPY · Inteligência Comercial — resumo

Versão curta. Tudo em detalhe: [PROJETO.md](PROJETO.md). Estado em 30/12/2026.

## O que é
CRM/ERP **multiempresa** vendido como serviço. Um sistema só, várias empresas isoladas pelo banco (RLS). IA só na **Aurora** e nos agentes de WhatsApp, rodando na **VPS própria** (sem IA paga).

## Onde fica cada coisa
| | |
|---|---|
| Produção | https://www.spycrm.com.br — branch `main` |
| Teste | https://teste.spycrm.com.br — branch `homologacao` |
| n8n (automações) | https://n8n.spycrm.com.br |
| Código | GitHub `pluppex-art/SPY` · site e servidor na Vercel (projeto `spy`) · banco no Supabase |

**Atenção:** teste e produção usam o **mesmo banco**. Migração aplicada vale para os clientes na hora.

## Pastas que importam
- `src/pages/<módulo>/` telas · `src/lib/` regras de negócio sem tela · `src/contexts/` sessão e dados
- `server.ts` + `server/*.ts` servidor (um arquivo por assunto)
- `supabase/migrations/` banco · `tests/` testes · `docs/` documentação

## Rodar e testar
```bash
npm install && cp .env.example .env   # preencher com um Supabase de desenvolvimento
npm run dev       # porta 3002
npm test          # testes (sem banco real)
npm run lint      # tipos
npm run build     # montar
```

## Como publicar (regras de ouro)
1. Trabalhe sempre na `homologacao`.
2. `main` **só com pedido explícito** e só os commits pedidos (nunca juntar a `homologacao` inteira).
3. Antes de enviar: testes, tipos e build passando. Depois: conferir o deploy e abrir o site.
4. **Banco** (migração/DDL): só com autorização, item por item. Migração aditiva e compatível com o código antigo.
5. **Aviso a cliente** (e-mail, WhatsApp): nunca sem pedido explícito.
6. **n8n**: modelo da Pluppex primeiro, depois as cópias dos clientes; publicar é passo à parte.
7. Segredos nunca no código nem em log. Dado de cliente nunca em documento.

## Segurança em uma frase
Quem isola as empresas é a **RLS do banco**, não a tela. Tabela nova = `tenant_id` + RLS + política. Rota nova = escolher `requireUser`, `requireApiKey` ou `requireMaster`.

## Regras do produto
Nome: "SPY · Inteligência Comercial". Dashboard abre em "Este mês". Cliente = nome da empresa. Toda página com `<form>` também em Marketing › Formulários. KPI do Financeiro não muda de modelo.

## Rotinas que rodam sozinhas
Avisos no celular (1 min), cobrança de primeiro contato (15 min), e-mails automáticos (5 min), repescagem por falta de pagamento (10 min), rotina diária (06:30 UTC), cobrança do SPY (06:15 UTC). Só existem em **produção**.

## Quando algo der errado
Erros e logs na Vercel → tabela de erros do app → [TROUBLESHOOTING.md](TROUBLESHOOTING.md). Em venda que não aparece: Integrações › HeroSpark mostra cada aviso recebido.
