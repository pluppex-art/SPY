# Classificação de etapa e de atividades — Vendas Consultivas

> Documento gerado por `scripts/gerarDocsClassificacao.ts`. Não editar à mão: mude as gramáticas em `tests/servidor/gramaticasEtapa.ts` e gere de novo.

## Como ler

Este funil tem as etapas, nesta ordem: **Novo Lead** → **Qualificação** → **Diagnóstico** → **Reunião / Apresentação** → **Proposta** → **Follow-Up** → **Negociação** → **Contrato** → **Ganho** → **Perdido** → **Desqualificado**.

O documento tem dois tipos de bloco:

1. **Blocos de etapa** — um por etapa do funil. Dizem que tipo de conversa leva o lead para aquela etapa.
2. **Blocos de atividade** — Ligação, E-mail, Reunião e Outro (proposta/orçamento, contrato/pagamento, retorno/follow-up, cliente vai retornar). Dizem que atividade a conversa pede, quem faz e **para quando**.

Cada bloco lista os **modelos de frase**. Cada modelo tem “espaços” com várias opções e o gerador cruza todas — um modelo vira milhares de frases. Em cima disso entram saudações, despedidas, abreviações (vc, pfv, orc), caixa alta, acento faltando, letra repetida e emoji, combinados entre si.

Regras que valem para todos os blocos:

- A regra **só avança** etapa; nunca volta.
- **Ganho, Perdido e Desqualificado nunca são automáticos**: o classificador só sugere, e uma pessoa confirma. Lead em Ganho não sai de Ganho.
- **Desqualificado** cobre: número errado, vaga de emprego, fornecedor oferecendo serviço, estudante, golpe/spam, pedido para sair da lista, **conversa pessoal** (família, amor, amigos, saúde, igreja, futebol, lazer, dinheiro entre pessoas) e **conversa de colegas de trabalho** (escala, ponto, RH, chefe, metas, reunião interna, sistema da loja).
- Conversa pessoal ou de colegas **só vira Desqualificado se não houver nenhum sinal de venda**. “Vou falar com meu marido sobre o orçamento” continua sendo follow-up de venda.
- Sinais que se contradizem (“quero fechar” e “vou pensar” na mesma conversa) viram **dúvida**, e quem decide é a IA (revisão depois de gravar).
- Papo neutro (bom dia, obrigado, endereço, suporte) **não mexe** em nada.

## Resumo dos números

| Bloco | Cenários | Acertos | Frases-base possíveis |
|---|---:|---:|---:|
| Novo Lead | 12.000 | 12.000 | 9.516 |
| Qualificação | 12.000 | 12.000 | 58.248 |
| Diagnóstico | 12.000 | 12.000 | 186.096 |
| Reunião / Apresentação | 12.000 | 12.000 | 256.200 |
| Proposta | 12.000 | 12.000 | 64.464 |
| Follow-Up | 12.000 | 12.000 | 20.080 |
| Negociação | 12.000 | 12.000 | 19.644 |
| Contrato | 12.000 | 12.000 | 18.378 |
| Ganho | 12.000 | 12.000 | 3.244 |
| Perdido | 12.000 | 12.000 | 18.876 |
| Desqualificado | 12.000 | 12.000 | 47.120 |
| Atividade — Ligação | 12.000 | 12.000 | 40.500 |
| Atividade — E-mail | 12.000 | 12.000 | 5.265.000 |
| Atividade — Reunião | 12.000 | 12.000 | 849.012 |
| Atividade — Outro (proposta/orçamento) | 12.000 | 12.000 | 244.350 |
| Atividade — Outro (contrato/pagamento) | 12.000 | 12.000 | 257.470 |
| Atividade — Outro (retorno/follow-up) | 12.000 | 12.000 | 121.050 |
| Atividade — Outro (cliente vai retornar) | 12.000 | 12.000 | 16.940 |
| (papo neutro) | 12.000 | 12.000 | — |
| **Total** | **228.000** | **228.000** (100.00%) | **7.496.188** |

**Limite honesto:** essas frases foram escritas por nós a partir dos mesmos modelos que o classificador conhece, então o acerto alto prova que a regra cumpre o desenho, não que acerta em conversas reais. Para ter uma medida fora das gramáticas, há frases escritas do zero (`tests/servidor/frasesLivres.ts`): 70 de etapa acertaram 65 e 36 de pessoal/colegas/atividades acertaram 33 antes dos ajustes (cerca de 93% e 92%). Para medir de verdade, compara-se a decisão da regra com as etapas que o time moveu à mão (só contagens, sem ler texto de cliente).

## Bloco 1 — Novo Lead

Primeiro contato: cumprimentos, 'tem alguém aí?', pedido de ajuda sem dizer o quê. Nada aqui move o lead; ele fica na entrada até aparecer um sinal de venda.

- **O que acontece:** a conversa **não move** o lead (ele fica onde está).
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 9.516 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `nl-saudacao` | cliente | `{saud} {compl} {fim}` | — | 6.000 |
| `nl-chegou` | cliente | `{abre} {nome} {fecha}` | — | 3.300 |
| `nl-ajuda` | cliente | `{saud} {frase}` | — | 216 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`nl-saudacao`**
- `{saud}` (20): oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · hey · salve · oi oi · ola ola · bom diaaa · boa tardee · eai · hello · oii tudo bem · ola tudo bem · bom dia tudo bem · boa tarde tudo bem
- `{compl}` (25):  · tudo bem? · tudo bom? · como vai? · td bem? · tudo certo? · alguem ai? · tem alguem ai? · posso falar com voces? · voces estao ai? · chegou minha mensagem? · pode me atender? · voce pode me ajudar? · preciso de ajuda · queria falar com voces · uma duvida · poderia me ajudar? · tem alguem para me atender? · estao atendendo? · vcs estao online? · ja estao funcionando? · me respondem por aqui? · e esse o numero certo? · esse numero e de vcs? · posso mandar mensagem aqui?
- `{fim}` (12):  · por favor · obrigado · pfv · ok? · valeu · 😊 · 🙏 · ! · kkk · 👍 · rs

**`nl-chegou`**
- `{abre}` (10): me chamo · meu nome e · aqui e o · aqui e a · sou o · sou a · falo com o · falo com a · e o · e a
- `{nome}` (30): joao · maria · carlos · ana · pedro · juliana · marcos · fernanda · rafael · patricia · lucas · camila · bruno · aline · diego · renata · paulo · tatiane · andre · vanessa · felipe · luciana · gustavo · bianca · rodrigo · carla · thiago · debora · leandro · simone
- `{fecha}` (11):  · tudo bem? · boa tarde · bom dia · obrigado · prazer · 😊 · boa noite · tudo certo? · como vai? · td bem?

**`nl-ajuda`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{frase}` (18): preciso de ajuda · voce pode me ajudar · tem alguem que possa me atender · pode me ajudar por favor · estou com uma duvida · tenho uma pergunta · posso te fazer uma pergunta · pode me responder uma coisa · posso tirar uma duvida · estou procurando uma pessoa · quem esta atendendo · com quem eu falo · e com voce que eu falo · quem e voce · pode me dar um minutinho · tem um minuto · voce esta ai · ola alguem pode me ajudar

### Exemplos reais do corpus

- 👤 cliente: opa, oi
- 👤 cliente: boa tarde! oi rs por favor
- 👤 cliente: boa tarde, eai kkk desde ja agradeco
- 👤 cliente: bom diaaa! oi oi voces estao ai? rs...
- 👤 cliente: FALA, HELLO ESSE NUMERO E DE VCS? 🙏 VALEU
- 👤 cliente: boa tarde! boa tarde tudo bem posso falar com voces?! obrigado
- 👤 cliente: bom diaaa uma duvida por favor
- 👤 cliente: boa tarde! salve vc pode me ajudar? pfv pfv
- 👤 cliente: boa tarde, me chamo joao obg
- 👤 cliente: Oi tudo bem? me chamo lucas como vai? pfv
- 👤 cliente: boa noite, e o aline prazer!
- 👤 cliente: Oi gente, falo com a juliana tudo certo? rs
- 👤 cliente: oi, sou a patricia obrigado tmj
- 👤 cliente: OIE, AQUI E A ALINE PFV
- 👤 cliente: EI, E O GUSTAVO CM VAI? OK?
- 👤 cliente: hey, e a vanessa bom dia...
- 👤 cliente: Oi tudo bem? preciso de ajuda obrigado
- 👤 cliente: boa noite, ola tenho uma pergunta ok?
- 👤 cliente: oi! oi tudo bem pode me responder uma coisa
- 👤 cliente: OII BOA TARDE QUEM E VC TMJ
- 👤 cliente: FALA, OI TEM UM MINUTO POR FAVOR
- 👤 cliente: olaaa! boa noite pode me ajudar por favor...
- 👤 cliente: OLA, BOA NOITE VOCE PODE ME AJUDAR OBG
- 👤 cliente: ola tudo bem, oi tudo bem posso te fazer uma pergunta!

## Bloco 2 — Qualificação

O cliente demonstra interesse ou pergunta como funciona: viu o anúncio, quer saber mais, pergunta o que a empresa faz. Sobe para Qualificação (só existe no funil consultivo).

- **O que acontece:** a conversa leva o lead para **Qualificação** (só avança, nunca volta).
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 58.248 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `q-saber` | cliente | `{saud} {quero} saber {mais} {obj}` | — | 14.040 |
| `q-origem` | cliente | `{saud} {vi} {onde}` | — | 1.728 |
| `q-funciona` | cliente | `{saud} {perg} {obj} {fim}` | — | 9.000 |
| `q-oferta` | cliente | `{saud} {voces} {verbo} {coisa}` | — | 4.560 |
| `q-interesse` | cliente | `{saud} {tenho} {em} {obj}` | — | 8.100 |
| `q-quais` | cliente | `{saud} {quais} {tipo} {voces} {tem}` | — | 18.480 |
| `q-conhecer` | cliente | `{saud} {quero} conhecer {obj}` | — | 2.340 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`q-saber`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{quero}` (13): quero · queria · gostaria de · preciso · precisava · queremos · gostariamos de · estou precisando de · estou querendo · tenho vontade de · vou querer · preciso muito de · quero muito
- `{mais}` (6): mais sobre · como funciona · tudo sobre · melhor sobre · um pouco mais sobre · detalhes sobre
- `{obj}` (15): o servico · o produto · o plano · a assessoria · o curso · o treinamento · a consultoria · o sistema · a mentoria · a solucao · o trabalho de voces · o atendimento · o programa · o pacote · o modelo

**`q-origem`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{vi}` (8): vi · vimos · achei · encontrei · descobri · conheci · acabei de ver · acabei de achar
- `{onde}` (18): o anuncio de voces no instagram · o anuncio no facebook · voces no google · o site de voces · o perfil de voces · um video de voces · um post de voces · a pagina de voces · o anuncio de voces · o instagram de voces · o story de voces · uma propaganda de voces · o folheto de voces · o panfleto de voces · o youtube de voces · o canal de voces · o tiktok de voces · o anuncio que voces fizeram

**`q-funciona`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{perg}` (10): como funciona · me explica como funciona · pode explicar como funciona · como e · como e que funciona · queria entender como funciona · poderia me explicar como funciona · me fala como funciona · como seria · como voces trabalham com
- `{obj}` (15): o servico · o produto · o plano · a assessoria · o curso · o treinamento · a consultoria · o sistema · a mentoria · a solucao · o trabalho de voces · o atendimento · o programa · o pacote · o modelo
- `{fim}` (5):  · por favor · pfv · obrigado · ?

**`q-oferta`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{voces}` (2): voces · vcs
- `{verbo}` (10): trabalham com · fazem · vendem · atendem · oferecem · possuem · tem · entregam · instalam · prestam servico de
- `{coisa}` (19): atacado · varejo · empresas · pessoa fisica · pequenas empresas · todo o brasil · a minha regiao · projetos sob medida · pronta entrega · nota fiscal · suporte · garantia · visita tecnica · personalizacao · assistencia · treinamento · implantacao · consultoria · mentoria

**`q-interesse`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{tenho}` (9): tenho interesse · temos interesse · estou interessado · estou interessada · estamos interessados · me interessei · fiquei interessado · fiquei interessada · me interessa
- `{em}` (5): em · no · nisso: · em saber sobre · em conhecer
- `{obj}` (15): o servico · o produto · o plano · a assessoria · o curso · o treinamento · a consultoria · o sistema · a mentoria · a solucao · o trabalho de voces · o atendimento · o programa · o pacote · o modelo

**`q-quais`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{quais}` (5): quais · que · quais sao os · quais sao as · me fala quais
- `{tipo}` (11): produtos · servicos · planos · opcoes · modelos · tipos · marcas · categorias · cursos · pacotes · cores
- `{voces}` (4): voces · vcs · a empresa · voce
- `{tem}` (7): tem · oferecem · possuem · vendem · trabalham · fazem · disponibilizam

**`q-conhecer`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{quero}` (13): quero · queria · gostaria de · preciso · precisava · queremos · gostariamos de · estou precisando de · estou querendo · tenho vontade de · vou querer · preciso muito de · quero muito
- `{obj}` (15): o servico · o produto · o plano · a assessoria · o curso · o treinamento · a consultoria · o sistema · a mentoria · a solucao · o trabalho de voces · o atendimento · o programa · o pacote · o modelo

### Exemplos reais do corpus

