// Gera o corpo do motor do chatbot para colar no nó Code do workflow n8n "[SPY] Chatbot - Motor".
// Mesmo arquivo (src/lib/chatbot/engine.ts) que o simulador do editor e os testes usam.
// Uso: node scripts/build-chatbot-engine.mjs [arquivo-de-saida]
import { build } from "esbuild";
import { writeFileSync } from "node:fs";

const out = process.argv[2] || "dist/chatbot-engine.n8n.js";
const result = await build({
  entryPoints: ["src/lib/chatbot/engine.ts"],
  bundle: true,
  write: false,
  format: "esm",
  target: "es2020",
  minify: true,
  charset: "utf8",
  legalComments: "none",
});
// O ambiente isolado do Code node do n8n não deixa montar os exports com Object.defineProperty (é o que o formato
// "iife" do esbuild faz: o objeto chega vazio, "runChatbot is not a function"). Aqui os exports viram um objeto comum.
const codigo = result.outputFiles[0].text.trim();
const fim = /export\s*\{([^}]*)\};?$/.exec(codigo);
if (!fim) throw new Error("build do motor: lista de exports não encontrada");
const exportados = fim[1].split(",").map((e) => e.trim()).filter(Boolean).map((e) => {
  const [local, nome = local] = e.split(/\s+as\s+/);
  return `${nome}:${local}`;
});
const saida = `const ChatbotEngine=(()=>{${codigo.slice(0, fim.index)}return{${exportados.join(",")}};})();\n`;
writeFileSync(out, saida);
console.log(`${out}: ${saida.length} bytes`);
