# Classificação de etapa e de atividades — Vendas Rápidas

> Documento gerado por `scripts/gerarDocsClassificacao.ts`. Não editar à mão: mude as gramáticas em `tests/servidor/gramaticasEtapa.ts` e gere de novo.

## Como ler

Este funil tem as etapas, nesta ordem: **Novo Lead** → **Orçamento** → **Repescagem** → **Ganho** → **Perdido** → **Desqualificado**.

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
| Novo Lead | 12.000 | 12.000 | 67.764 |
| Orçamento | 12.000 | 12.000 | 349.752 |
| Repescagem | 12.000 | 12.000 | 20.080 |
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
| **Total** | **168.000** | **168.000** (100.00%) | **7.301.158** |

**Limite honesto:** essas frases foram escritas por nós a partir dos mesmos modelos que o classificador conhece, então o acerto alto prova que a regra cumpre o desenho, não que acerta em conversas reais. Para ter uma medida fora das gramáticas, há frases escritas do zero (`tests/servidor/frasesLivres.ts`): 70 de etapa acertaram 65 e 36 de pessoal/colegas/atividades acertaram 33 antes dos ajustes (cerca de 93% e 92%). Para medir de verdade, compara-se a decisão da regra com as etapas que o time moveu à mão (só contagens, sem ler texto de cliente).

## Bloco 1 — Novo Lead

Primeiro contato: cumprimentos, 'tem alguém aí?', pedido de ajuda sem dizer o quê. Nada aqui move o lead; ele fica na entrada até aparecer um sinal de venda. No funil rápido, perguntas de interesse ('como funciona', 'vi o anúncio') também deixam o lead aqui, porque não existe etapa de qualificação.

- **O que acontece:** a conversa **não move** o lead (ele fica onde está).
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 67.764 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |
|---|---|---|---:|---:|
| `nl-saudacao` | cliente | `{saud} {compl} {fim}` | — | 6.000 |
| `nl-chegou` | cliente | `{abre} {nome} {fecha}` | — | 3.300 |
| `nl-ajuda` | cliente | `{saud} {frase}` | — | 216 |
| `q-saber` | cliente | `{saud} {quero} saber {mais} {obj}` | — | 14.040 |
| `q-origem` | cliente | `{saud} {vi} {onde}` | — | 1.728 |
| `q-funciona` | cliente | `{saud} {perg} {obj} {fim}` | — | 9.000 |
| `q-oferta` | cliente | `{saud} {voces} {verbo} {coisa}` | — | 4.560 |
| `q-interesse` | cliente | `{saud} {tenho} {em} {obj}` | — | 8.100 |
| `q-quais` | cliente | `{saud} {quais} {tipo} {voces} {tem}` | — | 18.480 |
| `q-conhecer` | cliente | `{saud} {quero} conhecer {obj}` | — | 2.340 |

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

- 👤 cliente: oii oi!
- 👤 cliente: hey, boa tarde tudo bem ja estao funcionando? obrigado 😉
- 👤 cliente: hello td bem valeu
- 👤 cliente: oiii, me chamo joao td bem? ok?
- 👤 cliente: e ai, me chamo lucas tudo certo?...
- 👤 cliente: OI, E AI PODE ME AJUDAR POR FAVOR...
- 👤 cliente: bom dia! bom dia pode me ajudar por favor
- 👤 cliente: oi, oie tenho uma pergunta 😉
- 👤 cliente: oi gente, e ai queria saber cm funciona a solucao 😅
- 👤 cliente: salve, estou precisando de saber tudo sobre a solucao
- 👤 cliente: oieee, boa tarde acabei de achar o instagram de voces
- 👤 cliente: Oi tudo bem vimos o instagram de voces 👍
- 👤 cliente: salveee, como funciona o servico rs
- 👤 cliente: boa tarde, boa tarde cm seria o trabalho de vcs? desde ja agradeco
- 👤 cliente: oi gente, e ai poderia me explicar cm funciona a consultoria? 🤝
- 👤 cliente: ola! vcs entregam mentoria desde ja agradeco
- 👤 cliente: oi! boa tarde vcs tem todo o brasil obrigado
- 👤 cliente: bom dia! e ai estou interessada nisso: o atendimento 😊
- 👤 cliente: opa, estamos interessados em conhecer a mentoria 🤝
- 👤 cliente: bom dia fiquei interessada em conhecer o treinamento tudo bem
- 👤 cliente: oi gente, e ai q modelos vc possuem 😅
- 👤 cliente: salve, quais categorias a empresa trabalham
- 👤 cliente: oi! boa tarde estou precisando de conhecer o programa kkk
- 👤 cliente: ola tudo bem, e ai quero muito conhecer o pacote ✅

