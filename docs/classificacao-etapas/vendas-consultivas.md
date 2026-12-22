# Classificação de etapa — Vendas Consultivas

> Documento gerado por `scripts/gerarDocsClassificacao.ts`. Não editar à mão: mude as gramáticas em `tests/servidor/gramaticasEtapa.ts` e gere de novo.

## Como ler

Este funil tem as etapas, nesta ordem: **Novo Lead** → **Qualificação** → **Diagnóstico** → **Reunião / Apresentação** → **Proposta** → **Follow-Up** → **Negociação** → **Contrato** → **Ganho** → **Perdido** → **Desqualificado**.

Cada etapa tem um **bloco** abaixo. O bloco lista os **modelos de frase** (como um cliente ou vendedor costuma escrever quando a conversa deve cair naquela etapa). Cada modelo tem “espaços” com várias opções e o gerador cruza todas — por isso um modelo vira milhares de frases. Em cima disso entram saudações, despedidas, abreviações (vc, pfv, orc), caixa alta, acento faltando e letra repetida.

Regras que valem para todos os blocos:

- A regra **só avança** etapa; nunca volta.
- **Ganho, Perdido e Desqualificado nunca são automáticos**: o classificador só sugere, e uma pessoa confirma.
- Sinais que se contradizem (ex.: “quero fechar” e “vou pensar” na mesma conversa) viram **dúvida**, e quem decide é a IA (revisão depois de gravar).
- Papo neutro (bom dia, obrigado, endereço, suporte) **não mexe** em nada.

## Resumo dos números

| Item | Valor |
|---|---:|
| Cenários gerados e conferidos | 36.763 |
| Acertos | 36.763 (100.00%) |
| Frases-base possíveis (só dos modelos) | 663.038 |
| Cenários por etapa | 3.200 |

**Limite honesto:** essas frases foram escritas por nós a partir dos mesmos modelos que o classificador conhece, então o acerto alto prova que a regra cumpre o desenho, não que acerta em conversas reais. Para medir de verdade, compara-se a decisão da regra com as etapas que o time moveu à mão (só contagens, sem ler texto de cliente). Uma amostra de 70 frases escritas do zero acertou 65 antes dos ajustes (93%).

## Bloco 1 — Novo Lead

Primeiro contato: cumprimentos, 'tem alguém aí?', pedido de ajuda sem dizer o quê. Nada aqui move o lead; ele fica na entrada até aparecer um sinal de venda.

- **O que acontece:** a conversa **não move** o lead (ele fica onde está).
- **Cenários gerados e conferidos:** 3.200 (acertos: 3.200).
- **Frases-base que os modelos conseguem formar:** 9.516 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Combinações |
|---|---|---|---:|
| `nl-saudacao` | cliente | `{saud} {compl} {fim}` | 6.000 |
| `nl-chegou` | cliente | `{abre} {nome} {fecha}` | 3.300 |
| `nl-ajuda` | cliente | `{saud} {frase}` | 216 |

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

- 👤 cliente: oi
- 👤 cliente: oie pode me atender 😊
- 👤 cliente: bom diaaa queria falar com voces!
- 👤 cliente: eaiii tudo certo? 👍
- 👤 cliente: Oie chegou minha mensagem? 👍
- 👤 cliente: hello vcs estao online? valeu
- 👤 cliente: ola me respondem por aqui?!!
- 👤 cliente: boaaa noite chegou minha mensagem? rs
- 👤 cliente: e ai posso falar com vcs? pfv
- 👤 cliente: me chamo tatiane td bem?
- 👤 cliente: falo com a patricia tudo bem?
- 👤 cliente: sou o carlos bom dia
- 👤 cliente: meuuu nome e carla obrigado
- 👤 cliente: falo com o camila obrigado ok?
- 👤 cliente: me chamo rafael tudo certo? 👍
- 👤 cliente: e o paulo prazer
- 👤 cliente: sou a patricia boa noite
- 👤 cliente: FALA E COM VC Q EU FALO
- 👤 cliente: oi com quem eu falo
- 👤 cliente: salve tudo bem? rs por favor
- 👤 cliente: salve chegou minha mensagem? pfv ✅
- 👤 cliente: OLA TUDO BEM TEM ALGUEM AI?!
- 👤 cliente: ola posso falar com voces? kkk
- 👤 cliente: oi oi como vai? pfv combinado?

## Bloco 2 — Qualificação

O cliente demonstra interesse ou pergunta como funciona: viu o anúncio, quer saber mais, pergunta o que a empresa faz. Sobe para Qualificação (só existe no funil consultivo).

