// Ansichten: Start, Heute, Suren, Fortschritt, Einstellungen
import { AYAT, DAYS, PAGES, Q, ar, ayah, count, label, pageIds, surah, surahIds } from './data.js';
import * as P from './plan.js';
import { replace, reset, save, st } from './store.js';
import * as audio from './audio.js';
import { bar, confirmSheet, field, h, icon, options, select, sheet, toast } from './ui.js';

const GOAL_NAMES = [['a1', 'آية'], ['a3', '٣ آيات'], ['a5', '٥ آيات'], ['a10', '١٠ آيات'], ['p05', 'نصف صفحة'], ['p1', 'صفحة'], ['p2', 'صفحتان']];
const ORDERS = [['end', 'من الناس إلى البقرة'], ['start', 'من الفاتحة إلى الناس']];

function applyTheme() {
  const t = st.settings.theme;
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}
function longTime(days) {
  if (days < 60) return count(days, DAYS);
  const months = Math.round(days / 30.4);
  if (months < 24) return count(months, ['شهر', 'شهران', 'أشهر', 'شهرًا']);
  const y = Math.floor(months / 12), m = months % 12;
  return count(y, ['سنة', 'سنتان', 'سنوات', 'سنة']) + (m ? ` و${count(m, ['شهر', 'شهران', 'أشهر', 'شهرًا'])}` : '');
}
function changeGoal(key, v) {
  st.settings[key] = v;
  if (!st.lesson?.done) P.newLesson(st, P.dayKey());
  save();
}

// ---------- Erster Start ----------
export function welcomeView(root) {
  let step = 0;
  const known = new Set();
  const eta = h('p', { class: 'soft' });
  const upd = () => { eta.textContent = `بهذا القدر تختم الحفظ في نحو ${longTime(P.daysLeft(st))} إن شاء الله.`; };
  const steps = [
    () => [h('h1', {}, 'كم تريد أن تحفظ كل يوم؟'), options(GOAL_NAMES, st.settings.goal, v => { st.settings.goal = v; upd(); }), eta,
      h('p', { class: 'soft' }, 'القليل الدائم أثبت من الكثير المنقطع. يمكنك تغيير القدر متى شئت.')],
    () => [h('h1', {}, 'من أين تبدأ؟'), options(ORDERS, st.settings.order, v => { st.settings.order = v; }),
      h('p', { class: 'soft' }, 'البدء من قصار السور أيسر لمن يبدأ الحفظ.')],
    () => [h('h1', {}, 'ما السور التي تحفظها الآن؟'), h('p', { class: 'soft' }, 'اخترها لتدخل في المراجعة، أو تابع إن لم تحفظ شيئًا بعد.'),
      h('div', { class: 'list' }, [...Q.surahs].reverse().map(s => h('button', { class: 'sura', 'aria-pressed': String(known.has(s.n)), onclick: e => {
        if (!known.delete(s.n)) known.add(s.n);
        e.currentTarget.setAttribute('aria-pressed', String(known.has(s.n)));
      } }, h('span', { class: 'tick' }, icon('check')), h('b', { class: 'grow' }, s.name), h('span', { class: 'soft small' }, count(s.count, AYAT)))))],
  ];
  const draw = () => {
    upd();
    root.replaceChildren(h('div', { class: 'page' },
      h('div', { class: 'row' }, h('div', { class: 'grow' }, bar((step + 1) / steps.length)),
        step > 0 && h('button', { class: 'btn', onclick: () => { step--; draw(); } }, 'رجوع')),
      ...steps[step](),
      h('div', { class: 'stick' }, h('button', { class: 'btn main wide', onclick: () => {
        if (++step < steps.length) return draw();
        const today = P.dayKey();
        P.markKnown(st, [...known].sort((a, b) => a - b).flatMap(surahIds), today);
        st.onboarded = true;
        P.newLesson(st, today);
        save();
        location.hash = '#home';
      } }, step === steps.length - 1 ? 'ابدأ' : 'التالي'))));
    scrollTo(0, 0);
  };
  draw();
}