## Bloco 2 — Orçamento

O cliente pede preço ou orçamento, ou lista o que quer comprar e quanto ('quero 10 caixas de...'); o vendedor envia o orçamento. É a etapa central do funil rápido.

- **O que acontece:** a conversa leva o lead para **Orçamento** (só avança, nunca volta).
- **Cenários gerados e conferidos:** 12.000 (acertos: 12.000).
- **Frases-base que os modelos conseguem formar:** 349.752 (antes de saudação, despedida, abreviação, caixa alta e acento).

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
| `o-item` | cliente | `{saud} {quero} {qtd} {item} {fim}` | — | 261.120 |
| `o-qtd` | cliente | `{saud} {qtd} {item} {fim}` | — | 22.440 |
| `o-orc-de` | cliente | `{saud} {orc} {de} {coisa}` | — | 1.728 |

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

**`o-item`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{quero}` (10): quero · queria · preciso de · vou querer · gostaria de · me ve · separa · reserva · queremos · precisamos de
- `{qtd}` (16): 2 · 3 · 5 · 10 · 12 · 20 · 30 · 50 · 100 · 200 · meia duzia de · uma duzia de · duas · tres · quatro · dez
- `{item}` (17): caixas · pecas · unidades · metros · kits · pacotes · sacos · pares · licencas · placas · banners · cartoes · camisetas · adesivos · rolos · litros · kg
- `{fim}` (8):  · para amanha · para essa semana · com entrega · para retirar · para o dia 20 · para segunda · para o evento

**`o-qtd`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{qtd}` (10): 2 · 5 · 10 · 15 · 20 · 30 · 40 · 50 · 100 · 250
- `{item}` (17): caixas · pecas · unidades · metros · kits · pacotes · sacos · pares · licencas · placas · banners · cartoes · camisetas · adesivos · rolos · litros · kg
- `{fim}` (11):  · de · do mesmo modelo · iguais · para entrega · para sexta · pra hoje · azul · brancas · tamanho m · tamanho g

**`o-orc-de`**
- `{saud}` (12):  · oi · ola · bom dia · boa tarde · boa noite · opa · oi tudo bem · e ai · ola tudo bem · fala · oie
- `{orc}` (4): orcamento · cotacao · preco · valor
- `{de}` (3): de · para · pra
- `{coisa}` (12): 20 caixas · 10 metros · uma instalacao · 3 unidades · 100 pecas · uma obra · 2 placas · um banner · 50 kits · um evento · meio milheiro · 5 mudas

### Exemplos reais do corpus

- 👤 cliente: boa tarde! quanto custa do produto ✅
- 👤 cliente: hey, bom dia quanto vou pagar isso
- 👤 cliente: salve boa noite quanto e do pacote
- 👤 cliente: oie queria saber o valor total tudo bem
- 👤 cliente: FALA, OLA QUERIA SABER O VALOR DE IMPLANTACAO...
- 👤 cliente: fala, e ai consegue me passar uma proposta 😅
- 👤 cliente: ola tudo bem, vc pode me montar o catalogo com precos
- 👤 cliente: salveee, boa tarde voce pode me passar uma cotacao
- 👤 cliente: boa noite, e ai queremos uma orcamento detalhado 😉
- 👤 cliente: Hey, solicito cotacao obg
- 👤 cliente: Fala, boa tarde encaminhe o orcamento por favor valeu
- 👤 cliente: ola! e ai passe uma orcamento no whatsapp obrigado
- 🧑‍💼 vendedor: Oie, segue a proposta tudo bem
- 🧑‍💼 vendedor: bom dia! segue a proposta comercial completa 🤝
- 🧑‍💼 vendedor: EI, SEGUE A SIMULACAO NO SEU EMAIL 😊
- 🧑‍💼 vendedor: o investimento e R$ 1500 por ano rs
- 🧑‍💼 vendedor: OPA, O PLANO E R$ 2.750 MENSAIS TUDO BEM
- 👤 cliente: bom dia! e ai queria 50 kits 😅
- 👤 cliente: oi gente, quero uma duzia de placas pra amanha valeu
- 👤 cliente: boa tarde, boa tarde queremos quatro rolos para essa semana obg
- 👤 cliente: oie, e ai 40 camisetas de valeu
- 👤 cliente: OII 30 CARTOES PRA HOJE 😅
- 👤 cliente: boa tarde valor para 2 placas rs
- 👤 cliente: ola tudo bem, boa tarde cotacao de 3 unidades valeu

