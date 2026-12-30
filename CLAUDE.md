# SPY · Inteligência Comercial — regras do projeto

Instruções para quem (pessoa ou IA) mexe neste repositório.

## Ambientes e publicação
- Todo trabalho vai primeiro para a branch `homologacao` (https://teste.spycrm.com.br).
- `main` é produção (Vercel publica sozinha). Só sobe com pedido explícito, e só os commits pedidos — nunca juntar a `homologacao` inteira.
- **Homologação e produção usam o MESMO banco Supabase.** Migração aplicada vale para os clientes na hora. Aplicar só com autorização explícita; escrever a migração de forma compatível com o código antigo e o novo.
- Não commitar segredos (`.env`, chaves, tokens). Valores ficam na Vercel/VPS.

## Produto
- Nome do sistema: "SPY · Inteligência Comercial" (nunca "S.P.Y." em texto novo).
- O cartão de indicador (KPI) do Financeiro não muda de modelo; só se reutiliza.
- Toda página com `<form>` também é registrada em Marketing › Formulários.
- O dashboard sempre abre em "Este mês".
- Cliente é identificado pelo nome da empresa, não pelo nome do dono.

## Código
- Testes: `npm test` (unitários, sem banco real) e `npm run lint` (tsc) precisam passar antes de publicar.
- Isolamento entre empresas é feito por RLS no banco (`has_tenant_access`); filtro na tela não é segurança.
- Funções SECURITY DEFINER novas: `set search_path`, checar tenant dentro e revogar EXECUTE de `anon`/`PUBLIC`.
- Mensagens de commit em português.
