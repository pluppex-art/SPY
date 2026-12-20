/** Banco de mentira com o suficiente do supabase-js: filtros, insert, update, delete, upsert e maybeSingle. */
export function banco(t: Record<string, any[]>) {
  let seq = 0;
  const consulta = (nome: string) => {
    const filtros: ((r: any) => boolean)[] = [];
    let patch: any = null, novas: any[] | null = null, up: { r: any; chaves: string[] } | null = null, limite = Infinity, apagar = false, ordem: { col: string; asc: boolean } | null = null;
    const linhas = () => (t[nome] ||= []);
    const embutir = (r: any) => (nome === "tenant_subscriptions" ? Object.defineProperty(r, "plan", { configurable: true, enumerable: false, value: (t.subscription_plans || []).find((p) => p.id === r.plan_id) }) : r);
    const rodar = () => {
      if (up) { const a = linhas().find((r) => up!.chaves.every((c) => r[c] === up!.r[c])); if (a) Object.assign(a, up.r); else linhas().push({ ...up.r }); return [up.r]; }
      if (novas) { const comId = novas.map((r) => ({ id: `${nome}-${++seq}`, created_at: new Date(Date.now() + seq).toISOString(), ...r })); linhas().push(...comId); return comId; }
      if (apagar) { const fora = linhas().filter((r) => filtros.every((f) => f(r))); t[nome] = linhas().filter((r) => !fora.includes(r)); return fora; }
      const achadas = linhas().filter((r) => filtros.every((f) => f(r))).sort((a, b) => (ordem ? (String(a[ordem.col] ?? "") < String(b[ordem.col] ?? "") ? -1 : String(a[ordem.col] ?? "") > String(b[ordem.col] ?? "") ? 1 : 0) * (ordem.asc ? 1 : -1) : 0)).slice(0, limite);
      if (patch) achadas.forEach((r) => Object.assign(r, patch));
      return achadas.map(embutir);
    };
    const q: any = {
      select: () => q, order: (col: string, o?: { ascending?: boolean }) => { ordem = { col, asc: o?.ascending !== false }; return q; }, or: () => q, gte: () => q, lte: () => q,
      limit: (n: number) => { limite = n; return q; },
      eq: (c: string, v: any) => { filtros.push((r) => r[c] === v); return q; },
      in: (c: string, v: any[]) => { filtros.push((r) => v.includes(r[c])); return q; },
      is: (c: string, v: any) => { filtros.push((r) => (r[c] ?? null) === v); return q; },
      neq: (c: string, v: any) => { filtros.push((r) => r[c] !== v); return q; },
      contains: (c: string, v: any) => { filtros.push((r) => Object.entries(v).every(([k, x]) => r[c]?.[k] === x)); return q; },
      insert: (r: any) => { novas = Array.isArray(r) ? r : [r]; return q; },
      update: (p: any) => { patch = p; return q; },
      delete: () => { apagar = true; return q; },
      upsert: (r: any, o: { onConflict: string }) => { up = { r, chaves: o.onConflict.split(",") }; return q; },
      maybeSingle: async () => ({ data: rodar()[0] ?? null, error: null }),
      then: (ok: any, no: any) => Promise.resolve({ data: rodar(), error: null }).then(ok, no),
    };
    return q;
  };
  return { from: consulta, rpc: async () => ({ data: null, error: null }) } as any;
}