## Bloco 3 — Repescagem

O cliente sumiu ou adiou depois do orçamento: 'vou ver e te falo', 'depois eu volto', ou o vendedor volta a chamar ('ainda tem interesse?'). Fica na Repescagem até responder.

- **O que acontece:** a conversa leva o lead para **Repescagem** (só avança, nunca volta).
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

- 👤 cliente: opaaa, vou pensar com calma e te falo obrigado
- 👤 cliente: fala, boa tarde vou ver com o contador
- 👤 cliente: salve, e ai vou pensar e te aviso 😊
- 👤 cliente: oi! vamos ver com o financeiro ok?
- 👤 cliente: boa tarde, bom dia na semana q vem a gente conversa ok? tmj
- 👤 cliente: oie, oi tudo bem mes que vem te chamo ok? blz
- 👤 cliente: oi! ola tudo bem amanha te retorno combinado? kkk
- 👤 cliente: OI TUDO BEM? OLA PFV ME CONTATA MES Q VEM PFV
- 👤 cliente: opa podem me liga em breve desde ja agradeco
- 👤 cliente: opa, fala me chama em uns 15 dias obg
- 👤 cliente: salve por favor me retorna daqui a 3 dias
- 👤 cliente: opa, boa noite agora estou sem tempo pfv
- 👤 cliente: ei, e ai por enquanto estou viajando
- 👤 cliente: bom dia, oi neste momento nao e o momento 👍
- 👤 cliente: OLA, BOA TARDE VOU FALAR COM MINHA MARIDO TUDO BEM
- 👤 cliente: Boa tarde! e ai vamos falar com o financeiro 😅
- 👤 cliente: hey ola tudo bem vou falar com a contador 🤝
- 👤 cliente: OI GENTE, DEIXA EU FALAR COM MINHA CONTADOR 🤝
- 👤 cliente: Oi! me da duas semanas valeu
- 👤 cliente: Bom dia! oi tudo bem me da uns dias ok?
- 👤 cliente: boa tarde! oie me da uns dias kkk
- 🧑‍💼 vendedor: FALA, OI TUDO BEM? RETOMANDO NOSSA CONVERSA DESDE JA AGRADECO
- 🧑‍💼 vendedor: ola, bom dia ficou alguma duvida? 🙌
- 🧑‍💼 vendedor: salve, oi como esta a analise da proposta?

## Bloco 4 — Ganho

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

- 👤 cliente: fala, paguei 😅
- 👤 cliente: boa noite ola ja ta pago obrigado kkk
- 👤 cliente: fala, boa tarde fiz o pix agora agora obrigado
- 👤 cliente: boa tarde, e ai transferi agora confere ai 🤝
- 👤 cliente: ola segue comprovante 🙏
- 👤 cliente: OI GENTE, OLA OLHA O COMPROVANTE DA TRANSFERENCIA 🙏
- 👤 cliente: oi gente, ola tudo bem vai o comprovante de pagamento blz
- 👤 cliente: segueee o comprovante de pagamento 👍
- 🧑‍💼 vendedor: Fala, recebi o pagamento!
- 🧑‍💼 vendedor: bom dia, identifiquei o valor ja liberamos tudo bem
- 🧑‍💼 vendedor: ei, identifiquei a transferencia obrigado desde ja agradeco
- 🧑‍💼 vendedor: OIE, IDENTIFIQUEI O DEPOSITO VAMOS COMECAR...
- 🧑‍💼 vendedor: fala, pagamento confirmado 😅
- 🧑‍💼 vendedor: boa noite deposito aprovado bem vindo kkk
- 🧑‍💼 vendedor: bom dia! valor liquidado bem vindo valeu
- 🧑‍💼 vendedor: FALA, DEPOSITO ENTROU JA LIBERAMOS O ACESSO TMJ
- 🧑‍💼 vendedor: seja bem vindo a familia ✅
- 🧑‍💼 vendedor: oiii, seja bem vindo a nossa familia desde ja agradeco
- 🧑‍💼 vendedor: bom dia! bem vindo aos nossos clientes rs
- 🧑‍💼 vendedor: opa sejam bem vindos a nossa familia 😅
- 🧑‍💼 vendedor: obg pela compra ✅
- 🧑‍💼 vendedor: E ai, agradecemos pela preferencia 🤝
- 🧑‍💼 vendedor: oi gente obrigado pela confianca blz
- 🧑‍💼 vendedor: Obrigado pela compra por favor