- **O que acontece:** a conversa leva o lead para **Qualificação** (só avança, nunca volta).
- **Cenários gerados e conferidos:** 3.200 (acertos: 3.200).
- **Frases-base que os modelos conseguem formar:** 58.248 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Combinações |
|---|---|---|---:|
| `q-saber` | cliente | `{saud} {quero} saber {mais} {obj}` | 14.040 |
| `q-origem` | cliente | `{saud} {vi} {onde}` | 1.728 |
| `q-funciona` | cliente | `{saud} {perg} {obj} {fim}` | 9.000 |
| `q-oferta` | cliente | `{saud} {voces} {verbo} {coisa}` | 4.560 |
| `q-interesse` | cliente | `{saud} {tenho} {em} {obj}` | 8.100 |
| `q-quais` | cliente | `{saud} {quais} {tipo} {voces} {tem}` | 18.480 |
| `q-conhecer` | cliente | `{saud} {quero} conhecer {obj}` | 2.340 |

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

- 👤 cliente: quero saber mais sobre o servico
- 👤 cliente: OIE QUEREMOS SABER CM FUNCIONA O SERVICO
- 👤 cliente: fala preciso muito de saber tudo sobre o servico
- 👤 cliente: ola tudo bem precisava saber um pouco mais sobre o servico
- 👤 cliente: boa tarde, fala vimos voces no google
- 👤 cliente: ola tudo bem achei uma propaganda de vcs
- 👤 cliente: e ai encontrei voces no google
- 👤 cliente: ola tudo bem como seria o modelo
- 👤 cliente: e ai me fala cm funciona o produto pfv
- 👤 cliente: ola! oi tudo bem poderia me explicar como funciona a assessoria por favor
- 👤 cliente: opa queria entender como funciona o treinamento por favor!
- 👤 cliente: oi tudo bem voces tem suporte combinado?
- 👤 cliente: bom dia, opa vcs trabalham com suporte
- 👤 cliente: boa noite voces possuem nota fiscal
- 👤 cliente: OPA FIQUEI INTERESSADO EM CONHECER O CURSO
- 👤 cliente: boaaa noite fiquei interessada no o treinamento
- 👤 cliente: boaaa tarde me interessa em saber sobre o treinamento
- 👤 cliente: bom dia tenho interesse no a consultoria ok?
- 👤 cliente: Boa tarde que pacotes voce vendem
- 👤 cliente: bom dia quais categorias voce vendem
- 👤 cliente: ola me fala quais modelos voce vendem
- 👤 cliente: bom dia precisava conhecer o curso
- 👤 cliente: Ola vou querer conhecer o treinamento
- 👤 cliente: oi preciso conhecer o sistema

## Bloco 3 — Diagnóstico

O cliente conta do negócio, do problema ou da meta: tamanho da empresa, dor, o que faz hoje, quanto fatura, o que quer resolver.

- **O que acontece:** a conversa leva o lead para **Diagnóstico** (só avança, nunca volta).
- **Cenários gerados e conferidos:** 3.200 (acertos: 3.200).
- **Frases-base que os modelos conseguem formar:** 186.096 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Combinações |
|---|---|---|---:|
| `d-empresa` | cliente | `{saud} {tenho} {qtd} {gente}` | 31.920 |
| `d-somos` | cliente | `{saud} {somos} {uma} {seg} {compl}` | 24.960 |
| `d-dor` | cliente | `{saud} {meu} {tipo} {e} {prob}` | 57.600 |
| `d-hoje` | cliente | `{saud} {hoje} {fazemos} {coisa}` | 20.160 |
| `d-dificuldade` | cliente | `{saud} {estamos} {com} {prob}` | 11.520 |
| `d-objetivo` | cliente | `{saud} {meta} {e} {obj}` | 9.216 |
| `d-resolver` | cliente | `{saud} {preciso} {verbo} {prob}` | 19.200 |
| `d-faturamento` | cliente | `{saud} {fat} {valor} {por}` | 11.520 |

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

