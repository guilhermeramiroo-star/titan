// Sugestões por regras locais (sem internet e sem custo). Uma IA externa poderia substituir este módulo.
export const done = s => s.sets.filter(x => x.done);
export const maxW = s => Math.max(0, ...done(s).map(x => x.w));
export const volume = s => done(s).reduce((a, x) => a + x.w * x.r, 0);
export const reps = s => done(s).reduce((a, x) => a + x.r, 0);
export const e1rm = s => Math.max(0, ...done(s).map(x => x.w * (1 + x.r / 30)));

export function history(sessions, exId) {
  return sessions.filter(s => s.exId === exId && done(s).length).sort((a, b) => a.date.localeCompare(b.date));
}
export function stalled(h) {
  if (h.length < 4) return false;
  const [base, ...last] = h.slice(-4);
  return last.every(s => maxW(s) <= maxW(base) && reps(s) <= reps(base));
}
export function suggest(ex, h) {
  const last = h.at(-1);
  if (!last) return { w: null, text: 'Primeira vez: escolha uma carga com folga de 2 repetições.' };
  const w = maxW(last);
  const top = done(last).filter(x => x.w === w);
  if (top.length >= ex.sets && top.every(x => x.r >= ex.max))
    return { w: w + ex.step, text: `Topo da faixa atingido: suba ${String(ex.step).replace('.', ',')} kg.` };
  if (stalled(h)) return { w: Math.round(w * 0.9 * 2) / 2, text: 'Estagnado há 3 sessões: reduza 10% e reconstrua.' };
  if (top.some(x => x.r < ex.min)) return { w, text: 'Mantenha (ou reduza um pouco) até chegar ao mínimo de repetições.' };
  return { w, text: 'Mantenha a carga e tente mais repetições.' };
}