// ---------- Heute ----------
export function homeView(root) {
  const today = P.dayKey(), L = P.lesson(st, today), rev = P.due(st, today), d = P.day(st, today), run = P.streak(st, today);
  save();
  const date = new Date();
  let hijri = '';
  try { hijri = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-arab', { day: 'numeric', month: 'long', year: 'numeric' }).format(date); } catch { /* alte Browser */ }
  const weekday = new Intl.DateTimeFormat('ar', { weekday: 'long' }).format(date);
  const started = !L.done && L.step > 0;
  const readLeft = Math.max(0, st.settings.readPages - d.p.length);

  const lessonCard = L.ids.length
    ? h('section', { class: 'today' },
      h('div', { class: 'row' }, h('h2', { class: 'grow' }, L.done ? 'حفظت اليوم' : 'حفظ اليوم'), h('span', { class: 'soft small' }, count(L.ids.length, AYAT))),
      h('div', { class: 'q' }, ayah(L.ids[0]).text),
      h('p', { class: 'soft', style: 'text-align:center' }, label(L.ids)),
      L.done
        ? h('button', { class: 'btn wide', onclick: () => { P.newLesson(st, today); save(); location.hash = '#lesson'; } }, icon('plus'), 'زِد حفظًا جديدًا')
        : h('a', { class: 'btn main wide', href: '#lesson' }, started ? 'تابع الحفظ' : 'ابدأ الحفظ'))
    : h('section', { class: 'today' }, h('h2', {}, 'أتممت حفظ القرآن الكريم'), h('p', { class: 'soft' }, 'بارك الله لك. داوم على المراجعة ليثبت حفظك.'));

  const task = (cls, ic, title, sub, href) => h(href ? 'a' : 'div', { class: 'task ' + cls, href },
    h('span', { class: 'mark' }, icon(ic)), h('span', { class: 'grow' }, h('b', {}, title), h('span', { class: 'soft small' }, sub)), href && icon('fwd'));
  const revSub = rev.ids.length ? count(rev.ids.length, AYAT) + (rev.rest ? `، ويبقى ${count(rev.rest, AYAT)} للأيام القادمة` : '')
    : rev.rest || d.r ? 'أتممت مراجعة اليوم' : P.totals(st).ayat ? 'لا مراجعة مستحقّة اليوم' : 'تبدأ المراجعة بعد أول حفظ';

  const dow = date.getDay(), names = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
  root.replaceChildren(h('div', { class: 'page' },
    h('div', { class: 'row' }, h('div', { class: 'grow' }, h('h1', {}, weekday), h('p', { class: 'soft small' }, hijri)),
      h('a', { class: 'icon', href: '#settings', 'aria-label': 'الإعدادات' }, icon('gear'))),
    lessonCard,
    h('section', {},
      task('rev', rev.ids.length ? 'repeat' : 'check', 'المراجعة', revSub, rev.ids.length ? '#review' : null),
      task('', readLeft ? 'book' : 'check', 'وِرد القراءة', readLeft ? `${count(readLeft, PAGES)}، من الصفحة ${ar(st.page)}` : `قرأت ${count(d.p.length, PAGES)}`, '#mushaf')),
    h('section', {}, h('div', { class: 'week', 'aria-hidden': 'true' }, names.map((n, i) =>
      h('span', { class: i === dow ? 'cur' : '' }, n, h('i', { class: P.activity(st, P.addDays(today, i - dow)) ? 'on' : '' })))),
      h('p', { class: 'soft small', style: 'text-align:center;margin-top:12px' }, run ? `مواظب منذ ${count(run, DAYS)}` : 'ابدأ اليوم أول يوم من مواظبتك'))));
}

// ---------- Suren ----------
const plain = t => t.normalize('NFD').replace(/\p{M}/gu, '').replace(/ٱ/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
export function surahsView(root) {
  const list = h('div', { class: 'list' });
  const draw = q => {
    const key = plain(q.trim()), num = key.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    const hits = Q.surahs.filter(s => !key || plain(s.name).includes(key) || String(s.n) === num);
    list.replaceChildren(...hits.map(s => h('button', { class: 'sura', onclick: () => surahSheet(s) },
      h('span', { class: 'no' }, ar(s.n)),
      h('span', { class: 'grow' }, h('b', {}, s.name), h('br'), h('span', { class: 'soft small' }, `${s.madani ? 'مدنية' : 'مكية'}، ${count(s.count, AYAT)}`)),
      P.surahProgress(st, s.n) > 0 && bar(P.surahProgress(st, s.n)))));
    if (!hits.length) list.append(h('p', { class: 'soft' }, 'لا توجد سورة بهذا الاسم'));
  };
  const box = h('input', { type: 'search', placeholder: 'ابحث باسم السورة أو رقمها', 'aria-label': 'بحث', oninput: () => draw(box.value) });
  root.replaceChildren(h('div', { class: 'page' }, h('h1', {}, 'السور'), box, list));
  draw('');
}

function surahSheet(s) {
  const today = P.dayKey(), ids = surahIds(s.n), known = P.surahProgress(st, s.n) === 1;
  let from = 1, to = Math.min(s.count, 5);
  const nums = Array.from({ length: s.count }, (_, i) => [String(i + 1), `الآية ${ar(i + 1)}`]);
  const close = () => { d.close(); surahsView(document.getElementById('view')); };
  const toSel = select(nums, String(to), v => { to = +v; if (to < from) { from = to; fromSel.value = v; } });
  const fromSel = select(nums, '1', v => { from = +v; to = Math.min(s.count, from + 4); toSel.value = String(to); });
  const dl = h('button', { class: 'btn wide', onclick: async () => {
    dl.disabled = true;
    const failed = await audio.download(ids, p => { dl.textContent = `جارٍ التحميل ${ar(Math.round(p * 100))}٪`; });
    dl.textContent = failed ? `تعذّر تحميل ${count(failed, AYAT)}، أعد المحاولة` : 'صارت التلاوة متاحة دون إنترنت';
    dl.disabled = !failed;
  } }, 'تحميل التلاوة للاستماع دون إنترنت');
  const d = sheet(h('h2', {}, `سورة ${s.name}`),
    h('button', { class: 'btn main wide', onclick: () => { d.close(); location.hash = `#mushaf/${s.page}`; } }, 'اقرأ في المصحف'),
    !known && h('button', { class: 'btn wide', onclick: () => {
      st.focus = s.n;
      P.newLesson(st, today);
      save();
      d.close();
      location.hash = '#home';
      toast(`درسك القادم من سورة ${s.name}`);
    } }, 'اجعلها حفظي الآن'),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('من', fromSel)), h('div', { class: 'grow' }, field('إلى', toSel))),
    h('button', { class: 'btn wide', onclick: () => { d.close(); location.hash = `#free/${ids[from - 1]}-${ids[to - 1]}`; } }, 'تدرّب على هذه الآيات'),
    h('button', { class: 'btn wide', onclick: () => {
      if (!known) { P.markKnown(st, ids, today); save(); toast('أُضيفت السورة إلى محفوظك'); return close(); }
      confirmSheet(`إزالة سورة ${s.name} من محفوظك؟`, 'تُحذف مواعيد مراجعتها.', 'إزالة', () => { P.unmark(st, ids); save(); close(); });
    } }, known ? 'إزالة من محفوظي' : 'أحفظ هذه السورة كاملة'),
    dl);
}

