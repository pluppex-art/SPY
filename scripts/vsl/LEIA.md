# Vídeos de venda (VSL) do SPY

Dois vídeos 1920x1080, animados em código, com narração, trilha própria e legendas.

| Vídeo | Roteiro | Página |
|---|---|---|
| Consultiva | `roteiros/consultiva.js` | `/vendas/video` |
| Varejo | `roteiros/varejo.js` | `/vendas/video-varejo` |

## Gerar

```bash
node scripts/vsl/gerar.mjs varejo
node scripts/vsl/gerar.mjs consultiva
node scripts/vsl/gerar.mjs varejo --quadros 5,20   # só imagens, para conferir
```

O resultado sai em `scripts/vsl/saida/spy-vsl-<nome>.mp4` (a pasta não vai para o git).
Requer macOS (comando `say`), ffmpeg, o Playwright do projeto e internet (fontes do Google).

## Falas novas esperando áudio (02/12/2026)

Os roteiros já trazem o texto novo, mas a voz (Larissa, ElevenLabs) ainda é a antiga. Antes de gerar, grave estes quatro trechos
e salve como `voz/<vídeo>/<cena>-<n>.mp3` (ou .wav):

| Arquivo | Texto |
|---|---|
| `voz/varejo/relatorios-1` | Relatório comercial completo de vendas da equipe: leads, ganhos, conversão e o resultado de cada vendedor. |
| `voz/varejo/final-0` | Você cuida do balcão. O agente secreto de vendas anota, a Aurora avisa. |
| `voz/consultiva/relatorios-1` | Relatório comercial completo de vendas da equipe: oportunidades, ganhos, conversão e o resultado de cada vendedor. |
| `voz/consultiva/final-0` | O agente secreto de vendas anota, a Aurora avisa, e o seu time foca em fechar. |

Sem esses áudios, o vídeo sai com a fala antiga ("espião", "relatório de ruptura") por cima do texto novo. Não gerar antes.

## Trocar a voz

- Um áudio só por vídeo, sem pausas marcadas (o que os modelos novos do ElevenLabs devolvem):
  `uv run --python 3.12 --with faster-whisper scripts/vsl/cortar-voz.py <vídeo> narracao.mp3`.
  Ele transcreve no computador, grava uma fala por arquivo em `voz/<vídeo>/` e lista o que vale ouvir.
- Voz do ElevenLabs (ou outra) em blocos: salve como `scripts/vsl/voz/<vídeo>/bloco-1.mp3`, `bloco-2.mp3`...,
  com `<break time="1.5s" />` entre as falas no texto. O gerador corta nas pausas sozinho.
- Sua voz: grave uma fala por arquivo em `scripts/vsl/voz/<vídeo>/<cena>-<n>.m4a` (também .wav ou .mp3), começando em 0.
  Ex.: `voz/varejo/balcao-0.m4a`. Os tempos do vídeo se ajustam sozinhos à gravação.
- Outra voz do Mac: `VSL_VOZ="Nome da voz" node scripts/vsl/gerar.mjs varejo`.

## Regra de conteúdo

Só entra o que o sistema faz. Conferido no código e no n8n em 27/11/2026:

| No vídeo | Condição para valer no cliente |
|---|---|
| Agente Secreto cria o lead, registra a análise, cria tarefa e reunião | Módulo contratado e WhatsApp do vendedor conectado |
| Preço enviado leva o negócio a Orçamento | Cliente presente na conversa |
| Cartão muda de cor: azul (frio), amarelo-alaranjado (morno), vermelho (quente); venda ganha em verde | Cor pela nota do cliente: até 50, de 51 a 70, acima de 70 (`LeadCard.tsx`). O Agente Secreto soma a nota pelo que descobre na conversa; esperar resposta **não** baixa a nota |
| Aviso na tela e pela Aurora no WhatsApp | "Cliente esperando resposta" ligado (vem desligado e em modo de teste). Avisa só o vendedor |
| Aurora chama o cliente, ele levanta a mão e o vendedor é avisado | "Repescagem pela Aurora" ligada em Configurações › CRM › SLA e fora do modo de teste (vem desligada). Vale para o cliente que **parou de responder** (padrão 48 h). Ver `scripts/n8n/repescagem-aurora/LEIA.md` |
| Radar e Ruptura | Telas do sistema; não avisam ninguém |
| Gestor pede o relatório de ruptura à Aurora (em texto) | Aurora completa ativa na empresa, perfil administrador. **Confirmar a ativação em cada cliente novo** |
| Vendedor pede o resumo dele | Cargo configurado. **Confirmar a Aurora no cliente** |
| Excel e Imprimir/PDF | Botão "Gerar relatório" na tela |

Não afirmar: aviso automático de ruptura ou de negócio esfriando, chance de fechamento
calculada por IA, relatório de ruptura em PDF ou Excel, Aurora dentro do sistema para clientes.

## Marca

A logo (`logo.svg`) e o ícone do sistema nas telas saem de `node scripts/marca/gerar.mjs`. As formas do personagem do
Agente Secreto em `desenho.js` são as mesmas do Manual de Marca 6.0. Nos vídeos, só símbolo e "SPY", em roxo.

## Publicar

As páginas mostram os arquivos de `public/videos/`. Depois de gerar um vídeo novo, comprima com um **nome novo**
(o navegador guarda o antigo por um ano), crie a capa e troque `VERSOES.<vídeo>.video` em
`src/pages/vendas/VendaVideo.tsx`:

```bash
# 1.25 = velocidade pedida em 28/11/2026 (imagem e voz juntas, sem mudar o tom)
ffmpeg -i scripts/vsl/saida/spy-vsl-varejo.mp4 -filter_complex "[0:v]setpts=PTS/1.25,fps=30[v];[0:a]atempo=1.25[a]" \
  -map "[v]" -map "[a]" -c:v libx264 -preset slow -crf 26 -tune animation -pix_fmt yuv420p \
  -c:a aac -b:a 128k -movflags +faststart public/videos/vsl-varejo-v10.mp4
ffmpeg -ss 14 -i public/videos/vsl-varejo-v10.mp4 -frames:v 1 -q:v 4 public/videos/vsl-varejo-v10.jpg
```

Também vale link do YouTube (pode ser "não listado") ou do Vimeo no mesmo campo.
