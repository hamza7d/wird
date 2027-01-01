// Lernplan: Tagesportion, Wiederholung, Fortschritt. Ohne Oberfläche, damit testbar.
import { Q, ayah, surah, surahIds, weight } from './data.js';

/** Abstände zwischen Wiederholungen in Tagen. Ein Fehler setzt auf den Anfang zurück. */
export const LADDER = [1, 3, 7, 14, 30];

export const GOALS = {
  a1: { ayat: 1 }, a3: { ayat: 3 }, a5: { ayat: 5 }, a10: { ayat: 10 },
  p05: { pages: 0.5 }, p1: { pages: 1 }, p2: { pages: 2 },
};

export const defaults = () => ({
  v: 1,
  onboarded: false,
  settings: { goal: 'a5', order: 'end', readPages: 2, reviewPages: 5, reciter: 'husary', repeat: 3, rate: 1, size: 30, theme: 'auto' },
  mem: {},        // id -> { s: Stufe, d: fällig am, l: Anzahl Fehler }
  lesson: null,   // { ids, date, done, step }
  focus: null,    // Sure, die vorgezogen wird
  days: {},       // Datum -> { n: neu, r: wiederholt, p: [gelesene Seiten] }
  page: 1,
});

// ---------- Datum (immer Ortszeit) ----------
export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n, 12));
}
export function day(st, key) {
  return (st.days[key] ??= { n: 0, r: 0, p: [] });
}

// ---------- Neue Portion ----------
function* queue(st) {
  const order = Array.from({ length: 114 }, (_, i) => (st.settings.order === 'end' ? 114 - i : i + 1));
  if (st.focus) order.unshift(st.focus);
  const seen = new Set();
  for (const s of order) {
    if (seen.has(s)) continue;
    seen.add(s);
    for (const id of surahIds(s)) if (!st.mem[id]) yield id;
  }
}

export function pickLesson(st) {
  const goal = GOALS[st.settings.goal];
  const ids = [];
  let sum = 0;
  for (const id of queue(st)) {
    if (goal.ayat) {
      if (ids.length >= goal.ayat) break;
    } else {
      const w = weight(id);
      // Vers nur mitnehmen, wenn er die Portion näher ans Ziel bringt
      if (ids.length && sum + w - goal.pages > goal.pages - sum) break;
      sum += w;
    }
    ids.push(id);
  }
  return ids;
}

/** Heutige Portion. Nicht Geschafftes bleibt stehen, bis es gelernt ist. */
export function lesson(st, today) {
  const L = st.lesson;
  if (L?.done && L.date === today) return L;
  if (L && !L.done && L.ids.some(id => !st.mem[id])) return L;
  const ids = pickLesson(st);
  return (st.lesson = { ids, date: today, done: ids.length === 0, step: 0 });
}
export const newLesson = (st, today) => { st.lesson = null; return lesson(st, today); };

export function finishLesson(st, today) {
  const L = st.lesson;
  if (!L || L.done) return;
  for (const id of L.ids) {
    if (!st.mem[id]) {
      st.mem[id] = { s: 0, d: addDays(today, 1), l: 0 };
      day(st, today).n++;
    }
  }
  L.done = true;
  L.date = today;
  if (st.focus && surahIds(st.focus).every(id => st.mem[id])) st.focus = null;
}

// ---------- Wiederholung ----------
/** Fällige Verse: das am längsten Überfällige zuerst, begrenzt auf die Tagesmenge. */
export function due(st, today) {
  const all = Object.keys(st.mem).map(Number).filter(id => st.mem[id].d <= today);
  all.sort((a, b) => (st.mem[a].d < st.mem[b].d ? -1 : st.mem[a].d > st.mem[b].d ? 1 : a - b));
  const doneToday = st.days[today]?.rw || 0;
  const pick = [];
  let sum = doneToday;
  for (const id of all) {
    if (sum >= st.settings.reviewPages) break;
    pick.push(id);
    sum += weight(id);
  }
  return { ids: pick.sort((a, b) => a - b), rest: all.length - pick.length };
}

