import { useEffect, useRef } from "react";
import data from "../../data/cerebroOrbital.json";

// Primeira visualização do "cérebro" (Aurora no centro, agentes em órbita). Só leitura; pode ser removida sem efeito em nada.
type Reg = { t: string; x: number; y: number; a: number; c: string; lvl: number; ag: Ag | null; notes: Nota[] };
type Nota = { t: string; x: number; y: number; c: string; rg: Reg; tw: number };
type Ag = { t: string; c: string; x: number; y: number; a: number; regs: Reg[]; n: number };
const TAU = Math.PI * 2, R0 = 95, R1 = 300, R2 = 470;
const rnd = (seed: number) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const hs = (str: string) => { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const hexA = (c: string, a: number) => c + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, "0");

function montar() {
  const regs: Reg[] = [], nodes: Nota[] = [], ags: Ag[] = [];
  const au = data.aurora.r;
  au.forEach((r, i) => {
    const a = (i / au.length) * TAU - Math.PI / 2;
    const RG: Reg = { t: r.t, x: Math.cos(a) * R0, y: Math.sin(a) * R0, a, c: "#b04dff", lvl: 0, ag: null, notes: [] };
    const rd = rnd(hs("aur" + r.t));
    r.n.forEach((n, j) => { const aa = a + (rd() - 0.5) * 0.38, rad = R0 + 26 + Math.sqrt(j + 1) * 7 + rd() * 8; RG.notes.push({ t: n, x: Math.cos(aa) * rad, y: Math.sin(aa) * rad, c: "#b04dff", rg: RG, tw: rd() * TAU }); });
    regs.push(RG);
  });
  const wts = data.agents.map((a) => 2 + Math.sqrt(a.r.reduce((s, r) => s + r.n.length, 0)));
  const tw = wts.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  data.agents.forEach((ag, i) => {
    const w = (wts[i] / tw) * TAU, a0 = acc - Math.PI / 2; acc += w; const am = a0 + w / 2;
    const A: Ag = { t: ag.t, c: ag.c, x: Math.cos(am) * R1, y: Math.sin(am) * R1, a: am, regs: [], n: ag.r.reduce((s, r) => s + r.n.length, 0) };
    ags.push(A);
    const tot = ag.r.reduce((s, r) => s + r.n.length + 4, 0) || 1; let rc = a0;
    ag.r.forEach((r) => {
      const rw = ((r.n.length + 4) / tot) * w, ra = rc + rw / 2; rc += rw;
      const RG: Reg = { t: r.t, x: Math.cos(ra) * (R1 + 95), y: Math.sin(ra) * (R1 + 95), a: ra, c: ag.c, lvl: 1, ag: A, notes: [] };
      A.regs.push(RG); regs.push(RG);
      const rd = rnd(hs(ag.t + r.t));
      r.n.forEach((n, k) => { const aa = ra + (rd() - 0.5) * rw * 0.92, rad = R2 + Math.sqrt(k + 1) * (rw * R2 < 80 ? 7 : 9) + rd() * 10; RG.notes.push({ t: n, x: Math.cos(aa) * rad, y: Math.sin(aa) * rad, c: ag.c, rg: RG, tw: rd() * TAU }); });
    });
  });
  regs.forEach((r) => r.notes.forEach((n) => nodes.push(n)));
  const rd = rnd(7); const stars: number[][] = [];
  for (let i = 0; i < 500; i++) stars.push([(rd() - 0.5) * 3200, (rd() - 0.5) * 3200, rd() * 1.2 + 0.2, rd() * TAU]);
  return { regs, nodes, ags, stars };
}

