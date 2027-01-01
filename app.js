import { PLAN } from './plan.js';
import { CHALLENGES } from './challenge.js';
import * as db from './db.js';
import * as C from './coach.js';

const $ = s => document.querySelector(s);
const view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = s => new Date(s + 'T12:00');
const addDays = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
const monday = s => addDays(s, -((day(s).getDay() + 6) % 7));
const br = s => s.split('-').reverse().join('/');
const num = v => { const n = parseFloat(String(v).trim().replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : null; };
const fmt = n => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const clock = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const CATS = ['Alimentação', 'Transporte', 'Moradia', 'Saúde', 'Lazer', 'Outros'];
const PRI = ['Baixa', 'Média', 'Alta', 'Urgente'];
const TASKCATS = ['Casa', 'Pessoal', 'Trabalho', 'Estudos', 'Saúde'];
const TYPES = { academia: 'Academia', corrida: 'Corrida', muay: 'Muay Thai', luta: 'Outra luta', descanso: 'Descanso', outra: 'Atividade personalizada' };
const EX = new Map(PLAN.flatMap(w => w.ex.map(e => [e.id, e])));

let S = { sessions: [], activities: [], weights: [], meta: [], bills: [], expenses: [], purchases: [], income: [], savings: [], deposits: [], tasks: [] };
let tab = 'inicio', date = iso(new Date()), picked = null, openEx = null, actType = 'corrida', openSaving = null;
let today = date;

async function load() { for (const s of db.STORES) S[s] = await db.all(s); }
const meta = id => S.meta.find(m => m.id === id);
async function save(store, v) {
  const i = S[store].findIndex(x => x.id === v.id);
  if (i < 0) S[store].push(v); else S[store][i] = v; // memória atualizada na hora
  await db.put(store, v); await load();
}

function planFor(d) {
  const o = meta('plan:' + d);
  if (o) return o;
  const w = day(d).getDay();
  if (w >= 1 && w <= 5) return { type: 'academia', workout: w - 1 };
  return w === 6 ? { type: 'corrida' } : { type: 'descanso' };
}
const label = p => p.type === 'academia' ? PLAN[p.workout].title : p.type === 'corrida' && !p.custom ? 'Corrida 5 km' : TYPES[p.type];
const trained = () => new Set([...S.sessions.filter(s => C.done(s).length).map(s => s.date), ...S.activities.filter(a => a.type !== 'descanso').map(a => a.date)]);

function recovery(d, p) {
  const out = [], near = [addDays(d, -1)];
  if (p.type === 'academia') {
    const groups = new Set(PLAN[p.workout].ex.map(e => e.group));
    const ids = new Set(PLAN[p.workout].ex.map(e => e.id));
    const hit = new Set(S.sessions.filter(s => (near.includes(s.date) || (s.date === d && !ids.has(s.exId))) && C.done(s).length >= 2 && groups.has(s.group)).map(s => s.group));
    if (hit.size) out.push(`Recuperação: ${[...hit].join(', ')} treinado(s) há menos de 48 h. Considere trocar o treino ou reduzir as séries.`);
  }
  if (p.type !== 'descanso' && S.activities.some(a => near.includes(a.date) && ['muay', 'luta'].includes(a.type) && a.intensity >= 4)) out.push('Luta intensa ontem: comece leve e reduza séries se o desempenho cair.');
  let streak = 0; const t = trained();
  while (t.has(addDays(d, -1 - streak))) streak++;
  if (streak >= 6) out.push(`${streak} dias seguidos de atividade: considere descansar.`);
  return out;
}
function deloadHint() {
  const weeks = new Set(S.sessions.filter(s => C.done(s).length).map(s => monday(s.date)));
  let n = 0; while (weeks.has(addDays(monday(today), -7 * (n + 1)))) n++;
  return n >= 7 ? `${n} semanas seguidas de musculação: faça uma semana leve (metade das séries).` : '';
}
function volumeAlerts() {
  const sets = {};
  S.sessions.filter(s => s.date > addDays(today, -7)).forEach(s => sets[s.group] = (sets[s.group] || 0) + C.done(s).length);
  return Object.entries(sets).filter(([, n]) => n > 22).map(([g, n]) => `Volume alto de ${g}: ${n} séries em 7 dias.`);
}

/* ---------- gráficos ---------- */
function chart(points, unit) {
  if (!points.length) return '<p class="muted">Sem registros ainda.</p>';
  const W = 340, H = 150, ys = points.map(p => p.y), lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
  const x = i => points.length === 1 ? W / 2 : 12 + i * (W - 24) / (points.length - 1);
  const y = v => hi === lo ? H / 2 : 26 + (hi - v) / span * (H - 50);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico em ${unit}">
  <polyline fill="none" stroke="#fff" stroke-width="2" points="${points.map((p, i) => x(i) + ',' + y(p.y)).join(' ')}"/>
  ${points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.y)}" r="3" fill="#fff"/>`).join('')}
  <text x="4" y="14">máx ${fmt(hi)} ${unit} · atual ${fmt(ys.at(-1))} ${unit}</text>
  <text x="4" y="${H - 4}">${br(points[0].d)}</text><text x="${W - 4}" y="${H - 4}" text-anchor="end">${br(points.at(-1).d)}</text></svg>`;
}
const card = (title, body) => `<section class="card">${title ? `<h2>${title}</h2>` : ''}${body}</section>`;
const stat = (v, l) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`;
const empty = '<p class="muted">Nada registrado ainda.</p>';

function prs() {
  return [...new Set(S.sessions.map(s => s.exId))].map(id => {
    const h = C.history(S.sessions, id);
    if (!h.length) return null;
    const best = h.reduce((a, b) => C.maxW(b) > C.maxW(a) ? b : a);
    return { id, name: best.name, w: C.maxW(best), date: best.date };
  }).filter(p => p && p.w > 0).sort((a, b) => b.date.localeCompare(a.date));
}
function recent(n) {
  const days = [...new Set([...S.sessions.filter(s => C.done(s).length), ...S.activities].map(x => x.date))].sort().reverse().slice(0, n);
  return days.map(d => {
    const s = S.sessions.filter(x => x.date === d && C.done(x).length), a = S.activities.filter(x => x.date === d);
    const parts = [s.length ? `${s.length} exercício(s), ${fmt(s.reduce((t, x) => t + C.volume(x), 0))} kg de volume` : '', ...a.map(x => TYPES[x.type])].filter(Boolean);
    return `<div class="row"><span>${br(d)}</span><span class="muted">${parts.join(' · ')}</span></div>`;
  }).join('') || empty;
}

/* ---------- telas ---------- */
const screens = {
  inicio() {
    const p = planFor(today), t = trained(), mon = monday(today);
    const next = [1, 2, 3, 4, 5, 6, 7].map(i => addDays(today, i)).find(d => planFor(d).type !== 'descanso');
    const bw = [...S.weights].sort((a, b) => a.id.localeCompare(b.id)), goal = meta('goals')?.weight;
    const last28 = [...t].filter(d => d > addDays(today, -28) && d <= today).length;
    const main = PLAN.flatMap(w => w.ex).filter(e => e.min <= 4).map(e => ({ e, h: C.history(S.sessions, e.id) })).filter(x => x.h.length);
    const alerts = [...recovery(today, p), deloadHint(), ...volumeAlerts()].filter(Boolean);
    return card('Treino de hoje', `<p class="big">${label(p)}</p><button class="primary" data-go="${['academia'].includes(p.type) ? 'treino' : p.type === 'descanso' ? 'treino' : 'atividades'}" data-type="${p.type}">${p.type === 'academia' ? 'Começar treino' : p.type === 'descanso' ? 'Trocar atividade' : 'Registrar atividade'}</button>`)
      + alerts.map(a => `<p class="alert">${a}</p>`).join('')
      + card('Próxima atividade', next ? `<p>${WD[day(next).getDay()]}, ${br(next)}: <b>${label(planFor(next))}</b></p>` : empty)
      + card('Semana', `<div class="week">${[0, 1, 2, 3, 4, 5, 6].map(i => { const d = addDays(mon, i); return `<button data-pick="${d}" class="${t.has(d) ? 'did' : ''} ${d === today ? 'now' : ''}"><span>${WD[day(d).getDay()]}</span><b>${day(d).getDate()}</b><i>${t.has(d) ? '✓' : ''}</i></button>`; }).join('')}</div>`)
      + card('Frequência', `<div class="stats">${stat([...t].filter(d => d >= mon && d <= today).length, 'dias nesta semana')}${stat(fmt(last28 / 4), 'média semanal (28 dias)')}</div>`)
      + card('Peso corporal', `<div class="stats">${stat(bw.length ? fmt(bw.at(-1).kg) + ' kg' : '—', 'atual')}${stat(goal ? fmt(goal) + ' kg' : '—', 'meta')}</div>${bw.length && goal ? `<p class="muted">Faltam ${fmt(Math.abs(goal - bw.at(-1).kg))} kg.</p>` : ''}<button data-go="perfil">Registrar peso ou meta</button>`)
      + card('Evolução de força', main.map(({ e, h }) => `<div class="row"><span>${e.name}</span><span>${fmt(C.maxW(h[0]))} → <b>${fmt(C.maxW(h.at(-1)))} kg</b></span></div>`).join('') || empty)
      + card('Recordes pessoais', prs().slice(0, 5).map(r => `<div class="row"><span>${esc(r.name)}</span><b>${fmt(r.w)} kg</b></div>`).join('') || empty)
      + card('Histórico recente', recent(5));
  },

  treino() {
    const p = planFor(date);
    let html = card('', `<label>Data<input type="date" id="date" value="${date}" max="${addDays(today, 30)}"></label>
      <label>Atividade do dia<select id="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${k === p.type ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      ${p.type === 'academia' ? `<label>Ficha<select id="workout">${PLAN.map((w, i) => `<option value="${i}" ${i === p.workout ? 'selected' : ''}>${w.day}: ${w.title}</option>`).join('')}</select></label>` : ''}`)
      + recovery(date, p).map(a => `<p class="alert">${a}</p>`).join('');
    if (p.type !== 'academia') return html + card('', p.type === 'descanso' ? '<p>Dia de descanso.</p>' : `<button class="primary" data-go="atividades" data-type="${p.type}">Registrar ${TYPES[p.type]}</button>`);
    if (date > today) return html + card('', '<p class="muted">Data futura: a ficha fica planejada. O registro abre no dia.</p>' + PLAN[p.workout].ex.map(e => `<div class="row"><span>${e.name}</span><span class="muted">${e.sets}×${e.min}–${e.max}</span></div>`).join(''));
    return html + `<p class="muted">Aqueça antes. Pare com 1–2 repetições de folga. Cada série é salva ao tocar em ✓.</p>` + PLAN[p.workout].ex.map(exercise).join('');
  },

  evolucao() {
    const ids = [...new Set(S.sessions.filter(s => C.done(s).length).map(s => s.exId))];
    if (!ids.length) return card('Evolução', '<p class="muted">Conclua a primeira série para ver gráficos, recordes e comparações.</p>');
    if (!ids.includes(picked)) picked = ids[0];
    const h = C.history(S.sessions, picked), ex = EX.get(picked);
    const series = f => h.map(s => ({ d: s.date, y: f(s) }));
    const sum = (a, b) => { const l = S.sessions.filter(s => s.date >= a && s.date <= b); return { vol: l.reduce((t, s) => t + C.volume(s), 0), sets: l.reduce((t, s) => t + C.done(s).length, 0), days: new Set(l.filter(s => C.done(s).length).map(s => s.date)).size }; };
    const cmp = (title, cur, prev) => card(title, `<table><tr><th></th><th>Atual</th><th>Anterior</th></tr>${[['Volume (kg)', 'vol'], ['Séries', 'sets'], ['Dias', 'days']].map(([l, k]) => `<tr><td>${l}</td><td>${fmt(cur[k])}</td><td>${fmt(prev[k])}</td></tr>`).join('')}</table>`);
    const mon = monday(today), m1 = today.slice(0, 8) + '01', pm1 = addDays(m1, -1).slice(0, 8) + '01';
    const groups = {};
    S.sessions.filter(s => s.date >= mon).forEach(s => groups[s.group] = (groups[s.group] || 0) + C.done(s).length);
    return card('', `<label>Exercício<select id="exsel">${ids.map(i => `<option value="${esc(i)}" ${i === picked ? 'selected' : ''}>${esc(C.history(S.sessions, i).at(-1).name)}</option>`).join('')}</select></label>
      <div class="stats">${stat(fmt(Math.max(...h.map(C.maxW))) + ' kg', 'maior carga (recorde)')}${stat(fmt(Math.max(...h.map(C.e1rm))) + ' kg', '1RM estimado')}</div>
      ${ex ? `<p>${C.suggest(ex, h).text}</p>` : ''}`)
      + card('Maior carga', chart(series(C.maxW), 'kg')) + card('Repetições totais', chart(series(C.reps), 'reps')) + card('Volume', chart(series(C.volume), 'kg'))
      + cmp('Semana', sum(mon, today), sum(addDays(mon, -7), addDays(mon, -1)))
      + cmp('Mês', sum(m1, today), sum(pm1, addDays(m1, -1)))
      + `<p class="muted">A semana e o mês atuais ainda estão em andamento.</p>`
      + card('Séries por músculo nesta semana', Object.entries(groups).map(([g, n]) => `<div class="row"><span>${esc(g)}</span><b>${n}</b></div>`).join('') || empty)
      + card('Histórico completo', [...h].reverse().map(s => `<div class="hist"><div class="row"><b>${br(s.date)}</b><button class="link" data-delsession="${esc(s.id)}">Excluir</button></div><p>${C.done(s).map(x => `${fmt(x.w)} kg × ${x.r}`).join(' · ')}</p><p class="muted">Descanso programado ${s.rest}s${s.notes ? ' · ' + esc(s.notes) : ''}</p></div>`).join(''));
  },

  atividades() {
    const run = actType === 'corrida', fight = actType === 'muay' || actType === 'luta';
    const runs = S.activities.filter(a => a.type === 'corrida').sort((a, b) => a.date.localeCompare(b.date));
    const g = meta('goals') || {};
    const five = runs.filter(r => r.km >= 5);
    const form = `<form id="act"><label>Tipo<select id="acttype">${['corrida', 'muay', 'luta', 'outra'].map(k => `<option value="${k}" ${k === actType ? 'selected' : ''}>${TYPES[k]}</option>`).join('')}</select></label>
      <label>Data<input type="date" name="date" value="${today}" max="${today}" required></label>
      ${run ? `<label>Distância (km)<input name="km" inputmode="decimal" required></label><label>Tempo (mm:ss ou h:mm:ss)<input name="time" placeholder="30:00" required></label>`
        : `<label>${fight ? 'Modalidade' : 'Nome da atividade'}<input name="name" value="${actType === 'muay' ? 'Muay Thai' : ''}" required></label><label>Duração (min)<input name="min" inputmode="numeric" required></label><label>Intensidade<select name="intensity">${['Muito leve', 'Leve', 'Moderada', 'Forte', 'Máxima'].map((t, i) => `<option value="${i + 1}" ${i === 2 ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`}
      <label>Observações<textarea name="notes"></textarea></label><button class="primary">Salvar</button></form>`;
    const list = [...S.activities].sort((a, b) => b.date.localeCompare(a.date)).map(a => `<div class="hist"><div class="row"><b>${br(a.date)} · ${a.type === 'corrida' ? 'Corrida' : esc(a.name)}</b><button class="link" data-delact="${esc(a.id)}">Excluir</button></div><p>${a.type === 'corrida' ? `${fmt(a.km)} km em ${clock(a.sec)} · ${clock(a.sec / a.km)}/km` : `${a.min} min · intensidade ${a.intensity}/5`}</p>${a.notes ? `<p class="muted">${esc(a.notes)}</p>` : ''}</div>`).join('');
    return card('Nova atividade', form)
      + card('Meta de corrida', `<div class="stats">${stat(g.run ? clock(g.run) : '—', 'meta nos 5 km')}${stat(five.length ? clock(Math.min(...five.map(r => r.sec / r.km * 5))) : '—', 'melhor 5 km (pelo ritmo)')}</div><form id="rungoal"><label>Tempo-alvo nos 5 km<input name="time" placeholder="28:00" required></label><button>Salvar meta</button></form>`)
      + card('Ritmo (min/km, menor é melhor)', chart(runs.map(r => ({ d: r.date, y: r.sec / r.km / 60 })), 'min'))
      + card('Distância', chart(runs.map(r => ({ d: r.date, y: r.km })), 'km'))
      + card('Histórico', list || empty);
  },

  desafio() {
    if (!CHALLENGES.length) return card('Desafio', '<p class="muted">Nenhum desafio cadastrado.</p>');
    const c = CHALLENGES.find(x => x.id === (meta('desafio') || CHALLENGES[0].id)) || CHALLENGES[0];
    const runs = new Map(S.activities.filter(a => a.type === 'corrida').map(a => [a.date, a]));
    const rows = c.days.map(d => {
      const r = runs.get(d.date);
      const rest = d.km === 0;
      const hit = rest ? true : !!(r && r.km >= d.km);
      const future = d.date > today;
      return { ...d, rest, hit, future, done: !!r };
    });
    const past = rows.filter(r => !r.future);
    const metaDays = past.filter(r => !r.rest);
    const hits = metaDays.filter(r => r.hit).length;
    const totalKm = c.days.reduce((t, d) => t + d.km, 0);
    const runKm = rows.reduce((t, r) => t + (runs.get(r.date)?.km || 0), 0);
    const idx = metaDays.length ? Math.round(hits / metaDays.length * 100) : 0;
    let streak = 0;
    for (let i = past.length - 1; i >= 0 && past[i].hit; i--) streak++;
    const todayRow = rows.find(r => r.date === today);
    return card(c.title, `${todayRow ? `<p class="big">${todayRow.rest ? 'Hoje: descanso' : `Hoje: ${fmt(todayRow.km)} km`}</p>
        ${!todayRow.rest ? `<button class="primary" data-go="atividades" data-type="corrida">Registrar corrida de hoje</button>` : ''}` : '<p class="muted">Desafio fora do período.</p>'}`)
      + card('Índice de cumprimento', `<div class="stats">${stat(idx + '%', 'metas batidas até hoje')}${stat(streak, 'dias seguidos batendo a meta')}</div><div class="bar"><i style="width:${idx}%"></i></div>`)
      + card('Quilômetros', `<div class="stats">${stat(fmt(runKm), 'km corridos')}${stat(fmt(totalKm), 'km planejados no mês')}</div>`)
      + card('Evolução (planejado × corrido)', chart(rows.filter(r => !r.future).map(r => ({ d: r.date, y: runs.get(r.date)?.km || 0 })), 'km'))
      + card('Calendário', `<div class="week chal">${rows.map(r => `<button data-pick-run="${r.date}" class="${r.future ? '' : r.hit ? 'did' : r.rest ? '' : 'miss'}"><span>${day(r.date).getDate()}</span><b>${r.rest ? '—' : fmt(r.km)}</b><i>${r.future ? '' : r.rest ? '' : r.hit ? '✓' : '✕'}</i></button>`).join('')}</div>
        <p class="muted">✓ meta batida · ✕ meta não batida · — dia de descanso</p>`);
  },
cofre() {
    const ym = today.slice(0, 7);
    const rendaBase = meta('renda')?.valor || 0;
    const incomeMonth = S.income.filter(e => e.date.slice(0, 7) === ym);
    const rendaExtra = incomeMonth.reduce((t, e) => t + e.amount, 0);
    const renda = rendaBase + rendaExtra;
    const billsMonth = S.bills.filter(b => b.due.slice(0, 7) === ym);
    const pagas = billsMonth.filter(b => b.paid).reduce((t, b) => t + b.amount, 0);
    const pendentes = billsMonth.filter(b => !b.paid).reduce((t, b) => t + b.amount, 0);
    const expMonth = S.expenses.filter(e => e.date.slice(0, 7) === ym);
    const gastoDia = expMonth.reduce((t, e) => t + e.amount, 0);
    const gastos = pagas + gastoDia, sobra = renda - gastos;
    const porCategoria = {};
    expMonth.forEach(e => porCategoria[e.category] = (porCategoria[e.category] || 0) + e.amount);
    const bills = [...S.bills].sort((a, b) => a.due.localeCompare(b.due));
    const exps = [...S.expenses].sort((a, b) => b.date.localeCompare(a.date));
    const incs = [...S.income].sort((a, b) => b.date.localeCompare(a.date));
    const purch = [...S.purchases].sort((a, b) => (a.bought - b.bought) || PRI.indexOf(b.priority) - PRI.indexOf(a.priority));
    const plannedTotal = S.purchases.filter(p => !p.bought).reduce((t, p) => t + p.price, 0);
    const savings = [...S.savings].sort((a, b) => a.name.localeCompare(b.name));
    return card('Resumo do mês', `<div class="stats">${stat(renda ? 'R$ ' + fmt(renda) : '—', 'renda do mês')}${stat('R$ ' + fmt(gastos), 'gastos no mês')}</div>
        <div class="stats">${stat((sobra >= 0 ? 'R$ ' + fmt(sobra) : '-R$ ' + fmt(-sobra)), 'sobra estimada')}${stat('R$ ' + fmt(pendentes), 'contas pendentes')}</div>
        <form id="incomeform"><label>Renda mensal fixa (R$)<input name="valor" inputmode="decimal" value="${rendaBase ? fmt(rendaBase) : ''}"></label><button>Salvar renda fixa</button></form>`)
      + card('Renda extra do mês', `<p class="muted">Some ao valor mensal: freelas, vendas, extras etc. Total extra este mês: R$ ${fmt(rendaExtra)}.</p>
        <form id="extraincomeform"><label>Valor (R$)<input name="amount" inputmode="decimal" required></label><label>Data<input type="date" name="date" value="${today}" max="${today}" required></label><label>Observações<input name="notes"></label><button class="primary">Adicionar renda extra</button></form>`
        + incs.slice(0, 10).map(e => `<div class="row"><span>${br(e.date)}${e.notes ? ' · ' + esc(e.notes) : ''}</span><span>R$ ${fmt(e.amount)} <button class="link" data-delincome="${e.id}">Excluir</button></span></div>`).join(''))
      + card('Nova meta de economia', `<form id="savingform"><label>Nome<input name="name" required></label><label>Valor alvo (R$) — deixe em branco se preencher depósito × quantidade<input name="target" inputmode="decimal"></label><label>Valor sugerido por depósito (R$)<input name="deposit" inputmode="decimal"></label><label>Quantidade de depósitos planejada<input name="count" inputmode="numeric"></label><button class="primary">Criar meta</button></form>`)
      + card('Metas', savings.map(g => {
        const deps = S.deposits.filter(d => d.savingsId === g.id).sort((a, b) => a.date.localeCompare(b.date));
        const saved = deps.reduce((t, d) => t + d.amount, 0);
        const remaining = Math.max(0, g.target - saved), pct = g.target ? Math.min(100, Math.round(saved / g.target * 100)) : 0;
        return `<details class="card goal" ${openSaving === g.id ? 'open' : ''} data-saving="${g.id}">
          <summary><span><b>${esc(g.name)}</b><small>R$ ${fmt(saved)} de R$ ${fmt(g.target)} · faltam R$ ${fmt(remaining)}</small></span></summary>
          <div class="bar"><i style="width:${pct}%"></i></div>
          <p class="muted">${pct}% concluído · ${deps.length} depósito(s)${g.count ? ' de ' + g.count + ' planejados' : ''}${g.deposit ? ' · sugestão: R$ ' + fmt(g.deposit) + ' por depósito' : ''}</p>
          <form class="depform" data-savingform="${g.id}"><label>Depósito (R$)<input name="amount" inputmode="decimal" value="${g.deposit ? fmt(g.deposit) : ''}" required></label><label>Data<input type="date" name="date" value="${today}" max="${today}" required></label><button class="primary">Registrar depósito</button></form>
          ${deps.length ? '<p class="muted">Últimos depósitos</p>' + deps.slice(-5).reverse().map(d => `<div class="row"><span>${br(d.date)}</span><span>R$ ${fmt(d.amount)} <button class="link" data-deldeposit="${d.id}">Excluir</button></span></div>`).join('') : ''}
          <button class="link" data-delsaving="${g.id}">Excluir meta</button>
        </details>`;
      }).join('') || empty)
      + card('Nova conta a pagar', `<form id="billform"><label>Nome<input name="name" required></label><label>Valor (R$)<input name="amount" inputmode="decimal" required></label><label>Vencimento<input type="date" name="due" value="${today}" required></label><button class="primary">Adicionar conta</button></form>`)
      + card('Contas a pagar', bills.map(b => {
        const late = !b.paid && b.due < today;
        return `<div class="hist ${late ? 'overdue' : ''}"><div class="row"><b>${esc(b.name)}</b><span>R$ ${fmt(b.amount)}</span></div><div class="row"><span class="muted">${b.paid ? 'Paga' : late ? 'Atrasada' : 'Vence'} em ${br(b.due)}</span><span><button class="link" data-paybill="${b.id}">${b.paid ? 'Reabrir' : 'Pagar'}</button> <button class="link" data-delbill="${b.id}">Excluir</button></span></div></div>`;
      }).join('') || empty)
      + card('Nova despesa', `<form id="expenseform"><label>Valor (R$)<input name="amount" inputmode="decimal" required></label><label>Categoria<select name="category">${CATS.map(c => `<option>${c}</option>`).join('')}</select></label><label>Data<input type="date" name="date" value="${today}" max="${today}" required></label><label>Observações<input name="notes"></label><button class="primary">Lançar despesa</button></form>`)
      + card('Gastos do mês por categoria', Object.entries(porCategoria).map(([c, v]) => `<div class="row"><span>${esc(c)}</span><b>R$ ${fmt(v)}</b></div>`).join('') || empty)
      + card('Despesas recentes', exps.slice(0, 15).map(e => `<div class="row"><span>${br(e.date)} · ${esc(e.category)}${e.notes ? ' · ' + esc(e.notes) : ''}</span><span>R$ ${fmt(e.amount)} <button class="link" data-delexpense="${e.id}">Excluir</button></span></div>`).join('') || empty)
      + card('Nova compra planejada', `<form id="purchaseform"><label>Item<input name="name" required></label><label>Preço estimado (R$)<input name="price" inputmode="decimal" required></label><label>Prioridade<select name="priority">${PRI.map(p => `<option ${p === 'Média' ? 'selected' : ''}>${p}</option>`).join('')}</select></label><button class="primary">Adicionar</button></form>`)
      + card('Compras planejadas', `<p class="muted">Total não comprado: R$ ${fmt(plannedTotal)}</p>` + purch.map(p => `<div class="row ${p.bought ? 'muted' : ''}"><span>${esc(p.name)} <small>(${p.priority})</small></span><span>R$ ${fmt(p.price)} <button class="link" data-buy="${p.id}">${p.bought ? 'Desfazer' : 'Comprado'}</button> <button class="link" data-delpurchase="${p.id}">Excluir</button></span></div>`).join('') || empty);
  },
    obrigacoes() {
    const order = p => PRI.indexOf(p);
    const pend = S.tasks.filter(t => !t.done).sort((a, b) => order(b.priority) - order(a.priority) || (a.due || '9999').localeCompare(b.due || '9999'));
    const done = [...S.tasks.filter(t => t.done)].sort((a, b) => (b.doneDate || '').localeCompare(a.doneDate || '')).slice(0, 10);
    const row = (t, action) => `<div class="hist"><div class="row"><b>${esc(t.name)}</b><span class="muted">${esc(t.category)}</span></div>
        ${t.due || t.notes ? `<p class="muted">${t.due ? 'Prazo: ' + br(t.due) + (t.due < today && !t.done ? ' · atrasada' : '') : ''}${t.due && t.notes ? ' · ' : ''}${esc(t.notes || '')}</p>` : ''}
        <div class="row"><span class="muted">Prioridade: ${t.priority}</span><span>${action}</span></div></div>`;
    return card('Nova obrigação', `<form id="taskform"><label>O que precisa ser feito<input name="name" required></label>
        <label>Categoria<select name="category">${TASKCATS.map(c => `<option>${c}</option>`).join('')}</select></label>
        <label>Prioridade<select name="priority">${PRI.map(p => `<option ${p === 'Média' ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
        <label>Prazo (opcional)<input type="date" name="due"></label>
        <label>Observações<textarea name="notes"></textarea></label>
        <button class="primary">Adicionar</button></form>`)
      + card(`Pendentes (${pend.length})`, pend.map(t => row(t, `<button data-dotask="${t.id}">Concluir</button> <button class="link" data-deltask="${t.id}">Excluir</button>`)).join('') || '<p class="muted">Nada pendente. 🎉</p>')
      + card('Concluídas recentemente', done.map(t => row(t, `<button class="link" data-dotask="${t.id}">Reabrir</button> <button class="link" data-deltask="${t.id}">Excluir</button>`)).join('') || empty);
  },
    perfil() {
    const g = meta('goals') || {}, bw = [...S.weights].sort((a, b) => a.id.localeCompare(b.id));
    const last = meta('backup')?.at;
    const profs = db.profiles(), active = db.activeProfile();
    return card('Perfis', `<p class="muted">Cada perfil guarda os próprios dados neste aparelho, separados dos outros — ninguém vê o treino ou o Cofre de outro perfil. Útil se mais alguém (como o Gustavo) também quiser usar o TITAN aqui.</p>
        <div class="profiles">${profs.map(p => `<button data-profile="${esc(p)}" class="${p === active ? 'did' : ''}">${esc(p)}</button>`).join('')}</div>
        <form id="newprofile"><label>Novo perfil<input name="name" placeholder="Nome" required></label><button>Criar perfil</button></form>`)
      + card('Peso corporal', `<form id="bw"><label>Data<input type="date" name="date" value="${today}" max="${today}" required></label><label>Peso (kg)<input name="kg" inputmode="decimal" required></label><button class="primary">Salvar peso</button></form>
      <form id="wgoal"><label>Meta de peso (kg)<input name="kg" inputmode="decimal" value="${g.weight ? fmt(g.weight) : ''}" required></label><button>Salvar meta</button></form>
      ${chart(bw.map(w => ({ d: w.id, y: w.kg })), 'kg')}${[...bw].reverse().map(w => `<div class="row"><span>${br(w.id)} · ${fmt(w.kg)} kg</span><button class="link" data-delw="${esc(w.id)}">Excluir</button></div>`).join('')}`)
      + card('Backup', `<p>Último backup: <b>${last ? br(last) : 'nunca'}</b></p><button class="primary" id="export">Exportar backup</button><button id="csv">Exportar planilha (CSV)</button><label class="file">Restaurar backup<input type="file" id="import" accept=".json,application/json"></label><p class="muted">Salve o arquivo no iCloud Drive toda semana. Restaurar mescla os dados sem duplicar e sem apagar. O backup é só do perfil ativo.</p>`)
      + card('Privacidade', '<p class="muted">Os registros ficam somente neste aparelho. Não há conta, servidor nem rastreamento. O backup não é criptografado: guarde-o em local seu.</p>');
  },
};

function exercise(e) {
  const rec = S.sessions.find(s => s.id === date + '|' + e.id);
  const h = C.history(S.sessions, e.id).filter(s => s.date < date);
  const prev = h.at(-1), sg = C.suggest(e, h);
  const n = Math.max(e.sets, rec?.sets.length || 0);
  const count = rec ? C.done(rec).length : 0;
  const rows = Array.from({ length: n }, (_, i) => {
    const x = rec?.sets[i] || {};
    const w = x.w ?? rec?.sets[i - 1]?.w ?? sg.w ?? '';
    return `<div class="set ${x.done ? 'ok' : ''}" data-i="${i}"><span>${i + 1}</span><input class="w" inputmode="decimal" aria-label="Carga da série ${i + 1}" placeholder="kg" value="${w === '' ? '' : String(w).replace('.', ',')}" ${x.done ? 'readonly' : ''}><input class="r" inputmode="numeric" aria-label="Repetições da série ${i + 1}" placeholder="${e.min}–${e.max}" value="${x.r ?? ''}" ${x.done ? 'readonly' : ''}><button data-set="${i}" aria-label="${x.done ? 'Desfazer' : 'Concluir'} série ${i + 1}">✓</button></div>`;
  }).join('');
  return `<details class="card ex" data-ex="${e.id}" ${openEx === e.id ? 'open' : ''}><summary><img src="${e.id}-0.jpg" alt="" loading="lazy"><span><b>${e.name}</b><small>${e.sets}×${e.min}–${e.max} · ${clock(e.rest)} · ${count}/${e.sets} feitas</small></span></summary>
    <div class="demo"><img src="${e.id}-0.jpg" alt="${e.name}: posição inicial" loading="lazy"><img src="${e.id}-1.jpg" alt="${e.name}: posição final" loading="lazy"></div>
    <p>Anterior: <b>${prev ? C.done(prev).map(x => `${fmt(x.w)}×${x.r}`).join(', ') : '—'}</b></p>
    <p>Sugerida: <b>${sg.w === null ? '—' : fmt(sg.w) + ' kg'}</b><br><span class="muted">${sg.text}</span></p>
    <div class="set head"><span>#</span><span>Carga (kg)</span><span>Reps</span><span></span></div>${rows}
    <button data-extra>Adicionar série</button>
    <label>Observações<textarea class="notes">${esc(rec?.notes)}</textarea></label></details>`;
}
const record = e => S.sessions.find(s => s.id === date + '|' + e.id) || { id: date + '|' + e.id, date, exId: e.id, name: e.name, group: e.group, rest: e.rest, sets: [], notes: '' };

/* ---------- cronômetro ---------- */
let end = 0, tick, audio;
function startTimer(sec) {
  audio ||= new (window.AudioContext || window.webkitAudioContext)();
  audio.resume();
  end = Date.now() + sec * 1000; $('#timer').hidden = false; clearInterval(tick); tick = setInterval(paint, 250); paint();
}
function paint() {
  const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
  $('#left').textContent = left ? 'Descanso ' + clock(left) : 'Descanso terminado';
  if (!left) {
    clearInterval(tick);
    const o = audio.createOscillator(); o.frequency.value = 880; o.connect(audio.destination); o.start(); o.stop(audio.currentTime + .6);
  }
}
$('#plus').onclick = () => { end = Math.max(end, Date.now()) + 30000; clearInterval(tick); tick = setInterval(paint, 250); paint(); };
$('#skip').onclick = () => { clearInterval(tick); $('#timer').hidden = true; };

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(t.h); t.h = setTimeout(() => t.hidden = true, 3500); }
function render(keep) {
  const y = scrollY;
  view.innerHTML = screens[tab]();
  $('#title').textContent = { inicio: 'Início', treino: 'Treinamento', evolucao: 'Evolução', atividades: 'Atividades', desafio: 'Desafio', cofre: 'Cofre', obrigacoes: 'Obrigações', perfil: 'Perfil' }[tab];
  document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab));
  scrollTo(0, keep ? y : 0);
}
function download(name, text, type) {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] });
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return Promise.resolve();
}
function parseTime(s) {
  if (!/^(\d+:)?\d{1,3}:[0-5]\d$/.test(s.trim())) return null;
  return s.trim().split(':').reduce((a, p) => a * 60 + +p, 0) || null;
}

