// Banco de mentira: filtros usados pelo portal; "ilike" casa o fim do texto.
export function bancoDeMentira(tabelas: Record<string, any[]>) {
  let seq = 0;
  return {
    tabelas,
    from(nome: string) {
      const lista = () => (tabelas[nome] ||= []);
      const filtros: Array<(l: any) => boolean> = [];
      let apagar = false;
      let mudanca: any = null, ordem: [string, boolean] | null = null, max = Infinity;
      const aplicar = () => {
        let l = lista().filter((x) => filtros.every((f) => f(x)));
        if (ordem) { const [c, asc] = ordem; l = [...l].sort((a, b) => String(a[c]).localeCompare(String(b[c])) * (asc ? 1 : -1)); }
        l = l.slice(0, max);
        if (mudanca) l.forEach((x) => Object.assign(x, mudanca));
        if (apagar) tabelas[nome] = lista().filter((x) => !l.includes(x));
        return l;
      };
      const q: any = {
        select: () => q,
        neq: (c: string, v: unknown) => { filtros.push((l) => l[c] !== v); return q; },
        lt: (c: string, v: any) => { filtros.push((l) => l[c] < v); return q; },
        delete: () => { apagar = true; return q; },
        eq: (c: string, v: unknown) => { filtros.push((l) => l[c] === v); return q; },
        is: (c: string, v: unknown) => { filtros.push((l) => (l[c] ?? null) === v); return q; },
        gte: (c: string, v: any) => { filtros.push((l) => l[c] >= v); return q; },
        in: (c: string, v: unknown[]) => { filtros.push((l) => v.includes(l[c])); return q; },
        like: (c: string, v: string) => { filtros.push((l) => String(l[c]).startsWith(v.replace("%", ""))); return q; },
        ilike: (c: string, v: string) => { filtros.push((l) => String(l[c]).endsWith(v.replace("%", ""))); return q; },
        order: (c: string, o?: any) => { ordem = [c, o?.ascending !== false]; return q; },
        limit: (n: number) => { max = n; return q; },
        update: (m: any) => { mudanca = m; return q; },
        insert: (l: any) => {
          const novas = [l].flat().map((x: any) => ({ id: `n${++seq}`, tentativas: 0, criado_em: new Date(Date.now() + seq).toISOString(), ...x }));
          lista().push(...novas);
          const r: any = Promise.resolve({ error: null });
          r.select = () => ({ single: async () => ({ data: novas[0], error: null }) });
          return r;
        },
        maybeSingle: async () => ({ data: aplicar()[0] ?? null, error: null }),
        then: (ok: any, falha: any) => Promise.resolve({ data: aplicar(), error: null }).then(ok, falha),
      };
      return q;
    },
  };
}
