# Roteiro de teste com agentes-testadores (SPY Teste QA)

Ferramenta: [web-agent-testers](https://github.com/pierridotite/web-agent-testers) (plugin do Claude Code, MIT). Cada perfil abre um navegador próprio, tenta cumprir um objetivo e entrega relatório com capturas e um teste Playwright por caminho.

## Regras da rodada

- **Só na homologação**, nunca no endereço de produção. Endereço: `<preencher: URL da homologação>`.
- **Só na empresa "SPY Teste QA"** (id `ac411f4e-2d21-413e-8290-f39a9d5cd9fd`). O banco é o mesmo da produção: qualquer dado criado fica lá. Nunca entrar em empresa real.
- **Acessos:** arquivo local `~/Documents/spy-teste-qa/acessos.txt` (fora do repositório). Senha nunca em chat, brief ou commit.
- **Proibido aos agentes:** pagar de verdade, enviar WhatsApp ou e-mail, conectar canal, mexer em Configurações de integração, excluir o que não criaram, usar dado real de pessoa. Parar antes do botão final de pagamento.
- **Dados inventados:** nomes como "Cliente Teste 01", telefone `(11) 90000-0001`, e-mail `cliente01@teste.invalid`.
- **Módulos da empresa:** CRM, Catálogo, Marketing, Financeiro, Produtividade. Aurora, Chatbot, Agentes e Radar estão desligados de propósito.
- Relatório é triagem: agentes erram. Nada vira correção sem confirmação na tela.

## Perfis

| Perfil | Aparelho | Usuário | Foco |
|---|---|---|---|
| tom | iPhone SE (tela pequena) | Vendedor | menus, funil e formulários em tela pequena |
| arjun | Galaxy S24, alto contraste | Vendedor | leitura, contraste, botões |
| nadia | Chrome no computador | Administrador | caminho completo do gestor |
| paul (opcional) | Safari no computador, só teclado | Administrador | foco e acessibilidade |

## Fluxos (do mais ao menos importante)

Cada fluxo termina com: o que funcionou, o que travou, o que confundiu, capturas.

1. **Vendedor no funil** (tom, arjun): entrar; abrir o funil; criar lead "Cliente Teste 01" com valor R$ 500; mover pelas etapas; abrir o lead e registrar uma anotação; criar uma tarefa para amanhã.
2. **Proposta** (nadia): criar proposta para o lead de teste com um produto do catálogo; abrir o link público da proposta; conferir valor, texto e botão de aceite. Não assinar.
3. **Checkout** (tom, nadia): Planos › Checkout; ver textos e preço; avançar até a tela de pagamento e **parar**.
4. **Financeiro** (nadia): abrir o painel; trocar o período; criar uma conta a receber de teste; abrir o cartão de indicadores no celular (tom) e ver se algo corta. Observar sem alterar o desenho do cartão.
5. **Formulários** (arjun, tom): preencher os formulários públicos de Marketing › Formulários com dados inventados; conferir validação de campo vazio e de e-mail errado, e a mensagem de sucesso.
6. **Acessibilidade geral** (paul): navegar só por teclado no funil e no formulário; apontar onde o foco some.

## Execução

1. Instalar: `/plugin marketplace add pierridotite/web-agent-testers` e `/plugin install web-agent-testers@web-agent-testers`.
2. Rodar `/web-agent-testers:test-site <URL da homologação>` com perfis e fluxos acima, 3 a 4 perfis.
3. Saídas: `web-agent-testers/REPORT.md`, `report/index.html` e `tests/` (Playwright).
4. Entrar uma vez como cada usuário antes de rodar, para confirmar que o login abre.

## Depois da rodada

- Triar `REPORT.md`: confirmar cada achado na tela, descartar falso positivo.
- Confirmados: lista de correções na `homologacao`; produção só com pedido explícito.
- Limpar: excluir os leads, propostas e lançamentos criados na empresa de teste (ou deixar para a próxima rodada).
- Trocar as senhas dos dois usuários de teste.

## Fora do alcance

Push no iPhone e app instalado na tela inicial, WhatsApp, telefonia, n8n, e-mails e a Aurora. O WebKit simulado não é o Safari de verdade: confirmar em aparelho real o que for específico de iPhone.
