# Classificação de etapa — Vendas Rápidas

> Documento gerado por `scripts/gerarDocsClassificacao.ts`. Não editar à mão: mude as gramáticas em `tests/servidor/gramaticasEtapa.ts` e gere de novo.

## Como ler

Este funil tem as etapas, nesta ordem: **Novo Lead** → **Orçamento** → **Repescagem** → **Ganho** → **Perdido** → **Desqualificado**.

Cada etapa tem um **bloco** abaixo. O bloco lista os **modelos de frase** (como um cliente ou vendedor costuma escrever quando a conversa deve cair naquela etapa). Cada modelo tem “espaços” com várias opções e o gerador cruza todas — por isso um modelo vira milhares de frases. Em cima disso entram saudações, despedidas, abreviações (vc, pfv, orc), caixa alta, acento faltando e letra repetida.

Regras que valem para todos os blocos:

- A regra **só avança** etapa; nunca volta.
- **Ganho, Perdido e Desqualificado nunca são automáticos**: o classificador só sugere, e uma pessoa confirma.
- Sinais que se contradizem (ex.: “quero fechar” e “vou pensar” na mesma conversa) viram **dúvida**, e quem decide é a IA (revisão depois de gravar).
- Papo neutro (bom dia, obrigado, endereço, suporte) **não mexe** em nada.

## Resumo dos números

| Item | Valor |
|---|---:|
| Cenários gerados e conferidos | 20.763 |
| Acertos | 20.763 (100.00%) |
| Frases-base possíveis (só dos modelos) | 468.008 |
| Cenários por etapa | 3.200 |

**Limite honesto:** essas frases foram escritas por nós a partir dos mesmos modelos que o classificador conhece, então o acerto alto prova que a regra cumpre o desenho, não que acerta em conversas reais. Para medir de verdade, compara-se a decisão da regra com as etapas que o time moveu à mão (só contagens, sem ler texto de cliente). Uma amostra de 70 frases escritas do zero acertou 65 antes dos ajustes (93%).

## Bloco 1 — Novo Lead

Primeiro contato: cumprimentos, 'tem alguém aí?', pedido de ajuda sem dizer o quê. Nada aqui move o lead; ele fica na entrada até aparecer um sinal de venda. No funil rápido, perguntas de interesse ('como funciona', 'vi o anúncio') também deixam o lead aqui, porque não existe etapa de qualificação.

- **O que acontece:** a conversa **não move** o lead (ele fica onde está).
- **Cenários gerados e conferidos:** 3.200 (acertos: 3.200).
- **Frases-base que os modelos conseguem formar:** 67.764 (antes de saudação, despedida, abreviação, caixa alta e acento).

### Modelos de frase deste bloco

| Modelo | Quem fala | Molde | Combinações |
|---|---|---|---:|
| `nl-saudacao` | cliente | `{saud} {compl} {fim}` | 6.000 |
| `nl-chegou` | cliente | `{abre} {nome} {fecha}` | 3.300 |
| `nl-ajuda` | cliente | `{saud} {frase}` | 216 |
| `q-saber` | cliente | `{saud} {quero} saber {mais} {obj}` | 14.040 |
| `q-origem` | cliente | `{saud} {vi} {onde}` | 1.728 |
| `q-funciona` | cliente | `{saud} {perg} {obj} {fim}` | 9.000 |
| `q-oferta` | cliente | `{saud} {voces} {verbo} {coisa}` | 4.560 |
| `q-interesse` | cliente | `{saud} {tenho} {em} {obj}` | 8.100 |
| `q-quais` | cliente | `{saud} {quais} {tipo} {voces} {tem}` | 18.480 |
| `q-conhecer` | cliente | `{saud} {quero} conhecer {obj}` | 2.340 |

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

