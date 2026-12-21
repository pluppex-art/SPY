# Telefonia (Fase 2) — VoIPBin e a VPS atual

Nada foi instalado, comprado ou alterado. Leitura feita em 21/12/2026.

## O que é o VoIPBin
- Plataforma de telefonia e mensagens para rodar no próprio servidor. Licença MIT (sem restrição de uso comercial ou SaaS na página lida).
- Instala com Docker Compose. Usa Asterisk, Kamailio, RTPEngine, RabbitMQ, MySQL, Redis, PostgreSQL e ClickHouse.
- Projeto pequeno e novo: 22 estrelas, 73 commits, licença de 2024. Data do último commit não confirmada.

## O que ele NÃO resolve sozinho
- Não traz número nem linha: precisa de operadora (SIP Trunk), com custo mensal.
- Transcrição e voz dos exemplos usam serviços pagos (Deepgram, ElevenLabs, Google Cloud/AWS). Única opção local citada: peça opcional de voz para tradução em inglês e espanhol. Contraria a regra de a IA ficar na infraestrutura própria. Não foi encontrado como ligar um modelo local (Ollama).
- Exige IPs públicos separados para o servidor, o Kamailio e o RTPEngine. Uma VM com um IP só atrás de NAT "ainda não é suportada" (README).

## VPS atual (Easypanel) em 21/12/2026
| Item | Valor |
|---|---|
| Processador | 2 vCPU, uso 1,5% |
| Memória | 7,9 GB total, 4,1 GB em uso (52%), 3,8 GB livres |
| Disco | 95,8 GB total, 59,6 GB livres |
| IP público | 1 |
| Serviços | n8n, WhatsApp (WAHA), Documenso, Aurora, bancos, Redis e outros |

## Conclusão
A VPS atual não é adequada para o VoIPBin:
- Só 1 IP público; o VoIPBin pede IPs separados.
- 3,8 GB de memória livre provavelmente não bastam para os oito programas de apoio (estimativa; o README só diz "alguns GB").
- Instalar ali arrisca derrubar n8n e WhatsApp, que atendem clientes.

## Caminho recomendado
1. Fase 1 (reuniões com Vexa) primeiro, em servidor de teste separado (ver `reunioes-aurora-servidor-de-teste.md`).
2. Telefonia só depois, em servidor próprio, com vários IPs públicos, e com operadora contratada.
3. Antes de decidir: confirmar com o provedor se vende IPs adicionais; escolher operadora (SIP Trunk) e conferir custo por minuto; definir como a Aurora local (Ollama) entraria na ligação, pois não está resolvido.
4. Aviso de gravação/transcrição às pessoas na ligação e regras de retenção (LGPD), igual às reuniões.
