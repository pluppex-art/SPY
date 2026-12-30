# Entrada de colaborador novo (SPY · Inteligência Comercial)

Para quem acaba de entrar no projeto (pessoa ou IA). Serve também de lista de conferência para quem recebe a pessoa. Base: [RESUMO.md](RESUMO.md); detalhe em [PROJETO.md](PROJETO.md).

## 1. Antes do primeiro dia (quem recebe)
Marque cada acesso **só quando a pessoa realmente precisar** e anote a data. Senhas e chaves nunca vão por mensagem aberta nem para este repositório.

- [ ] Convite no GitHub `pluppex-art/SPY` (permissão de escrita; sem permissão de admin)
- [ ] Convite na Vercel (projeto `spy`) — só leitura de logs, se for desenvolvedor
- [ ] Banco **de desenvolvimento** próprio (não o de produção) e o `.env` preenchido com ele
- [ ] Conta de teste em https://teste.spycrm.com.br (empresa de teste, nunca de cliente)
- [ ] Acesso ao n8n só se for mexer em automação
- [ ] Combinar quem aprova o que vai para a `main`

## 2. Primeiro dia — entender (1 a 2 horas)
1. Ler [RESUMO.md](RESUMO.md) inteiro (uma página).
2. Ler `CLAUDE.md` na raiz: são as regras que valem sempre.
3. Passar os olhos em [PROJETO.md](PROJETO.md): ler o índice e as seções do módulo em que vai trabalhar.
4. Abrir o site de teste, entrar com a conta de teste e clicar nos menus principais (Vendas, Financeiro, Marketing, Aurora).

## 3. Primeiro dia — rodar (30 minutos)
```bash
git clone <repositório> && cd SPY
git checkout homologacao
npm install
cp .env.example .env     # preencher com o banco de DESENVOLVIMENTO
npm run dev              # abre na porta 3002
npm test                 # tem de passar tudo
npm run lint             # tem de passar sem erro
```
Se algo falhar aqui, pare e avise: não siga com o ambiente quebrado.

## 4. Regras que não se negociam
1. Trabalhe na branch `homologacao`. **A `main` é produção** e só recebe commit com pedido explícito do dono.
2. Teste e produção usam o **mesmo banco**. Não rode migração, `DELETE` ou `UPDATE` em massa sem autorização, item por item.
3. Nunca envie e-mail, WhatsApp ou aviso a cliente sem pedido explícito.
4. Nunca coloque segredo (`.env`, chave, token) no código, em commit ou em conversa.
5. Nunca copie dado de cliente para documento, teste ou conversa.
6. Tabela nova: `tenant_id` + RLS + política. O isolamento entre empresas é feito no banco, não na tela.
7. Antes de publicar: `npm test`, `npm run lint` e `npm run build` passando.
8. Mensagem de commit em português, dizendo o que mudou e por quê.
9. Nome do sistema: "SPY · Inteligência Comercial". Cliente é sempre o nome da empresa, não o do dono.
10. IA fica na VPS própria. Não proponha nem ligue IA paga.

## 5. Primeira semana — três tarefas de aquecimento
Todas só na `homologacao`, cada uma em um commit pequeno.

1. **Ler um fluxo de ponta a ponta.** Escolha uma tela (por exemplo, Propostas), ache o arquivo em `src/pages/`, siga até a função que grava no banco e até a política de RLS dela. Escreva meia página do que descobriu.
2. **Corrigir um detalhe visual ou de texto** pedido pelo dono. Mostre o antes e depois.
3. **Escrever um teste** para uma regra que está em `src/lib/` e ainda não tem (veja `tests/` como exemplo).

Ao fim da semana, o dono confere os três e libera tarefas maiores.

## 6. Como pedir ajuda e como entregar
- Dúvida de regra de negócio ou de risco (banco, cliente, produção): pergunte **antes** de fazer.
- Entrega: commit na `homologacao`, aviso com o que mudou, o que foi testado e o que ainda não foi conferido no navegador.
- Se algo foi publicado errado: [ROLLBACK.md](ROLLBACK.md) e [TROUBLESHOOTING.md](TROUBLESHOOTING.md). Avise na hora, não esconda.

## 7. Quando a pessoa sair (quem recebe)
- [ ] Remover do GitHub, da Vercel, do n8n e de qualquer conta de teste
- [ ] Trocar as chaves que a pessoa chegou a ver
- [ ] Conferir que não ficou nenhum commit ou branch pendente sem dono
