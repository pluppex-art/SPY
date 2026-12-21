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

## Código do SPY já pronto na homologação (21/12/2026)
Nada disso liga sozinho: sem servidor VoIPBin conectado, o botão apenas avisa "telefonia não conectada".

- `server/voipbin.ts` — conversa com a API do VoIPBin (contrato lido do OpenAPI público deles).
  - `GET/POST /api/integrations/voipbin/config` (só admin da empresa): endereço do servidor (só https público), chave de acesso (a rota de configuração nunca a devolve; o administrador da empresa a enxerga pelas configurações, como nas outras integrações), número da empresa (+55...) e fluxo.
  - `POST /api/integrations/voipbin/ligar`: liga para o telefone do lead, respeitando quem pode ver cada lead.
  - `POST /api/public/voipbin-webhook/:tenantId/:token`: recebe o fim da chamada e anota "Ligação" no histórico do lead (id fixo, reenvio não duplica; não cria lead novo).
- Botão "Ligação VoIP" do lead: antes só gravava uma ligação falsa no histórico; agora liga de verdade, ou avisa que a telefonia não está conectada.
- Sem mudança de banco: usa `app_settings` (chave `integracoes_voipbin`, só admin lê) e `lead_activities` (tipo "Ligação").
- Pontos da API do VoIPBin que a documentação não confirma e precisam de teste num servidor real: cabeçalho de autenticação (hoje vai `accesskey` na URL, como no exemplo oficial), assinatura do webhook (não há; por isso o token fica na URL), gravação e transcrição das chamadas (não implementadas).