- 👤 cliente: OLA, QUERO SABER MAIS SOBRE O SERVICO 🙏
- 👤 cliente: ola! boa tarde queremos saber como funciona o servico desde ja agradeco
- 👤 cliente: boa tarde e ai vou querer saber tudo sobre o servico 😊
- 👤 cliente: FALA, PRECISO SABER UM POUCO MAIS SOBRE O SERVICO 😅
- 👤 cliente: EI, BOM DIA DESCOBRI O ANUNCIO NO FACEBOOK PFV
- 👤 cliente: boa noite, opa acabei de ver o anuncio de voces no instagram pfv
- 👤 cliente: ola! ola tudo bem vi o anuncio de voces no instagram blz
- 👤 cliente: BOM DIA, OLA COMO E QUE FUNCIONA O MODELO PFV ✅
- 👤 cliente: BOA NOITE, OPA PODE EXPLICAR COMO FUNCIONA O TRABALHO DE VOCES PFV 🙏
- 👤 cliente: ei fala como funciona a consultoria pfv kkk
- 👤 cliente: oi gente, ola como voces trabalham com o produto pfv 😉
- 👤 cliente: Boa noite, boa noite voces possuem nota fiscal pfv
- 👤 cliente: ola e ai voces oferecem suporte obrigado
- 👤 cliente: boa noite, oi tudo bem voces atendem suporte 🙏
- 👤 cliente: BOA NOITE, BOA TARDE ESTOU INTERESSADA EM O PACOTE 🤝
- 👤 cliente: oi gente, oi tudo bem fiquei interessado em o trabalho de vcs blz
- 👤 cliente: boaaa tarde, oie fiquei interessado nisso: o sistema ✅
- 👤 cliente: e ai, ola temos interesse em saber sobre o curso 🤝
- 👤 cliente: hey, oi tudo bem me fala quais opcoes voce tem...
- 👤 cliente: boa noite oie quais sao os marcas a empresa possuem 😉
- 👤 cliente: boa tarde! bom dia que pacotes vcs trabalham 🤝
- 👤 cliente: ola, opa gostaria de conhecer o trabalho de vcs!
- 👤 cliente: olaaa tudo bem precisava conhecer o plano ✅
- 👤 cliente: opa, estou precisando de conhecer a solucao desde ja agradeco

## Bloco 3 — Diagnóstico

O cliente conta do negócio, do problema ou da meta: tamanho da empresa, dor, o que faz hoje, quanto fatura, o que quer resolver.

- **O que acontece:** a conversa leva o lead para **Diagnóstico** (só avança, nunca volta).
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 186.096 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `d-empresa` | cliente | `{saud} {tenho} {qtd} {gente}` | — | 31.920 |
| `d-somos` | cliente | `{saud} {somos} {uma} {seg} {compl}` | — | 24.960 |
| `d-dor` | cliente | `{saud} {meu} {tipo} {e} {prob}` | — | 57.600 |
| `d-hoje` | cliente | `{saud} {hoje} {fazemos} {coisa}` | — | 20.160 |
| `d-dificuldade` | cliente | `{saud} {estamos} {com} {prob}` | — | 11.520 |
| `d-objetivo` | cliente | `{saud} {meta} {e} {obj}` | — | 9.216 |
| `d-resolver` | cliente | `{saud} {preciso} {verbo} {prob}` | — | 19.200 |
| `d-faturamento` | cliente | `{saud} {fat} {valor} {por}` | — | 11.520 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`d-empresa`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{tenho}` (10): tenho · temos · possuimos · possuo · hoje temos · hoje tenho · aqui temos · aqui tenho · atualmente temos · atualmente tenho
- `{qtd}` (19): 2 · 3 · 4 · 5 · 6 · 8 · 10 · 12 · 15 · 20 · 25 · 30 · 40 · 50 · 80 · 100 · 150 · 200 · 300
- `{gente}` (14): funcionarios · vendedores · colaboradores · atendentes · lojas · filiais · clientes · maquinas · carros · veiculos · alunos · pacientes · obras · projetos

**`d-somos`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{somos}` (4): somos · sou · temos · tenho
- `{uma}` (2): uma · um
- `{seg}` (26): loja · clinica · escola · industria · fabrica · oficina · startup · rede de lojas · franquia · fazenda · academia · escritorio · consultoria · construtora · restaurante · padaria · transportadora · imobiliaria · farmacia · pet shop · salao · hotel · marcenaria · grafica · revenda · cooperativa
- `{compl}` (10):  · pequena · de medio porte · familiar · aqui na cidade · com 10 anos de mercado · que esta crescendo · nova · tradicional · em expansao

**`d-dor`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{meu}` (4): meu · nosso · o meu · o nosso
- `{tipo}` (10): maior problema · principal problema · maior desafio · principal desafio · gargalo · maior dor · problema · desafio · maior dificuldade · incomodo
- `{e}` (6): e · hoje e · atualmente e · agora e · seria · eh
- `{prob}` (20): perder vendas · desorganizacao · falta de controle · retrabalho · atrasos nas entregas · resposta lenta no whatsapp · poucos clientes novos · clientes que somem · equipe sem padrao · falta de previsibilidade · controle do estoque · inadimplencia · custos altos · demora para responder o cliente · cobranca de clientes · agenda bagunçada · falta de leads · vendedor sem acompanhamento · planilha que quebra · informacao espalhada

**`d-hoje`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{hoje}` (7): hoje · atualmente · no momento · ate agora · aqui · hoje em dia · ate hoje
- `{fazemos}` (15): a gente controla · nos controlamos · eu controlo · fazemos · faco · usamos · uso · gerenciamos · gerencio · atendemos · vendemos · perdemos · perco · dependemos de · trabalhamos com
- `{coisa}` (16): tudo na planilha · tudo no papel · tudo pelo whatsapp · tudo manualmente · tudo no caderno · no excel · no grupo do whatsapp · na memoria · com um sistema antigo · sem nenhum controle · com varias ferramentas soltas · so por indicacao · tudo pelo telefone · pelo instagram · com poucos clientes · muitos clientes por mes

**`d-dificuldade`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{estamos}` (6): estamos · estou · to · tamos · vivemos · vivo
- `{com}` (8): com muito · com · enfrentando · sofrendo com · lidando com · tendo · batendo cabeca com · passando por
- `{prob}` (20): perder vendas · desorganizacao · falta de controle · retrabalho · atrasos nas entregas · resposta lenta no whatsapp · poucos clientes novos · clientes que somem · equipe sem padrao · falta de previsibilidade · controle do estoque · inadimplencia · custos altos · demora para responder o cliente · cobranca de clientes · agenda bagunçada · falta de leads · vendedor sem acompanhamento · planilha que quebra · informacao espalhada

**`d-objetivo`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{meta}` (12): o objetivo · a meta · a ideia · o plano · o foco · nossa meta · minha meta · nosso objetivo · meu objetivo · a necessidade · nossa necessidade · minha necessidade
- `{e}` (4): e · seria · era · principal e
- `{obj}` (16): dobrar as vendas · organizar o comercial · parar de perder cliente · aumentar o ticket medio · reduzir o custo · automatizar o atendimento · ter previsibilidade · bater a meta do mes · abrir uma segunda unidade · profissionalizar a equipe · vender mais pelo whatsapp · acompanhar cada vendedor · responder mais rapido · organizar os leads · fechar mais propostas · crescer 30% no ano

**`d-resolver`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{preciso}` (8): preciso · precisamos · quero · queremos · queria · busco · buscamos · procuramos
- `{verbo}` (10): resolver · acabar com · evitar · reduzir · controlar · organizar · melhorar · diminuir · parar de ter · deixar de ter
- `{prob}` (20): perder vendas · desorganizacao · falta de controle · retrabalho · atrasos nas entregas · resposta lenta no whatsapp · poucos clientes novos · clientes que somem · equipe sem padrao · falta de previsibilidade · controle do estoque · inadimplencia · custos altos · demora para responder o cliente · cobranca de clientes · agenda bagunçada · falta de leads · vendedor sem acompanhamento · planilha que quebra · informacao espalhada

**`d-faturamento`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{fat}` (8): faturamos · faturo · vendemos · vendo · atendemos · atendo · emitimos · recebemos
- `{valor}` (12): cerca de 50 · uns 80 · mais ou menos 120 · em media 200 · aproximadamente 30 · por volta de 300 · uns 15 · cerca de 500 · 50 · 100 · 250 · 1000
- `{por}` (10): mil por mes · mil reais por mes · pedidos por mes · clientes por mes · vendas por mes · atendimentos por dia · contratos por mes · mil ao mes · propostas por mes · leads por mes

### Exemplos reais do corpus

- 👤 cliente: oii tenho 2 funcionarios por favor
- 👤 cliente: boa tarde atualmente temos 30 funcionarios obrigado
- 👤 cliente: ola, e ai aqui temos 6 vendedores
- 👤 cliente: salve, somos uma loja!
- 👤 cliente: boa tarde temos um franquia que esta crescendo 🙏
- 👤 cliente: BOM DIA! E AI SOMOS UM IMOBILIARIA DE MEDIO PORTE TUDO BEM
- 👤 cliente: boa tarde meu maior problema e perder vendas tudo bem
- 👤 cliente: OI TUDO BEM? BOA TARDE O MEU INCOMODO SERIA COBRANCA DE CLIENTES
- 👤 cliente: bom diaaa, e ai meu incomodo agora e falta de previsibilidade 😅
- 👤 cliente: oie, hoje a gente controla tudo na planilha 👍
- 👤 cliente: Boa noite, boa tarde ate hoje uso no grupo do whatsapp pfv
- 👤 cliente: ola tudo bem, e ai hoje em dia dependemos de tudo pelo telefone ok?
- 👤 cliente: opa estamos com muito perder vendas rs
- 👤 cliente: hey, boa tarde estamos com cobranca de clientes 😅
- 👤 cliente: ei oi tudo bem estamos com muito falta de controle
- 👤 cliente: E ai, o objetivo e dobrar as vendas 🙌
- 👤 cliente: BOA TARDE MINHA META E VENDER MAIS PELO WHATSAPP TMJ
- 👤 cliente: oie, e ai o objetivo seria reduzir o custo
- 👤 cliente: E ai, preciso resolver perder vendas 🙌
- 👤 cliente: BOA TARDE BUSCAMOS CONTROLAR ATRASOS NAS ENTREGAS TMJ
- 👤 cliente: oie, e ai queria deixar de ter equipe sem padrao
- 👤 cliente: opa faturamos cerca de 50 mil por mes rs
- 👤 cliente: hey, boa tarde emitimos cerca de 50 mil ao mes 😅
- 👤 cliente: ei oi tudo bem faturamos cerca de 50 mil reais por mes

## Bloco 4 — Reunião / Apresentação

O cliente pede reunião, ligação ou visita, ou a reunião é combinada: o vendedor confirma dia e hora, manda o link, ou o cliente aceita a oferta ('pode ser', 'amanhã às 15h').

- **O que acontece:** a conversa leva o lead para **Reunião / Apresentação** (só avança, nunca volta).
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 256.200 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `r-marcar` | cliente | `{saud} {quero} {marcar} {uma} {quando}` | — | 241.920 |
| `r-ligar` | cliente | `{saud} {liga} {quando}` | — | 1.440 |
| `r-horario` | cliente | `{saud} {tem} {horario} {quando}` | — | 4.320 |
| `r-conversar` | cliente | `{saud} {podemos} {falar} {quando}` | — | 5.040 |
| `r-visita` | cliente | `{saud} {pode} {visita}` | — | 720 |
| `r-falar` | cliente | `{saud} {quero} falar com {quem}` | — | 384 |
| `r-v-marcada` | vendedor | `{ok} {reuniao} {dia}` | — | 1.456 |
| `r-v-link` | vendedor | `{segue} {link} {da} {reuniao}` | — | 896 |
| `r-aceita` | cliente | `{resp}` | — | 24 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`r-marcar`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{quero}` (14): quero · queria · gostaria de · preciso · podemos · vamos · bora · seria possivel · da pra · podia · poderiamos · queremos · gostariamos de · precisamos
- `{marcar}` (8): marcar · agendar · combinar · fazer · ter · bater · alinhar · definir
- `{uma}` (10): uma reuniao · uma call · uma videochamada · um bate papo · uma conversa · uma apresentacao · uma demonstracao · uma visita · uma ligacao · um papo

**`r-ligar`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{liga}` (12): me liga · me ligue · pode me ligar · podem me ligar · liga pra mim · liga para mim · pode ligar · podem ligar · me telefona · pode me telefonar · me chama no telefone · consegue me ligar

**`r-horario`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{tem}` (6): tem · teria · voce tem · voces tem · existe · ha
- `{horario}` (5): horario · disponibilidade · agenda · um horario · disponibilidade de agenda

**`r-conversar`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{podemos}` (7): podemos · posso · da para · vamos · pode · podem · podiamos
- `{falar}` (5): conversar · falar · marcar · agendar · ligar

**`r-visita`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{pode}` (6): podem · pode · poderiam · poderia · voces podem · voce pode
- `{visita}` (10): vir aqui na empresa · passar aqui na minha loja · aparecer aqui no escritorio · visitar a minha empresa · vir na minha casa · passar aqui amanha · vir aqui na fabrica · visitar nossa unidade · passar aqui na clinica · aparecer aqui na obra

**`r-falar`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{quero}` (4): quero · queria · gostaria de · preciso
- `{quem}` (8): um consultor · um vendedor · o responsavel · um atendente · alguem por telefone · alguem da equipe por video · um especialista ao vivo · voce por ligacao

**`r-v-marcada`**
- `{ok}` (8): perfeito · combinado · otimo · fechado · confirmado · beleza · ok · certo
- `{reuniao}` (13): reuniao marcada para · reuniao agendada para · ficou agendado para · ficou marcado para · agendei para · marquei para · confirmei para · visita agendada para · call marcada para · nos falamos · nos vemos · te ligo · te espero
- `{dia}` (14): amanha as 15h · quinta as 10h · sexta as 14h · segunda as 9h · quarta as 16h · terca as 11h · hoje as 17h · sabado as 10h · amanha de manha · quinta de tarde · dia 15 as 10h · dia 20 as 14h · dia 8 as 9h · terca as 15h30

