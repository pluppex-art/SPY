# Esteira de conteúdo — proposta de processo (para aprovar)

Escrito para o dono do SPY. É uma **proposta**: nenhuma tela ou código foi criado. Estado em 30/12/2026.

## O que já existe hoje
| Etapa | Onde | Situação |
|---|---|---|
| Ideias, planejamento e andamento | SPY › Marketing › Conteúdo (quadro e calendário), tabela `marketing_content` | pronto; colunas configuráveis, campos de canal, formato, data, responsável, cliente |
| Aprovação pelo cliente | link público `/api/public-aprovacao/:token` (60 dias, aprovado ou pedir ajustes, histórico) | pronto, usado nos conteúdos de clientes |
| Roteiro, narração e vídeo | `~/dev/reels` (`roteiro.json`, `narrar.py`, `render.mjs`, modelos visuais) | funciona, mas **fora do SPY**, por linha de comando |
| Publicação | nenhuma automação | feita à mão |
| Medir resultado | nenhum painel de conteúdo | não existe |

## Esteira proposta (uma só, para você e para o SPY)
1. **Ideia** — qualquer tema entra no quadro (SPY, seus perfis, clientes). Campo "para quem": Pluppex pessoal, marca SPY ou cliente.
2. **Roteiro** — texto pronto antes de produzir. Regra fixa: mostra o ganho e como fazer, **sem golpe, alerta ou "não faça isso"**; você lê o texto antes do vídeo.
3. **Produção** — narração e vídeo pelo motor de Reels. Regra: no máximo 2 vídeos seguidos no mesmo modelo visual; vídeo que fala do Claude usa o mascote oficial.
4. **Revisão** — você assiste e responde "aprovado" ou "ajustes". Para conteúdo de cliente, usa-se o link de aprovação que já existe.
5. **Agendado/publicado** — data e canal no calendário; marca-se como publicado com o link do post.
6. **Resultado** — alcance, salvamentos, cliques e leads gerados anotados no cartão (a ligação com leads usa o `utm_campaign`, como nos anúncios).

## Rotina sugerida
- **Semana:** 1 sessão de ideias (30 min), 1 de roteiros (1 h), 1 de produção em lote, 1 de revisão. Publicar no máximo 3 a 5 conteúdos por semana, de modelos visuais diferentes.
- **Mês:** olhar o que deu resultado e repetir a estrutura que funcionou.

## O que seria preciso construir (em ordem, cada passo você aprova)
1. **Campos no cartão do quadro:** "para quem", roteiro, gancho, legenda, link do vídeo, link do post, resultado. Cabem em `extras` da tabela, **sem migração de banco**.
2. **Colunas padrão da esteira** (Ideia, Roteiro, Produção, Revisão, Agendado, Publicado), aplicadas só se a empresa não tiver colunas próprias.
3. **Ponte com o motor de Reels:** um script que lê `roteiro.json` e cria os cartões (hoje manual); o arquivo do vídeo fica no seu computador, o cartão guarda só o caminho ou link.
4. **Painel de resultado** simples (conteúdos publicados no mês, por canal).
5. **Placas de comemoração** (item da sua lista) como tipo de conteúdo com modelo próprio.

## Limites combinados
- IA de geração fica na VPS própria: nenhum passo usa IA paga.
- Nenhuma publicação automática em rede social nem aviso a cliente sem você pedir.
- Sem dados de clientes nos roteiros ou neste documento.

## Decisões que preciso de você
1. As seis etapas acima servem, ou você quer outras?
2. Você publica à mão (recomendado agora) ou quer ligar uma rede social depois?
3. Começo pelo passo 1 (campos no cartão), só na homologação?