## Bloco 5 — Perdido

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

- 👤 cliente: hey, n tenho interesse
- 👤 cliente: oi! boa tarde nao quero obrigado 👍
- 👤 cliente: E AI, OI TUDO BEM NAO VOU QUERER MAIS BLZ
- 👤 cliente: OLA TUDO BEM, OLA TUDO BEM NAO PRECISO VALEU 😉
- 👤 cliente: nao vou contratar obrigado
- 👤 cliente: fala boa tarde nao pretendo fechar obrigado
- 👤 cliente: oiii, e ai nao vamos avancar desde ja agradeco
- 👤 cliente: Hey, oie nao pretendemos assinar esse plano obg
- 👤 cliente: boa tarde! ja fechei com outra empresa ✅
- 👤 cliente: boa tarde acabei de pegamos com outra loja obg
- 👤 cliente: bom dia! oi tudo bem ja comprei com um concorrente 🙏
- 👤 cliente: BOM DIA, OIE ACABEI DE CONTRATAMOS COM OUTRA LOJA OBG
- 👤 cliente: boa tarde! ja tenho fornecedor ✅
- 👤 cliente: OLA, OLA TUDO BEM NO MOMENTO TEMOS PLANO DESDE JA AGRADECO
- 👤 cliente: fala, fala no momento possuimos servico!
- 👤 cliente: boaaa noite, ola tudo bem no momento temos um contador 👍
- 👤 cliente: desisti obrigado
- 👤 cliente: oii oi cancelamos por favor
- 👤 cliente: HEY, OIE VOU DESISTIR 😅
- 👤 cliente: oi gente, fala quero cancelar kkk
- 👤 cliente: opa, ficou muito caro entao n vou seguir rs
- 👤 cliente: boaaa tarde nao cabe no nosso orcamento ai nao vou seguir 🙏
- 👤 cliente: Ei, boa noite ficou muito caro portanto deixa pra la 🙏
- 👤 cliente: oi tudo bem? ola tudo bem n cabe no nosso orc dai deixa pra la 🙌

## Bloco 6 — Desqualificado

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

- 👤 cliente: numero errado
- 👤 cliente: oi! boa tarde voce errou de numero ✅
- 👤 cliente: boa tarde quero sair da lista agora
- 👤 cliente: bom dia, boa tarde estou buscando uma oportunidade de trabalho para voces
- 👤 cliente: Oi gente, boa tarde sou representante queria falar com o comprador 🙌
- 👤 cliente: BOA TARDE QUERO APRESENTAR MEU PRODUTO ✅
- 👤 cliente: boa tarde, boa tarde preciso para um tcc e queria uma entrevista kkk
- 👤 cliente: Ei, boa noite meu amor dormiu bem? 😊
- 👤 cliente: opa benzinho cm foi o dia? pfv
- 👤 cliente: campeonatooo esta emocionante haha 🙏
- 👤 cliente: oi! minha irma vai fazer aniversario nossa valeu
- 👤 cliente: OPA, E AI ESTOU DE REPOUSO...
- 👤 cliente: oiii, paz do senhor estou orando por voce valeu
- 👤 cliente: oii opa viu a fofoca ok
- 👤 cliente: bom dia! opa te devo um favor 😊
- 👤 cliente: OIE, OPA ESCALA DE DOMINGO TA FECHADA ✅
- 👤 cliente: OI TUDO BEM? BOM DIA QUEM ABRE O CAIXA AMANHA OBG
- 👤 cliente: salve, galera preciso justificar a falta obg
- 👤 cliente: OI TUDO BEM? O CHEFE LIBEROU A FOLGA PFV
- 👤 cliente: OI TUDO BEM? OI REUNIAO DA EQUIPE AS 14H OK?
- 👤 cliente: ei galera comissao do mes caiu pfv
- 👤 cliente: pessoal pessoal do financeiro esta de folga pfv
- 👤 cliente: salve, faltou luz aqui
- 👤 cliente: ola! foi so curiosidade tudo bem