**`r-v-link`**
- `{segue}` (7): segue · aqui esta · olha · mandei · enviei · te mandei · vai
- `{link}` (4): o link · o convite · o endereco · a localizacao
- `{da}` (4): da · do · para a · para o
- `{reuniao}` (8): reuniao · meet · zoom · call · chamada · visita · apresentacao · demonstracao

**`r-aceita`**
- `{resp}` (24): sim · pode ser · pode sim · combinado · fechado · beleza · perfeito · otimo · claro · bora · topo · ok · show · quero sim · amanha as 15h · pode ser amanha · hoje a tarde · sexta de manha · segunda as 10h · quinta as 14h30 · pode ser as 9h · terca de tarde · dia 20 as 10h · amanha de manha

### Exemplos reais do corpus

- 👤 cliente: quero marcar uma reuniao
- 👤 cliente: BOA TARDE, BOA TARDE BORA MARCAR UMA DEMONSTRACAO NA TERCA 🙌
- 👤 cliente: E ai gostariamos de marcar uma videochamada depois do almoco ✅
- 👤 cliente: ola me chama no telefone assim que possivel kkk
- 👤 cliente: Boa tarde! boa noite liga pra mim tmj
- 👤 cliente: Ola! oi tudo bem me chama no telefone de manha...
- 👤 cliente: oi gente, bom dia vc tem horario semana q vem ✅
- 👤 cliente: OLA, OPA VC TEM UM HORARIO PRA CONVERSARMOS...
- 👤 cliente: EI, E AI VOCE TEM DISPONIBILIDADE AMANHA VALEU
- 👤 cliente: FALA, OPA DA PRA AGENDAR NA QUARTA AS 15H KKK
- 👤 cliente: oie, ola tudo bem vamos ligar hoje a noite
- 👤 cliente: OLA TUDO BEM, BOA TARDE VCS PODEM VISITAR NOSSA UNIDADE VALEU
- 👤 cliente: oi, opa voces podem vir aqui na empresa 😉
- 👤 cliente: OIE, BOM DIA PODERIA VISITAR A MINHA EMPRESA VALEU
- 👤 cliente: fala, boa noite quero falar com um consultor valeu
- 👤 cliente: ola, fala queria falar com um consultor desde ja agradeco
- 👤 cliente: Boa tarde! ola tudo bem queria falar com o responsavel kkk
- 🧑‍💼 vendedor: opa, perfeito visita agendada para quinta de tarde blz
- 🧑‍💼 vendedor: E ai, confirmado call marcada para quinta as 10h por favor
- 🧑‍💼 vendedor: Opa, olha o link do apresentacao obg
- 🧑‍💼 vendedor: E ai, aqui esta a localizacao para o apresentacao valeu
- 🧑‍💼 vendedor: oi! mandei o endereco da meet valeu
- 👤 cliente: (depois de “Podemos marcar uma reuniao para te mostrar como funciona?”) olaaa tudo bem, dia 20 as 10h 🙏
- 👤 cliente: (depois de “Podemos marcar uma reuniao para te mostrar como funciona?”) oieee, topo valeu

## Bloco 5 — Proposta

O cliente pede preço, orçamento ou proposta, ou o vendedor envia valores, proposta ou orçamento.

- **O que acontece:** a conversa leva o lead para **Proposta** (só avança, nunca volta).
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 64.464 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `p-quanto` | cliente | `{saud} {quanto} {prod}` | — | 2.160 |
| `p-qual` | cliente | `{saud} {qual} {valor}` | — | 864 |
| `p-peco` | cliente | `{saud} {pode} {mandar} {coisa}` | — | 4.320 |
| `p-quero-orc` | cliente | `{saud} {quero} {um} {orc}` | — | 2.304 |
| `p-manda` | cliente | `{saud} {manda} {a} {coisa} {fim}` | — | 18.816 |
| `p-v-segue` | vendedor | `{segue} {a} {coisa} {fim}` | — | 2.400 |
| `p-v-valor` | vendedor | `{o} {valor} {fica} {num} {por}` | — | 33.600 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`p-quanto`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{quanto}` (10): quanto custa · quanto fica · quanto sai · quanto vale · quanto sairia · quanto ficaria · quanto e · quanto voces cobram · quanto vou pagar · quanto seria
- `{prod}` (18): do produto · do plano · do servico · do pacote · do modelo · do kit · do combo · da instalacao · da mensalidade · do treinamento · do curso · da consultoria ·  · isso · tudo · para minha empresa · para 10 pessoas · no total

**`p-qual`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{qual}` (6): qual o · qual e o · qual seria o · me fala o · me diz o · queria saber o
- `{valor}` (12): valor · preco · investimento · custo · valor da mensalidade · valor do plano · preco do servico · valor total · valor de implantacao · valor da adesao · valor por mes · preco por usuario

**`p-peco`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{pode}` (6): pode me · podem me · poderia me · consegue me · voce pode me · voces podem me
- `{mandar}` (6): passar · mandar · enviar · montar · preparar · informar
- `{coisa}` (10): o valor · os valores · o orcamento · uma proposta · uma cotacao · a tabela de precos · o preco · uma simulacao · o catalogo com precos · a proposta comercial

**`p-quero-orc`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{quero}` (8): quero · queria · preciso de · gostaria de · necessito de · solicito · queremos · precisamos de
- `{um}` (3): um · uma · 
- `{orc}` (8): orcamento · proposta · cotacao · simulacao · tabela de precos · lista de precos · orcamento detalhado · proposta comercial

**`p-manda`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{manda}` (8): manda · mande · envia · envie · passa · passe · encaminha · encaminhe
- `{a}` (4): a · o · uma · um
- `{coisa}` (7): proposta · orcamento · cotacao · tabela · catalogo · valores · simulacao
- `{fim}` (7):  · por favor · pfv · por aqui · no whatsapp · por email · pra mim

**`p-v-segue`**
- `{segue}` (10): segue · segue em anexo · segue anexo · aqui esta · te enviei · te mandei · mandei · enviei · encaminhei · montei
- `{a}` (5): a · o · uma · sua · seu
- `{coisa}` (8): proposta · orcamento · cotacao · tabela de valores · simulacao · catalogo com os precos · proposta comercial · orcamento detalhado
- `{fim}` (6):  · para voce analisar · qualquer duvida me chama · no seu email · completa · com as condicoes

**`p-v-valor`**
- `{o}` (5): o · seu · o seu · nosso · o nosso
- `{valor}` (7): valor · investimento · preco · total · orcamento · plano · pacote
- `{fica}` (8): fica · ficou · ficaria · sera · seria · e · sai · totaliza
- `{num}` (12): R$ 1.500 · R$ 890 · R$ 3.200 · R$ 12.000 · R$ 497 · R$ 2.750 · R$ 199 · R$ 6.400 · R$ 980 · R$ 15.800 · R$ 350 · R$ 4.900
- `{por}` (10): por mes · no total · a vista · no pix · por usuario · mensais · no cartao · por ano · por unidade · 

### Exemplos reais do corpus

- 👤 cliente: OI TUDO BEM? QUANTO CUSTA DO PRODUTO KKK
- 👤 cliente: OI, BOA TARDE QUANTO VOU PAGAR DO PLANO BLZ
- 👤 cliente: opa quanto e do treinamento 🤝
- 👤 cliente: Oi gente, ola tudo bem quanto sairia do kit...
- 👤 cliente: ola tudo bem, bom dia qual o investimento 😅
- 👤 cliente: oi opa qual o preco 🙌
- 👤 cliente: ola tudo bem, oi tudo bem queria saber o custo 😊
- 👤 cliente: hey, ola pode me mandar uma proposta 🤝
- 👤 cliente: bom dia opa pode me preparar o catalogo com precos tmj
- 👤 cliente: bom dia, ola tudo bem pode me montar o orcamento 😊
- 👤 cliente: Ola tudo bem, oi podem me passar o catalogo com precos por favor
- 👤 cliente: OI TUDO BEM? BOA NOITE QUEREMOS UM PROPOSTA 🙏
- 👤 cliente: boa tarde ola tudo bem necessito de uma lista de precos 🙌
- 👤 cliente: oie, oi gostaria de proposta 😅
- 👤 cliente: boa tarde passa a tabela pra mim kkk
- 👤 cliente: e ai envia o tabela pfv
- 👤 cliente: Mande uma tabela por email desde ja agradeco
- 👤 cliente: boa tarde boa tarde encaminhe uma tabela por favor obg
- 🧑‍💼 vendedor: ola tudo bem, te mandei uma orcamento detalhado para voce analisar 🙌
- 🧑‍💼 vendedor: TE MANDEI UMA CATALOGO COM OS PRECOS VALEU
- 🧑‍💼 vendedor: bom dia te mandei uma tabela de valores com as condicoes 👍
- 🧑‍💼 vendedor: oii o valor ficaria R$ 4.900 por usuario
- 🧑‍💼 vendedor: e ai, o orcamento ficaria R$ 497 no pix ok?
- 🧑‍💼 vendedor: o investimento sera R$ 15.800 no total!

## Bloco 6 — Follow-Up

O cliente adia ('vou pensar', 'me chama semana que vem', 'preciso falar com meu sócio') ou o vendedor cobra resposta ('conseguiu ver a proposta?').

- **O que acontece:** a conversa leva o lead para **Follow-Up** (só avança, nunca volta).
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 20.080 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `f-pensar` | cliente | `{saud} {vou} {pensar} {compl}` | — | 5.184 |
| `f-depois` | cliente | `{saud} {quando} {falo} {fim}` | — | 7.200 |
| `f-chama` | cliente | `{saud} {me} {chama} {quando}` | — | 4.320 |
| `f-momento` | cliente | `{saud} {agora} {nao}` | — | 720 |
| `f-socio` | cliente | `{saud} {vou} falar com {meu} {quem}` | — | 2.304 |
| `f-tempo` | cliente | `{saud} {me} {da} {tempo}` | — | 192 |
| `f-v-cobra` | vendedor | `{abre} {pergunta}` | — | 160 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`f-pensar`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{vou}` (6): vou · vamos · preciso · precisamos · deixa eu · deixe eu
- `{pensar}` (6): pensar · analisar · avaliar · ver · estudar · consultar
- `{compl}` (12): com calma e te falo · e depois te retorno · com meu socio · com minha esposa · com o financeiro · melhor · essa semana · e te aviso · com a equipe · com o contador · isso com carinho · e retorno em breve

**`f-depois`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{falo}` (10): eu te falo · te retorno · te aviso · te chamo · eu volto · eu entro em contato · eu retorno · a gente conversa · te procuro · dou retorno
- `{fim}` (6):  · tudo bem? · ok? · combinado? · obrigado · valeu

**`f-chama`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{me}` (5): me · pode me · podem me · da pra me · por favor me
- `{chama}` (6): chama · procura · liga · retorna · contata · fala

**`f-momento`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{agora}` (5): agora · neste momento · no momento · por enquanto · hoje
- `{nao}` (12): nao da · nao e o momento · nao posso · nao consigo · nao estou podendo · esta complicado · estou sem tempo · estamos sem caixa · nao e prioridade · estou viajando · estou ocupado · estamos no meio de uma reforma

**`f-socio`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{vou}` (4): vou · preciso · vamos · deixa eu
- `{meu}` (4): meu · minha · o · a
- `{quem}` (12): socio · socia · marido · esposa · chefe · diretor · contador · gerente · financeiro · time · equipe · patrao

**`f-tempo`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{me}` (2): me · nos
- `{da}` (1): da
- `{tempo}` (8): um tempo · uns dias · mais um tempo · um prazo · uma semana · alguns dias · duas semanas · um tempinho

**`f-v-cobra`**
- `{abre}` (8): oi · ola · bom dia · boa tarde · tudo bem? · e ai · oi tudo bem? · ola tudo bem?
- `{pergunta}` (20): conseguiu ver a proposta? · conseguiu avaliar o orcamento? · ja viu a proposta? · ja avaliou os valores? · so passando para saber se ficou alguma duvida · passando para saber da proposta · ainda tem interesse? · continua com interesse? · ficou alguma duvida? · alguma duvida sobre a proposta? · como ficou a decisao? · alguma novidade sobre a proposta? · so lembrando da nossa conversa · retomando nossa conversa · aguardo seu retorno · fico no aguardo · posso ajudar em algo mais? · me avisa se precisar de algo · como esta a analise da proposta? · tentei contato antes

### Exemplos reais do corpus

- 👤 cliente: oieee, vou pensar com calma e te falo blz
- 👤 cliente: bom dia! boa tarde vou ver com o contador 🙌
- 👤 cliente: oii e ai vou pensar e te aviso!
- 👤 cliente: Oi gente, oie vou consultar isso com carinho 😉
- 👤 cliente: bom dia na semana que vem a gente conversa ok? rs
- 👤 cliente: fala, oi tudo bem mes que vem te chamo ok? blz
- 👤 cliente: Salve, oie amanha dou retorno tudo bem? 🙏
- 👤 cliente: ola! ola por favor me contata mes que vem kkk
- 👤 cliente: Oie, opa podem me liga em breve...
- 👤 cliente: HEY, OLA TUDO BEM ME CHAMA MES Q VEM
- 👤 cliente: boaaa noite, oie da pra me retorna em uns 15 dias valeu
- 👤 cliente: boa tarde agora estou sem tempo kkk
- 👤 cliente: boa tarde, boa tarde por enquanto estou viajando 🙏
- 👤 cliente: oiii, oi neste momento nao e o momento 😉
- 👤 cliente: SALVE, BOA TARDE VOU FALAR COM MINHA MARIDO PFV
- 👤 cliente: eiii, oi tudo bem vamos falar com a socia 😅
- 👤 cliente: OLA! OIE VOU FALAR COM MINHA FINANCEIRO
- 👤 cliente: oi bom dia deixa eu falar com o marido valeu
- 👤 cliente: hey me da duas semanas blz
- 👤 cliente: boa noite, ola tudo bem nos da alguns dias 😊
- 👤 cliente: boa tarde! boa noite me da duas semanas blz
- 🧑‍💼 vendedor: ei tudo bem retomando nossa conversa 😊
- 🧑‍💼 vendedor: bom dia continua com interesse? 😉
- 🧑‍💼 vendedor: BOM DIA ME AVISA SE PRECISAR DE ALGO!

## Bloco 7 — Negociação

O cliente pede desconto, parcelamento, compara com concorrente, acha caro ou impõe condição ('se baixar eu fecho').

- **O que acontece:** a conversa leva o lead para **Negociação** (só avança, nunca volta).
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 19.644 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `n-desc` | cliente | `{saud} {desc} {compl}` | — | 1.200 |
| `n-caro` | cliente | `{saud} {achei} {caro}` | — | 1.152 |
| `n-parcela` | cliente | `{saud} {parc} {compl}` | — | 960 |
| `n-concorrente` | cliente | `{saud} {outra} {coisa} {mais}` | — | 5.376 |
| `n-condicao` | cliente | `{saud} {se} {cond} {fecho}` | — | 6.480 |
| `n-melhorar` | cliente | `{saud} {consegue} {melhorar} {preco}` | — | 4.320 |
| `n-pagto` | cliente | `{saud} {pagto}` | — | 156 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`n-desc`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{desc}` (10): tem desconto · consegue desconto · da pra fazer um desconto · pode fazer um desconto · tem como dar um desconto · faz um desconto · tem algum desconto · seria possivel um desconto · tem desconto a vista · tem desconto no pix
- `{compl}` (10):  · no plano anual · a vista · se fechar hoje · para pagar no pix · pra fechar agora · se eu levar dois · para pagamento antecipado · se indicar um amigo · por ser meu primeiro pedido

