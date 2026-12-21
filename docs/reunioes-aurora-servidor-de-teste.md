# Aurora nas reuniões — servidor de teste do Vexa (Etapa 0)

Complementa `docs/reunioes-aurora-fase1.md`. Nada aqui foi instalado nem comprado.

## Objetivo do teste
Provar, com UMA reunião real do Google Meet (da própria Pluppex), que o Vexa entra, transcreve com nome de quem fala e entrega o texto. Nenhum código do SPY muda nesta etapa.

## Servidor mínimo sugerido (para o teste)
| Item | Mínimo | Observação |
|---|---|---|
| Sistema | Ubuntu 24.04 | exigido pela documentação do Vexa |
| Docker | 26 ou mais novo, com Docker Compose | exigido pela documentação |
| Processador | 4 vCPU | cada reunião abre um navegador dentro de um contêiner; a transcrição no processador (sem placa de vídeo) pesa |
| Memória | 8 GB | |
| Disco | 50 GB | imagens do Docker + modelo de voz |
| Rede | IP próprio, saída para a internet | o robô entra no Meet pela internet |
| Reuniões ao mesmo tempo no teste | 1 | |

**Não é medida oficial.** A documentação do Vexa não informa quanto cada reunião consome. Estes números são um ponto de partida prudente; a medição real é o resultado do teste (uso de processador e memória durante a reunião).

## Por que não usar a VPS atual
Ela tem 2 vCPU e 7,9 GB de memória, já com 53% da memória em uso por n8n, WhatsApp (WAHA), Documenso, Aurora e outros. Uma reunião com transcrição poderia deixar esses serviços lentos. O teste deve rodar em máquina separada.

## Transcrição
- Usar o reconhecimento de voz (faster-whisper) **no próprio servidor de teste**, modelo pequeno no processador.
- **Não** ligar o serviço de transcrição hospedado do Vexa: ele envia o áudio para fora, contra a regra de a IA ficar na sua infraestrutura.
- Qualidade em português com modelo pequeno é uma das coisas a avaliar no teste.

## Roteiro do teste
1. Subir o Vexa com Docker Compose no servidor de teste.
2. Criar uma reunião de teste no Google Meet com 2 pessoas da equipe, **avisando que haverá transcrição**.
3. Mandar o robô entrar pelo link.
4. Conversar uns 10 minutos, com nomes e números falados.
5. Ler o texto devolvido pela API.
6. Anotar: o robô entrou sem problema? O nome de quem fala veio certo? Quantos % do texto está errado em português? Atraso? Uso de processador/memória no pico?
7. Encerrar a reunião e conferir se o contêiner do robô foi desligado e a memória liberada.

## Critério para seguir para a Etapa 1
- Entrou e saiu sozinho; texto utilizável em português; nomes de falantes corretos na maior parte; servidor aguentou sem travar.
- Se falhar, o custo é só o servidor de teste, que se desliga.

## Fora do teste
Telefonia (SIP), Aurora falando, voz em tempo real: não entram.

## Custo
Um servidor com essa capacidade em provedor comum, cobrado por hora/mês; desligar ao fim do teste. Valor exato não consultado; depende do provedor escolhido.

## Decisões que dependem de você
1. Em qual provedor criar o servidor de teste.
2. Quem participa da reunião de teste e a data.
3. Autorizar a criação do servidor (eu não crio nem contrato nada sem seu pedido).