- 👤 cliente: tenhooo 2 funcionarios
- 👤 cliente: oie atualmente temos 200 projetos
- 👤 cliente: ola! fala aqui tenho 150 projetos
- 👤 cliente: Ola tudo bem aqui temos 100 projetos
- 👤 cliente: sou um salao tradicional pfv
- 👤 cliente: oie sou um pet shop obrigado
- 👤 cliente: Fala temos um farmacia de medio porte
- 👤 cliente: oi nosso maior desafio hoje e perder vendas
- 👤 cliente: bom dia, o meu gargalo eh resposta lenta no whatsapp
- 👤 cliente: oie o meu problema agora e inadimplencia
- 👤 cliente: ola aqui a gente controla tudo no papel
- 👤 cliente: oi hoje trabalhamos com tudo no caderno
- 👤 cliente: ate agora perco com um sistema antigo 🙏
- 👤 cliente: bom dia estou lidando com demora para responder o cliente
- 👤 cliente: ola to com muito falta de controle kkk
- 👤 cliente: Oi tamos lidando com controle do estoque
- 👤 cliente: boaaa tarde a meta principal e crescer 30% no ano
- 👤 cliente: bom dia a ideia seria reduzir o custo
- 👤 cliente: ola o plano principal e abrir uma segunda unidade
- 👤 cliente: Boa noite precisamos melhorar clientes que somem
- 👤 cliente: boa tarde! boa tarde quero diminuir atrasos nas entregas
- 👤 cliente: boa tarde! bom dia queremos parar de ter desorganizacao
- 👤 cliente: opa atendo uns 80 contratos por mes
- 👤 cliente: Boa noite emitimos aproximadamente 30 mil por mes

## Bloco 4 — Reunião / Apresentação

O cliente pede reunião, ligação ou visita, ou a reunião é combinada: o vendedor confirma dia e hora, manda o link, ou o cliente aceita a oferta ('pode ser', 'amanhã às 15h').

- **O que acontece:** a conversa leva o lead para **Reunião / Apresentação** (só avança, nunca volta).
- **Cenários gerados e conferidos:** 3.200 (acertos: 3.200).
- **Frases-base que os modelos conseguem formar:** 256.200 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Combinações |
|---|---|---|---:|
| `r-marcar` | cliente | `{saud} {quero} {marcar} {uma} {quando}` | 241.920 |
| `r-ligar` | cliente | `{saud} {liga} {quando}` | 1.440 |
| `r-horario` | cliente | `{saud} {tem} {horario} {quando}` | 4.320 |
| `r-conversar` | cliente | `{saud} {podemos} {falar} {quando}` | 5.040 |
| `r-visita` | cliente | `{saud} {pode} {visita}` | 720 |
| `r-falar` | cliente | `{saud} {quero} falar com {quem}` | 384 |
| `r-v-marcada` | vendedor | `{ok} {reuniao} {dia}` | 1.456 |
| `r-v-link` | vendedor | `{segue} {link} {da} {reuniao}` | 896 |
| `r-aceita` | cliente | `{resp}` | 24 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`r-marcar`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{quero}` (14): quero · queria · gostaria de · preciso · podemos · vamos · bora · seria possivel · da pra · podia · poderiamos · queremos · gostariamos de · precisamos
- `{marcar}` (8): marcar · agendar · combinar · fazer · ter · bater · alinhar · definir
- `{uma}` (10): uma reuniao · uma call · uma videochamada · um bate papo · uma conversa · uma apresentacao · uma demonstracao · uma visita · uma ligacao · um papo
- `{quando}` (18):  · amanha · hoje · ainda hoje · essa semana · na segunda · na terca · na quarta · na quinta · na sexta · semana que vem · de manha · a tarde · depois do almoco · as 10h · as 15h · as 14h30 · no sabado

**`r-ligar`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{liga}` (12): me liga · me ligue · pode me ligar · podem me ligar · liga pra mim · liga para mim · pode ligar · podem ligar · me telefona · pode me telefonar · me chama no telefone · consegue me ligar
- `{quando}` (10):  · amanha · hoje · agora · quando puder · de tarde · de manha · no horario do almoco · assim que possivel · na segunda

**`r-horario`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{tem}` (6): tem · teria · voce tem · voces tem · existe · ha
- `{horario}` (5): horario · disponibilidade · agenda · um horario · disponibilidade de agenda
- `{quando}` (12): amanha · hoje · na sexta · na segunda · essa semana · semana que vem · de manha · a tarde · para uma reuniao · para conversarmos · para uma call · para uma apresentacao

**`r-conversar`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{podemos}` (7): podemos · posso · da para · vamos · pode · podem · podiamos
- `{falar}` (5): conversar · falar · marcar · agendar · ligar
- `{quando}` (12): amanha · hoje a tarde · agora · hoje de manha · na segunda de manha · na quarta as 15h · sexta as 10h · hoje a noite · por video · por telefone · por ligacao · por chamada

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