## Bloco 7 — Atividade — Ligação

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

- 👤 cliente: boa tarde, me liga hoje pfv
- 👤 cliente: fala, boa tarde prefiro ligacao amanha a tarde 🙌
- 👤 cliente: OI TUDO BEM? OIE ME LIGUEM NA PROXIMA SEMANA
- 👤 cliente: bom dia, ola me da uma ligada em 20 dias desde ja agradeco
- 👤 cliente: bom dia opa me telefona 👍
- 👤 cliente: opa, liga para mim hoje as 10h30...
- 👤 cliente: oi, boa tarde pode me ligar amanha as 8h valeu
- 👤 cliente: Oii opa prefiro ligacao amanha as 14h valeu
- 👤 cliente: bom dia! me retorna por telefone na sexta as 10h30 desde ja agradeco
- 👤 cliente: boa tarde me da uma ligada na terca as 8h desde ja agradeco
- 👤 cliente: fala, oie me telefona na terca as 11h
- 👤 cliente: Ola tudo bem, ola liga para mim dia 15 as 9h kkk
- 👤 cliente: Opa, opa pode me ligar dia 15 as 14h kkk
- 🧑‍💼 vendedor: fala, oie vou ligar amanha no fim do dia 😅
- 🧑‍💼 vendedor: oie, ola te dou uma ligada na proxima semana 😉
- 🧑‍💼 vendedor: ola tudo bem, opa te telefono em 20 dias...
- 🧑‍💼 vendedor: ei, ligo para voce 🤝
- 🧑‍💼 vendedor: bom dia retorno a ligacao hoje as 10h30 😅
- 🧑‍💼 vendedor: olaaa! oie estarei ligando amanha as 8h
- 🧑‍💼 vendedor: salve te dou um toque amanha as 14h tmj
- 🧑‍💼 vendedor: boa tarde te dou uma ligada na sexta as 10h30 ok?
- 🧑‍💼 vendedor: e ai te telefono na terca as 8h 👍
- 🧑‍💼 vendedor: Ei, ola ligo para voce na terca as 11h 😊
- 🧑‍💼 vendedor: E AI, OPA RETORNO A LIGACAO DIA 15 AS 9H

## Bloco 8 — Atividade — E-mail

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

- 👤 cliente: boa tarde, manda a proposta por email hoje pfv
- 👤 cliente: fala, boa tarde me envie a proposta por e-mail amanha a tarde 🙌
- 👤 cliente: OI TUDO BEM? OIE PODE MANDAR O ORCAMENTO NO MEU EMAIL SEMANA QUE VEM DE MANHA
- 👤 cliente: bom dia, ola manda as informacoes via email em 10 dias desde ja agradeco
- 👤 cliente: bom dia opa me envie as informacoes no email 👍
- 👤 cliente: opa, pode enviar o contrato por email hoje as 10h30...
- 👤 cliente: oi, boa tarde manda o material por e-mail amanha as 8h valeu
- 👤 cliente: Oii opa podem enviar o catalogo por email amanha as 14h valeu
- 👤 cliente: bom dia! envie a cotacao por e-mail na sexta as 10h30 desde ja agradeco
- 👤 cliente: boa tarde encaminha a cotacao no meu email na terca as 8h desde ja agradeco
- 👤 cliente: fala, oie podem enviar a apresentacao via email na terca as 11h
- 👤 cliente: Ola tudo bem, ola envie os valores no email dia 15 as 9h kkk
- 👤 cliente: Opa, opa encaminha os valores por email dia 15 as 14h kkk
- 🧑‍💼 vendedor: fala, oie te encaminho o resumo no meu email amanha a tarde 😅
- 🧑‍💼 vendedor: oie, ola te mando as informacoes por e mail na semana que vem 😉
- 🧑‍💼 vendedor: ola tudo bem, opa vou te enviar a cotacao por gmail em dois dias...
- 🧑‍💼 vendedor: ei, irei enviar a nota fiscal no e-mail 🤝
- 🧑‍💼 vendedor: oii boa tarde estou enviando o material via email hoje as 10h30 😉
- 🧑‍💼 vendedor: olaaa! oie vou encaminhar os valores por e-mail amanha as 8h
- 🧑‍💼 vendedor: salve estarei enviando a nota fiscal no seu email amanha as 14h tmj
- 🧑‍💼 vendedor: boa tarde te mando os detalhes no email na sexta as 10h30 ok?
- 🧑‍💼 vendedor: Boa tarde! oie vou te enviar o resumo no meu email na terca as 8h ✅
- 🧑‍💼 vendedor: Ei, ola irei enviar as informacoes por e mail na terca as 11h 😊
- 🧑‍💼 vendedor: E AI, OPA ESTOU ENVIANDO O CATALOGO POR GMAIL DIA 15 AS 9H

