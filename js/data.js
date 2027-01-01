// Korandaten: laden und nachschlagen. Vers-Nummern (id) laufen von 1 bis 6236.
export const Q = { surahs: [], ayahs: [], heads: {}, pageFirst: [], pageChars: [] };

const strip = t => t.replace(/[\u00a0 ]/g, '');

export function setData(raw) {
  Q.surahs = raw.surahs.map(([name, madani, count, first, page], i) => ({ n: i + 1, name, madani: !!madani, count, first, page }));
  Q.ayahs = raw.ayahs.map(([text, s, a, page, juz, sajda, runs], i) => ({ id: i + 1, text, s, a, page, juz, sajda: !!sajda, runs }));
  Q.heads = raw.heads;
  Q.pageFirst = [];
  Q.pageChars = [];
  for (const y of Q.ayahs) {
    Q.pageFirst[y.page] ??= y.id;
    Q.pageChars[y.page] = (Q.pageChars[y.page] || 0) + strip(y.text).length;
  }
  Q.pageFirst[605] = 6237;
}

export async function load() {
  const r = await fetch('data/quran.json');
  if (!r.ok) throw new Error('quran.json ' + r.status);
  setData(await r.json());
}

export const ayah = id => Q.ayahs[id - 1];
export const words = id => ayah(id).text.split(' ');
export const surah = n => Q.surahs[n - 1];
export const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
export const surahIds = n => range(surah(n).first, surah(n).first + surah(n).count - 1);
export const pageIds = p => range(Q.pageFirst[p], Q.pageFirst[p + 1] - 1);
/** Anteil eines Verses an seiner Mushaf-Seite (0..1) */
export const weight = id => strip(ayah(id).text).length / Q.pageChars[ayah(id).page];
/** Wort ohne Pausen- und Randzeichen, nur zum Vergleichen */
export const bare = w => w.replace(/[\u06d6-\u06db\u06de\u06e9\u00a0]/g, '');

// ---------- Arabische Zahlen und Zählformen ----------
export const ar = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
export function count(n, [one, two, few, many]) {
  if (n === 1) return one;
  if (n === 2) return two;
  const r = n % 100;
  return `${ar(n)} ${n === 0 || (r >= 3 && r <= 10) ? few : many}`;
}
export const AYAT = ['آية واحدة', 'آيتان', 'آيات', 'آية'];
export const PAGES = ['صفحة واحدة', 'صفحتان', 'صفحات', 'صفحة'];
export const DAYS = ['يوم واحد', 'يومان', 'أيام', 'يومًا'];

/** «البقرة ١–٥» */
export function label(ids) {
  const a = ayah(ids[0]), b = ayah(ids[ids.length - 1]);
  if (a.s !== b.s) return `${surah(a.s).name} ${ar(a.a)} – ${surah(b.s).name} ${ar(b.a)}`;
  return a.a === b.a ? `${surah(a.s).name}، الآية ${ar(a.a)}` : `${surah(a.s).name}، الآيات ${ar(a.a)}–${ar(b.a)}`;
}