- 👤 cliente: bom dia, quero marcar uma reuniao
- 👤 cliente: OIE GOSTARIA DE BATER UM BATE PAPO NA TERCA
- 👤 cliente: fala vamos combinar uma visita a tarde
- 👤 cliente: boaaa noite me telefona quando puder
- 👤 cliente: BOA TARDE ME TELEFONA ASSIM Q POSSIVEL
- 👤 cliente: oiii tudo bem me telefona hoje
- 👤 cliente: fala existe um horario a tarde
- 👤 cliente: ola tudo bem ha disponibilidade semana que vem por favor
- 👤 cliente: E AI TEM HORARIO NA SEGUNDA
- 👤 cliente: BOM DIA DA PARA FALAR POR VIDEO
- 👤 cliente: oi podemos ligar agora
- 👤 cliente: OLA TUDO BEM PODERIAM APARECER AQUI NA OBRA
- 👤 cliente: Oi tudo bem poderia visitar nossa unidade
- 👤 cliente: opaaa voces podem passar aqui amanha
- 👤 cliente: ola queria falar com um consultor
- 👤 cliente: Oi gostaria de falar com um especialista ao vivo
- 👤 cliente: oie gostaria de falar com um vendedor
- 🧑‍💼 vendedor: boa noite, fechado reuniao marcada para dia 8 as 9h
- 🧑‍💼 vendedor: ok ficou agendado para segunda as 9h
- 🧑‍💼 vendedor: segue a localizacao para a zoom ok?
- 🧑‍💼 vendedor: segue o link para a apresentacao rs
- 🧑‍💼 vendedor: segue o convite do zoom desde ja agradeco
- 👤 cliente: boa noite seria possivel alinhar um bate papo as 10h
- 👤 cliente: Boa tarde poderiamos fazer uma visita hoje

## Bloco 5 — Proposta

O cliente pede preço, orçamento ou proposta, ou o vendedor envia valores, proposta ou orçamento.

- **O que acontece:** a conversa leva o lead para **Proposta** (só avança, nunca volta).
- **Cenários gerados e conferidos:** 3.200 (acertos: 3.200).
- **Frases-base que os modelos conseguem formar:** 64.464 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Combinações |
|---|---|---|---:|
| `p-quanto` | cliente | `{saud} {quanto} {prod}` | 2.160 |
| `p-qual` | cliente | `{saud} {qual} {valor}` | 864 |
| `p-peco` | cliente | `{saud} {pode} {mandar} {coisa}` | 4.320 |
| `p-quero-orc` | cliente | `{saud} {quero} {um} {orc}` | 2.304 |
| `p-manda` | cliente | `{saud} {manda} {a} {coisa} {fim}` | 18.816 |
| `p-v-segue` | vendedor | `{segue} {a} {coisa} {fim}` | 2.400 |
| `p-v-valor` | vendedor | `{o} {valor} {fica} {num} {por}` | 33.600 |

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

- 👤 cliente: QUANTO CUSTA DO PRODUTO
- 👤 cliente: oieee quanto vou pagar do curso
- 👤 cliente: FALA QUANTO VOCES COBRAM DO PACOTE
- 👤 cliente: e ai quanto e da mensalidade ok?
- 👤 cliente: oi, fala queria saber o investimento
- 👤 cliente: ola tudo bem qual o custo
- 👤 cliente: e ai qual e o custo
- 👤 cliente: OLA TUDO BEM VC PODE ME INFORMAR UMA COTACAO
- 👤 cliente: e ai, e ai voces podem me informar o orcamento
- 👤 cliente: oi tudo bem pode me passar os valores
- 👤 cliente: opa podem me passar a proposta comercial
- 👤 cliente: oi tudo bem necessito de um proposta comercial tmj
- 👤 cliente: ola! opa solicito um orcamento
- 👤 cliente: boa noite queremos um proposta
- 👤 cliente: opa passe uma cotacao no whatsapp
- 👤 cliente: Boa noite encaminha o orcamento no whatsapp
- 👤 cliente: boa tarde encaminhe a proposta no whatsapp
- 👤 cliente: bom dia manda a simulacao por aqui
- 🧑‍💼 vendedor: Mandei uma orcamento detalhado
- 🧑‍💼 vendedor: AQUI ESTA A PROPOSTA
- 🧑‍💼 vendedor: segue sua proposta com as condicoes
- 🧑‍💼 vendedor: o orc e R$ 1.500 no cartao
- 🧑‍💼 vendedor: O seu plano ficou R$ 199
- 🧑‍💼 vendedor: o nosso pacote e R$ 4.900 a vista...

## Bloco 6 — Follow-Up

O cliente adia ('vou pensar', 'me chama semana que vem', 'preciso falar com meu sócio') ou o vendedor cobra resposta ('conseguiu ver a proposta?').