## Bloco 9 — Atividade — Reunião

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

- 👤 cliente: boa tarde, quero marcar uma reuniao hoje pfv
- 👤 cliente: BOM DIA! OIE PRECISAMOS DEFINIR UMA CONVERSA NA PROXIMA SEMANA VALEU
- 👤 cliente: OPA PRECISAMOS TER UMA VIDEOCHAMADA 🤝
- 👤 cliente: fala boa tarde precisamos fazer uma reuniao amanha as 8h pfv
- 👤 cliente: boaaa noite, ola precisamos combinar uma apresentacao na sexta as 9h ✅
- 👤 cliente: hey, precisamos agendar um bate papo na terca as 10h30
- 👤 cliente: opa, oie gostariamos de marcar uma call dia 15 as 11h 😊
- 👤 cliente: opa, opa poderia aparecer aqui na nossa unidade depois de amanha a tarde tudo bem
- 👤 cliente: boa tarde poderia aparecer aqui na nossa unidade em 3 semanas por favor
- 👤 cliente: oi tudo bem ola poderia aparecer aqui na nossa unidade hoje as 11h 🙏
- 👤 cliente: BOA NOITE, PODERIA APARECER AQUI NA NOSSA UNIDADE AMANHA AS 14H DESDE JA AGRADECO
- 👤 cliente: OI GENTE, OIE PODEM APARECER AQUI NA NOSSA UNIDADE NA TERCA AS 8H
- 👤 cliente: oiii tudo bem? opa podem aparecer aqui na nossa unidade dia 15 as 9h pfv
- 🧑‍💼 vendedor: fala, ok call marcada para depois de amanha a tarde 😉
- 🧑‍💼 vendedor: FALA, CONFIRMADO CALL MARCADA PRA HOJE AS 10H30 OBG
- 🧑‍💼 vendedor: fala, otimo call marcada para amanha as 11h valeu
- 🧑‍💼 vendedor: fala, perfeito call marcada pra na sexta as 14h ok?
- 🧑‍💼 vendedor: oi tudo bem ok visita agendada para dia 15 as 8h 🙏
- 🧑‍💼 vendedor: Oii boa tarde faco uma visita agora
- 🧑‍💼 vendedor: oi gente, ola vou ate ai no mes que vem 🙏
- 🧑‍💼 vendedor: SALVE, ESTAREI AI HOJE AS 8H 👍
- 🧑‍💼 vendedor: oi gente oie fazemos uma visita amanha as 9h 🙌
- 🧑‍💼 vendedor: ola, opa vou visitar vcs na sexta as 10h30 obg
- 🧑‍💼 vendedor: OI, BOA TARDE CHEGO AI NA TERCA AS 11H VALEU

## Bloco 10 — Atividade — Outro (proposta/orçamento)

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