**`n-caro`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{achei}` (8): achei · ficou · esta · ta · achamos · considero · esta meio · ta meio
- `{caro}` (12): caro · muito caro · salgado · puxado · alto · acima do esperado · pesado · fora do que eu esperava · acima do meu orcamento · um pouco caro · bem caro · meio caro

**`n-parcela`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{parc}` (8): posso parcelar · da pra parcelar · tem parcelamento · parcela em quantas vezes · aceita parcelado · da para dividir · parcelam em quantas vezes · tem como parcelar
- `{compl}` (10):  · em 10x · no cartao · no boleto · em ate 12x · sem juros · em 3x · em 6x · em 5 vezes · em 12 vezes

**`n-concorrente`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{outra}` (7): outra empresa · outro fornecedor · um concorrente · outra loja · a concorrencia · outra agencia · outro escritorio
- `{coisa}` (8): me passou um orcamento · me passou uma proposta · me ofereceu · esta cobrando · fez uma proposta · me cobrou · me deu um preco · me mandou valores
- `{mais}` (8): mais barato · menor · em conta · mais em conta · por menos · bem menor · mais barato que o de voces · melhor

**`n-condicao`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{se}` (3): se · caso · desde que
- `{cond}` (12): tiver desconto · baixar um pouco · incluir a instalacao · melhorar o prazo · der um brinde · reduzir o valor · parcelar em 12x · incluir o frete · dar garantia estendida · fizer 10% a menos · tiver bonus · incluir o treinamento
- `{fecho}` (15): eu fecho · nos fechamos · a gente fecha · eu levo · nos levamos · eu compro · nos compramos · eu contrato · nos contratamos · eu topo · nos topamos · eu aceito · fecho · fechamos · levo

**`n-melhorar`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{consegue}` (8): consegue · conseguem · pode · podem · da para · tem como · seria possivel · e possivel
- `{melhorar}` (5): melhorar · baixar · reduzir · abaixar · diminuir
- `{preco}` (9): o preco · o valor · um pouco · a proposta · o orcamento · a mensalidade · um pouquinho · o investimento · a parcela

**`n-pagto`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{pagto}` (13): quais as formas de pagamento · qual a condicao de pagamento · tem condicao especial · tem condicao melhor · qual o menor valor que voce faz · da para dar entrada e parcelar o resto · pago a vista com desconto · fecho no pix se tiver desconto · posso pagar so no mes que vem · posso pagar dia 10 · qual a condicao para pagamento antecipado · aceita cartao em 3x · tem desconto para pagamento a vista

### Exemplos reais do corpus

- 👤 cliente: bom dia tem desconto por favor
- 👤 cliente: salve, ola tem desconto a vista para pagamento antecipado desde ja agradeco
- 👤 cliente: oie, opa tem algum desconto se fechar hoje pfv
- 👤 cliente: bom dia, fala pode fazer um desconto no plano anual 🙌
- 👤 cliente: oi tudo bem? bom dia achamos muito caro blz
- 👤 cliente: BOM DIA, OPA ESTA MEIO CARO TUDO BEM
- 👤 cliente: e ai achamos bem caro rs
- 👤 cliente: Oii ola tem parcelamento em ate 12x valeu
- 👤 cliente: bom dia, boa noite aceita parcelado em 10x valeu
- 👤 cliente: ei oi tudo bem tem parcelamento em 10x pfv
- 👤 cliente: oii oi posso parcelar em 10x 🙌
- 👤 cliente: ola tudo bem, boa noite outro fornecedor esta cobrando melhor obrigado
- 👤 cliente: oi, ola tudo bem outra empresa fez uma proposta mais em conta blz
- 👤 cliente: UM CONCORRENTE ESTA COBRANDO MAIS EM CONTA TUDO BEM
- 👤 cliente: boa tarde se der um brinde nos fechamos ok?
- 👤 cliente: e ai, e ai se tiver bonus nos fechamos rs
- 👤 cliente: ola tudo bem caso der um brinde a gente fecha tmj
- 👤 cliente: Fala, bom dia caso incluir a instalacao nos compramos 😊
- 👤 cliente: ola! oi tudo bem consegue abaixar o preco tmj
- 👤 cliente: ola, ola tudo bem seria possivel reduzir um pouco
- 👤 cliente: BOM DIA! CONSEGUEM MELHORAR UM POUQUINHO RS
- 👤 cliente: fala, bom dia pago a vista com desconto obrigado
- 👤 cliente: hey, e ai fecho no pix se tiver desconto 😉
- 👤 cliente: OI GENTE, OIE POSSO PAGAR SO NO MES Q VEM OK?

## Bloco 8 — Contrato

O cliente aceita e quer fechar (pede contrato, chave Pix, link de pagamento, diz 'vou contratar') ou o vendedor envia contrato, boleto, Pix ou link de assinatura.

- **O que acontece:** a conversa leva o lead para **Contrato** (só avança, nunca volta).
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 18.378 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `c-fechar` | cliente | `{saud} {vou} {fechar} {fim}` | — | 7.680 |
| `c-pedido` | cliente | `{saud} {pode} {gerar} {coisa}` | — | 6.336 |
| `c-pagar` | cliente | `{saud} {como} {pagar}` | — | 720 |
| `c-pix` | cliente | `{saud} {qual} {chave}` | — | 588 |
| `c-aceito` | cliente | `{saud} {aceito} {fim}` | — | 1.824 |
| `c-v-contrato` | vendedor | `{segue} {contrato} {fim}` | — | 990 |
| `c-v-falta` | vendedor | `{so} {falta} {acao}` | — | 240 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`c-fechar`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{vou}` (8): vou · vamos · quero · queremos · podemos · pode · bora · topo
- `{fechar}` (10): fechar · contratar · comprar · levar · assinar · formalizar · aceitar · avancar · fechar negocio · fechar o pacote
- `{fim}` (8):  · entao · agora · hoje · ainda hoje · com voces · ja · pode ser

**`c-pedido`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{pode}` (6): pode · podem · poderia · poderiam · consegue · conseguem
- `{gerar}` (8): emitir · gerar · mandar · enviar · fazer · preparar · criar · passar
- `{coisa}` (11): o contrato · o boleto · o pix · o link de pagamento · a nota · o pedido · a fatura · a cobranca · o cadastro · a ficha de cadastro · o termo

**`c-pagar`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{como}` (6): como faco para · como fazemos para · onde eu · como eu · qual a forma de · me fala como
- `{pagar}` (10): pagar · contratar · fechar · comprar · assinar · garantir · reservar · fazer o pagamento · efetuar o pagamento · assinar o contrato

**`c-pix`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{qual}` (7): qual a · me passa a · manda a · me manda a · qual e a · me envia a · passa a
- `{chave}` (7): chave pix · chave · conta para pagamento · chave pix da empresa · chave pix do cnpj · conta para deposito · chave do pix

**`c-aceito`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{aceito}` (19): aceito a proposta · aceitamos a proposta · estou de acordo com a proposta · estamos de acordo · concordo com as condicoes · concordo com a proposta · concordo com os valores · fico com esse plano · levo esse modelo · fico com esse pacote · vou querer esse plano · vamos querer o plano · pode fazer o pedido · pode abrir a matricula · pode fazer a reserva · pode mandar os dados para pagamento · quero fazer a matricula · quero fazer a inscricao · quero fazer o pedido
- `{fim}` (8):  · pode mandar · pode seguir · vamos em frente · obrigado · pfv · pode ser · ok

**`c-v-contrato`**
- `{segue}` (10): segue · segue em anexo · enviei · mandei · encaminhei · gerei · emiti · te enviei · te mandei · aqui esta
- `{contrato}` (11): o contrato · o termo · o link de assinatura · o link de pagamento · o boleto · o pix · a chave pix · a fatura · a cobranca · a ficha de cadastro · o checkout
- `{fim}` (9):  · para assinatura · para voce assinar · no seu email · para pagamento · qualquer duvida me chama · para confirmar · agora · para fechar

**`c-v-falta`**
- `{so}` (6): so · agora · basta · e so · falta so · para finalizar
- `{falta}` (8): assinar · falta assinar · falta o pagamento · pagar · enviar o comprovante · confirmar o pagamento · assinar o contrato · mandar o comprovante
- `{acao}` (5):  · e ja iniciamos · e liberamos o acesso · e ja agendamos · e fechamos

### Exemplos reais do corpus

- 👤 cliente: FALA, VOU FECHAR OK?
- 👤 cliente: bom dia boa tarde bora assinar ainda hoje 🤝
- 👤 cliente: ola, e ai podemos fechar o pacote 🤝
- 👤 cliente: HEY, OIE BORA ACEITAR COM VOCES 😅
- 👤 cliente: fala, bom dia pode mandar o pix tudo bem
- 👤 cliente: Oi gente, opa pode gerar a nota por favor
- 👤 cliente: opa fala pode mandar o link de pagamento desde ja agradeco
- 👤 cliente: ola como faco para assinar o contrato ok?
- 👤 cliente: bom dia, opa cm faco pra fechar 😊
- 👤 cliente: ola cm faco pra garantir
- 👤 cliente: boa noite, me fala como fazer o pagamento ok?
- 👤 cliente: boa tarde! boa noite me passa a chave pix por favor
- 👤 cliente: oi tudo bem? oie me envia a chave pix da empresa ok?
- 👤 cliente: oii oie qual a chave do pix blz
- 👤 cliente: Boa tarde, boa tarde vou querer esse plano pode ser rs
- 👤 cliente: oie, oi tudo bem fico com esse pacote ok obrigado
- 👤 cliente: oi tudo bem oie pode abrir a matricula pfv
- 👤 cliente: oii fala vamos querer o plano pode mandar 😊
- 🧑‍💼 vendedor: bom dia, gerei o termo qualquer duvida me chama 😊
- 🧑‍💼 vendedor: oi gerei a chave pix desde ja agradeco
- 🧑‍💼 vendedor: oii te enviei o checkout para pagamento 🙏
- 🧑‍💼 vendedor: OI GENTE, SO CONFIRMAR O PAGAMENTO 🤝
- 🧑‍💼 vendedor: Fala, e so assinar o contrato e fechamos ✅
- 🧑‍💼 vendedor: e ai, falta so confirmar o pagamento e ja agendamos 🙏

## Bloco 9 — Ganho

Pagamento: o cliente diz que pagou ou manda comprovante, ou o vendedor confirma o recebimento. O sistema só SUGERE Ganho (decisão final é de uma pessoa) porque Ganho vira receita.

- **O que acontece:** a conversa **sugere** Ganho para uma pessoa confirmar (nunca move sozinho).
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 3.244 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `g-paguei` | cliente | `{saud} {paguei} {fim}` | — | 1.824 |
| `g-comprovante` | cliente | `{saud} {segue} {comp}` | — | 576 |
| `g-v-recebi` | vendedor | `{recebi} {coisa} {fim}` | — | 448 |
| `g-v-conf` | vendedor | `{coisa} {conf} {fim}` | — | 324 |
| `g-v-bemvindo` | vendedor | `{bem} {fim}` | — | 40 |
| `g-v-obrigado` | vendedor | `{obg} {fim}` | — | 32 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`g-paguei`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{paguei}` (19): paguei · ja paguei · acabei de pagar · pagamento feito · pagamento efetuado · pix feito · pix enviado · fiz o pix agora · fiz a transferencia · realizei o pagamento · mandei o pix · transferi agora · depositei agora · ja ta pago · efetuei o pagamento do boleto · acabei de fazer o deposito · fiz o pagamento agora · acabamos de pagar · pagamos agora
- `{fim}` (8):  · pode conferir · ja caiu? · obrigado · segue o comprovante · confere ai · pfv · agora