export default function CerebroOrbital() {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const tip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = cv.current!, box = wrap.current!, tipEl = tip.current!;
    const ctx = canvas.getContext("2d")!;
    const M = montar();
    const cam = { x: 0, y: 0, k: 1 };
    let W = 800, H = 600, DPR = 1, base = 1, hover: any = null, drag: any = null, raf = 0;
    const t0 = performance.now();
    const fit = () => {
      const r = box.getBoundingClientRect(); if (r.width < 10 || r.height < 10) return;
      const ob = base; W = r.width; H = r.height; DPR = Math.max(1, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
      base = Math.min(W, H) / 1120; const rel = ob > 1 || cam.k !== 1 ? cam.k / (ob || base) : 1; const ratio = ob ? base / ob : 1;
      cam.k = ob === 1 && cam.k === 1 ? base : base * rel; cam.x *= ratio; cam.y *= ratio;
    };
    const glow = (x: number, y: number, r: number, c: string, al: string) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c + al); g.addColorStop(1, c + "00"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
    const draw = (now: number) => {
      const t = (now - t0) / 1000, hv = hover;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H); ctx.save(); ctx.translate(W / 2 + cam.x, H / 2 + cam.y); ctx.scale(cam.k, cam.k);
      for (const s of M.stars) { ctx.fillStyle = `rgba(160,180,255,${0.15 + 0.25 * Math.sin(t * 0.8 + s[3])})`; ctx.fillRect(s[0], s[1], s[2], s[2]); }
      for (const [r, al, dash] of [[R0, 0.25, []], [R1, 0.28, []], [R1 + 95, 0.16, [3, 7]], [R2, 0.2, [2, 6]], [R2 + 150, 0.1, [2, 8]]] as [number, number, number[]][]) { ctx.strokeStyle = `rgba(110,130,255,${al})`; ctx.lineWidth = 1 / cam.k; ctx.setLineDash(dash.map((d) => d / cam.k)); ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); }
      ctx.setLineDash([]);
      for (const a of M.ags) {
        const on = hv && (hv === a || hv.rg?.ag === a || hv.ag === a);
        ctx.strokeStyle = hexA(a.c, on ? 0.85 : 0.22); ctx.lineWidth = (on ? 1.6 : 0.8) / cam.k; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(Math.cos(a.a + 0.25) * R1 * 0.55, Math.sin(a.a + 0.25) * R1 * 0.55, a.x, a.y); ctx.stroke();
        for (const r of a.regs) { const on2 = hv && (hv === r || hv === a || hv.rg === r); ctx.strokeStyle = hexA(a.c, on2 ? 0.8 : 0.16); ctx.lineWidth = (on2 ? 1.2 : 0.6) / cam.k; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(r.x, r.y); ctx.stroke(); }
        for (let k = 0; k < 2; k++) { const u = (t * 0.28 + k * 0.5 + a.a * 0.37) % 1; const bx = Math.cos(a.a + 0.25) * R1 * 0.55, by = Math.sin(a.a + 0.25) * R1 * 0.55; const px = 2 * (1 - u) * u * bx + u * u * a.x, py = 2 * (1 - u) * u * by + u * u * a.y; glow(px, py, 9, a.c, "cc"); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(px, py, 1.6, 0, TAU); ctx.fill(); }
      }
      for (const n of M.nodes) { const hl = hv && (hv === n || hv.rg === n.rg || hv === n.rg); ctx.fillStyle = hexA(n.c, hl ? 1 : 0.55 + 0.3 * Math.sin(t * 1.2 + n.tw)); ctx.beginPath(); ctx.arc(n.x, n.y, hl ? 2.6 : 1.5, 0, TAU); ctx.fill(); }
      for (const r of M.regs) { const hl = hv === r; glow(r.x, r.y, hl ? 30 : 18, r.c, "66"); ctx.fillStyle = r.c; ctx.beginPath(); ctx.arc(r.x, r.y, hl ? 5 : 3.2, 0, TAU); ctx.fill(); if (cam.k > 1.15 * base || hl) { ctx.fillStyle = hl ? "#fff" : "rgba(220,228,255,.75)"; ctx.font = `${10 / Math.min(1, cam.k * 0.9 + 0.15)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText(r.t, r.x, r.y - 9 / cam.k); } }
      for (const a of M.ags) { const hl = hv === a; glow(a.x, a.y, hl ? 80 : 56, a.c, "77"); ctx.fillStyle = a.c; ctx.beginPath(); ctx.arc(a.x, a.y, hl ? 11 : 8, 0, TAU); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1 / cam.k; ctx.stroke(); ctx.fillStyle = "#fff"; ctx.font = `bold ${13 / Math.min(1.2, Math.max(0.5, cam.k / base))}px sans-serif`; ctx.textAlign = "center"; ctx.fillText(a.t, a.x, a.y - 16); }
      const p = 1 + 0.05 * Math.sin(t * 1.6);
      glow(0, 0, 190 * p, "#9d3dff", "44"); glow(0, 0, 110 * p, "#b04dff", "66"); glow(0, 0, 60 * p, "#e0b3ff", "88");
      const ring = (r: number, w: number, c: string, a0: number, a1: number, rot: number, dash?: number[]) => { ctx.save(); ctx.rotate(rot); ctx.strokeStyle = c; ctx.lineWidth = w / cam.k; ctx.setLineDash((dash || []).map((d) => d / cam.k)); ctx.beginPath(); ctx.arc(0, 0, r, a0, a1); ctx.stroke(); ctx.restore(); ctx.setLineDash([]); };
      ring(54, 2.2, "#c77dff", 0, TAU, t * 0.5, [10, 6]); ring(46, 3, "#e0b3ff", 0, 1.7, -t * 0.9); ring(46, 3, "#e0b3ff", 2.1, 3.8, -t * 0.9); ring(46, 3, "#e0b3ff", 4.2, 5.9, -t * 0.9); ring(36, 1.4, "#9d3dff", 0, TAU, t * 1.1, [3, 5]); ring(30, 2.5, "#f3d9ff", 0.3, 2.4, t * 1.6); ring(30, 2.5, "#f3d9ff", 3.4, 5.5, t * 1.6);
      ctx.save(); ctx.rotate(t * 0.3); ctx.fillStyle = "rgba(120,40,220,.55)"; ctx.strokeStyle = "#f3d9ff"; ctx.lineWidth = 1.6 / cam.k; ctx.beginPath(); for (let q = 0; q < 6; q++) { const an = (q * Math.PI) / 3; const x = Math.cos(an) * 22 * p, y = Math.sin(an) * 22 * p; q ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      glow(0, 0, 16 * p, "#ffffff", "ff");
      ctx.fillStyle = "#f3d9ff"; ctx.font = "bold 17px sans-serif"; ctx.textAlign = "center"; ctx.fillText("AURORA", 0, -74); ctx.font = "10px sans-serif"; ctx.fillStyle = "#d9a8ff"; ctx.fillText("maestro · orquestra os agentes", 0, 76);
      ctx.restore();
      raf = requestAnimationFrame(draw);
    };
    const pick = (mx: number, my: number) => {
      const x = (mx - W / 2 - cam.x) / cam.k, y = (my - H / 2 - cam.y) / cam.k; let best: any = null, bd = 1e9; const lim = 12 / cam.k;
      const test = (o: any, pr: number) => { const d = Math.hypot(o.x - x, o.y - y); if (d < lim * pr && d < bd) { bd = d; best = o; } };
      M.ags.forEach((a) => test(a, 2)); M.regs.forEach((r) => test(r, 1.4)); M.nodes.forEach((n) => test(n, 0.8)); return best;
    };
    const onMove = (e: MouseEvent) => {
      const r = canvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      if (drag) { cam.x += e.clientX - drag.x; cam.y += e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; return; }
      hover = pick(mx, my);
      if (hover) { const sub = hover.rg ? hover.rg.t + (hover.rg.ag ? " · " + hover.rg.ag.t : "") : hover.ag ? hover.ag.t : hover.regs ? `${hover.regs.length} regiões · ${hover.n} notas` : hover.notes ? `${hover.notes.length} notas` : ""; tipEl.innerHTML = `<b>${hover.t.replace(/</g, "&lt;")}</b>${sub ? `<br><span style="opacity:.7">${sub.replace(/</g, "&lt;")}</span>` : ""}`; tipEl.style.display = "block"; tipEl.style.left = Math.min(W - 300, mx + 14) + "px"; tipEl.style.top = my + 14 + "px"; } else tipEl.style.display = "none";
    };
    const onDown = (e: MouseEvent) => { drag = { x: e.clientX, y: e.clientY }; };
    const onUp = () => { drag = null; };
    const onWheel = (e: WheelEvent) => { e.preventDefault(); const r = canvas.getBoundingClientRect(); const f = Math.exp(-e.deltaY * 0.0012), nk = Math.min(6 * base, Math.max(0.25 * base, cam.k * f)); const mx = e.clientX - r.left - W / 2 - cam.x, my = e.clientY - r.top - H / 2 - cam.y; cam.x -= mx * (nk / cam.k - 1); cam.y -= my * (nk / cam.k - 1); cam.k = nk; };
    fit(); canvas.addEventListener("mousemove", onMove); canvas.addEventListener("mousedown", onDown); window.addEventListener("mouseup", onUp); canvas.addEventListener("wheel", onWheel, { passive: false });
    const ro = new ResizeObserver(fit); ro.observe(box); raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); canvas.removeEventListener("mousemove", onMove); canvas.removeEventListener("mousedown", onDown); window.removeEventListener("mouseup", onUp); canvas.removeEventListener("wheel", onWheel); };
  }, []);

  return (
    <div ref={wrap} className="relative h-[calc(100vh-4rem)] w-full overflow-hidden rounded-xl" style={{ background: "radial-gradient(circle at 50% 50%,#150a33 0%,#070520 45%,#02020a 85%)" }}>
      <canvas ref={cv} className="block h-full w-full cursor-grab" />
      <div ref={tip} className="pointer-events-none absolute z-10 hidden max-w-xs rounded-lg border border-indigo-900 bg-[#080a1cee] px-3 py-1.5 text-[13px] text-indigo-100" />
      <div className="pointer-events-none absolute left-4 top-3 text-xs leading-relaxed text-indigo-100/80">
        <b className="text-[15px] tracking-wider text-purple-300">CÉREBRO · Aurora no centro</b><br />arraste · roda do mouse = zoom · primeira visualização
      </div>
    </div>
  );
}
