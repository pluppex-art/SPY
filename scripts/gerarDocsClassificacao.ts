// Gera os documentos de classificação dos dois funis (um por funil): etapas, Desqualificado (inclui conversa pessoal e de colegas)
// e atividades (Ligação, E-mail, Reunião, Outro, com prazo). Também grava o corpus completo se CORPUS=1.
// Uso: npx tsx scripts/gerarDocsClassificacao.ts   (POR_ETAPA=12000 por padrão)
import { writeFileSync } from "node:fs";
import { FUNIS, NEUTROS, combinacoes, gerarBloco, type Bloco, type ChaveFunil } from "../tests/servidor/gramaticasEtapa.js";
import { decidirEtapa } from "../server/classificadorEtapa.js";
import { NEUTROS_POR_FUNIL, POR_ETAPA, SEMENTE, conferir } from "../tests/servidor/conferirEtapa.js";

const ARQ: Record<ChaveFunil, string> = { consultivo: "vendas-consultivas", rapido: "vendas-rapidas" };
const fmt = (n: number) => n.toLocaleString("pt-BR");
const EXEMPLOS = 24;
const grupo = (id: string) => id.split("@")[0];

for (const chave of Object.keys(FUNIS) as ChaveFunil[]) {
  const funil = FUNIS[chave];
  const etapas: string[] = [...funil.etapas];
  const corpus: string[] = [];
  const secoes: string[] = [];
  let totalCenarios = 0, totalBase = 0, totalOk = 0;
  const linhasResumo: string[] = [];

  const todos = [...(funil.blocos as readonly Bloco[]), ...(funil.atividades as readonly Bloco[])];
  todos.forEach((b, n) => {
    const ehAtividade = !!b.atividade;
    const cen = gerarBloco(b, POR_ETAPA, SEMENTE[chave]);
    let ok = 0;
    for (const c of cen) {
      const r = conferir(chave, b, c);
      if (r.ok) ok++;
      if (process.env.CORPUS) corpus.push(JSON.stringify({ funil: funil.titulo, bloco: b.etapa, autor: c.autor, texto: c.texto, modelo: c.modelo, prazoEsperado: c.prazo ?? null, ok: r.ok }));
    }
    const base = b.modelos.reduce((a, mo) => a + combinacoes(mo), 0);
    totalCenarios += cen.length; totalBase += base; totalOk += ok;
    linhasResumo.push(`| ${b.etapa} | ${fmt(cen.length)} | ${fmt(ok)} | ${fmt(base)} |`);
    const exemplos = cen.filter((_, i) => i % Math.max(1, Math.floor(cen.length / EXEMPLOS)) === 0).slice(0, EXEMPLOS);
    const alvoTxt = ehAtividade ? `sugere uma atividade do tipo **${b.atividade!.tipo}**, de responsabilidade do **${b.atividade!.responsavel}**, com o prazo que a fala trouxer`
      : b.esperado === "avancar" ? `leva o lead para **${b.etapa}** (só avança, nunca volta)`
      : b.esperado === "manter" ? "**não move** o lead (ele fica onde está)"
      : b.esperado === "sugerir_ganho" ? "**sugere** Ganho para uma pessoa confirmar (nunca move sozinho)"
      : b.esperado === "sugerir_perda" ? "**sugere** Perdido para uma pessoa confirmar (nunca move sozinho)"
      : "**sugere** Desqualificado para uma pessoa confirmar (nunca move sozinho)";
    // modelos agrupados (os de atividade se repetem uma vez por prazo)
    const porGrupo = new Map<string, { autor: string; molde: string; combos: number; variantes: number; espacos: Record<string, string[]> }>();
    for (const mo of b.modelos) {
      const k = grupo(mo.id);
      const g = porGrupo.get(k);
      if (g) { g.combos += combinacoes(mo); g.variantes++; } else porGrupo.set(k, { autor: mo.autor, molde: mo.molde, combos: combinacoes(mo), variantes: 1, espacos: mo.espacos });
    }
    secoes.push([
      `## Bloco ${n + 1} — ${b.etapa}`, "",
      b.resumo, "",
      `- **O que acontece:** a conversa ${alvoTxt}.`,
      `- **Cenários gerados e conferidos:** ${fmt(cen.length)} (acertos: ${fmt(ok)}).`,
      `- **Frases-base que os modelos conseguem formar:** ${fmt(base)} (antes de saudação, despedida, abreviação, caixa alta e acento).`, "",
      "### Modelos de frase deste bloco", "",
      "| Modelo | Quem fala | Molde | Variantes de prazo | Combinações |", "|---|---|---|---:|---:|",
      ...[...porGrupo.entries()].map(([k, g]) => `| \`${k}\` | ${g.autor} | \`${g.molde}\` | ${g.variantes > 1 ? fmt(g.variantes) : "—"} | ${fmt(g.combos)} |`), "",
      "### Espaços de cada modelo (as opções que o gerador cruza)", "",
      ...[...porGrupo.entries()].flatMap(([k, g]) => [`**\`${k}\`**`, ...Object.entries(g.espacos).filter(([e]) => e !== "quando").map(([e, v]) => `- \`{${e}}\` (${v.length}): ${v.slice(0, 40).join(" · ")}${v.length > 40 ? " · …" : ""}`), ""]),
      ...(ehAtividade ? ["### Prazos que o classificador reconhece", "", "hoje · agora · mais tarde · amanhã · depois de amanhã · dia da semana (segunda a domingo) · semana que vem · mês que vem · dia do mês (“dia 15”) · em N dias · em N semanas · em N meses · e a **hora** (“às 15h”, “10h30”, “meio dia”).", ""] : []),
      "### Exemplos reais do corpus", "",
      ...exemplos.map((c) => `- ${c.autor === "vendedor" ? "🧑‍💼 vendedor" : "👤 cliente"}: ${c.contexto ? `(depois de “${c.contexto[0].texto}”) ` : ""}${c.texto}`), "",
    ].join("\n"));
  });

  const neutros = gerarBloco({ etapa: "(neutro)", esperado: "manter", resumo: "", modelos: NEUTROS }, NEUTROS_POR_FUNIL, 5 + SEMENTE[chave]);
  let okN = 0;
  for (const c of neutros) {
    const d = decidirEtapa({ etapas, idxAtual: 1, msgs: [...(c.contexto ?? []), { autor: c.autor, texto: c.texto }] });
    if (d.decisao === "manter") okN++;
    if (process.env.CORPUS) corpus.push(JSON.stringify({ funil: funil.titulo, bloco: "(papo neutro)", autor: c.autor, texto: c.texto, modelo: c.modelo, ok: d.decisao === "manter" }));
  }
  totalCenarios += neutros.length; totalOk += okN;
  linhasResumo.push(`| (papo neutro) | ${fmt(neutros.length)} | ${fmt(okN)} | — |`);

  const md = [
    `# Classificação de etapa e de atividades — ${funil.titulo}`, "",
    "> Documento gerado por `scripts/gerarDocsClassificacao.ts`. Não editar à mão: mude as gramáticas em `tests/servidor/gramaticasEtapa.ts` e gere de novo.", "",
    "## Como ler", "",
    `Este funil tem as etapas, nesta ordem: ${etapas.map((e) => `**${e}**`).join(" → ")}.`, "",
    "O documento tem dois tipos de bloco:", "",
    "1. **Blocos de etapa** — um por etapa do funil. Dizem que tipo de conversa leva o lead para aquela etapa.",
    "2. **Blocos de atividade** — Ligação, E-mail, Reunião e Outro (proposta/orçamento, contrato/pagamento, retorno/follow-up, cliente vai retornar). Dizem que atividade a conversa pede, quem faz e **para quando**.", "",
    "Cada bloco lista os **modelos de frase**. Cada modelo tem “espaços” com várias opções e o gerador cruza todas — um modelo vira milhares de frases. Em cima disso entram saudações, despedidas, abreviações (vc, pfv, orc), caixa alta, acento faltando, letra repetida e emoji, combinados entre si.", "",
    "Regras que valem para todos os blocos:", "",
    "- A regra **só avança** etapa; nunca volta.",
    "- **Ganho, Perdido e Desqualificado nunca são automáticos**: o classificador só sugere, e uma pessoa confirma. Lead em Ganho não sai de Ganho.",
    "- **Desqualificado** cobre: número errado, vaga de emprego, fornecedor oferecendo serviço, estudante, golpe/spam, pedido para sair da lista, **conversa pessoal** (família, amor, amigos, saúde, igreja, futebol, lazer, dinheiro entre pessoas) e **conversa de colegas de trabalho** (escala, ponto, RH, chefe, metas, reunião interna, sistema da loja).",
    "- Conversa pessoal ou de colegas **só vira Desqualificado se não houver nenhum sinal de venda**. “Vou falar com meu marido sobre o orçamento” continua sendo follow-up de venda.",
    "- Sinais que se contradizem (“quero fechar” e “vou pensar” na mesma conversa) viram **dúvida**, e quem decide é a IA (revisão depois de gravar).",
    "- Papo neutro (bom dia, obrigado, endereço, suporte) **não mexe** em nada.", "",
    "## Resumo dos números", "",
    "| Bloco | Cenários | Acertos | Frases-base possíveis |", "|---|---:|---:|---:|",
    ...linhasResumo,
    `| **Total** | **${fmt(totalCenarios)}** | **${fmt(totalOk)}** (${((totalOk / totalCenarios) * 100).toFixed(2)}%) | **${fmt(totalBase)}** |`, "",
    "**Limite honesto:** essas frases foram escritas por nós a partir dos mesmos modelos que o classificador conhece, então o acerto alto prova que a regra cumpre o desenho, não que acerta em conversas reais. Para ter uma medida fora das gramáticas, há frases escritas do zero (`tests/servidor/frasesLivres.ts`): 70 de etapa acertaram 65 e 36 de pessoal/colegas/atividades acertaram 33 antes dos ajustes (cerca de 93% e 92%). Para medir de verdade, compara-se a decisão da regra com as etapas que o time moveu à mão (só contagens, sem ler texto de cliente).", "",
    ...secoes,
    "## Papo neutro (não pode mexer no lead)", "",
    `Cenários: ${fmt(neutros.length)}, acertos: ${fmt(okN)}. Inclui cumprimentos, agradecimentos, perguntas de endereço e horário, suporte, frases negadas (“ainda não paguei”, “não preciso parcelar”) e falas neutras do vendedor.`, "",
  ];
  writeFileSync(`docs/classificacao-etapas/${ARQ[chave]}.md`, md.join("\n"));
  if (process.env.CORPUS) writeFileSync(`docs/classificacao-etapas/${ARQ[chave]}.corpus.jsonl`, corpus.join("\n") + "\n");
  console.log(`${funil.titulo}: ${fmt(totalCenarios)} cenarios, ${fmt(totalOk)} acertos, base ${fmt(totalBase)}`);
}
