// Lernsitzung: dieselbe Ansicht für neue Portion, Wiederholung und freies Üben.
import { ayah, ar, bare, label, surahIds, words } from './data.js';
import { dayKey, due, finishLesson, grade, lesson, newLesson, segments } from './plan.js';
import { st, save } from './store.js';
import * as audio from './audio.js';
import { bar, h, icon, toast, verse } from './ui.js';

const MODES = [['listen', 'استماع'], ['read', 'قراءة'], ['hide', 'إخفاء'], ['first', 'أوائل'], ['recite', 'تسميع'], ['quiz', 'اختبار']];
const HINTS = {
  listen: 'استمع وتابع الكلمات بعينك',
  read: 'اقرأ الآية بصوتك مرّات، ثم انتقل',
  hide: 'اقرأ وأكمل الكلمات المخفيّة، والمس الكلمة لتظهر',
  first: 'سمّع مستعينًا بأول كل كلمة',
  recite: 'سمّع من حفظك ثم اكشف لتتأكّد. المس الكلمة التي أخطأت فيها',
  quiz: 'ما الكلمة التالية؟',
};

/** Geführter Ablauf für neue Verse */
function lessonSteps(ids) {
  const steps = [];
  ids.forEach((id, k) => {
    steps.push({ ids: [id], mode: 'listen' }, { ids: [id], mode: 'read' }, { ids: [id], mode: 'hide', level: 1 },
      { ids: [id], mode: 'hide', level: 2 }, { ids: [id], mode: 'first' }, { ids: [id], mode: 'recite' });
    if (k > 0) steps.push({ ids: ids.slice(Math.max(0, k - 2), k + 1), mode: 'recite', link: true });
  });
  steps.push({ ids, mode: 'recite', final: true });
  return steps;
}

export function lessonView(root) {
  const today = dayKey(), L = lesson(st, today);
  if (L.done) { location.hash = '#home'; return; }
  const steps = lessonSteps(L.ids);
  return session(root, {
    steps, start: Math.min(L.step || 0, steps.length - 1),
    onStep: i => { L.step = i; save(); },
    onDone: () => {
      finishLesson(st, dayKey());
      save();
      finish(root, 'تمّ حفظ اليوم', `${label(L.ids)}. ستعود إليك غدًا للمراجعة.`,
        ['زِد حفظًا جديدًا', () => { newLesson(st, dayKey()); save(); go('#lesson'); }]);
    },
  });
}

export function reviewView(root) {
  const { ids } = due(st, dayKey());
  if (!ids.length) { location.hash = '#home'; return; }
  return session(root, {
    steps: segments(ids).map(x => ({ ids: x, mode: 'recite', graded: true })), start: 0,
    onLeaveStep: (step, bad) => {
      for (const id of step.ids) grade(st, id, !bad.has(id), dayKey());
      save();
    },
    onDone: () => {
      const more = due(st, dayKey()).ids.length;
      finish(root, 'تمّت مراجعة اليوم', 'ما أخطأت فيه يعود غدًا، وما أتقنته يتباعد موعده.', more ? ['تابع المراجعة', () => go('#review')] : null);
    },
  });
}

export function freeView(root, arg) {
  const [a, b] = (arg || '').split('-').map(Number);
  if (!(a >= 1 && b >= a && b <= 6236)) { location.hash = '#surahs'; return; }
  const ids = surahIds(ayah(a).s).filter(id => id >= a && id <= b);
  return session(root, { steps: [{ ids, mode: 'listen' }], start: 0, free: true, onDone: () => history.back() });
}

function go(hash) {
  if (location.hash === hash) dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}

function finish(root, title, text, extra) {
  root.replaceChildren(h('div', { class: 'finish' },
    h('div', { class: 'mark' }, icon('check')), h('h1', {}, title), h('p', { class: 'soft' }, text),
    h('button', { class: 'btn main', onclick: () => go('#home') }, 'العودة إلى اليوم'),
    extra && h('button', { class: 'btn', onclick: extra[1] }, extra[0])));
}