/** Zusammenhängende Abschnitte, je höchstens eine Mushaf-Seite. */
export function segments(ids) {
  const out = [];
  for (const id of ids) {
    const last = out.at(-1), prev = last?.at(-1);
    if (prev === id - 1 && ayah(prev).s === ayah(id).s && ayah(prev).page === ayah(id).page) last.push(id);
    else out.push([id]);
  }
  return out;
}

export function grade(st, id, ok, today) {
  const m = st.mem[id];
  if (!m) return;
  if (ok) m.s = Math.min(m.s + 1, LADDER.length - 1);
  else { m.s = 0; m.l++; }
  m.d = addDays(today, LADDER[m.s]);
  const d = day(st, today);
  d.r++;
  d.rw = (d.rw || 0) + weight(id);
}

/** Bereits Gekonntes eintragen; die erste Wiederholung verteilt sich auf zwei Wochen. */
export function markKnown(st, ids, today) {
  const fresh = ids.filter(id => !st.mem[id]);
  fresh.forEach((id, i) => {
    st.mem[id] = { s: 2, d: addDays(today, 1 + Math.floor((i * 14) / fresh.length)), l: 0 };
  });
}
export function unmark(st, ids) {
  for (const id of ids) delete st.mem[id];
}

// ---------- Auswertung ----------
const active = d => !!d && (d.n > 0 || d.r > 0 || d.p.length > 0);
export function streak(st, today) {
  let k = active(st.days[today]) ? today : addDays(today, -1), n = 0;
  while (active(st.days[k])) { n++; k = addDays(k, -1); }
  return n;
}
export const activity = (st, key) => active(st.days[key]);

export function totals(st) {
  const ids = Object.keys(st.mem).map(Number);
  return { ayat: ids.length, pages: ids.reduce((s, id) => s + weight(id), 0) };
}
/** Verbleibende Tage bis zum ganzen Koran bei der gewählten Tagesmenge */
export function daysLeft(st) {
  const g = GOALS[st.settings.goal];
  if (g.ayat) return Math.ceil((6236 - Object.keys(st.mem).length) / g.ayat);
  return Math.ceil((604 - totals(st).pages - 1e-6) / g.pages);
}
export function surahProgress(st, n) {
  return surahIds(n).filter(id => st.mem[id]).length / surah(n).count;
}
export const weak = st => Object.keys(st.mem).map(Number).filter(id => st.mem[id].l >= 2)
  .sort((a, b) => st.mem[b].l - st.mem[a].l);

/** Prüft eine Sicherungsdatei und füllt fehlende Felder auf. */
export function revive(raw) {
  const base = defaults();
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || typeof raw.mem !== 'object' || !raw.mem) throw new Error('format');
  const mem = {};
  for (const [id, m] of Object.entries(raw.mem)) {
    if (!(+id >= 1 && +id <= Q.ayahs.length) || !m || !/^\d{4}-\d\d-\d\d$/.test(m.d)) throw new Error('format');
    mem[+id] = { s: Math.min(Math.max(m.s | 0, 0), LADDER.length - 1), d: m.d, l: m.l | 0 };
  }
  const st = { ...base, ...raw, mem, settings: { ...base.settings, ...raw.settings }, days: {} };
  for (const [k, d] of Object.entries(raw.days || {})) st.days[k] = { ...d, n: d.n | 0, r: d.r | 0, p: Array.isArray(d.p) ? d.p : [] };
  if (!GOALS[st.settings.goal]) st.settings.goal = base.settings.goal;
  if (!Array.isArray(st.lesson?.ids) || st.lesson.ids.some(id => !ayah(id))) st.lesson = null;
  if (!(st.page >= 1 && st.page <= 604)) st.page = 1;
  return st;
}
