// Mushaf: 604 Seiten mit derselben Zeilenaufteilung wie im Medina-Druck.
import { Q, ar, ayah, label, pageIds, surah, surahIds, words } from './data.js';
import { day, dayKey, markKnown, unmark } from './plan.js';
import { st, save } from './store.js';
import * as audio from './audio.js';
import { h, icon, sheet, toast } from './ui.js';

const READ_AFTER = 8000; // ab dieser Verweildauer (ms) gilt eine Seite als gelesen

function buildLines(p) {
  const lines = Array.from({ length: 16 }, () => []);
  for (const id of pageIds(p)) {
    const ws = words(id), runs = ayah(id).runs;
    let i = 0;
    for (let r = 0; r < runs.length; r += 2) {
      for (let c = 0; c < runs[r + 1]; c++, i++) {
        lines[runs[r]].push(i < ws.length
          ? h('span', { class: 'w', 'data-id': id, 'data-i': i }, ws[i])
          : h('span', { class: 'end', 'data-id': id }, ar(ayah(id).a)));
      }
    }
  }
  return lines;
}

export function mushafView(root, arg) {
  // Nur der normale Lesemodus verschiebt das Lesezeichen, nicht ein Sprung zu einer Seite
  let reading = !arg && !st.peek;
  let page = Math.min(604, Math.max(1, +arg || st.peek || st.page)), shown = 0;
  delete st.peek;
  const name = h('button', { onclick: () => { location.hash = '#surahs'; } });
  const juz = h('span'), num = h('span');
  const leaf = h('div', { class: 'leaf' });
  const playBtn = h('button', { class: 'icon', onclick: () => (audio.playing() ? audio.stop() : listen(pageIds(page)[0])) });
  const keep = h('button', { class: 'icon', 'aria-label': 'اجعلها موضع قراءتي', onclick: () => {
    reading = true;
    st.page = page;
    save();
    keep.hidden = true;
    toast('صار وِرد قراءتك من هذه الصفحة');
  } }, icon('mark'));
  root.replaceChildren(h('div', { class: 'mushaf' },
    h('div', { class: 'top' }, name, num, juz), leaf,
    h('div', { class: 'ctl' },
      h('button', { class: 'icon', 'aria-label': 'الصفحة السابقة', onclick: () => turn(-1) }, icon('back')),
      h('div', { class: 'row' }, playBtn, keep),
      h('button', { class: 'icon', 'aria-label': 'الصفحة التالية', onclick: () => turn(1) }, icon('fwd')))));

  function setPlay(on) {
    playBtn.replaceChildren(icon(on ? 'stop' : 'play'));
    playBtn.setAttribute('aria-label', on ? 'إيقاف' : 'تشغيل التلاوة');
  }

  function show() {
    shown = Date.now();
    const first = ayah(pageIds(page)[0]);
    name.textContent = `سورة ${surah(first.s).name}`;
    juz.textContent = `الجزء ${ar(first.juz)}`;
    num.textContent = ar(page);
    if (reading) { st.page = page; save(); }
    keep.hidden = reading;
    const lines = buildLines(page), few = page <= 2;
    for (const [ln, kind, s] of Q.heads[page] || []) {
      lines[ln] = kind === 'h' ? { title: `سورة ${surah(s).name}` } : [h('span', { class: 'w' }, Q.ayahs[0].text)];
    }
    leaf.className = 'leaf' + (few ? ' few' : '');
    leaf.replaceChildren(...lines.slice(1, few ? 9 : 16).map(x =>
      x.title ? h('div', { class: 'ln title' }, x.title)
        : h('div', { class: 'ln' }, x.flatMap((w, i) => (i ? [h('i', { class: 'gap' }), w] : [w])))));
    fit();
  }

  /** Schriftgröße so wählen, dass die breiteste Zeile genau passt */
  function fit() {
    const rows = [...leaf.children].filter(x => !x.classList.contains('title') && x.children.length);
    const width = leaf.clientWidth - 24;
    if (!rows.length || width <= 0) return;
    leaf.style.fontSize = '20px';
    rows.forEach(r => r.classList.remove('full'));
    const natural = rows.map(r => r.lastChild.getBoundingClientRect().left - r.firstChild.getBoundingClientRect().right)
      .map(Math.abs);
    const max = Math.max(...natural);
    const byHeight = (rows[0].clientHeight || 40) / 1.55;
    leaf.style.fontSize = Math.min((20 * width) / max * 0.995, byHeight, 34) + 'px';
    const scale = parseFloat(leaf.style.fontSize) / 20;
    const target = Math.min(width, max * scale * 1.12);
    leaf.style.paddingInline = `${12 + (width - target) / 2}px`;
    if (page <= 2) return;
    rows.forEach((r, i) => {
      // Blocksatz wie im Druck; nur Basmala und kurze Schlusszeilen einer Sure stehen mittig
      const end = r.lastChild, id = +end.dataset.id;
      const closing = end.classList.contains('end') && id === surahIds(ayah(id).s).at(-1);
      r.classList.toggle('full', r.children.length > 1 && natural[i] > max * (closing ? 0.78 : 0.5));
    });
  }

  function countRead() {
    const d = day(st, dayKey());
    if (Date.now() - shown >= READ_AFTER && !d.p.includes(page)) {
      d.p.push(page);
      save();
      if (d.p.length === st.settings.readPages) toast('أتممت وِرد القراءة لهذا اليوم');
    }
  }
  function turn(by) {
    const to = page + by;
    if (to < 1 || to > 604) return;
    countRead();
    audio.stop();
    page = to;
    show();
  }

  async function listen(from) {
    setPlay(true);
    const mark = (id, i) => leaf.querySelectorAll('.w, .end').forEach(w => {
      w.classList.toggle('sel', +w.dataset.id === id);
      w.classList.toggle('now', +w.dataset.id === id && +w.dataset.i === i);
    });
    try {
      let id = from;
      while (id <= 6236) {
        if (ayah(id).page !== page) { countRead(); page = ayah(id).page; show(); }
        if (!await audio.play(pageIds(page).filter(x => x >= id), { onAyah: x => mark(x, -1), onWord: mark })) break;
        id = Q.pageFirst[page + 1];
      }
    } catch {
      toast('تعذّر تشغيل التلاوة. تحقّق من الاتصال بالإنترنت');
    }
    if (!audio.playing()) { mark(0, 0); setPlay(false); }
  }

  leaf.addEventListener('click', e => {
    const id = +e.target.closest('[data-id]')?.dataset.id;
    if (!id) return;
    const known = !!st.mem[id];
    const d = sheet(h('h2', {}, label([id])),
      h('button', { class: 'btn wide main', onclick: () => { d.close(); listen(id); } }, icon('play'), 'استمع من هنا'),
      h('button', { class: 'btn wide', onclick: () => {
        d.close();
        const end = Math.min(id + 4, surahIds(ayah(id).s).at(-1));
        location.hash = `#free/${id}-${end}`;
      } }, 'تدرّب على الحفظ من هنا'),
      h('button', { class: 'btn wide', onclick: () => {
        d.close();
        if (known) unmark(st, [id]); else markKnown(st, [id], dayKey());
        save();
        toast(known ? 'أُزيلت الآية من محفوظك' : 'أُضيفت الآية إلى محفوظك');
      } }, known ? 'إزالة من محفوظي' : 'أحفظ هذه الآية'));
  });

  // Wischen: nach rechts = nächste Seite, wie beim Umblättern im Mushaf
  let x0 = null, y0 = 0;
  leaf.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  leaf.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 55 && Math.abs(dx) > 1.6 * Math.abs(dy)) turn(dx > 0 ? 1 : -1);
  }, { passive: true });
  const key = e => { if (e.key === 'ArrowLeft') turn(1); if (e.key === 'ArrowRight') turn(-1); };
  addEventListener('keydown', key);
  addEventListener('resize', fit);

  setPlay(false);
  show();
  document.fonts.ready.then(fit);
  return () => {
    countRead();
    audio.stop();
    removeEventListener('keydown', key);
    removeEventListener('resize', fit);
  };
}