function session(root, { steps, start, free, onStep, onLeaveStep, onDone }) {
  let at = start, mode, level, list = [], ptr = 0, bad = new Set(), alive = true, lock = null;
  const title = h('div', { class: 'grow', style: 'text-align:center;font-weight:600' });
  const progress = bar(0);
  const text = h('div', { class: 'q', style: `font-size:${st.settings.size}px` });
  const scroller = h('div', { class: 'text' }, text);
  const hint = h('div', { class: 'hint', 'aria-live': 'polite' });
  const extra = h('div');
  const acts = h('div', { class: 'acts' });
  const modes = h('div', { class: 'modes', role: 'group' }, MODES.map(([m, t]) =>
    h('button', { 'data-m': m, onclick: () => setMode(m) }, t)));
  root.replaceChildren(h('div', { class: 'study' },
    h('header', {}, h('div', { class: 'row' },
      h('button', { class: 'icon', 'aria-label': 'إغلاق', onclick: () => (free ? history.back() : go('#home')) }, icon('close')),
      title,
      h('a', { class: 'icon', 'aria-label': 'موضعها في المصحف', href: '#mushaf', onclick: () => { st.peek = ayah(steps[at].ids[0]).page; } }, icon('book'))),
      free ? null : progress),
    scroller, h('footer', {}, modes, hint, extra, acts)));
  navigator.wakeLock?.request('screen').then(l => (alive ? (lock = l) : l.release())).catch(() => {});

  const btn = (t, fn, main, ic) => h('button', { class: 'btn' + (main ? ' main' : ''), onclick: fn }, ic && icon(ic), t);
  const step = () => steps[at];
  const last = () => at === steps.length - 1;

  function enter(i) {
    at = i;
    bad = new Set();
    onStep?.(at);
    title.textContent = label(step().ids);
    progress.firstChild.style.width = `${Math.round((at / steps.length) * 100)}%`;
    list = [];
    text.replaceChildren();
    for (const id of step().ids) {
      const v = verse(id);
      list.push(...v.ws);
      text.append(...v.nodes);
    }
    setMode(step().mode, step().level);
    scroller.scrollTop = 0;
  }

  function leave() {
    audio.stop();
    onLeaveStep?.(step(), bad);
    if (last()) { progress.firstChild.style.width = '100%'; onDone(); } else enter(at + 1);
  }

  function setMode(m, lv = 1) {
    audio.stop();
    mode = m;
    level = lv;
    ptr = 0;
    for (const b of modes.children) {
      b.setAttribute('aria-pressed', String(b.dataset.m === m));
      if (b.dataset.m === m) b.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    hint.textContent = step().final && m === 'recite' ? 'الاختبار الأخير: سمّع درس اليوم كاملًا'
      : step().link && m === 'recite' ? 'اربط الآيات: سمّعها متّصلة' : HINTS[m];
    paint();
    controls();
    if (m === 'quiz') quiz();
  }

  function paint() {
    const r = level === 1 ? 3 : level === 2 ? 3 : 1;
    list.forEach((w, i) => {
      const t = words(+w.dataset.id)[+w.dataset.i];
      w.className = 'w' + (bad.has(+w.dataset.id) && w.dataset.bad ? ' bad' : '');
      w.textContent = t;
      if (mode === 'hide') w.classList.toggle('hid', level === 1 ? i % r === 1 : level === 2 ? i % r !== 0 : true);
      if (mode === 'recite' || mode === 'quiz') w.classList.toggle('hid', i >= ptr);
      if (mode === 'first') {
        // Erster Buchstabe samt Zeichen; bei «ٱل» bis zum Buchstaben danach
        const m = t.match(/^(?:\u06de\u00a0)?(?:\u0671\u0644\p{M}*)?\P{M}\p{M}*/u);
        if (m && m[0].length < t.length) {
          w.replaceChildren(m[0], h('span', { class: 'rest' }, t.slice(m[0].length)));
          w.classList.add('part');
        }
      }
    });
    if (mode === 'recite' || mode === 'quiz') list[ptr]?.classList.add('next');
  }

  function follow(w) {
    const b = w.getBoundingClientRect(), s = scroller.getBoundingClientRect();
    if (b.bottom > s.bottom - 30 || b.top < s.top) scroller.scrollBy({ top: b.top - s.top - s.height / 3, behavior: 'smooth' });
  }

  function reveal(n) {
    ptr = Math.min(list.length, n);
    paint();
    if (list[ptr]) follow(list[ptr]);
    controls();
  }

  async function listen(repeat) {
    controls(true);
    const word = (id, i) => {
      for (const w of list) {
        const on = +w.dataset.id === id && +w.dataset.i === i;
        w.classList.toggle('now', on);
        if (on) follow(w);
      }
    };
    try {
      const complete = await audio.play(step().ids, { repeat, onWord: word, onRepeat: r => {
        if (repeat > 1 && mode === 'listen') hint.textContent = `المرّة ${ar(r)} من ${ar(repeat)}`;
      } });
      if (complete && alive && mode === 'listen') hint.textContent = HINTS.listen;
    } catch {
      toast('تعذّر تشغيل التلاوة. تحقّق من الاتصال بالإنترنت');
    }
    if (alive && !audio.playing()) { word(0, 0); controls(); }
  }

  function controls(busy) {
    extra.replaceChildren();
    const next = free ? null : btn(last() ? 'إنهاء' : 'التالي', leave, true);
    const prev = !free && !step().graded && at > 0
      && h('button', { class: 'icon', 'aria-label': 'السابق', onclick: () => { audio.stop(); enter(at - 1); } }, icon('back'));
    if (busy) { acts.replaceChildren(btn('إيقاف', () => { audio.stop(); }, false, 'stop'), next || ''); return; }
    const kids = [prev];
    if (mode === 'listen') kids.push(btn('استمع', () => listen(st.settings.repeat), free, 'play'), next);
    if (mode === 'read') kids.push(btn('اسمعها مرّة', () => listen(1), false, 'play'), next);
    if (mode === 'hide') {
      extra.append(h('div', { class: 'opts' }, [[1, 'قليل'], [2, 'أكثر'], [3, 'الكل']].map(([v, t]) =>
        h('button', { class: 'opt', 'aria-pressed': String(level === v), onclick: () => { level = v; paint(); controls(); } }, t))));
      kids.push(next);
    }
    if (mode === 'first') kids.push(next);
    if (mode === 'recite') {
      if (ptr < list.length) {
        const id = +list[ptr].dataset.id;
        const end = list.findIndex((w, i) => i > ptr && +w.dataset.id !== id);
        kids.push(btn('كلمة', () => reveal(ptr + 1)), btn('آية', () => reveal(end < 0 ? list.length : end), true),
          step().ids.length > 1 && btn('الكل', () => reveal(list.length)));
      } else {
        const n = bad.size;
        if (!n) hint.textContent = 'أحسنت. إن أخطأت في كلمة فالمسها قبل المتابعة';
        else hint.textContent = step().graded ? 'سُجّل الخطأ، وستعود الآية غدًا' : 'أعدها حتى تسمّعها دون خطأ';
        const again = btn('أعد', () => { clearBad(); setMode('recite'); }, n > 0 && !step().graded, 'repeat');
        if (step().graded) kids.push(next);
        else kids.push(again, next && (n ? btn(last() ? 'إنهاء' : 'التالي', leave) : next));
      }
    }
    if (mode === 'quiz') kids.push(ptr >= list.length && btn('أعد', () => { clearBad(); setMode('quiz'); }, free, 'repeat'), ptr >= list.length && next);
    acts.replaceChildren(...kids.filter(Boolean));
  }

  function clearBad() {
    bad.clear();
    list.forEach(w => delete w.dataset.bad);
  }
  function markBad(w) {
    w.dataset.bad = '1';
    bad.add(+w.dataset.id);
  }

  function quiz() {
    if (ptr >= list.length) { hint.textContent = bad.size ? 'انتهى الاختبار. راجع الكلمات الملوّنة' : 'أحسنت، إجابات صحيحة كلها'; controls(); return; }
    const right = bare(list[ptr].textContent), id = +list[ptr].dataset.id, s = surahIds(ayah(id).s);
    const pool = new Map();
    const k = s.indexOf(id);
    // Falsche Antworten aus benachbarten Versen derselben Sure, damit sie plausibel sind
    for (const near of [...s.slice(Math.max(0, k - 4), k + 5), ...s.slice(0, 40)]) {
      for (const w of words(near)) if (bare(w) !== right) pool.set(bare(w), true);
      if (pool.size > 24) break;
    }
    const wrong = [...pool.keys()].sort(() => Math.random() - 0.5).slice(0, 3);
    const all = [right, ...wrong].sort(() => Math.random() - 0.5);
    controls();
    extra.replaceChildren(h('div', { class: 'choices' }, all.map(t => h('button', { onclick: e => {
      if (t === right) { ptr++; paint(); if (list[ptr]) follow(list[ptr]); quiz(); }
      else { markBad(list[ptr]); e.currentTarget.classList.add('no'); }
    } }, t))));
  }

  text.addEventListener('click', e => {
    const w = e.target.closest('.w');
    if (!w) return;
    if (mode === 'hide') w.classList.toggle('hid');
    else if (mode === 'first') { w.textContent = words(+w.dataset.id)[+w.dataset.i]; w.classList.remove('part'); }
    else if (mode === 'recite') {
      const i = list.indexOf(w);
      if (i >= ptr) return reveal(i + 1);
      if (w.dataset.bad) {
        delete w.dataset.bad;
        if (!list.some(x => x.dataset.id === w.dataset.id && x.dataset.bad)) bad.delete(+w.dataset.id);
      } else markBad(w);
      paint();
      controls();
    }
  });

  enter(start);
  return () => { alive = false; audio.stop(); lock?.release().catch(() => {}); };
}