**`g-comprovante`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{segue}` (8): segue · segue o · anexo · em anexo · aqui esta · aqui o · olha o · vai o
- `{comp}` (6): comprovante · comprovante do pix · comprovante de pagamento · comprovante da transferencia · comprovante do deposito · comprovante do boleto

**`g-v-recebi`**
- `{recebi}` (8): recebi · recebemos · identifiquei · identificamos · localizei · conferi · ja vi · vi aqui
- `{coisa}` (8): o pagamento · o pix · o comprovante · o deposito · a transferencia · o valor · o boleto · seu pagamento
- `{fim}` (7):  · obrigado · tudo certo · ja liberamos · ja estamos iniciando · muito obrigado pela confianca · vamos comecar

**`g-v-conf`**
- `{coisa}` (6): pagamento · pix · deposito · transferencia · boleto · valor
- `{conf}` (9): confirmado · recebido · identificado · aprovado · compensado · creditado · liquidado · caiu · entrou
- `{fim}` (6):  · obrigado · tudo certo · bem vindo · vamos comecar · ja liberamos o acesso

**`g-v-bemvindo`**
- `{bem}` (5): seja bem vindo · sejam bem vindos · bem vindo · bem vinda · bem vindos
- `{fim}` (8): a familia · a nossa familia · ao time · a nossa equipe · ao grupo · aos nossos clientes · ao clube · a equipe

**`g-v-obrigado`**
- `{obg}` (4): obrigado · muito obrigado · agradecemos · agradeco
- `{fim}` (8): pela compra · pela confianca · pela preferencia · pela contratacao · pela escolha · pela compra e pela confianca · pelo pagamento · pela parceria

### Exemplos reais do corpus

- 👤 cliente: ola! paguei 😉
- 👤 cliente: FALA, BOA TARDE PAGAMENTO EFETUADO PFV KKK
- 👤 cliente: oie, oi tudo bem pagamento feito agora
- 👤 cliente: fala acabei de pagar!
- 👤 cliente: SEGUE COMPROVANTE RS
- 👤 cliente: oi gente, boa tarde olha o comprovante tmj
- 👤 cliente: oi segue comprovante da transferencia por favor
- 👤 cliente: boaaa noite aqui esta comprovante da transferencia
- 🧑‍💼 vendedor: bom dia! recebi o pagamento 😉
- 🧑‍💼 vendedor: oi localizei o pix obrigado desde ja agradeco
- 🧑‍💼 vendedor: OIE, VI AQUI O BOLETO MUITO OBG PELA CONFIANCA OBG
- 🧑‍💼 vendedor: OI TUDO BEM? IDENTIFIQUEI O DEPOSITO VAMOS COMECAR 🤝
- 🧑‍💼 vendedor: ola! pagamento confirmado 😉
- 🧑‍💼 vendedor: hey, pagamento liquidado tudo certo 😊
- 🧑‍💼 vendedor: bom dia! valor compensado ja liberamos o acesso obg
- 🧑‍💼 vendedor: E AI, DEPOSITO COMPENSADO BEM VINDO PFV
- 🧑‍💼 vendedor: ola, seja bem vindo a familia 😊
- 🧑‍💼 vendedor: opa bem vinda aos nossos clientes pfv
- 🧑‍💼 vendedor: boa noite, bem vindos ao grupo tmj
- 🧑‍💼 vendedor: opa, seja bem vindo ao time valeu
- 🧑‍💼 vendedor: ola, obrigado pela compra 😊
- 🧑‍💼 vendedor: boaaa tarde, obrigado pelo pagamento 🤝
- 🧑‍💼 vendedor: EI, AGRADECEMOS PELA PARCERIA 🙏
- 🧑‍💼 vendedor: boa tarde! agradeco pela escolha obrigado

## Bloco 10 — Perdido

O cliente recusou de vez: não tem interesse, desistiu, fechou com outro, cancelou. O sistema só SUGERE Perdido; uma pessoa confirma.

- **O que acontece:** a conversa **sugere** Perdido para uma pessoa confirmar (nunca move sozinho).
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 18.876 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `pe-nao` | cliente | `{saud} {nao} {fim}` | — | 1.560 |
| `pe-nao-vou` | cliente | `{saud} {nao} {verbo} {fim}` | — | 4.620 |
| `pe-outro` | cliente | `{saud} {ja} {fechei} {com}` | — | 4.320 |
| `pe-tenho` | cliente | `{saud} {ja} {tenho} {quem}` | — | 1.728 |
| `pe-desisti` | cliente | `{saud} {desisti}` | — | 168 |
| `pe-caro` | cliente | `{saud} {caro} {entao} {nao}` | — | 6.480 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`pe-nao`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{nao}` (13): nao tenho interesse · nao temos interesse · sem interesse · nao me interessa · perdi o interesse · nao quero · nao preciso · nao vou querer · nao vamos querer mais · nao quero mais · nao preciso disso · nao tenho mais interesse · nao nos interessa
- `{fim}` (10):  · obrigado · no momento · mais · agradeco · por favor · valeu · desculpa · de vez · agora

**`pe-nao-vou`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{nao}` (5): nao vou · nao vamos · nao iremos · nao pretendo · nao pretendemos
- `{verbo}` (11): contratar · comprar · fechar · seguir · continuar · avancar · levar · assinar · adquirir · aceitar · prosseguir
- `{fim}` (7):  · obrigado · agora · mais · isso · esse plano · com voces

**`pe-outro`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{ja}` (4): ja ·  · acabei de · ontem
- `{fechei}` (10): fechei · fechamos · contratei · contratamos · comprei · compramos · resolvi · resolvemos · peguei · pegamos
- `{com}` (9): com outra empresa · com outro fornecedor · com a concorrencia · com outro profissional · com outra loja · com outro escritorio · em outro lugar · com outra agencia · com um concorrente

**`pe-tenho`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{ja}` (3): ja · ja · no momento
- `{tenho}` (4): tenho · temos · possuo · possuimos
- `{quem}` (12): fornecedor · empresa · parceiro · contador · sistema · plano · servico · solucao · escritorio · um fornecedor fixo · um contador · uma empresa que atende

**`pe-desisti`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{desisti}` (14): desisti · desistimos · desisti da compra · desistimos do projeto · vou desistir · vamos desistir · cancelei · cancelamos · pode cancelar · pode cancelar tudo · cancela o pedido · cancelem a proposta · cancele por favor · quero cancelar

**`pe-caro`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{caro}` (12): ficou muito caro · e muito caro · caro demais · esta fora do meu orcamento · fora do nosso orcamento · nao cabe no meu orcamento · nao cabe no nosso orcamento · nao tenho esse dinheiro · nao tenho como pagar · nao temos como pagar · inviavel pra mim · nao compensa
- `{entao}` (5): entao · ai · por isso · portanto · dai
- `{nao}` (9): nao vou seguir · vou deixar · vou desistir · desisto · fica para outra · deixa para la · deixa pra la · nao vou querer · nao vai dar

### Exemplos reais do corpus

- 👤 cliente: boaaa tarde! nao tenho interesse 😅
- 👤 cliente: bom dia! boa tarde n quero obg 🙌
- 👤 cliente: oie, oi tudo bem n vou querer mais 🤝
- 👤 cliente: OLA, OLA TUDO BEM N PRECISO VALEU TUDO BEM
- 👤 cliente: bom dia nao vou contratar
- 👤 cliente: opaaa, bom dia nao pretendo fechar esse plano rs
- 👤 cliente: oi tudo bem nao vamos avancar esse plano blz
- 👤 cliente: ei, fala nao pretendemos assinar mais...
- 👤 cliente: OI TUDO BEM? JA FECHEI COM OUTRA EMPRESA KKK
- 👤 cliente: OI, BOA TARDE ACABEI DE PEGAMOS COM OUTRA LOJA BLZ
- 👤 cliente: oi, e ai ja pegamos com outra empresa pfv
- 👤 cliente: E ai, ontem peguei com outro escritorio obg
- 👤 cliente: OI TUDO BEM? JA TENHO FORNECEDOR KKK
- 👤 cliente: ola tudo bem, ola ja possuo servico 👍
- 👤 cliente: oi gente oi ja tenho um contador
- 👤 cliente: oi oie no momento temos escritorio blz
- 👤 cliente: bom dia desisti
- 👤 cliente: ei, ola vamos desistir
- 👤 cliente: BOM DIA, BOA TARDE PODE CANCELAR TUDO OBG
- 👤 cliente: OI! E AI CANCELAMOS RS
- 👤 cliente: oi ficou muito caro entao nao vou seguir tudo bem
- 👤 cliente: salve, boa tarde nao cabe no nosso orcamento ai nao vou seguir blz
- 👤 cliente: bom dia! boa noite ficou muito caro portanto deixa pra la!
- 👤 cliente: OPA, OLA TUDO BEM N CABE NO NOSSO ORC DAI DEIXA PRA LA 🤝

## Bloco 11 — Desqualificado

Não é cliente: número errado, não conhece a empresa, quer vaga de emprego, é fornecedor oferecendo serviço, estudante, golpe/spam ou pediu para sair da lista. O sistema só SUGERE Desqualificado.

- **O que acontece:** a conversa **sugere** Desqualificado para uma pessoa confirmar (nunca move sozinho).
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 47.120 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `dq-errado` | cliente | `{saud} {errado} {fim}` | — | 1.344 |
| `dq-lista` | cliente | `{saud} {lista} {fim}` | — | 1.512 |
| `dq-vaga` | cliente | `{saud} {vaga} {fim}` | — | 1.224 |
| `dq-fornecedor` | cliente | `{saud} {sou} {quem} {fim}` | — | 1.344 |
| `dq-ofereco` | cliente | `{saud} {ofereco} {coisa}` | — | 1.152 |
| `dq-estudante` | cliente | `{saud} {estudante} {fim}` | — | 936 |
| `dq-pessoal-afeto` | cliente | `{saud} {afeto} {compl}` | — | 2.160 |
| `dq-pessoal-vida` | cliente | `{saud} {frase} {fim}` | — | 1.600 |
| `dq-pessoal-familia` | cliente | `{saud} {meu} {estado} {fim}` | — | 32.000 |
| `dq-pessoal-saude` | cliente | `{saud} {frase}` | — | 133 |
| `dq-pessoal-fe` | cliente | `{saud} {frase}` | — | 112 |
| `dq-pessoal-lazer` | cliente | `{saud} {frase} {fim}` | — | 1.008 |
| `dq-pessoal-dinheiro` | cliente | `{saud} {frase}` | — | 70 |
| `dq-interna-turno` | cliente | `{saud} {frase}` | — | 144 |
| `dq-interna-rh` | cliente | `{saud} {frase}` | — | 180 |
| `dq-interna-chefe` | cliente | `{saud} {quem} {fez}` | — | 1.008 |
| `dq-interna-reuniao` | cliente | `{saud} {frase}` | — | 98 |
| `dq-interna-metas` | cliente | `{saud} {frase}` | — | 98 |
| `dq-interna-colegas` | cliente | `{saud} {frase}` | — | 112 |
| `dq-interna-sistema` | cliente | `{saud} {frase}` | — | 105 |
| `dq-golpe` | cliente | `{saud} {golpe} {fim}` | — | 780 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`dq-errado`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{errado}` (16): numero errado · contato errado · foi engano · deve ser engano · isso e um engano · acho que errou o numero · voce errou de numero · nao sou essa pessoa · nao sou eu · nao sou ele · nao sou ela · nao sou dessa empresa · nao conheco essa empresa · nao conheco voces · nao conheco ninguem ai · nao conheco
- `{fim}` (7):  · desculpa · obrigado · pfv · ok · boa tarde · bom dia

**`dq-lista`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{lista}` (18): pode tirar meu numero da lista · me remove da lista · me tira da lista · tire meu contato da lista · remova meu numero · descadastra meu numero · quero sair da lista · quero parar de receber · pare de me mandar mensagem · para de me ligar · nao me chame mais · nao me ligue mais · nao me envie mais nada · nao me mande mais mensagem · chega de mensagem · pode parar de me enviar · pare de me incomodar · nao me incomode mais
- `{fim}` (7):  · por favor · obrigado · pfv · agora · de vez · ja falei

**`dq-vaga`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{vaga}` (17): procuro uma vaga de emprego · estou procurando emprego · tem vaga de emprego · quero uma vaga de emprego · queria uma oportunidade de trabalho · gostaria de uma vaga de emprego · busco uma vaga de emprego · estou buscando uma oportunidade de trabalho · tem vaga de estagio · tem vaga de emprego ai · mando meu curriculo · segue meu curriculo · envio o curriculo · queria enviar meu curriculo · enviei meu cv · quero trabalhar com voces · tem vaga de emprego disponivel
- `{fim}` (6):  · para voces · ai · pfv · obrigado · ai na empresa

**`dq-fornecedor`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{sou}` (2): sou · somos
- `{quem}` (8): um fornecedor · uma fornecedora · fornecedor de materiais · representante comercial · representante · fabricante · um fabricante · fornecedor de embalagens
- `{fim}` (7):  · e queria apresentar nossos servicos · queria falar com o comprador · gostaria de oferecer · e tenho uma proposta para voces · de outra empresa · de marketing

**`dq-ofereco`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{ofereco}` (8): ofereco · oferecemos · temos uma solucao de · tenho uma solucao de · gostaria de apresentar · queria apresentar · quero apresentar · queremos apresentar
- `{coisa}` (12): nossos servicos · meus servicos · nossos produtos · meu produto · nossa solucao · nossa parceria · meu portfolio · marketing digital · seguros · consorcios · sites e aplicativos · trafego pago