- 👤 cliente: oi
- 👤 cliente: oie pode me atender 😊
- 👤 cliente: bom diaaa queria falar com voces!
- 👤 cliente: MEU NOME E LUCAS 😊
- 👤 cliente: oi! e o carlos tudo certo?
- 👤 cliente: oie estou procurando uma pessoa obrigado
- 👤 cliente: boa noite vc esta ai
- 👤 cliente: boa tarde posso te fazer uma pergunta pfv
- 👤 cliente: Boa tarde precisava saber detalhes sobre a solucao
- 👤 cliente: bom dia vou querer saber mais sobre o trabalho de voces
- 👤 cliente: fala encontrei voces no google
- 👤 cliente: ola, ola tudo bem descobri uma propaganda de voces
- 👤 cliente: e ai conheci voces no google
- 👤 cliente: BOM DIA COMO VOCES TRABALHAM COM O SISTEMA PFV
- 👤 cliente: ola como seria a solucao pfv
- 👤 cliente: ola tudo bem vcs tem pequenas empresas
- 👤 cliente: e ai voces fazem pequenas empresas
- 👤 cliente: BOM DIA FIQUEI INTERESSADA EM CONHECER O SISTEMA
- 👤 cliente: ola me interessa no a mentoria
- 👤 cliente: Oi tenho interesse em conhecer a mentoria
- 👤 cliente: E ai que pacotes voce fazem
- 👤 cliente: oi tudo bem quais categorias vc fazem
- 👤 cliente: OLA QUERIA CONHECER O TRABALHO DE VCS
- 👤 cliente: oi estou precisando de conhecer o atendimento

## Bloco 2 — Orçamento

O cliente pede preço ou orçamento, ou lista o que quer comprar e quanto ('quero 10 caixas de...'); o vendedor envia o orçamento. É a etapa central do funil rápido.

- **O que acontece:** a conversa leva o lead para **Orçamento** (só avança, nunca volta).
- **Cenários gerados e conferidos:** 3.200 (acertos: 3.200).
- **Frases-base que os modelos conseguem formar:** 349.752 (antes de saudação, despedida, abreviação, caixa alta e acento).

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
| `o-item` | cliente | `{saud} {quero} {qtd} {item} {fim}` | 261.120 |
| `o-qtd` | cliente | `{saud} {qtd} {item} {fim}` | 22.440 |
| `o-orc-de` | cliente | `{saud} {orc} {de} {coisa}` | 1.728 |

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

- 👤 cliente: QUANTO CUSTA DO PRODUTO
- 👤 cliente: oieee quanto vou pagar do curso
- 👤 cliente: FALA QUANTO VOCES COBRAM DO PACOTE
- 👤 cliente: boa noite queria saber o valor!
- 👤 cliente: boa tarde qual o preco
- 👤 cliente: Oie consegue me mandar o catalogo com precos
- 👤 cliente: fala voce pode me mandar o preco
- 👤 cliente: OLA TUDO BEM VCS PODEM ME MANDAR UMA COTACAO
- 👤 cliente: boa tarde precisamos de uma simulacao
- 👤 cliente: Bom dia quero tabela de precos
- 👤 cliente: fala envie a cotacao kkk
- 👤 cliente: olaaa tudo bem passa um proposta
- 👤 cliente: e ai passe uma simulacao pra mim
- 🧑‍💼 vendedor: segue em anexo a orc detalhado no seu email
- 🧑‍💼 vendedor: encaminhei uma orcamento detalhado qualquer duvida me chama
- 🧑‍💼 vendedor: O PRECO FICOU R$ 15.800 NO CARTAO
- 🧑‍💼 vendedor: O SEU TOTAL E R$ 3.200 POR MES
- 👤 cliente: bom dia queremos 200 pecas para o dia 20
- 👤 cliente: ola reserva 5 sacos para o dia 20
- 👤 cliente: boa noite, oi separa uma duzia de banners para o dia 20
- 👤 cliente: e ai 5 metros iguais
- 👤 cliente: OI TUDO BEM 2 LICENCAS DO MESMO MODELO
- 👤 cliente: OLA ORCAMENTO PRA UM EVENTO
- 👤 cliente: boa noite valor de 5 mudas

## Bloco 3 — Repescagem

O cliente sumiu ou adiou depois do orçamento: 'vou ver e te falo', 'depois eu volto', ou o vendedor volta a chamar ('ainda tem interesse?'). Fica na Repescagem até responder.

- **O que acontece:** a conversa leva o lead para **Repescagem** (só avança, nunca volta).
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

## Bloco 4 — Ganho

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

## Bloco 5 — Perdido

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

## Bloco 6 — Desqualificado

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