- **O que acontece:** a conversa leva o lead para **Follow-Up** (só avança, nunca volta).
- **Cenários gerados e conferidos:** 3.200 (acertos: 3.200).
- **Frases-base que os modelos conseguem formar:** 20.080 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Combinações |
|---|---|---|---:|
| `f-pensar` | cliente | `{saud} {vou} {pensar} {compl}` | 5.184 |
| `f-depois` | cliente | `{saud} {quando} {falo} {fim}` | 7.200 |
| `f-chama` | cliente | `{saud} {me} {chama} {quando}` | 4.320 |
| `f-momento` | cliente | `{saud} {agora} {nao}` | 720 |
| `f-socio` | cliente | `{saud} {vou} falar com {meu} {quem}` | 2.304 |
| `f-tempo` | cliente | `{saud} {me} {da} {tempo}` | 192 |
| `f-v-cobra` | vendedor | `{abre} {pergunta}` | 160 |

### Espaços de cada modelo (as opções que o gerador cruza)

**`f-pensar`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{vou}` (6): vou · vamos · preciso · precisamos · deixa eu · deixe eu
- `{pensar}` (6): pensar · analisar · avaliar · ver · estudar · consultar
- `{compl}` (12): com calma e te falo · e depois te retorno · com meu socio · com minha esposa · com o financeiro · melhor · essa semana · e te aviso · com a equipe · com o contador · isso com carinho · e retorno em breve

**`f-depois`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{quando}` (10): depois · mais tarde · amanha · semana que vem · mes que vem · em breve · na semana que vem · no proximo mes · mais para frente · daqui a uns dias
- `{falo}` (10): eu te falo · te retorno · te aviso · te chamo · eu volto · eu entro em contato · eu retorno · a gente conversa · te procuro · dou retorno
- `{fim}` (6):  · tudo bem? · ok? · combinado? · obrigado · valeu