// ---------- Fortschritt ----------
export function progressView(root) {
  const t = P.totals(st), today = P.dayKey(), weak = P.weak(st).slice(0, 8), left = P.daysLeft(st);
  const map = h('div', { class: 'map' });
  for (let p = 1; p <= 604; p++) {
    const ids = pageIds(p), n = ids.filter(id => st.mem[id]).length;
    map.append(h('a', { href: `#mushaf/${p}`, class: n === ids.length ? 'all' : n ? 'half' : '', 'aria-label': `الصفحة ${ar(p)}` }));
  }
  const num = (v, l) => h('div', {}, h('b', {}, ar(v)), h('span', { class: 'soft small' }, l));
  root.replaceChildren(h('div', { class: 'page' }, h('h1', {}, 'تقدّمي'),
    h('div', { class: 'nums' }, num(t.ayat, 'آية محفوظة'), num((Math.round(t.pages * 10) / 10).toString().replace('.', '٫'), 'صفحة'), num(P.streak(st, today), 'أيام متتابعة')),
    h('p', { class: 'soft' }, left ? `بقي لختم الحفظ نحو ${longTime(left)} بقدرك الحالي.` : 'أتممت حفظ القرآن الكريم.'),
    h('section', { class: 'field' }, h('h2', {}, 'صفحات المصحف'), map),
    weak.length > 0 && h('section', {}, h('h2', {}, 'آيات تحتاج عناية'), h('div', { class: 'list' }, weak.map(id =>
      h('a', { class: 'task', href: `#free/${id}-${id}` }, h('span', { class: 'grow' }, h('b', {}, label([id])), h('span', { class: 'soft small' }, `أخطأت فيها ${count(st.mem[id].l, ['مرّة', 'مرّتين', 'مرّات', 'مرّة'])}`)), icon('fwd')))))));
}