/* ---------- eventos ---------- */
document.addEventListener('click', async ev => {
  const b = ev.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.tab) { tab = d.tab; if (tab === 'treino') date = today; return render(); }
  if (d.go) { tab = d.go; if (tab === 'treino') date = today; if (d.type && d.type !== 'academia' && d.type !== 'descanso') actType = d.type; return render(); }
  if (d.pick) { date = d.pick; tab = 'treino'; return render(); }
  if (d.pickRun) { actType = 'corrida'; tab = 'atividades'; render(); const f = $('#act [name=date]'); if (f) f.value = d.pickRun; return; }
  const box = b.closest('.ex');
  if (box) {
    const e = EX.get(box.dataset.ex), rec = structuredClone(record(e)); openEx = e.id;
    if (d.extra !== undefined) { const n = box.querySelectorAll('.set:not(.head)').length; while (rec.sets.length <= n) rec.sets.push({ done: false }); await save('sessions', rec); return render(true); }
    if (d.set !== undefined) {
      const i = +d.set, row = b.closest('.set');
      const w = num(row.querySelector('.w').value), r = num(row.querySelector('.r').value);
      const was = rec.sets[i]?.done;
      if (!was && (w === null || !Number.isInteger(r) || r < 1)) return toast('Preencha a carga (0 se for só o peso do corpo) e as repetições.');
      while (rec.sets.length <= i) rec.sets.push({ done: false });
      rec.sets[i] = was ? { ...rec.sets[i], done: false } : { w, r, done: true, ts: Date.now() };
      await save('sessions', rec);
      if (!was && date === today) startTimer(e.rest);
      if (!was && C.done(rec).length === e.sets) toast('Exercício concluído e salvo.');
      return render(true);
    }
  }
  if (d.delsession && confirm('Excluir este registro? Não dá para desfazer.')) { await db.del('sessions', d.delsession); await load(); return render(true); }
  if (d.delact && confirm('Excluir esta atividade?')) { await db.del('activities', d.delact); await load(); return render(true); }
  if (d.delw && confirm('Excluir este peso?')) { await db.del('weights', d.delw); await load(); return render(true); }
  if (d.paybill) { const b = S.bills.find(x => x.id === d.paybill); await save('bills', { ...b, paid: !b.paid }); return render(true); }
  if (d.delbill && confirm('Excluir esta conta?')) { await db.del('bills', d.delbill); await load(); return render(true); }
  if (d.delexpense && confirm('Excluir esta despesa?')) { await db.del('expenses', d.delexpense); await load(); return render(true); }
  if (d.buy) { const pu = S.purchases.find(x => x.id === d.buy); await save('purchases', { ...pu, bought: !pu.bought }); return render(true); }
  if (d.delpurchase && confirm('Excluir este item?')) { await db.del('purchases', d.delpurchase); await load(); return render(true); }
  if (d.delincome && confirm('Excluir esta renda extra?')) { await db.del('income', d.delincome); await load(); return render(true); }
  if (d.deldeposit && confirm('Excluir este depósito?')) { await db.del('deposits', d.deldeposit); await load(); return render(true); }
  if (d.delsaving && confirm('Excluir esta meta e todos os depósitos dela? Não dá para desfazer.')) {
    for (const dep of S.deposits.filter(x => x.savingsId === d.delsaving)) await db.del('deposits', dep.id);
    await db.del('savings', d.delsaving); await load(); return render(true);
  }
  if (d.dotask) { const t = S.tasks.find(x => x.id === d.dotask); await save('tasks', { ...t, done: !t.done, doneDate: !t.done ? today : null }); return render(true); }
  if (d.deltask && confirm('Excluir esta obrigação?')) { await db.del('tasks', d.deltask); await load(); return render(true); }
  if (d.profile && d.profile !== db.activeProfile() && confirm(`Trocar para o perfil "${d.profile}"? Os dados de cada perfil ficam separados.`)) {
    db.switchProfile(d.profile); location.reload();
  }
  if (b.id === 'export') {
    try { await download(`titan-backup-${today}.json`, JSON.stringify(await db.exportData()), 'application/json'); } catch { return toast('Exportação cancelada.'); }
    await save('meta', { id: 'backup', at: today }); return render(true);
  }
  if (b.id === 'csv') {
    const q = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const rows = [['data', 'exercicio', 'grupo', 'serie', 'carga_kg', 'repeticoes', 'descanso_s', 'observacoes']];
    [...S.sessions].sort((a, b) => a.date.localeCompare(b.date)).forEach(s => C.done(s).forEach((x, i) => rows.push([s.date, s.name, s.group, i + 1, String(x.w).replace('.', ','), x.r, s.rest, s.notes])));
    try { await download(`titan-cargas-${today}.csv`, '\ufeff' + rows.map(r => r.map(q).join(';')).join('\n'), 'text/csv'); } catch { toast('Exportação cancelada.'); }
  }
});
document.addEventListener('change', async ev => {
  const t = ev.target;
  if (t.id === 'date') { if (t.value) date = t.value; return render(); }
  if (t.id === 'type' || t.id === 'workout') {
    const p = planFor(date), type = $('#type').value;
    await save('meta', { id: 'plan:' + date, type, workout: $('#workout') ? +$('#workout').value : p.workout ?? Math.min(4, Math.max(0, day(date).getDay() - 1)), custom: type === 'corrida' });
    return render(true);
  }
  if (t.id === 'exsel') { picked = t.value; return render(true); }
  if (t.id === 'acttype') { actType = t.value; return render(true); }
  if (t.classList.contains('notes')) {
    const e = EX.get(t.closest('.ex').dataset.ex); openEx = e.id;
    return save('sessions', { ...record(e), notes: t.value });
  }
  // guarda carga/repetições digitadas antes mesmo de concluir a série
  if (t.matches('.set input')) {
    const e = EX.get(t.closest('.ex').dataset.ex), i = +t.closest('.set').dataset.i, rec = structuredClone(record(e));
    while (rec.sets.length <= i) rec.sets.push({ done: false });
    const v = num(t.value);
    if (v === null) delete rec.sets[i][t.className]; else rec.sets[i][t.className] = v;
    return save('sessions', rec);
  }
  if (t.id === 'import' && t.files[0]) {
    try { const n = await db.importData(JSON.parse(await t.files[0].text())); await load(); toast(`${n} registro(s) restaurado(s).`); render(); }
    catch (e) { toast(e instanceof SyntaxError ? 'Arquivo inválido.' : e.message); }
  }
});
document.addEventListener('toggle', ev => {
  if (ev.target.matches('.ex') && ev.target.open) openEx = ev.target.dataset.ex;
  if (ev.target.matches('.goal') && ev.target.open) openSaving = ev.target.dataset.saving;
}, true);
document.addEventListener('submit', async ev => {
  ev.preventDefault();
  const f = ev.target, v = Object.fromEntries(new FormData(f)), goals = meta('goals') || { id: 'goals' };
  if (f.id === 'bw' || f.id === 'wgoal') {
    const kg = num(v.kg); if (!kg) return toast('Peso inválido.');
    if (f.id === 'bw') await save('weights', { id: v.date, kg }); else await save('meta', { ...goals, weight: kg });
  }
  if (f.id === 'rungoal') { const s = parseTime(v.time); if (!s) return toast('Use o formato 28:00.'); await save('meta', { ...goals, run: s }); }
  if (f.id === 'incomeform') { const valor = num(v.valor) ?? 0; await save('meta', { id: 'renda', valor }); }
  if (f.id === 'billform') {
    const amount = num(v.amount); if (!amount) return toast('Valor inválido.');
    await save('bills', { id: uid(), name: v.name.trim(), amount, due: v.due, paid: false });
  }
  if (f.id === 'expenseform') {
    const amount = num(v.amount); if (!amount) return toast('Valor inválido.');
    await save('expenses', { id: uid(), amount, category: v.category, date: v.date, notes: v.notes });
  }
  if (f.id === 'purchaseform') {
    const price = num(v.price); if (!price) return toast('Preço inválido.');
    await save('purchases', { id: uid(), name: v.name.trim(), price, priority: v.priority, bought: false });
  }
  if (f.id === 'extraincomeform') {
    const amount = num(v.amount); if (!amount) return toast('Valor inválido.');
    await save('income', { id: uid(), amount, date: v.date, notes: v.notes });
  }
  if (f.id === 'savingform') {
    const target = num(v.target), deposit = num(v.deposit), count = +v.count || null;
    const finalTarget = target || (deposit && count ? deposit * count : null);
    if (!finalTarget) return toast('Informe o valor alvo, ou o depósito e a quantidade.');
    await save('savings', { id: uid(), name: v.name.trim(), target: finalTarget, deposit: deposit || null, count });
  }
  if (f.classList.contains('depform')) {
    const amount = num(v.amount); if (!amount) return toast('Valor inválido.');
    openSaving = f.dataset.savingform;
    await save('deposits', { id: uid(), savingsId: f.dataset.savingform, date: v.date, amount });
  }
  if (f.id === 'newprofile') {
    const list = db.addProfile(v.name);
    if (list.length && v.name.trim() && confirm(`Perfil "${v.name.trim()}" criado. Trocar para ele agora?`)) { db.switchProfile(v.name.trim()); location.reload(); return; }
  }
  if (f.id === 'taskform') {
    if (!v.name.trim()) return toast('Descreva a obrigação.');
    await save('tasks', { id: uid(), name: v.name.trim(), category: v.category, priority: v.priority, due: v.due || null, done: false, notes: v.notes });
  }
  if (f.id === 'act') {
    const a = { id: uid(), type: actType, date: v.date, notes: v.notes };
    if (actType === 'corrida') { a.km = num(v.km); a.sec = parseTime(v.time); if (!a.km || !a.sec) return toast('Confira a distância e o tempo (ex.: 30:00).'); }
    else { a.name = v.name.trim(); a.min = num(v.min); a.intensity = +v.intensity; if (!a.name || !a.min) return toast('Confira o nome e a duração.'); }
    await save('activities', a);
  }
  toast('Salvo.'); render(true);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const n = iso(new Date());
  if (n !== today) { if (date === today) date = n; today = n; render(); }
});

