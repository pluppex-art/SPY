/**
 * Leva os roteiros do motor de Reels (~/dev/reels/roteiro.json) para o quadro Marketing › Conteúdo do SPY.
 *
 *   SEGURO POR PADRÃO: sem --executar só LÊ e mostra o que faria (nada é gravado).
 *
 *   TENANT_ID="uuid-da-empresa" npx tsx scripts/importarReels.ts                 simulação
 *   TENANT_ID="uuid-da-empresa" npx tsx scripts/importarReels.ts --executar      grava de verdade
 *
 * Opções (variáveis de ambiente): REELS_DIR (padrão ~/dev/reels), REELS_SAIDA (pasta dos .mp4 prontos; se o
 * vídeo existir, o cartão entra em "Em Revisão", senão em "Roteiro"), PARA_QUEM (pessoal | spy | cliente).
 * Precisa de VITE_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.
 *
 * Regras: só INSERE; cartão que já existe (mesmo id) é pulado e nunca sobrescrito; não apaga nada;
 * não publica nem avisa ninguém; o arquivo do vídeo fica no computador (o cartão só cita o nome).
 */
import fs from "fs";
import os from "os";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import { cartaoDoReel, separarNovos, type RoteiroReel } from "../src/lib/reelsParaCartao.ts";

const EXECUTAR = process.argv.includes("--executar");
const TENANT = process.env.TENANT_ID || "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REELS_DIR = process.env.REELS_DIR || path.join(os.homedir(), "dev", "reels");
const SAIDA = process.env.REELS_SAIDA || path.join(os.homedir(), "Desktop", "Videos Reels IA");
const PARA_QUEM = (["pessoal", "spy", "cliente"].includes(process.env.PARA_QUEM || "") ? process.env.PARA_QUEM : "pessoal") as "pessoal" | "spy" | "cliente";

const envTxt = fs.readFileSync(new URL("../.env", import.meta.url).pathname, "utf8");
const env = (k: string) => (envTxt.match(new RegExp(`^${k}=(.*)$`, "m")) || [])[1]?.trim().replace(/^["']|["']$/g, "");

(async () => {
  if (!UUID.test(TENANT)) { console.error("Defina TENANT_ID (uuid da empresa) antes de rodar."); process.exit(1); }
  const url = env("VITE_SUPABASE_URL"), key = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) { console.error("Faltam VITE_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env."); process.exit(1); }
  const db = createClient(url, key, { auth: { persistSession: false } });

  console.log(EXECUTAR ? "MODO EXECUÇÃO — vai gravar no SPY.\n" : "SIMULAÇÃO — nada será gravado (use --executar para gravar).\n");
  const { data: tenant } = await db.from("tenants").select("id,name").eq("id", TENANT).maybeSingle();
  if (!tenant) throw new Error("TENANT_ID não existe no SPY.");
  console.log(`Empresa de destino: ${tenant.name}`);

  const bruto = JSON.parse(fs.readFileSync(path.join(REELS_DIR, "roteiro.json"), "utf8")) as Record<string, RoteiroReel>;
  const cartoes = Object.values(bruto)
    .sort((a, b) => String(a.arquivo).localeCompare(String(b.arquivo)))
    .map((r) => cartaoDoReel(r, { tenantId: TENANT, paraQuem: PARA_QUEM, renderizado: fs.existsSync(path.join(SAIDA, `${r.arquivo}.mp4`)), pastaDosVideos: "Videos Reels IA" }))
    .filter((c): c is NonNullable<typeof c> => !!c);

  const ids = cartoes.map((c) => c.id);
  const { data: existentes, error } = await db.from("marketing_content").select("id").in("id", ids);
  if (error) throw new Error(`Leitura do quadro falhou: ${error.message}`);
  const { novos, jaExistem } = separarNovos(cartoes, new Set((existentes || []).map((e: any) => e.id)));

  console.log(`Roteiros lidos: ${cartoes.length}. Já no quadro: ${jaExistem.length}. Novos: ${novos.length}.\n`);
  for (const c of novos) console.log(`  + ${c.title}  → ${c.status === "revisao" ? "Em Revisão" : "Roteiro"}`);
  if (!EXECUTAR || !novos.length) { if (!EXECUTAR && novos.length) console.log("\nNada foi gravado. Rode com --executar para criar os cartões."); return; }

  const linhas = novos.map((c) => ({ id: c.id, tenant_id: TENANT, title: c.title, description: c.description, platform: c.platform, status: c.status, extras: c.extras }));
  const { error: errIns } = await db.from("marketing_content").insert(linhas);
  if (errIns) throw new Error(`Gravação falhou: ${errIns.message}`);
  console.log(`\n${linhas.length} cartões criados.`);
})().catch((e) => { console.error(e.message || e); process.exit(1); });
