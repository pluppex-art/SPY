// Gera os documentos de classificação de etapa dos dois funis (um por funil) e o corpus completo de frases.
// Uso: npx tsx scripts/gerarDocsClassificacao.ts   (POR_ETAPA=3200 por padrão)
import { writeFileSync } from "node:fs";
import { FUNIS, NEUTROS, combinacoes, gerarBloco, type Bloco, type ChaveFunil } from "../tests/servidor/gramaticasEtapa.js";
import { decidirEtapa } from "../server/classificadorEtapa.js";

const POR_ETAPA = Number(process.env.POR_ETAPA ?? 3200);
const ARQ: Record<ChaveFunil, string> = { consultivo: "vendas-consultivas", rapido: "vendas-rapidas" };
const fmt = (n: number) => n.toLocaleString("pt-BR");
const EXEMPLOS = 24;

for (const chave of Object.keys(FUNIS) as ChaveFunil[]) {
  const funil = FUNIS[chave];
  const etapas: string[] = [...funil.etapas];
  const corpus: string[] = [];
  const md: string[] = [];
  let totalCenarios = 0, totalBase = 0, totalOk = 0;
  const blocosMd: string[] = [];

  (funil.blocos as readonly Bloco[]).forEach((b, n) => {
    const idx = etapas.indexOf(b.etapa);
    const cen = gerarBloco(b, POR_ETAPA);
    const ant = b.esperado === "avancar" ? idx - 1 : b.esperado === "manter" ? 0 : etapas.findIndex((e) => /contrato|or[cç]amento|repescagem/i.test(e));
    let ok = 0;
    for (const c of cen) {
      const d = decidirEtapa({ etapas, idxAtual: ant, msgs: [...(c.contexto ?? []), { autor: c.autor, texto: c.texto }] });
      const bom = b.esperado === "avancar" ? d.decisao === "avancar" && d.idxNovo === idx : d.decisao === b.esperado;
      if (bom) ok++;
      corpus.push(JSON.stringify({ funil: funil.titulo, etapa: b.etapa, autor: c.autor, texto: c.texto, modelo: c.modelo, esperado: b.esperado, decisao: d.decisao, evento: d.evento ?? null, ok: bom }));
    }
    const base = b.modelos.reduce((a, mo) => a + combinacoes(mo), 0);
    totalCenarios += cen.length; totalBase += base; totalOk += ok;
    const exemplos = cen.filter((_, i) => i % Math.max(1, Math.floor(cen.length / EXEMPLOS)) === 0).slice(0, EXEMPLOS);
    const alvoTxt = b.esperado === "avancar" ? `leva o lead para **${b.etapa}** (só avança, nunca volta)`
      : b.esperado === "manter" ? "**não move** o lead (ele fica onde está)"
      : b.esperado === "sugerir_ganho" ? "**sugere** Ganho para uma pessoa confirmar (nunca move sozinho)"
      : b.esperado === "sugerir_perda" ? "**sugere** Perdido para uma pessoa confirmar (nunca move sozinho)"
      : "**sugere** Desqualificado para uma pessoa confirmar (nunca move sozinho)";
    blocosMd.push([
      `## Bloco ${n + 1} — ${b.etapa}`, "",
      b.resumo, "",
      `- **O que acontece:** a conversa ${alvoTxt}.`,
      `- **Cenários gerados e conferidos:** ${fmt(cen.length)} (acertos: ${fmt(ok)}).`,
      `- **Frases-base que os modelos conseguem formar:** ${fmt(base)} (antes de saudação, despedida, abreviação, caixa alta e acento).`, "",
      "### Modelos de frase deste bloco", "",
      "| Modelo | Quem fala | Molde | Combinações |", "|---|---|---|---:|",
      ...b.modelos.map((mo) => `| \`${mo.id}\` | ${mo.autor} | \`${mo.molde}\` | ${fmt(combinacoes(mo))} |`), "",
      "### Espaços de cada modelo (as opções que o gerador cruza)", "",
      ...b.modelos.flatMap((mo) => [`**\`${mo.id}\`**`, ...Object.entries(mo.espacos).map(([k, v]) => `- \`{${k}}\` (${v.length}): ${v.slice(0, 40).join(" · ")}${v.length > 40 ? " · …" : ""}`), ""]),
      "### Exemplos reais do corpus", "",
      ...exemplos.map((c) => `- ${c.autor === "vendedor" ? "🧑‍💼 vendedor" : "👤 cliente"}: ${c.contexto ? `(depois de “${c.contexto[0].texto}”) ` : ""}${c.texto}`), "",
    ].join("\n"));
  });

  // papo neutro
  const neutros = gerarBloco({ etapa: "(neutro)", esperado: "manter", resumo: "", modelos: NEUTROS }, POR_ETAPA, 5);
  let okN = 0;
  for (const c of neutros) {
    const d = decidirEtapa({ etapas, idxAtual: 1, msgs: [...(c.contexto ?? []), { autor: c.autor, texto: c.texto }] });
    if (d.decisao === "manter") okN++;
    corpus.push(JSON.stringify({ funil: funil.titulo, etapa: "(papo neutro)", autor: c.autor, texto: c.texto, modelo: c.modelo, esperado: "manter", decisao: d.decisao, evento: d.evento ?? null, ok: d.decisao === "manter" }));
  }
  totalCenarios += neutros.length; totalOk += okN;

  md.push(
    `# Classificação de etapa — ${funil.titulo}`, "",
    `> Documento gerado por \`scripts/gerarDocsClassificacao.ts\`. Não editar à mão: mude as gramáticas em \`tests/servidor/gramaticasEtapa.ts\` e gere de novo.`, "",
    "## Como ler", "",
    `Este funil tem as etapas, nesta ordem: ${etapas.map((e) => `**${e}**`).join(" → ")}.`, "",
    "Cada etapa tem um **bloco** abaixo. O bloco lista os **modelos de frase** (como um cliente ou vendedor costuma escrever quando a conversa deve cair naquela etapa). Cada modelo tem “espaços” com várias opções e o gerador cruza todas — por isso um modelo vira milhares de frases. Em cima disso entram saudações, despedidas, abreviações (vc, pfv, orc), caixa alta, acento faltando e letra repetida.", "",
    "Regras que valem para todos os blocos:", "",
    "- A regra **só avança** etapa; nunca volta.",
    "- **Ganho, Perdido e Desqualificado nunca são automáticos**: o classificador só sugere, e uma pessoa confirma.",
    "- Sinais que se contradizem (ex.: “quero fechar” e “vou pensar” na mesma conversa) viram **dúvida**, e quem decide é a IA (revisão depois de gravar).",
    "- Papo neutro (bom dia, obrigado, endereço, suporte) **não mexe** em nada.", "",
    "## Resumo dos números", "",
    `| Item | Valor |`, `|---|---:|`,
    `| Cenários gerados e conferidos | ${fmt(totalCenarios)} |`,
    `| Acertos | ${fmt(totalOk)} (${((totalOk / totalCenarios) * 100).toFixed(2)}%) |`,
    `| Frases-base possíveis (só dos modelos) | ${fmt(totalBase)} |`,
    `| Cenários por etapa | ${fmt(POR_ETAPA)} |`, "",
    "**Limite honesto:** essas frases foram escritas por nós a partir dos mesmos modelos que o classificador conhece, então o acerto alto prova que a regra cumpre o desenho, não que acerta em conversas reais. Para medir de verdade, compara-se a decisão da regra com as etapas que o time moveu à mão (só contagens, sem ler texto de cliente). Uma amostra de 70 frases escritas do zero acertou 65 antes dos ajustes (93%).", "",
    ...blocosMd,
    "## Papo neutro (não pode mexer no lead)", "",
    `Cenários: ${fmt(neutros.length)}, acertos: ${fmt(okN)}. Inclui cumprimentos, agradecimentos, perguntas de endereço e horário, suporte, conversa solta, frases negadas ("ainda não paguei", "não preciso parcelar") e falas neutras do vendedor.`, "",
  );
  writeFileSync(`docs/classificacao-etapas/${ARQ[chave]}.md`, md.join("\n"));
  writeFileSync(`docs/classificacao-etapas/${ARQ[chave]}.corpus.jsonl`, corpus.join("\n") + "\n");
  console.log(`${funil.titulo}: ${fmt(totalCenarios)} cenarios, ${fmt(totalOk)} acertos, base ${fmt(totalBase)}`);
}