- 👤 cliente: boa tarde, me manda um orcamento hoje pfv
- 👤 cliente: fala, boa tarde quero uma cotacao amanha a tarde 🙌
- 👤 cliente: OI TUDO BEM? OIE PODE ME ENVIAR A LISTA DE PRECOS SEMANA QUE VEM DE MANHA
- 👤 cliente: bom dia, ola me envie uma proposta daqui a dois dias desde ja agradeco
- 👤 cliente: bom dia opa me manda a tabela de precos 👍
- 👤 cliente: opa, queria os valores hoje as 10h30...
- 👤 cliente: oi, boa tarde podem me enviar uma cotacao amanha as 8h valeu
- 👤 cliente: Oii opa quero a lista de precos amanha as 14h valeu
- 👤 cliente: bom dia! podem me enviar uma proposta na sexta as 10h30 desde ja agradeco
- 👤 cliente: boa tarde me envie a tabela de precos na terca as 8h desde ja agradeco
- 👤 cliente: fala, oie me manda um orcamento na terca as 11h
- 👤 cliente: Ola tudo bem, ola queria uma cotacao dia 15 as 9h kkk
- 👤 cliente: Opa, opa podem me enviar a lista de precos dia 15 as 14h kkk
- 🧑‍💼 vendedor: fala, oie vou te mandar a tabela amanha no fim do dia 😅
- 🧑‍💼 vendedor: oie, ola ja vou te enviar a simulacao semana que vem 😉
- 🧑‍💼 vendedor: ola tudo bem, opa te passo a simulacao em 20 dias...
- 🧑‍💼 vendedor: ei, te envio a simulacao 🤝
- 🧑‍💼 vendedor: oii boa tarde vou preparar a simulacao hoje as 10h30 😉
- 🧑‍💼 vendedor: olaaa! oie vou te mandar a simulacao amanha as 8h
- 🧑‍💼 vendedor: salve vou preparar a cotacao amanha as 14h tmj
- 🧑‍💼 vendedor: boa tarde vou te mandar a cotacao na sexta as 10h30 ok?
- 🧑‍💼 vendedor: Boa tarde! oie irei enviar o orcamento na terca as 8h ✅
- 🧑‍💼 vendedor: Ei, ola te passo o orcamento na terca as 11h 😊
- 🧑‍💼 vendedor: E AI, OPA VOU FAZER O ORCAMENTO DIA 15 AS 9H

## Bloco 11 — Atividade — Outro (contrato/pagamento)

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

- 👤 cliente: boa tarde, pode gerar o contrato hoje pfv
- 👤 cliente: Oii boa tarde mande os dados para pagamento depois de amanha valeu
- 👤 cliente: E AI, OI TUDO BEM PODE EMITIR OS DADOS PARA PAGAMENTO DAQUI A 15 DIAS KKK
- 👤 cliente: hey, bom dia mande os dados para pagamento hoje as 8h desde ja agradeco
- 👤 cliente: BOM DIA! OIE PODE EMITIR OS DADOS PARA PAGAMENTO AMANHA AS 8H VALEU
- 👤 cliente: ola ola mande os dados para pagamento amanha as 14h 🙏
- 👤 cliente: bom dia! e ai pode emitir os dados pra pagamento na sexta as 14h pfv
- 👤 cliente: opa, oi mande os dados para pagamento na terca as 11h blz
- 👤 cliente: oi, opa pode emitir os dados para pagamento dia 15 as 11h kkk
- 👤 cliente: boa tarde acerto depois de amanha obrigado
- 👤 cliente: ei, boa noite quitamos em 15 dias 🤝
- 👤 cliente: oie, oi tudo bem fazemos o pix hoje as 11h 🙏
- 👤 cliente: ola! boa tarde fazemos o pix amanha as 11h desde ja agradeco
- 👤 cliente: bom dia! oie acertamos na sexta as 10h30 😉
- 👤 cliente: ola! bom dia acertamos na terca as 10h30 ✅
- 👤 cliente: hey, e ai depositamos dia 15 as 9h!
- 🧑‍💼 vendedor: BOA TARDE! OLA TE ENVIO O BOLETO AGORA MESMO
- 🧑‍💼 vendedor: oi! opa vou te mandar os dados para pagamento na quinta tudo bem
- 🧑‍💼 vendedor: OI! OI TE PASSO O CONTRATO EM UMA SEMANA VALEU
- 🧑‍💼 vendedor: ei, boa noite vou mandar a chave pix hoje as 9h
- 🧑‍💼 vendedor: OIE, JA VOU TE ENVIAR A FATURA AMANHA AS 9H KKK
- 🧑‍💼 vendedor: hey boa tarde te envio o link de pagamento na sexta as 8h 🤝
- 🧑‍💼 vendedor: OI TUDO BEM VOU TE ENVIAR A FATURA NA TERCA AS 8H POR FAVOR
- 🧑‍💼 vendedor: oie, bom dia te passo o boleto na terca as 14h...

## Bloco 12 — Atividade — Outro (retorno/follow-up)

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

