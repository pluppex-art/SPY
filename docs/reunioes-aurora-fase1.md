# Aurora nas reuniões — Fase 1 (só escutar, transcrever e analisar)

Desenho de 21/12/2026. **Nada disto está instalado nem contratado.** Serve para decidir.

## O que a Fase 1 faz

Uma pessoa abre uma reunião do Google Meet que já está no SPY (reunião do lead, com `meetLink`) e clica em **"Aurora na reunião"**. Um robô entra na chamada, escuta, transcreve com a identificação de quem falou, e no fim o SPY guarda a transcrição e a Aurora escreve o resumo, as decisões, as tarefas e os pontos do lead.

**Não faz na Fase 1:** a Aurora falar, atender telefone, entrar sozinha em reuniões, nem voz em tempo real.

## O que já existe no SPY (e vamos reaproveitar)

- Tabela `reunioes` com: `meetLink`, `transcricao`, `relatorio_ia`, `insights_ia`, `notas_closer`, `convidados`, `status`.
- Integração com o Google Agenda que gera o link do Meet (`src/lib/meet.ts`, `src/lib/google-calendar.ts`).
- Aurora e o n8n já ligados ao SPY (webhook da Aurora, eventos da Aurora).
- Tarefas e atividades do lead, onde o resultado vira ação.

## Como funciona, passo a passo

1. **Botão no SPY** na reunião (só aparece se houver `meetLink`). O SPY avisa o Vexa para entrar na reunião e guarda "Aurora conectada" na reunião.
2. **O robô entra** como um participante. Em geral o anfitrião precisa **admitir** o robô. Isso precisa ser testado no Meet real.
3. **Durante a reunião** o Vexa transcreve. Pela documentação, hoje a transcrição se busca por consulta repetida (polling); o WebSocket aparece como "planejado".
4. **Ao terminar** (ou a cada poucos minutos), o SPY busca a transcrição e grava em `reunioes.transcricao`.
5. **A Aurora analisa** a transcrição e preenche `relatorio_ia` (resumo) e `insights_ia` (decisões, objeções, próximos passos, tarefas sugeridas).
6. **O closer revisa** e confirma antes de criar tarefas ou mudar o lead. Na Fase 1 a Aurora **sugere**, não age sozinha.

```
Google Meet ──▶ Vexa (robô + transcrição) ──▶ SPY (grava transcricao)
                                                   │
                                                   ▼
                                         Aurora (resume, sugere)
                                                   │
                                                   ▼
                              reunioes.relatorio_ia / insights_ia + tarefas sugeridas
```

## O que precisa existir fora do SPY

| Peça | O que é | Observação |
|---|---|---|
| Servidor do Vexa | Docker Compose, Ubuntu 24.04, Docker 26 ou mais novo | **Separado** da VPS atual (2 núcleos, 7,9 GB, 53% de memória em uso), para não competir com a Aurora e o n8n |
| Transcrição | faster-whisper | Sem placa de vídeo existe, mas a documentação diz que é mais lenta e com modelo menor. O serviço gratuito do próprio Vexa manda o áudio para fora do seu servidor |
| Um navegador por reunião | Container criado pelo Vexa | A documentação **não informa** memória/processador por reunião nem limite de reuniões simultâneas |

Tamanho do servidor: **não dá para fechar sem testar.** O primeiro passo é um teste com uma reunião real num servidor pequeno, medindo memória e processador, e só então dimensionar.

## O que muda no SPY

1. **Botão e estado** na reunião ("Aurora conectada", "Transcrevendo", "Pronta"). Tela do lead e da agenda.
2. **Rota no servidor** para pedir a entrada do robô e outra para buscar/gravar a transcrição. Credenciais do Vexa só no servidor, nunca no navegador.
3. **Análise da Aurora** a partir da transcrição, gravando em `relatorio_ia` e `insights_ia`. Nenhuma coluna nova: os campos já existem.
4. **Aviso de gravação (LGPD)**: texto na convocação e na tela, e o robô com nome claro ("Aurora – SPY") dentro da reunião. Regra de retenção: por quanto tempo guardar a transcrição, e como apagar.
5. **Permissão**: só quem pode ver a reunião vê a transcrição (vale a mesma regra de vendedor restrito das reuniões).
6. **Limite por plano/empresa**: horas de reunião por mês, para controlar custo de servidor.

Nenhuma mudança de banco é necessária para a Fase 1, se aceitarmos guardar o estado do robô em `app_settings` ou em um campo já existente. Se quisermos uma tabela própria de sessões, isso é mudança de banco e precisa de autorização.

## Riscos e pontos a validar antes de investir

1. **O robô ser admitido** no Meet (sala de espera, contas do Google Workspace com restrição a convidados externos).
2. **Qualidade da transcrição em português** com o modelo pequeno em processador comum. Testar com áudio real.
3. **Custo de servidor** por reunião simultânea, desconhecido hoje.
4. **A Aurora usa modelo local**, hoje rodando num processador comum. Resumir uma reunião longa é uma carga grande de texto: testar o tamanho que cabe e o tempo que leva.
5. **Termos de uso do Meet** e política de cada empresa cliente sobre gravar reuniões. Quem convida tem que avisar os participantes.
6. **Vexa 0.12:** o README indica WebSocket de transcrição "planejado" e a função de falar como não disponível na versão aberta. Fase 1 só precisa da transcrição, então segue válido.

## Etapas propostas

| Etapa | O que | Quem decide/aprova |
|---|---|---|
| 0 | Contratar ou separar um servidor pequeno só para o teste | Você (custo) |
| 1 | Instalar o Vexa nesse servidor e testar com **uma reunião sua** (medir memória, processador, qualidade em português, admissão do robô) | Você autoriza a instalação |
| 2 | Rota no SPY + botão na reunião, **só na homologação**, com a sua empresa | Eu faço na `homologacao`; nada vai para a `main` sem você pedir |
| 3 | Análise da Aurora e gravação nos campos existentes | Eu faço na `homologacao` |
| 4 | Aviso LGPD, permissões e limite de horas por empresa | Você revisa o texto |
| 5 | Subir para a produção para uma empresa piloto | Você aprova explicitamente |

## O que fica de fora (Fase 2 em diante)

- Aurora falando na reunião (exige voz em tempo real e uma versão do Vexa com essa função).
- Telefonia (SIP trunk, números, ligações recebidas e feitas).
- Chamadas de WhatsApp.
- A Aurora criar tarefas e mexer no lead **sem** revisão humana.

## Decisões que dependem de você

1. Aceita um **servidor separado** para o Vexa (e o custo dele)?
2. A transcrição fica **só no seu servidor** (mais lenta e com modelo menor) ou aceita usar o serviço gratuito do Vexa, que manda o áudio para fora?
3. Por quanto tempo guardar as transcrições?
4. Qual empresa serve de piloto?