// Sugestões iniciais a partir das suas anotações (edite ou exclua o que não fizer mais sentido).
// Grava direto no banco (sem recarregar tudo a cada item) para terminar antes de qualquer
// interação — uma semeadura lenta podia deixar uma tela recém-aberta se atualizar sozinha
// e apagar o que a pessoa já tivesse começado a digitar.
async function seedDefaults() {
  if (!meta('seed:goals-v1')) {
    await db.put('savings', { id: uid(), name: 'Meta 2027', target: 15000, deposit: 150, count: 100 });
    await db.put('savings', { id: uid(), name: 'Reserva', target: 3000, deposit: 30, count: 100 });
    await db.put('meta', { id: 'seed:goals-v1', done: true });
  }
  if (!meta('seed:tasks-v1')) {
    const t = (name, category, notes) => db.put('tasks', { id: uid(), name, category, priority: 'Média', due: null, done: false, notes });
    await t('Lavar roupa', 'Casa', 'Sugestão: domingo (seu dia de descanso) costuma ser o melhor dia — sem academia, e a roupa do fim de semana já acumulou. Segunda pode estar indisponível por causa da autoescola.');
    await t('Organizar o quarto', 'Casa', 'Itens soltos, calças e camisetas, tapete, organizadores de gaveta.');
    await t('Projeto da cabeceira da cama', 'Casa', 'Citado como prioridade de sábado.');
    await t('Cortar cabelo, barba e sobrancelha', 'Pessoal', '');
    await t('Revisão semanal de domingo', 'Pessoal', 'Casa, pendências, treinos, estudos, finanças e 3 prioridades da semana.');
    await db.put('meta', { id: 'seed:tasks-v1', done: true });
  }
}

try {
  await db.open(); await load(); await seedDefaults(); await load(); render();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
} catch {
  view.innerHTML = '<p class="alert">Não foi possível abrir o banco local. Saia da navegação privada e abra novamente.</p>';
}