// ---------- Einstellungen ----------
export function settingsView(root) {
  const s = st.settings;
  const set = (k, v) => { s[k] = v; save(); };
  const sample = h('div', { class: 'q bas', style: `font-size:${s.size}px` }, Q.ayahs[0].text);
  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    let raw;
    try { raw = JSON.parse(await f.text()); P.revive(raw); } catch { return toast('هذا الملف ليس نسخة احتياطية صالحة'); }
    confirmSheet('استعادة النسخة الاحتياطية؟', 'سيحلّ ما فيها محلّ حفظك الحالي على هذا الجهاز.', 'استعادة', () => {
      replace(raw); applyTheme(); toast('استُعيد حفظك'); settingsView(root);
    });
  } });
  root.replaceChildren(h('div', { class: 'page' },
    h('div', { class: 'row' }, h('a', { class: 'icon', href: '#home', 'aria-label': 'رجوع' }, icon('back')), h('h1', {}, 'الإعدادات')),
    field('الحفظ الجديد كل يوم', options(GOAL_NAMES, s.goal, v => changeGoal('goal', v))),
    field('ترتيب الحفظ', options(ORDERS, s.order, v => changeGoal('order', v))),
    field('أقصى مراجعة في اليوم', options([2, 5, 10, 20].map(n => [n, count(n, PAGES)]), s.reviewPages, v => set('reviewPages', v))),
    field('وِرد القراءة كل يوم', options([1, 2, 5, 10, 20].map(n => [n, count(n, PAGES)]), s.readPages, v => set('readPages', v))),
    field('القارئ', select(Object.entries(audio.RECITERS).map(([k, [n]]) => [k, n]), s.reciter, v => set('reciter', v))),
    field('تكرار الآية عند الاستماع', options([1, 3, 5, 7, 10].map(n => [n, ar(n)]), s.repeat, v => set('repeat', v))),
    field('سرعة التلاوة', options([[0.75, 'أبطأ'], [1, 'عادية'], [1.25, 'أسرع']], s.rate, v => set('rate', v))),
    field('حجم خط القرآن', options([[24, 'صغير'], [30, 'وسط'], [36, 'كبير'], [44, 'كبير جدًا']], s.size, v => { set('size', v); sample.style.fontSize = v + 'px'; })),
    sample,
    field('المظهر', options([['auto', 'تلقائي'], ['light', 'فاتح'], ['dark', 'داكن']], s.theme, v => { set('theme', v); applyTheme(); })),
    h('section', { class: 'field' }, h('span', {}, 'النسخة الاحتياطية'),
      h('p', { class: 'soft small' }, 'حفظك مسجّل على هذا الجهاز وحده. احتفظ بنسخة منه من حين إلى حين.'),
      h('div', { class: 'acts' }, h('button', { class: 'btn', onclick: backup }, 'حفظ نسخة'), h('button', { class: 'btn', onclick: () => file.click() }, 'استعادة نسخة')), file),
    h('button', { class: 'btn danger wide', onclick: () => confirmSheet('مسح كل شيء والبدء من جديد؟', 'يُحذف حفظك ومواعيد مراجعتك من هذا الجهاز، ولا يمكن التراجع.', 'مسح', () => { reset(); applyTheme(); location.hash = '#welcome'; }) }, 'البدء من جديد'),
    h('section', { class: 'field' }, h('span', {}, 'المصادر'), h('p', { class: 'soft small' },
      'نصّ المصحف وخطّه برواية حفص: مجمّع الملك فهد لطباعة المصحف الشريف، عبر quran.com. قوبل النصّ بنصّ مشروع تنزيل tanzil.net. التلاوات: everyayah.com. توقيت الكلمات: quran-align (CC BY 4.0).'))));
}

async function backup() {
  const name = `wird-${P.dayKey()}.json`;
  const file = new File([JSON.stringify(st)], name, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = h('a', { href: URL.createObjectURL(file), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
