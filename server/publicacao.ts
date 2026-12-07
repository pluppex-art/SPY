// "Subir para produção": mostra o que está no ambiente de teste (ramo homologacao) e ainda não foi para o ar (main),
// e junta os dois quando um administrador master manda. A publicação em si é da Vercel, ao receber a main.
import type express from "express";

const REPO = process.env.GITHUB_PUBLICACAO_REPO || "pluppex-art/SPY";
const TESTE = "homologacao";
const PRODUCAO = "main";
export const ENDERECO_TESTE = "https://spy-git-homologacao-pluppex-performance-e-lancamento.vercel.app";

export interface Pendencia { titulo: string; quando: string }

/** Só o título de cada mudança, sem os commits vazios nem os de junção; as mais novas primeiro. */
export function resumirPendencias(commits: any[], arquivos: number): Pendencia[] {
  if (!arquivos) return [];
  return (commits || [])
    .filter((c) => (c.parents?.length ?? 1) < 2)
    .map((c) => ({ titulo: String(c.commit?.message || "").split("\n")[0], quando: String(c.commit?.author?.date || "") }))
    .filter((c) => c.titulo && !c.titulo.startsWith("chore(homologacao)"))
    .reverse();
}

export function registerPublicacaoRoutes(app: express.Express, deps: { requireUser: any; requireMaster: any; limiter: any }, buscar: typeof fetch = fetch) {
  const github = async (caminho: string, init?: RequestInit) => buscar(`https://api.github.com/repos/${REPO}${caminho}`, {
    ...init,
    headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${process.env.GITHUB_PUBLICACAO_TOKEN}`, "User-Agent": "spy-publicacao", ...(init?.headers || {}) },
  });

  app.get("/api/publicacao", deps.requireUser, deps.requireMaster, deps.limiter, async (_req: any, res: any) => {
    if (!process.env.GITHUB_PUBLICACAO_TOKEN) return res.json({ configurado: false, enderecoTeste: ENDERECO_TESTE });
    try {
      const r = await github(`/compare/${PRODUCAO}...${TESTE}`);
      if (!r.ok) return res.status(502).json({ error: `O GitHub não respondeu (${r.status}). Confira a chave de publicação.` });
      const j: any = await r.json();
      const versao = j.commits?.length ? j.commits[j.commits.length - 1].sha : "";
      res.json({ configurado: true, enderecoTeste: ENDERECO_TESTE, versao, pendencias: resumirPendencias(j.commits, j.files?.length ?? 0) });
    } catch (err: any) {
      console.error("[publicacao]", err?.message);
      res.status(502).json({ error: "Não foi possível consultar as atualizações." });
    }
  });

  app.post("/api/publicacao/subir", deps.requireUser, deps.requireMaster, deps.limiter, async (req: any, res: any) => {
    if (!process.env.GITHUB_PUBLICACAO_TOKEN) return res.status(503).json({ error: "A chave de publicação não está configurada." });
    // Sobe exatamente a versão que estava na tela: o que entrar depois no teste espera o próximo clique.
    const versao = String(req.body?.versao || "");
    if (!/^[0-9a-f]{40}$/.test(versao)) return res.status(400).json({ error: "Atualize a tela e tente de novo." });
    try {
      const r = await github("/merges", { method: "POST", body: JSON.stringify({ base: PRODUCAO, head: versao, commit_message: "chore: sobe o ambiente de teste para produção (botão Publicação)" }) });
      if (r.status === 201) { console.info("[publicacao] subiu", versao.slice(0, 8), "por", req.user?.id); return res.json({ ok: true }); }
      if (r.status === 204) return res.json({ ok: true, jaEstava: true });
      if (r.status === 409) return res.status(409).json({ error: "O teste e a produção mudaram o mesmo trecho. Peça para o desenvolvedor juntar." });
      console.error("[publicacao/subir] GitHub", r.status);
      if (r.status === 401 || r.status === 403) return res.status(502).json({ error: "A chave de publicação não tem permissão para publicar. No GitHub, deixe Contents como Read and write (ou gere uma chave nova)." });
      res.status(502).json({ error: `O GitHub recusou a publicação (${r.status}).` });
    } catch (err: any) {
      console.error("[publicacao/subir]", err?.message);
      res.status(502).json({ error: "Não foi possível publicar agora." });
    }
  });
}