**`dq-estudante`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{estudante}` (13): sou estudante · somos estudantes · sou aluno · sou aluna · sou universitario · sou universitaria · sou pesquisador · sou jornalista · estou fazendo um trabalho escolar · e um trabalho da faculdade · preciso para um tcc · e uma pesquisa academica · e para um trabalho de conclusao
- `{fim}` (6):  · so quero uma informacao · e queria uma entrevista · pfv · obrigado · preciso de umas respostas

**`dq-pessoal-afeto`**
- `{saud}` (9):  · oi · bom dia · boa tarde · boa noite · oi tudo bem · e ai · opa · oie
- `{afeto}` (12): meu amor · amorzinho · meu bem · mozao · benzinho · minha vida · meu anjo · princesa · meu lindo · minha linda · minha gata · meu gato
- `{compl}` (20): ja almocou? · como foi o dia? · chegou bem? · to com saudade · te amo · beijo · dormiu bem? · ja chegou em casa? · vai sair hoje? · ja jantou? · acordou bem? · te adoro · estou com saudade · ta em casa? · vai pra casa agora? · um beijo no coracao · beijinho · bjs · saudade de voce · bom dia meu bem

**`dq-pessoal-vida`**
- `{saud}` (8):  · oi · e ai · opa · bom dia · boa noite · fala · oie
- `{frase}` (20): bora tomar uma cerveja hoje · vamos no churrasco no sabado · viu o jogo do flamengo ontem · quem ganhou o jogo · resultado do jogo de ontem · vai ter churrasco domingo · bora sair hoje a noite · vamos pra balada · vai no happy hour · vamos beber alguma coisa · bora no barzinho · festa de aniversario do joao sabado · cha de bebe da maria domingo · casamento da prima no mes que vem · o brasileirao ta pegando fogo · time do coracao perdeu de novo · viu o jogo do corinthians · gol do palmeiras ontem foi lindo · campeonato esta emocionante · escalacao do time ta fraca
- `{fim}` (10):  · kkk · rs · hein · ne · viu · kkkk · 😂 · haha · bjs

**`dq-pessoal-familia`**
- `{saud}` (8):  · oi · e ai · opa · bom dia · boa noite · oie · fala
- `{meu}` (20): meu filho · minha filha · meu marido · minha esposa · minha mae · meu pai · meu irmao · minha irma · meu tio · minha tia · meu primo · minha prima · meu cunhado · minha cunhada · meu sobrinho · minha sogra · meu sogro · minha namorada · meu namorado · meu avo
- `{estado}` (20): ta doente · esta gravida · foi pra praia · ganhou um premio · chegou de viagem · vai fazer aniversario · passou no vestibular · quebrou o braco · me ligou ontem · viajou ontem · teve alta · ficou noivo · fez 15 anos · nasceu ontem · foi internado · ficou doente · esta de ferias · vai casar · foi morar fora · ganhou um cachorro
- `{fim}` (10):  · kkk · rs · gente · ne · viu · ate que enfim · que bom · graças a deus · nossa

**`dq-pessoal-saude`**
- `{saud}` (7):  · oi · bom dia · e ai · opa · boa noite · oie
- `{frase}` (19): estou doente hoje · to com febre desde ontem · estou com gripe · to com dor de cabeca · estou com dor de barriga · tenho consulta medica amanha · consulta no dentista na quinta · vou fazer exame de sangue · o pediatra mandou repouso · preciso buscar as criancas na escola · tenho reuniao de pais amanha · vou levar as criancas na natacao · o boletim do menino chegou · dever de casa do joao ta dificil · to com covid · estou gripado · me deu uma dor nas costas · fui no medico hoje · estou de repouso

**`dq-pessoal-fe`**
- `{saud}` (7):  · oi · bom dia · boa noite · boa tarde · ola · paz do senhor
- `{frase}` (16): deus te abencoe · deus abencoe sua familia · gloria a deus · gracas a deus deu tudo certo · tem culto hoje a noite · vai na missa domingo · vou pra igreja agora · ore por mim · reze por mim · estou orando por voce · santa ceia no domingo · retiro espiritual no fim de semana · batismo do meu sobrinho · paz do senhor irmao · que deus guarde voce · vamos orar juntos

**`dq-pessoal-lazer`**
- `{saud}` (7):  · oi · e ai · opa · bom dia · boa noite · oie
- `{frase}` (18): viu a novela ontem · assistiu a serie nova · viu o filme que te falei · olha esse video engracado · olha essa foto da viagem · assiste isso aqui · viu o que aconteceu no bbb · o capitulo de ontem foi forte · netflix tem filme novo · mandou o meme no grupo · ve esse meme · viu a fofoca · ferias na praia foram otimas · viagem pra bahia foi demais · foto da familia ficou linda · estou no sitio com a familia · na chacara hoje · voltei do clube agora
- `{fim}` (8):  · kkk · rs · haha · 😂 · olha so · nossa · gente

**`dq-pessoal-dinheiro`**
- `{saud}` (5):  · oi · e ai · opa · oie
- `{frase}` (14): me empresta uns trocados · me empresta cem reais · vaquinha do churrasco · entrei na rifa · rifa do time · amigo secreto da familia · bolao da copa · me paga o que me deve · te devo um favor · me da uma carona ate o centro · me da carona amanha · me ajuda na mudanca sabado · mudanca do meu irmao domingo · vaquinha pro presente da vovo

**`dq-interna-turno`**
- `{saud}` (9):  · oi · gente · pessoal · galera · bom dia · boa tarde · e ai · opa
- `{frase}` (16): quem cobre meu turno amanha · troca de turno na sexta? · quem vai abrir a loja amanha · quem fecha o caixa hoje · a chave da loja ta com voce · quem vai cobrir meu plantao sabado · preciso trocar o plantao · escala da proxima semana saiu · escala de domingo ta fechada · abrir o caixa as 8h · fazer a sangria do caixa · fechar a loja hoje as 19h · quem fecha o escritorio hoje · troca de escala com a maria · cobrir meu horario na terca · quem abre o caixa amanha

**`dq-interna-rh`**
- `{saud}` (9):  · oi · gente · pessoal · galera · bom dia · boa tarde · e ai · opa
- `{frase}` (20): esqueci de bater o ponto · ajuste de ponto pendente · banco de horas zerou · fiz hora extra ontem · preciso justificar a falta · o atestado ja foi pro rh · saiu o holerite · o contracheque chegou · a folha de pagamento atrasou · vale refeicao caiu · vale transporte do mes · vou pedir ferias em janeiro · minhas ferias saem quando · folga amanha · rescisao do carlos saiu · decimo terceiro cai quando · adiantamento salarial · exame admissional marcado · folha de ponto assinada · ponto eletronico fora do ar

**`dq-interna-chefe`**
- `{saud}` (7):  · oi · gente · pessoal · galera · bom dia · e ai
- `{quem}` (12): o chefe · a chefe · o gerente · a gerente · o diretor · a diretora · o supervisor · a supervisora · o coordenador · o dono · o patrao · a patroa
- `{fez}` (12): pediu o relatorio · mandou avisar · quer falar com voce · chamou a gente · esta procurando voce · cobrou o fechamento · reclamou do atraso · liberou a folga · aprovou as ferias · autorizou a hora extra · passou aqui agora · disse que nao vem hoje

**`dq-interna-reuniao`**
- `{saud}` (7):  · oi · gente · pessoal · galera · bom dia · e ai
- `{frase}` (14): reuniao da equipe as 14h · reuniao do time amanha cedo · daily as 9h · daily do time · reuniao interna sexta · alinhamento interno hoje · reuniao com a diretoria amanha · retro do time quinta · planning da semana · reuniao de lideranca as 16h · alinhamento do time comercial · reuniao da gerencia na segunda · reuniao de equipe cancelada · adiaram a reuniao da equipe

**`dq-interna-metas`**
- `{saud}` (7):  · oi · gente · pessoal · galera · bom dia · e ai
- `{frase}` (14): bati a meta do mes · batemos a meta da semana · ranking de vendas saiu · minha comissao atrasou · comissao do mes caiu · relatorio do mes pronto · relatorio semanal enviado · planilha de metas atualizada · planilha de escala atualizada · treinamento interno amanha · onboarding da equipe nova · apresentacao interna sexta · meta do time ta dificil · relatorio de vendas atrasou

**`dq-interna-colegas`**
- `{saud}` (7):  · oi · gente · pessoal · galera · bom dia · e ai
- `{frase}` (16): almoco da equipe sexta · confraternizacao da empresa dia 20 · amigo secreto da empresa · festa da empresa sabado · grupo da equipe esta parado · o pessoal do trabalho vai sair hoje · galera do trabalho vai no happy hour · meu colega de trabalho faltou · minha colega esta de ferias · grupo do trabalho bombando · colegas de trabalho vao no churrasco · pessoal do financeiro esta de folga · o pessoal do ti resolveu · setor de compras avisou · equipe do comercial viajou · o pessoal da logistica atrasou

**`dq-interna-sistema`**
- `{saud}` (7):  · oi · gente · pessoal · galera · bom dia · e ai
- `{frase}` (15): o sistema caiu aqui · o sistema travou de novo · o sistema esta fora do ar · a internet caiu · a internet ta ruim aqui · a impressora nao funciona · o computador travou · o wifi caiu · a maquininha caiu · a maquininha nao funciona · o ar condicionado quebrou · faltou luz aqui · o elevador parou · o sistema ficou lento hoje · a luz acabou na loja

**`dq-golpe`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{golpe}` (13): isso e golpe · isso e spam · voces sao golpistas · e fraude · vou denunciar · vou bloquear voces · e um trote · foi so brincadeira · era pegadinha · so estava curiosando · foi so curiosidade · foi por curiosidade · so estava testando
- `{fim}` (5):  · obrigado · pfv · ok · ja avisei

### Exemplos reais do corpus

- 👤 cliente: oii numero errado por favor
- 👤 cliente: boa tarde voce errou de numero obrigado
- 👤 cliente: olaaa tudo bem, boa tarde quero sair da lista agora desde ja agradeco
- 👤 cliente: BOM DIA! BOA TARDE ESTOU BUSCANDO UMA OPORTUNIDADE DE TRABALHO PARA VOCES 🙏
- 👤 cliente: oi tudo bem? boa tarde sou representante queria falar com o comprador 😊
- 👤 cliente: oi gente, boa tarde quero apresentar meu produto 👍
- 👤 cliente: oieee, boa tarde preciso para um tcc e queria uma entrevista 👍
- 👤 cliente: oieee, boa noite meu amor dormiu bem? blz
- 👤 cliente: boa tarde! oie meu amor vai sair hoje? 😅
- 👤 cliente: salve, campeonato esta emocionante haha blz
- 👤 cliente: minha irma vai fazer aniversario nossa por favor
- 👤 cliente: oieee me deu uma dor nas costas blz
- 👤 cliente: oi tudo bem? oi vai na missa domingo 😊
- 👤 cliente: olaaa! opa viu a fofoca desde ja agradeco
- 👤 cliente: BOM DIA, OPA TE DEVO UM FAVOR 👍
- 👤 cliente: falaaa, opa escala de domingo ta fechada por favor
- 👤 cliente: bom diaaa, pessoal quem abre o caixa amanha rs
- 👤 cliente: bom dia! preciso justificar a falta
- 👤 cliente: oie, o chefe liberou a folga valeu
- 👤 cliente: ei pessoal reuniao da gerencia na segunda ✅
- 👤 cliente: fala, galera comissao do mes caiu valeu
- 👤 cliente: boa noite, e ai grupo da equipe esta parado
- 👤 cliente: eee ai, bom dia a internet ta ruim aqui
- 👤 cliente: foiii so curiosidade 👍

## Bloco 12 — Atividade — Ligação

O cliente pede que liguem ou o vendedor promete ligar. A atividade é do vendedor, tipo Ligação, com o prazo que a fala trouxer (hoje, amanhã, dia da semana, dia do mês, em N dias, com hora).

- **O que acontece:** a conversa sugere uma atividade do tipo **Ligação**, de responsabilidade do **vendedor**, com o prazo que a fala trouxer.
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 40.500 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `al-cliente-pede` | cliente | `{saud} {pede} {quando}` | 38 | 24.300 |
| `al-vendedor-promete` | vendedor | `{saud} {liga} {quando}` | 38 | 16.200 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`al-cliente-pede`**
- `{saud}` (10):  · oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · oi tudo bem
- `{pede}` (18): me liga · me ligue · pode me ligar · podem me ligar · consegue me ligar · liga para mim · ligue para mim · me telefona · pode ligar · podem ligar · me da uma ligada · da uma ligada · me liguem · me retorna por telefone · retorna a ligacao · prefiro ligacao · quero uma ligacao · me da um toque

**`al-vendedor-promete`**
- `{saud}` (10):  · oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · oi tudo bem
- `{liga}` (12): te ligo · vou te ligar · ligo para voce · ligo pra voce · te telefono · vou te telefonar · ligarei · te dou uma ligada · estarei ligando · vou ligar · te dou um toque · retorno a ligacao

### Prazos que o classificador reconhece

hoje · agora · mais tarde · amanhã · depois de amanhã · dia da semana (segunda a domingo) · semana que vem · mês que vem · dia do mês (“dia 15”) · em N dias · em N semanas · em N meses · e a **hora** (“às 15h”, “10h30”, “meio dia”).

### Exemplos reais do corpus

- 👤 cliente: oi! me liga hoje 😉
- 👤 cliente: olaaa tudo bem, bom dia prefiro ligacao amanha no fim do dia!
- 👤 cliente: oi tudo bem? oie me liguem na proxima semana 🤝
- 👤 cliente: boa tarde ola me da uma ligada em 20 dias
- 👤 cliente: olaaa tudo bem, opa me telefona 🙌
- 👤 cliente: ei liga para mim hoje as 10h30 rs
- 👤 cliente: oii boa tarde pode me ligar amanha as 8h...
- 👤 cliente: oii opa prefiro ligacao amanha as 14h pfv
- 👤 cliente: olaaa! me retorna por telefone na sexta as 10h30 tudo bem
- 👤 cliente: boa noite, bom dia me da uma ligada na terca as 8h
- 👤 cliente: oii oie me telefona na terca as 11h ok?
- 👤 cliente: Oi, ola liga para mim dia 15 as 9h 😅
- 👤 cliente: OII OPA PODE ME LIGAR DIA 15 AS 14H VALEU
- 🧑‍💼 vendedor: E AI, OIE VOU LIGAR AMANHA NO FIM DO DIA 😉
- 🧑‍💼 vendedor: oi, ola te dou uma ligada na proxima semana tmj
- 🧑‍💼 vendedor: oii opa te telefono em 20 dias!
- 🧑‍💼 vendedor: salve, oi tudo bem vou te ligar ok?
- 🧑‍💼 vendedor: boa noite, boa tarde retorno a ligacao hoje as 10h30 🤝
- 🧑‍💼 vendedor: boa tarde, e ai estarei ligando amanha as 8h 😅
- 🧑‍💼 vendedor: oi, te dou um toque amanha as 14h rs
- 🧑‍💼 vendedor: oie boa tarde te dou uma ligada na sexta as 10h30 rs
- 🧑‍💼 vendedor: oi! oie te telefono na terca as 8h tmj
- 🧑‍💼 vendedor: ola ola ligo para voce na terca as 11h 🙌
- 🧑‍💼 vendedor: opa retorno a ligacao dia 15 as 9h desde ja agradeco

