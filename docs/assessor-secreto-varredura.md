# Assessor Secreto e Aurora: varredura de 22/12/2026

Levantamento só de leitura (código do SPY, fluxos do n8n e números agregados do banco; nenhuma conversa de cliente foi lida ou guardada). Serve de mapa para as automações. Nada daqui foi para a `main`.

## 1. Como o Assessor Secreto trabalha

1. O WAHA manda cada mensagem ao fluxo do n8n da empresa (uma cópia por empresa, 152 passos, a partir do modelo `[PLUPPEX AI OS] Agente Secreto`).
2. O fluxo descarta: grupo, status, notificação automática (banco, código de verificação, cobrança), figurinha e lote só de cortesia ("oi", "ok", "valeu", "kk").
3. Junta as mensagens da mesma pessoa com uma espera inteligente (45 a 180 s, mais longa quando o movimento sobe).
4. Chama a IA, toda na VPS própria: Ollama (`gemma4:e4b`) para extrair os dados do lead e classificar a etapa, e Whisper para áudio.
5. Grava lead, reunião, tarefa, nota, comprovante, motivo de perda, uso de tokens.

## 2. O que já é automação (sem IA)

Filtro de figurinha, grupo, status e notificação automática; filtro de cortesia; trava para não processar o mesmo lead em duas execuções; detecção de equipe, de contato pessoal e de comprovante; SLA de resposta e repescagem da Aurora (código puro).

## 3. O que só a IA faz

Extrair os dados do lead da conversa, decidir a etapa do funil, transcrever áudio e ler imagem.

## 4. Números (últimos 7 dias, Assessor Secreto)

- 3.325 execuções que chegaram à IA, de 9 empresas.
- Cerca de 4.800 lotes de mensagens no total: as regras que já existem barram uns 31%.
- Do que sobra, pouco dá para cortar por regra: lote só de áudio/imagem/documento (27%) tem conteúdo; lote só do vendedor (31%) alimenta nota e tarefa; texto curto ("quanto custa?") é importante.
- Uma empresa concentra 31% das chamadas.
- O consumo mostrado no painel é uma estimativa do prompt grande (histórico completo, catálogo e prompt da empresa). O que o Ollama recebe é a versão enxuta (últimas 3.000 letras, até 6 produtos, contexto de 4.096 tokens). Por isso os números do painel parecem muito maiores que a carga real.
- A segunda chamada (classificação de etapa) não entra nesse log.

## 5. Medição de tempo (3 execuções reais, 22/12, horário de pico)

- Fila: cerca de 39 minutos esperando o Ollama em cada uma.
- Trabalho real do Ollama: 44 s, 95 s e 78 s por extração (2,6 a 3,2 tokens por segundo; gerar a resposta é cerca de 90% do tempo).
- O cache do prompt funciona (cerca de 1.520 tokens de entrada já prontos).
- A classificação de etapa estourou os 20 minutos de limite nas três (usa a regra reserva pela extração, mas segura a execução por 20 min).
- Capacidade: uns 50 análises por hora; o pico tem 200 a 280 por hora.
- Na Secure-Sell, 35 execuções com erro desde 21/12, todas por timeout de 25 min na transcrição de áudio (Whisper), e o erro derrubava a execução inteira.

## 6. Mudanças preparadas (rascunho no fluxo modelo da Pluppex, não publicadas)

Fluxo `fAI9d1fmHdgogSTE`:

| Nó | Antes | Depois | Por quê |
| --- | --- | --- | --- |
| Transcrever Audio (Whisper) | erro derruba a execução, prazo 25 min | erro vira "transcrição indisponível" e a execução continua, prazo 10 min | o fluxo já trata esse texto; a mensagem não se perde |
| Ollama - Classificar | prazo 20 min | prazo 3 min | a regra reserva já existe; libera a execução e tira o pedido da fila |
| Calcular Espera | 45 / 90 / 135 / 180 s | 45 / 120 / 210 / 300 s | juntar mais mensagens por análise; simulação: 3 min para 5 min corta cerca de 11% dos lotes |

Para voltar: restaurar a versão anterior pelo histórico do fluxo no n8n.

## 7. Pendências (precisam de decisão)

- Publicar o rascunho acima no modelo e depois repetir nas 13 cópias de clientes (uma de cada vez).
- Lista de "quem está esperando" no banco (substitui a leitura de até 6.000 mensagens por minuto por empresa no SLA); mexe no banco, só com autorização.
- Reduzir o que o Ollama escreve: os campos "observações" e "próximo passo" são usados em nota e memória comercial, então não podem sair; o ganho vem de limitar o tamanho do resumo.
- Testar um modelo menor ou mais rápido na própria VPS e comparar a qualidade.
- Corrigir o log de consumo para registrar o tamanho real das duas chamadas.
- A Aurora não será mexida em provedor de IA (decisão de 22/12).

## 8. Já feito em 22/12 (homologação)

- Contagem regressiva do SLA no cartão, na lista e no topo do lead (`64cee81d`).
- Nome "Assessor Secreto" nas telas e mensagens; sessões novas nascem como `assessor-secreto-*`; o SPY aceita os dois nomes (`f3362571`).
- n8n (no ar): o fluxo de implementação passou a criar a sessão do WAHA como `assessor_secreto-<empresa>`.