**`f-chama`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{me}` (5): me · pode me · podem me · da pra me · por favor me
- `{chama}` (6): chama · procura · liga · retorna · contata · fala
- `{quando}` (12): mais tarde · depois · semana que vem · mes que vem · no proximo mes · em uns 15 dias · em 2 semanas · daqui a 3 dias · em janeiro · no ano que vem · em breve · em 30 dias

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

- 👤 cliente: vou pensar com calma e te falo tmj
- 👤 cliente: OIE VOU PENSAR COM MEU SOCIO
- 👤 cliente: fala vamos pensar com o financeiro
- 👤 cliente: ola tudo bem preciso pensar essa semana
- 👤 cliente: ola! fala semana que vem te chamo ok?
- 👤 cliente: ola tudo bem amanha eu te falo obg
- 👤 cliente: e ai mais tarde a gente conversa valeu
- 👤 cliente: ola tudo bem da pra me fala em uns 15 dias combinado?
- 👤 cliente: Oi tudo bem podem me retorna depois
- 👤 cliente: oi, opa pode me procura em 30 dias
- 👤 cliente: boa noite me fala em janeiro
- 👤 cliente: oiii tudo bem no momento estou ocupado
- 👤 cliente: Boa noite neste momento nao e prioridade
- 👤 cliente: bom dia agora estou sem tempo combinado?
- 👤 cliente: OPA PRECISO FALAR COM MINHA SOCIA
- 👤 cliente: boa noite vamos falar com a marido desde ja agradeco
- 👤 cliente: boaaa tarde deixa eu falar com minha chefe
- 👤 cliente: boa tarde, bom dia vou falar com meu contador
- 👤 cliente: boa tarde nos da um prazo
- 👤 cliente: fala nos da alguns dias ok?
- 🧑‍💼 vendedor: oi tudo bem? retomando nossa conversa desde ja agradeco
- 🧑‍💼 vendedor: boa tarde, boa tarde me avisa se precisar de algo
- 👤 cliente: fala deixa eu avaliar com minha esposa
- 👤 cliente: ola tudo bem deixe eu avaliar melhor

## Bloco 7 — Negociação

O cliente pede desconto, parcelamento, compara com concorrente, acha caro ou impõe condição ('se baixar eu fecho').

- **O que acontece:** a conversa leva o lead para **Negociação** (só avança, nunca volta).
- **Cenários gerados e conferidos:** 3.200 (acertos: 3.200).
- **Frases-base que os modelos conseguem formar:** 19.644 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Combinações |
|---|---|---|---:|
| `n-desc` | cliente | `{saud} {desc} {compl}` | 1.200 |
| `n-caro` | cliente | `{saud} {achei} {caro}` | 1.152 |
| `n-parcela` | cliente | `{saud} {parc} {compl}` | 960 |
| `n-concorrente` | cliente | `{saud} {outra} {coisa} {mais}` | 5.376 |
| `n-condicao` | cliente | `{saud} {se} {cond} {fecho}` | 6.480 |
| `n-melhorar` | cliente | `{saud} {consegue} {melhorar} {preco}` | 4.320 |
| `n-pagto` | cliente | `{saud} {pagto}` | 156 |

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

- 👤 cliente: TEM DESCONTO
- 👤 cliente: oie tem desconto a vista se eu levar dois
- 👤 cliente: falaaa seria possivel um desconto se fechar hoje
- 👤 cliente: OLA TUDO BEM TEM ALGUM DESCONTO
- 👤 cliente: fala ficou acima do meu orcamento ok?
- 👤 cliente: opa esta meio pesado desde ja agradeco
- 👤 cliente: boa tarde, bom dia ta meio pesado
- 👤 cliente: OLA TUDO BEM TEM PARCELAMENTO EM 6X
- 👤 cliente: E AI PARCELA EM QUANTAS VEZES EM 5 VEZES
- 👤 cliente: OPA POSSO PARCELAR NO CARTAO
- 👤 cliente: BOA NOITE DA PRA PARCELAR NO BOLETO
- 👤 cliente: opa, oi tudo bem um concorrente me deu um preco mais barato
- 👤 cliente: OPA OUTRA AGENCIA ME PASSOU UM ORCAMENTO MAIS BARATO
- 👤 cliente: boa noite outro fornecedor esta cobrando melhor 😊
- 👤 cliente: OPA SE INCLUIR O TREINAMENTO EU TOPO
- 👤 cliente: boa noite caso incluir o treinamento a gente fecha
- 👤 cliente: boa tarde desde que incluir o treinamento nos topamos
- 👤 cliente: bom dia se tiver desconto nos levamos
- 👤 cliente: boa tarde e possivel abaixar a mensalidade
- 👤 cliente: bom dia consegue melhorar o orcamento 👍
- 👤 cliente: OLA CONSEGUEM BAIXAR UM POUCO
- 👤 cliente: bom dia qual o menor valor que voce faz 🙏
- 👤 cliente: tem condicao melhor
- 👤 cliente: boa noite tem desconto a vista por ser meu primeiro pedido

## Bloco 8 — Contrato

O cliente aceita e quer fechar (pede contrato, chave Pix, link de pagamento, diz 'vou contratar') ou o vendedor envia contrato, boleto, Pix ou link de assinatura.

- **O que acontece:** a conversa leva o lead para **Contrato** (só avança, nunca volta).
- **Cenários gerados e conferidos:** 3.200 (acertos: 3.200).
- **Frases-base que os modelos conseguem formar:** 18.378 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Combinações |
|---|---|---|---:|
| `c-fechar` | cliente | `{saud} {vou} {fechar} {fim}` | 7.680 |
| `c-pedido` | cliente | `{saud} {pode} {gerar} {coisa}` | 6.336 |
| `c-pagar` | cliente | `{saud} {como} {pagar}` | 720 |
| `c-pix` | cliente | `{saud} {qual} {chave}` | 588 |
| `c-aceito` | cliente | `{saud} {aceito} {fim}` | 1.824 |
| `c-v-contrato` | vendedor | `{segue} {contrato} {fim}` | 990 |
| `c-v-falta` | vendedor | `{so} {falta} {acao}` | 240 |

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

- 👤 cliente: vou fechar
- 👤 cliente: Oie vou contratar entao
- 👤 cliente: FALA VAMOS COMPRAR AGORA
- 👤 cliente: ola tudo bem quero levar hoje
- 👤 cliente: fala conseguem mandar o pedido
- 👤 cliente: Ola tudo bem pode passar a cobranca
- 👤 cliente: oi tudo bem podem gerar o pix
- 👤 cliente: ola tudo bem qual a forma de assinar o contrato obrigado
- 👤 cliente: oi tudo bem me fala como fazer o pagamento
- 👤 cliente: boa noite cm faco pra reservar
- 👤 cliente: bom dia como fazemos para assinar
- 👤 cliente: OI TUDO BEM MANDA A CHAVE PIX DO CNPJ
- 👤 cliente: opa me envia a conta para deposito
- 👤 cliente: boa tarde me manda a chave pix da empresa
- 👤 cliente: OPA QUERO FAZER O PEDIDO PODE MANDAR
- 👤 cliente: Boa noite fico com esse plano pfv
- 👤 cliente: boa tarde pode mandar os dados para pagamento
- 👤 cliente: bom dia concordo com as condicoes obrigado kkk
- 🧑‍💼 vendedor: emiti o contrato pra fechar
- 🧑‍💼 vendedor: mandei a ficha de cadastro para confirmar pfv
- 🧑‍💼 vendedor: SEGUE A FATURA QUALQUER DUVIDA ME CHAMA
- 🧑‍💼 vendedor: E SO ASSINAR E FECHAMOS
- 🧑‍💼 vendedor: bastaaa falta o pagamento e ja iniciamos
- 🧑‍💼 vendedor: falta so pagar combinado?

## Bloco 9 — Ganho

Pagamento: o cliente diz que pagou ou manda comprovante, ou o vendedor confirma o recebimento. O sistema só SUGERE Ganho (decisão final é de uma pessoa) porque Ganho vira receita.

- **O que acontece:** a conversa **sugere** Ganho para uma pessoa confirmar (nunca move sozinho).
- **Cenários gerados e conferidos:** 3.200 (acertos: 3.200).
- **Frases-base que os modelos conseguem formar:** 3.244 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Combinações |
|---|---|---|---:|
| `g-paguei` | cliente | `{saud} {paguei} {fim}` | 1.824 |
| `g-comprovante` | cliente | `{saud} {segue} {comp}` | 576 |
| `g-v-recebi` | vendedor | `{recebi} {coisa} {fim}` | 448 |
| `g-v-conf` | vendedor | `{coisa} {conf} {fim}` | 324 |
| `g-v-bemvindo` | vendedor | `{bem} {fim}` | 40 |
| `g-v-obrigado` | vendedor | `{obg} {fim}` | 32 |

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

- 👤 cliente: paguei
- 👤 cliente: oieee fiz o pix agora obrigado
- 👤 cliente: OLA TUDO BEM MANDEI O PIX PODE CONFERIR
- 👤 cliente: eee ai pagamos agora segue o comprovante
- 👤 cliente: oi tudo bem fiz o pix agora
- 👤 cliente: OI SEGUE O COMPROVANTE
- 👤 cliente: ANEXO COMPROVANTE DA TRANSFERENCIA
- 👤 cliente: fala olha o comprovante do deposito
- 👤 cliente: ola tudo bem vai o comprovante do pix
- 🧑‍💼 vendedor: VI AQUI O VALOR OBRIGADO
- 🧑‍💼 vendedor: identifiquei o deposito obg
- 🧑‍💼 vendedor: identificamos aaa transferencia ja liberamos
- 🧑‍💼 vendedor: identificamos o boleto pfv
- 🧑‍💼 vendedor: boa noite, valor identificado
- 🧑‍💼 vendedor: boleto compensado vamos comecar
- 🧑‍💼 vendedor: pix confirmado
- 🧑‍💼 vendedor: pagamento confirmado ja liberamos o acesso combinado?
- 🧑‍💼 vendedor: bom dia, muito obrigado pela confianca
- 👤 cliente: ola tudo bem acabei de fazer o deposito ja caiu?
- 👤 cliente: oiii tudo bem pagamos agora
- 👤 cliente: opa fiz o pix agora segue o comprovante
- 👤 cliente: ola paguei
- 👤 cliente: fala vai o comprovante do boleto valeu
- 🧑‍💼 vendedor: localizei seu pagamento combinado?

## Bloco 10 — Perdido

O cliente recusou de vez: não tem interesse, desistiu, fechou com outro, cancelou. O sistema só SUGERE Perdido; uma pessoa confirma.

- **O que acontece:** a conversa **sugere** Perdido para uma pessoa confirmar (nunca move sozinho).
- **Cenários gerados e conferidos:** 3.200 (acertos: 3.200).
- **Frases-base que os modelos conseguem formar:** 18.876 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Combinações |
|---|---|---|---:|
| `pe-nao` | cliente | `{saud} {nao} {fim}` | 1.560 |
| `pe-nao-vou` | cliente | `{saud} {nao} {verbo} {fim}` | 4.620 |
| `pe-outro` | cliente | `{saud} {ja} {fechei} {com}` | 4.320 |
| `pe-tenho` | cliente | `{saud} {ja} {tenho} {quem}` | 1.728 |
| `pe-desisti` | cliente | `{saud} {desisti}` | 168 |
| `pe-caro` | cliente | `{saud} {caro} {entao} {nao}` | 6.480 |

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

- 👤 cliente: nao tenho interesse
- 👤 cliente: oie nao quero obrigado
- 👤 cliente: boa tarde, ola tudo bem nao vamos querer mais mais
- 👤 cliente: OI TUDO BEM N TENHO MAIS INTERESSE PFV
- 👤 cliente: opa perdi o interesse desculpa
- 👤 cliente: oiii nao pretendemos adquirir mais
- 👤 cliente: nao pretendo levar mais
- 👤 cliente: oie nao vamos continuar mais
- 👤 cliente: fala n vou fechar mais
- 👤 cliente: bom dia contratei com outra loja...
- 👤 cliente: oi! ola acabei de comprei com a concorrencia
- 👤 cliente: ontem fechamos com um concorrente
- 👤 cliente: fala ontem peguei com outra loja
- 👤 cliente: olaaa no momento possuimos escritorio
- 👤 cliente: oie no momento possuo sistema
- 👤 cliente: opa ja possuo parceiro...
- 👤 cliente: E AI JA TEMOS UMA EMPRESA QUE ATENDE
- 👤 cliente: Oi tudo bem desistimos
- 👤 cliente: ola tudo bem desisti pfv
- 👤 cliente: oi esta fora do meu orc dai deixa pra la
- 👤 cliente: fora do nosso orcamento portanto vou desistir
- 👤 cliente: oie fora do nosso orcamento por isso nao vou querer
- 👤 cliente: boa tarde, fala nao cabe no meu orcamento ai desisto
- 👤 cliente: e ai sem interesse de vez

## Bloco 11 — Desqualificado

Não é cliente: número errado, não conhece a empresa, quer vaga de emprego, é fornecedor oferecendo serviço, estudante, golpe/spam ou pediu para sair da lista. O sistema só SUGERE Desqualificado.

- **O que acontece:** a conversa **sugere** Desqualificado para uma pessoa confirmar (nunca move sozinho).
- **Cenários gerados e conferidos:** 3.200 (acertos: 3.200).
- **Frases-base que os modelos conseguem formar:** 8.292 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Combinações |
|---|---|---|---:|
| `dq-errado` | cliente | `{saud} {errado} {fim}` | 1.344 |
| `dq-lista` | cliente | `{saud} {lista} {fim}` | 1.512 |
| `dq-vaga` | cliente | `{saud} {vaga} {fim}` | 1.224 |
| `dq-fornecedor` | cliente | `{saud} {sou} {quem} {fim}` | 1.344 |
| `dq-ofereco` | cliente | `{saud} {ofereco} {coisa}` | 1.152 |
| `dq-estudante` | cliente | `{saud} {estudante} {fim}` | 936 |
| `dq-golpe` | cliente | `{saud} {golpe} {fim}` | 780 |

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

**`dq-golpe`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{golpe}` (13): isso e golpe · isso e spam · voces sao golpistas · e fraude · vou denunciar · vou bloquear voces · e um trote · foi so brincadeira · era pegadinha · so estava curiosando · foi so curiosidade · foi por curiosidade · so estava testando
- `{fim}` (5):  · obrigado · pfv · ok · ja avisei