- 👤 cliente: me chama mais tarde ok
- 👤 cliente: Ei, boa tarde me procure proximo mes!
- 👤 cliente: bom dia oi tudo bem entra em contato comigo hoje as 9h
- 👤 cliente: oi, bom dia me procure amanha as 8h 👍
- 👤 cliente: Oie, oie entra em contato comigo na sexta as 8h por favor
- 👤 cliente: fala, ola me procure na sexta as 14h valeu
- 👤 cliente: e ai entra em contato comigo na terca as 14h ok?
- 👤 cliente: oi me procure dia 15 as 11h 🤝
- 🧑‍💼 vendedor: oii opa te passo um posicionamento amanha no fim do dia 😅
- 🧑‍💼 vendedor: boa tarde entro em contato proximo mes obrigado
- 🧑‍💼 vendedor: BOA NOITE TE PASSO UM POSICIONAMENTO 😊
- 🧑‍💼 vendedor: oi tudo bem te aviso hoje as 11h blz
- 🧑‍💼 vendedor: fala, boa tarde te passo um posicionamento amanha as 11h ok?
- 🧑‍💼 vendedor: E AI TE AVISO NA SEXTA AS 10H30 🙏
- 🧑‍💼 vendedor: bom diaaa, bom dia te passo um posicionamento na terca as 10h30 🤝
- 🧑‍💼 vendedor: e ai te aviso dia 15 as 9h obrigado
- 🧑‍💼 vendedor: Oi gente, ola vou verificar com a logistica e te retorno agora 😅
- 🧑‍💼 vendedor: salve, opa vou conferir com o estoque e te retorno na sexta obrigado
- 🧑‍💼 vendedor: boa noite, oi vou conferir com o time e te retorno em duas semanas obrigado
- 🧑‍💼 vendedor: fala, boa noite vou checar com o gerente e te retorno hoje as 9h kkk
- 🧑‍💼 vendedor: oiii, vou checar com o financeiro e te retorno amanha as 9h 😉
- 🧑‍💼 vendedor: ei, boa tarde vou consultar com o juridico e te retorno na sexta as 8h por favor
- 🧑‍💼 vendedor: oi tudo bem vou checar com a producao e te retorno na terca as 8h 😊
- 🧑‍💼 vendedor: oie, bom dia vou confirmar com o setor responsavel e te retorno na terca as 14h...

## Bloco 13 — Atividade — Outro (cliente vai retornar)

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

- 👤 cliente: bom dia! eu te retorno hoje por favor
- 👤 cliente: opa, bom dia entro em contato logo mais
- 👤 cliente: oi, opa volto a falar amanha a tarde 🙌
- 👤 cliente: OLA TUDO BEM, OLA EU TE PROCURO NA PROXIMA SEMANA VALEU
- 👤 cliente: OLA TUDO BEM, BOA NOITE TE PROCURO MES QUE VEM 🙏
- 👤 cliente: bom diaaa! oi eu te aviso em dois dias 🙌
- 👤 cliente: e ai, boa tarde te aviso daqui a 2 semanas ok?
- 👤 cliente: hey, oi eu te procuro hoje as 8h obg
- 👤 cliente: oi tudo bem? ola te procuro hoje as 10h30 blz
- 👤 cliente: hey, boa tarde te retorno hoje as 11h desde ja agradeco
- 👤 cliente: Oie, ola dou retorno amanha as 8h 😊
- 👤 cliente: Boa tarde! oi entro em contato amanha as 9h obrigado
- 👤 cliente: ola! oie eu te falo amanha as 10h30 👍
- 👤 cliente: oi! bom dia entro em contato amanha as 14h
- 👤 cliente: oie, bom dia te procuro na sexta as 8h 🙌
- 👤 cliente: OI TUDO BEM? BOM DIA TE RETORNO NA SEXTA AS 10H30 😅
- 👤 cliente: olaaa! boa tarde te falo na sexta as 11h valeu
- 👤 cliente: oi tudo bem? ola eu volto na terca as 8h 😉
- 👤 cliente: bom dia! bom dia volto a falar na terca as 9h 🙌
- 👤 cliente: OI TUDO BEM? BOA TARDE ENTRO EM CONTATO NA TERCA AS 10H30 OBG
- 👤 cliente: HEY, BOA TARDE TE CHAMO NA TERCA AS 14H...
- 👤 cliente: Oi! boa noite eu te chamo dia 15 as 8h 🙏
- 👤 cliente: ola bom dia te falo dia 15 as 10h30 desde ja agradeco
- 👤 cliente: e ai, boa noite eu te procuro dia 15 as 11h!

## Papo neutro (não pode mexer no lead)

Cenários: 12.000, acertos: 12.000. Inclui cumprimentos, agradecimentos, perguntas de endereço e horário, suporte, frases negadas (“ainda não paguei”, “não preciso parcelar”) e falas neutras do vendedor.