## Bloco 13 — Atividade — E-mail

O cliente pede que mandem algo por e-mail ou o vendedor promete enviar por e-mail. A atividade é do vendedor, tipo E-mail, com o prazo da fala.

- **O que acontece:** a conversa sugere uma atividade do tipo **E-mail**, de responsabilidade do **vendedor**, com o prazo que a fala trouxer.
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 5.265.000 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `ae-cliente-pede` | cliente | `{saud} {manda} {obj} {via} {quando}` | 38 | 2.835.000 |
| `ae-vendedor-promete` | vendedor | `{saud} {vou} {obj} {via} {quando}` | 38 | 2.430.000 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`ae-cliente-pede`**
- `{saud}` (10):  · oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · oi tudo bem
- `{manda}` (14): manda · mande · envia · envie · pode mandar · pode enviar · podem mandar · podem enviar · me manda · me envie · me envia · me mande · encaminha · encaminhe
- `{obj}` (15): a proposta · o orcamento · as informacoes · o contrato · o material · os detalhes · a tabela · o catalogo · a cotacao · a apresentacao · os valores · o resumo · o link · o boleto · a nota fiscal
- `{via}` (10): por email · por e mail · no email · pelo email · via email · por gmail · no meu email · no seu email · por e-mail · no e-mail

**`ae-vendedor-promete`**
- `{saud}` (10):  · oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · oi tudo bem
- `{vou}` (12): vou enviar · vou mandar · irei enviar · ja vou enviar · vou te enviar · vou te mandar · te envio · te mando · vou encaminhar · te encaminho · estarei enviando · estou enviando
- `{obj}` (15): a proposta · o orcamento · as informacoes · o contrato · o material · os detalhes · a tabela · o catalogo · a cotacao · a apresentacao · os valores · o resumo · o link · o boleto · a nota fiscal
- `{via}` (10): por email · por e mail · no email · pelo email · via email · por gmail · no meu email · no seu email · por e-mail · no e-mail

### Prazos que o classificador reconhece

hoje · agora · mais tarde · amanhã · depois de amanhã · dia da semana (segunda a domingo) · semana que vem · mês que vem · dia do mês (“dia 15”) · em N dias · em N semanas · em N meses · e a **hora** (“às 15h”, “10h30”, “meio dia”).

### Exemplos reais do corpus

- 👤 cliente: oi! manda a proposta por email hoje 😉
- 👤 cliente: hey, boa tarde me envie a proposta por e-mail amanha a tarde!
- 👤 cliente: oi tudo bem? oie pode mandar o orcamento no meu email semana que vem de manha 🤝
- 👤 cliente: boa tarde ola manda as informacoes via email em 10 dias
- 👤 cliente: olaaa tudo bem, opa me envie as informacoes no email 🙌
- 👤 cliente: ei pode enviar o contrato por email hoje as 10h30 rs
- 👤 cliente: oii boa tarde manda o material por e-mail amanha as 8h...
- 👤 cliente: oii opa podem enviar o catalogo por email amanha as 14h pfv
- 👤 cliente: olaaa! envie a cotacao por e-mail na sexta as 10h30 tudo bem
- 👤 cliente: boaaa tarde encaminha a cotacao no meu email na terca as 8h valeu
- 👤 cliente: oii oie podem enviar a apresentacao via email na terca as 11h ok?
- 👤 cliente: Oi, ola envie os valores no email dia 15 as 9h 😅
- 👤 cliente: OII OPA ENCAMINHA OS VALORES POR EMAIL DIA 15 AS 14H VALEU
- 🧑‍💼 vendedor: E AI, OIE TE ENCAMINHO O RESUMO NO MEU EMAIL AMANHA A TARDE 😉
- 🧑‍💼 vendedor: oi, ola te mando as informacoes por e mail na semana que vem tmj
- 🧑‍💼 vendedor: oii opa vou te enviar a cotacao por gmail em dois dias!
- 🧑‍💼 vendedor: BOA NOITE, IREI ENVIAR A NOTA FISCAL NO E-MAIL 🤝
- 🧑‍💼 vendedor: boa noite, boa tarde estou enviando o material via email hoje as 10h30 🤝
- 🧑‍💼 vendedor: boa tarde, oie vou encaminhar os valores por e-mail amanha as 8h rs
- 🧑‍💼 vendedor: oi, estarei enviando a nota fiscal no seu email amanha as 14h rs
- 🧑‍💼 vendedor: oie boa tarde te mando os detalhes no email na sexta as 10h30 rs
- 🧑‍💼 vendedor: oi! oie vou te enviar o resumo no meu email na terca as 8h tmj
- 🧑‍💼 vendedor: ola ola irei enviar as informacoes por e mail na terca as 11h 🙌
- 🧑‍💼 vendedor: opa estou enviando o catalogo por gmail dia 15 as 9h desde ja agradeco

## Bloco 14 — Atividade — Reunião

O cliente pede reunião, call, apresentação ou visita, ou o vendedor marca/confirma. A atividade é do vendedor, tipo Reunião, com dia e hora.

- **O que acontece:** a conversa sugere uma atividade do tipo **Reunião**, de responsabilidade do **vendedor**, com o prazo que a fala trouxer.
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 849.012 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `ar-cliente-pede` | cliente | `{saud} {quero} {marcar} {uma} {quando}` | 38 | 793.800 |
| `ar-cliente-visita` | cliente | `{saud} {pode} {visita} {quando}` | 38 | 32.400 |
| `ar-vendedor-marca` | vendedor | `{ok} {reuniao} {quando}` | 31 | 9.312 |
| `ar-vendedor-visita` | vendedor | `{saud} {visita} {quando}` | 38 | 13.500 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`ar-cliente-pede`**
- `{saud}` (10):  · oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · oi tudo bem
- `{quero}` (12): quero · queria · gostaria de · preciso · podemos · vamos · bora · seria possivel · da pra · queremos · gostariamos de · precisamos
- `{marcar}` (7): marcar · agendar · combinar · fazer · ter · definir · alinhar
- `{uma}` (7): uma reuniao · uma call · uma videochamada · um bate papo · uma conversa · uma apresentacao · uma demonstracao

**`ar-cliente-visita`**
- `{saud}` (10):  · oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · oi tudo bem
- `{pode}` (4): pode · podem · poderia · poderiam
- `{visita}` (6): vir aqui na empresa · passar aqui na minha loja · aparecer aqui no escritorio · vir aqui na fabrica · passar aqui na clinica · aparecer aqui na nossa unidade

**`ar-vendedor-marca`**
- `{ok}` (8): perfeito · combinado · otimo · fechado · confirmado · beleza · ok · certo
- `{reuniao}` (12): reuniao marcada para · reuniao agendada para · ficou agendado para · ficou marcado para · agendei para · marquei para · confirmei para · visita agendada para · call marcada para · te espero · nos vemos · nos falamos

**`ar-vendedor-visita`**
- `{saud}` (10):  · oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · oi tudo bem
- `{visita}` (10): passo ai · vou ai · vou ate ai · vou visitar voces · vou passar ai · passarei ai · estarei ai · chego ai · faco uma visita · fazemos uma visita

### Prazos que o classificador reconhece

hoje · agora · mais tarde · amanhã · depois de amanhã · dia da semana (segunda a domingo) · semana que vem · mês que vem · dia do mês (“dia 15”) · em N dias · em N semanas · em N meses · e a **hora** (“às 15h”, “10h30”, “meio dia”).

### Exemplos reais do corpus

- 👤 cliente: oi! quero marcar uma reuniao hoje 😉
- 👤 cliente: OLA TUDO BEM, OIE PRECISAMOS DEFINIR UMA CONVERSA NA PROXIMA SEMANA KKK
- 👤 cliente: Salve, opa precisamos ter uma videochamada ✅
- 👤 cliente: Bom dia! boa tarde precisamos fazer uma reuniao amanha as 8h
- 👤 cliente: ola precisamos combinar uma apresentacao na sexta as 9h blz
- 👤 cliente: hey precisamos agendar um bate papo na terca as 10h30 desde ja agradeco
- 👤 cliente: ola tudo bem, oie gostariamos de marcar uma call dia 15 as 11h
- 👤 cliente: ola! opa poderia aparecer aqui na nossa unidade depois de amanha a tarde ✅
- 👤 cliente: boa noite, boa tarde poderia aparecer aqui na nossa unidade em 3 semanas!
- 👤 cliente: Oi, ola poderia aparecer aqui na nossa unidade hoje as 11h...
- 👤 cliente: ola! poderia aparecer aqui na nossa unidade amanha as 14h kkk
- 👤 cliente: BOA NOITE, OIE PODEM APARECER AQUI NA NOSSA UNIDADE NA TERCA AS 8H KKK
- 👤 cliente: ola, opa podem aparecer aqui na nossa unidade dia 15 as 9h...
- 🧑‍💼 vendedor: Boa tarde! ok call marcada para depois de amanha a tarde 🤝
- 🧑‍💼 vendedor: bom dia confirmado call marcada para hoje as 10h30 rs
- 🧑‍💼 vendedor: BOM DIA, OTIMO CALL MARCADA PARA AMANHA AS 11H PFV
- 🧑‍💼 vendedor: oi! perfeito call marcada para na sexta as 14h por favor
- 🧑‍💼 vendedor: bom dia! ok visita agendada para dia 15 as 8h ok?
- 🧑‍💼 vendedor: OIE, BOA TARDE FACO UMA VISITA AGORA
- 🧑‍💼 vendedor: hey ola vou ate ai no mes que vem tmj
- 🧑‍💼 vendedor: estareiii ai hoje as 8h
- 🧑‍💼 vendedor: boa tarde! oie fazemos uma visita amanha as 9h
- 🧑‍💼 vendedor: OPA VOU VISITAR VOCES NA SEXTA AS 10H30 OBRIGADO
- 🧑‍💼 vendedor: salve boa tarde chego ai na terca as 11h kkk

## Bloco 15 — Atividade — Outro (proposta/orçamento)

O cliente pede preço, orçamento ou proposta, ou o vendedor promete enviar valores. Vira atividade Outro do vendedor (“Enviar proposta/orçamento”), com prazo.

- **O que acontece:** a conversa sugere uma atividade do tipo **Outro**, de responsabilidade do **vendedor**, com o prazo que a fala trouxer.
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 244.350 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `ap-cliente-pede` | cliente | `{saud} {pede} {obj} {quando}` | 38 | 103.950 |
| `ap-vendedor-promete` | vendedor | `{saud} {vou} {obj} {quando}` | 38 | 140.400 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`ap-cliente-pede`**
- `{saud}` (10):  · oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · oi tudo bem
- `{pede}` (11): me manda · me mande · me envia · me envie · pode me mandar · pode me enviar · podem me enviar · preciso de · quero · queria · gostaria de
- `{obj}` (7): um orcamento · uma proposta · uma cotacao · uma simulacao · a tabela de precos · a lista de precos · os valores

**`ap-vendedor-promete`**
- `{saud}` (10):  · oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · oi tudo bem
- `{vou}` (13): vou te enviar · vou te mandar · vou enviar · vou mandar · vou preparar · vou montar · vou fazer · te envio · te mando · te passo · te encaminho · irei enviar · ja vou te enviar
- `{obj}` (8): a proposta · o orcamento · a cotacao · a simulacao · a tabela · o catalogo · o material · a apresentacao

### Prazos que o classificador reconhece

hoje · agora · mais tarde · amanhã · depois de amanhã · dia da semana (segunda a domingo) · semana que vem · mês que vem · dia do mês (“dia 15”) · em N dias · em N semanas · em N meses · e a **hora** (“às 15h”, “10h30”, “meio dia”).

### Exemplos reais do corpus

- 👤 cliente: oi! me manda um orcamento hoje 😉
- 👤 cliente: hey, boa tarde quero uma cotacao amanha a tarde!
- 👤 cliente: oi tudo bem? oie pode me enviar a lista de precos semana que vem de manha 🤝
- 👤 cliente: boa tarde ola me envie uma proposta daqui a dois dias
- 👤 cliente: olaaa tudo bem, opa me manda a tabela de precos 🙌
- 👤 cliente: ei queria os valores hoje as 10h30 rs
- 👤 cliente: oii boa tarde podem me enviar uma cotacao amanha as 8h...
- 👤 cliente: oii opa quero a lista de precos amanha as 14h pfv
- 👤 cliente: olaaa! podem me enviar uma proposta na sexta as 10h30 tudo bem
- 👤 cliente: boaaa tarde me envie a tabela de precos na terca as 8h valeu
- 👤 cliente: oii oie me manda um orcamento na terca as 11h ok?
- 👤 cliente: Oi, ola queria uma cotacao dia 15 as 9h 😅
- 👤 cliente: OII OPA PODEM ME ENVIAR A LISTA DE PRECOS DIA 15 AS 14H VALEU
- 🧑‍💼 vendedor: E AI, OIE VOU TE MANDAR A TABELA AMANHA NO FIM DO DIA 😉
- 🧑‍💼 vendedor: oi, ola ja vou te enviar a simulacao semana que vem tmj
- 🧑‍💼 vendedor: oii opa te passo a simulacao em 20 dias!
- 🧑‍💼 vendedor: BOA NOITE, TE ENVIO A SIMULACAO 🤝
- 🧑‍💼 vendedor: boa noite, boa tarde vou preparar a simulacao hoje as 10h30 🤝
- 🧑‍💼 vendedor: boa tarde, oie vou te mandar a simulacao amanha as 8h rs
- 🧑‍💼 vendedor: oi, vou preparar a cotacao amanha as 14h rs
- 🧑‍💼 vendedor: oie boa tarde vou te mandar a cotacao na sexta as 10h30 rs
- 🧑‍💼 vendedor: oi! oie irei enviar o orcamento na terca as 8h tmj
- 🧑‍💼 vendedor: ola ola te passo o orcamento na terca as 11h 🙌
- 🧑‍💼 vendedor: opa vou fazer o orcamento dia 15 as 9h desde ja agradeco