### Exemplos reais do corpus

- 👤 cliente: numerooo errado
- 👤 cliente: oie n sou eu ok
- 👤 cliente: ola! fala contato errado obrigado
- 👤 cliente: Ola tudo bem nao sou ela bom dia
- 👤 cliente: fala nao me incomode mais pfv 🙌
- 👤 cliente: ola! ola tudo bem pode tirar meu numero da lista por favor
- 👤 cliente: ola tudo bem quero sair da lista obg
- 👤 cliente: olaaa tudo bem queria uma oportunidade de trabalho
- 👤 cliente: e ai tem vaga de emprego pfv
- 👤 cliente: Boa noite segue meu curriculo ai na empresa
- 👤 cliente: bom dia busco uma vaga de emprego ai na empresa
- 👤 cliente: boa tarde, oi tudo bem sou um fabricante queria falar com o comprador
- 👤 cliente: OPA SOMOS FORNECEDOR DE MATERIAIS
- 👤 cliente: boa noite sou fornecedor de embalagens e tenho uma proposta pra vcs
- 👤 cliente: opa queria apresentar nossos produtos ok?
- 👤 cliente: boaaa noite quero apresentar nossa parceria
- 👤 cliente: boa tarde queremos apresentar seguros
- 👤 cliente: olaaa gostaria de apresentar sites e aplicativos
- 👤 cliente: Boa tarde sou universitario preciso de umas respostas
- 👤 cliente: BOM DIA PRECISO PRA UM TCC
- 👤 cliente: oi sou estudante preciso de umas respostas
- 👤 cliente: bom dia vou denunciar ja avisei
- 👤 cliente: vouuu denunciar pfv
- 👤 cliente: FALA E UM TROTE JA AVISEI

## Papo neutro (não pode mexer no lead)

Cenários: 1.563, acertos: 1.563. Inclui cumprimentos, agradecimentos, perguntas de endereço e horário, suporte, conversa solta, frases negadas ("ainda não paguei", "não preciso parcelar") e falas neutras do vendedor.