## Bloco 16 — Atividade — Outro (contrato/pagamento)

O cliente quer fechar (pede contrato, boleto, Pix) ou avisa quando vai pagar; o vendedor promete enviar contrato ou dados. Vira atividade Outro do vendedor, com prazo.

- **O que acontece:** a conversa sugere uma atividade do tipo **Outro**, de responsabilidade do **vendedor**, com o prazo que a fala trouxer.
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 257.470 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `ac-cliente-pede` | cliente | `{saud} {pode} {obj} {quando}` | 38 | 133.650 |
| `ac-cliente-paga` | cliente | `{saud} {pago} {quando}` | 33 | 15.820 |
| `ac-vendedor-promete` | vendedor | `{saud} {vou} {obj} {quando}` | 38 | 108.000 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`ac-cliente-pede`**
- `{saud}` (10):  · oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · oi tudo bem
- `{pode}` (11): pode gerar · podem gerar · pode mandar · podem mandar · manda · mande · envia · envie · emite · emita · pode emitir
- `{obj}` (9): o contrato · o boleto · o pix · a chave pix · o link de pagamento · a nota fiscal · a fatura · o termo · os dados para pagamento

**`ac-cliente-paga`**
- `{saud}` (10):  · oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · oi tudo bem
- `{pago}` (14): vou pagar · vamos pagar · pago · pagamos · faco o pix · fazemos o pix · deposito · depositamos · transfiro · transferimos · quito · quitamos · acerto · acertamos

**`ac-vendedor-promete`**
- `{saud}` (10):  · oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · oi tudo bem
- `{vou}` (10): vou te enviar · vou te mandar · vou enviar · vou mandar · vou gerar · te envio · te mando · te passo · te encaminho · ja vou te enviar
- `{obj}` (8): o contrato · o boleto · o link de pagamento · a chave pix · os dados para pagamento · a minuta · o termo · a fatura

### Prazos que o classificador reconhece

hoje · agora · mais tarde · amanhã · depois de amanhã · dia da semana (segunda a domingo) · semana que vem · mês que vem · dia do mês (“dia 15”) · em N dias · em N semanas · em N meses · e a **hora** (“às 15h”, “10h30”, “meio dia”).

### Exemplos reais do corpus

- 👤 cliente: oi! pode gerar o contrato hoje 😉
- 👤 cliente: bom dia, boa tarde mande os dados para pagamento depois de amanha 😉
- 👤 cliente: Boa tarde! oi tudo bem pode emitir os dados para pagamento daqui a 15 dias blz
- 👤 cliente: oi! bom dia mande os dados para pagamento hoje as 8h!
- 👤 cliente: OLA TUDO BEM, OIE PODE EMITIR OS DADOS PARA PAGAMENTO AMANHA AS 8H KKK
- 👤 cliente: fala, ola mande os dados para pagamento amanha as 14h ok?
- 👤 cliente: OI TUDO BEM? E AI PODE EMITIR OS DADOS PRA PAGAMENTO NA SEXTA AS 14H
- 👤 cliente: oi gente, oi mande os dados pra pagamento na terca as 11h!
- 👤 cliente: BOA TARDE, OPA PODE EMITIR OS DADOS PRA PAGAMENTO DIA 15 AS 11H DESDE JA AGRADECO
- 👤 cliente: acerto depois de amanha 😊
- 👤 cliente: oiii! boa noite quitamos em 15 dias 😅
- 👤 cliente: Hey, oi tudo bem fazemos o pix hoje as 11h 🤝
- 👤 cliente: HEY, BOA TARDE FAZEMOS O PIX AMANHA AS 11H OK?
- 👤 cliente: OLA! OIE ACERTAMOS NA SEXTA AS 10H30
- 👤 cliente: OI, BOM DIA ACERTAMOS NA TERCA AS 10H30 🙌
- 👤 cliente: opa e ai depositamos dia 15 as 9h obg
- 🧑‍💼 vendedor: oie, ola te envio o boleto agora mesmo por favor
- 🧑‍💼 vendedor: HEY, OPA VOU TE MANDAR OS DADOS PRA PAGAMENTO NA QUINTA TUDO BEM
- 🧑‍💼 vendedor: oi te passo o contrato em uma semana
- 🧑‍💼 vendedor: HEY, BOA NOITE VOU MANDAR A CHAVE PIX HOJE AS 9H!
- 🧑‍💼 vendedor: OI, JA VOU TE ENVIAR A FATURA AMANHA AS 9H VALEU
- 🧑‍💼 vendedor: boa tarde, boa tarde te envio o link de pagamento na sexta as 8h 🤝
- 🧑‍💼 vendedor: ei, oi tudo bem vou te enviar a fatura na terca as 8h tmj
- 🧑‍💼 vendedor: boa tarde! bom dia te passo o boleto na terca as 14h tudo bem

## Bloco 17 — Atividade — Outro (retorno/follow-up)

O cliente adia com data (“me chama semana que vem”), o vendedor promete retornar, verificar com outro setor ou acompanhar. Vira atividade Outro com prazo; quando é o cliente quem vai voltar, o responsável é o cliente.

- **O que acontece:** a conversa sugere uma atividade do tipo **Outro**, de responsabilidade do **vendedor**, com o prazo que a fala trouxer.
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 121.050 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `ar2-cliente-chama` | cliente | `{saud} {chama} {quando}` | 33 | 10.350 |
| `ar2-vendedor-retorna` | vendedor | `{saud} {retorno} {quando}` | 38 | 16.200 |
| `ar2-vendedor-verifica` | vendedor | `{saud} {vou} {com} e te retorno {quando}` | 38 | 94.500 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`ar2-cliente-chama`**
- `{saud}` (10):  · oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · oi tudo bem
- `{chama}` (9): me chama · me chame · me procura · me procure · me avisa · me contata · me contate · volta a falar comigo · entra em contato comigo

**`ar2-vendedor-retorna`**
- `{saud}` (10):  · oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · oi tudo bem
- `{retorno}` (12): te retorno · te dou retorno · volto a falar · retorno para voce · retorno pra voce · te aviso · entro em contato · te procuro · volto a te chamar · te respondo · te trago uma resposta · te passo um posicionamento

**`ar2-vendedor-verifica`**
- `{saud}` (10):  · oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · oi tudo bem
- `{vou}` (7): vou verificar · vou conferir · vou checar · vou consultar · vou confirmar · vou alinhar · vou levantar
- `{com}` (10): com o estoque · com o financeiro · com a diretoria · com o gerente · com a producao · com a logistica · com o juridico · com a equipe · com o time · com o setor responsavel

### Prazos que o classificador reconhece

hoje · agora · mais tarde · amanhã · depois de amanhã · dia da semana (segunda a domingo) · semana que vem · mês que vem · dia do mês (“dia 15”) · em N dias · em N semanas · em N meses · e a **hora** (“às 15h”, “10h30”, “meio dia”).

### Exemplos reais do corpus

- 👤 cliente: me chama mais tarde tudo bem
- 👤 cliente: bom dia! boa tarde me procure proximo mes desde ja agradeco
- 👤 cliente: OI GENTE, OI TUDO BEM ENTRA EM CONTATO COMIGO HOJE AS 9H PFV
- 👤 cliente: Oi gente, bom dia me procure amanha as 8h ok?
- 👤 cliente: fala oie entra em contato comigo na sexta as 8h 👍
- 👤 cliente: salve, ola me procure na sexta as 14h...
- 👤 cliente: bom dia, e ai entra em contato comigo na terca as 14h tmj
- 👤 cliente: salve, me procure dia 15 as 11h ✅
- 🧑‍💼 vendedor: oi tudo bem? opa te passo um posicionamento amanha no fim do dia 🙌
- 🧑‍💼 vendedor: entro em contato proximo mes 😊
- 🧑‍💼 vendedor: BOA NOITE TE PASSO UM POSICIONAMENTO RS
- 🧑‍💼 vendedor: boa noite, oi tudo bem te aviso hoje as 11h 🙌
- 🧑‍💼 vendedor: opa, boa tarde te passo um posicionamento amanha as 11h ✅
- 🧑‍💼 vendedor: ola tudo bem, oie te aviso na sexta as 10h30 😉
- 🧑‍💼 vendedor: falaaa, bom dia te passo um posicionamento na terca as 10h30 ok?
- 🧑‍💼 vendedor: oiii tudo bem? e ai te aviso dia 15 as 9h 🙏
- 🧑‍💼 vendedor: Ei, ola vou verificar com a logistica e te retorno agora 🙌
- 🧑‍💼 vendedor: bom dia! opa vou conferir com o estoque e te retorno na sexta ✅
- 🧑‍💼 vendedor: OI! OI VOU CONFERIR COM O TIME E TE RETORNO EM DUAS SEMANAS 😊
- 🧑‍💼 vendedor: salve, boa noite vou checar com o gerente e te retorno hoje as 9h ok?
- 🧑‍💼 vendedor: oii vou checar com o financeiro e te retorno amanha as 9h 😊
- 🧑‍💼 vendedor: boa tarde vou consultar com o juridico e te retorno na sexta as 8h...
- 🧑‍💼 vendedor: oi tudo bem vou checar com a producao e te retorno na terca as 8h tmj
- 🧑‍💼 vendedor: oiii! bom dia vou confirmar com o setor responsavel e te retorno na terca as 14h obrigado

## Bloco 18 — Atividade — Outro (cliente vai retornar)

O cliente diz que vai voltar a falar numa data (“eu te retorno semana que vem”). A atividade fica como Outro, com o cliente como responsável, para o vendedor acompanhar e cobrar se passar do prazo.

- **O que acontece:** a conversa sugere uma atividade do tipo **Outro**, de responsabilidade do **cliente**, com o prazo que a fala trouxer.
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 16.940 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `acv-cliente-volta` | cliente | `{saud} {volta} {quando}` | 34 | 16.940 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`acv-cliente-volta`**
- `{saud}` (10):  · oi · ola · bom dia · boa tarde · boa noite · opa · e ai · oie · oi tudo bem
- `{volta}` (14): eu te retorno · te retorno · te falo · eu te falo · te aviso · eu te aviso · te chamo · eu te chamo · te procuro · eu te procuro · dou retorno · eu volto · volto a falar · entro em contato

### Prazos que o classificador reconhece

hoje · agora · mais tarde · amanhã · depois de amanhã · dia da semana (segunda a domingo) · semana que vem · mês que vem · dia do mês (“dia 15”) · em N dias · em N semanas · em N meses · e a **hora** (“às 15h”, “10h30”, “meio dia”).

### Exemplos reais do corpus

- 👤 cliente: fala, eu te retorno hoje blz
- 👤 cliente: ola! bom dia entro em contato logo mais pfv
- 👤 cliente: Ola! opa volto a falar amanha a tarde ok?
- 👤 cliente: ola ola eu te procuro na proxima semana kkk
- 👤 cliente: BOA TARDE! BOA TARDE TE FALO NO MES QUE VEM RS
- 👤 cliente: BOA TARDE, OI EU TE AVISO EM DOIS DIAS PFV
- 👤 cliente: oie, boa tarde te aviso daqui a 2 semanas valeu
- 👤 cliente: oi, boa tarde entro em contato hoje as 8h tudo bem
- 👤 cliente: Bom dia eu te retorno hoje as 10h30 blz
- 👤 cliente: OI GENTE, E AI EU TE RETORNO HOJE AS 11H KKK
- 👤 cliente: OLA DOU RETORNO AMANHA AS 8H 😅
- 👤 cliente: oi gente, eu te chamo amanha as 9h tmj
- 👤 cliente: ola, oi te procuro amanha as 10h30 🤝
- 👤 cliente: BOA TARDE! BOA TARDE EU TE AVISO AMANHA AS 14H RS
- 👤 cliente: BOM DIA! BOA NOITE TE CHAMO NA SEXTA AS 8H BLZ
- 👤 cliente: Opa, bom dia te retorno na sexta as 10h30 tudo bem
- 👤 cliente: opa, boa noite te procuro na sexta as 11h ✅
- 👤 cliente: olaaa! ola eu volto na terca as 8h
- 👤 cliente: boa tarde! boa noite dou retorno na terca as 9h
- 👤 cliente: oii boa noite eu te aviso na terca as 10h30...
- 👤 cliente: boa tarde, boa tarde te chamo na terca as 14h pfv
- 👤 cliente: boa tarde! bom dia eu te procuro dia 15 as 8h 😊
- 👤 cliente: salve, bom dia te falo dia 15 as 10h30 ✅
- 👤 cliente: oii boa noite eu te procuro dia 15 as 11h pfv

## Papo neutro (não pode mexer no lead)

Cenários: 12.000, acertos: 12.000. Inclui cumprimentos, agradecimentos, perguntas de endereço e horário, suporte, frases negadas (“ainda não paguei”, “não preciso parcelar”) e falas neutras do vendedor.
