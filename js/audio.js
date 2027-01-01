// Rezitation: lädt jeden Vers einmal, legt ihn offline ab und meldet das gerade gesprochene Wort.
import { ayah, label } from './data.js';
import { st } from './store.js';

export const RECITERS = {
  husary: ['محمود خليل الحصري', 'Husary_64kbps'],
  minshawi: ['محمد صديق المنشاوي', 'Minshawy_Murattal_128kbps'],
  alafasy: ['مشاري راشد العفاسي', 'Alafasy_64kbps'],
  abdulbasit: ['عبد الباسط عبد الصمد', 'Abdul_Basit_Murattal_64kbps'],
  muallim: ['الحصري (المصحف المعلّم)', 'Husary_Muallim_128kbps'],
};
const CACHE = 'wird-audio';
const el = new Audio();
el.preload = 'auto';
const timing = {};
let run = 0, cancel = null, objectUrl = null, unlocked = false;

const pad = n => String(n).padStart(3, '0');
export const url = (id, rec = st.settings.reciter) =>
  `https://everyayah.com/data/${RECITERS[rec][1]}/${pad(ayah(id).s)}${pad(ayah(id).a)}.mp3`;

async function blob(u) {
  let cache = null;
  try { cache = await caches.open(CACHE); } catch { /* ohne HTTPS nicht verfügbar */ }
  const hit = await cache?.match(u);
  if (hit) return hit.blob();
  const r = await fetch(u);
  if (!r.ok) throw new Error('audio ' + r.status);
  if (cache) await cache.put(u, r.clone()).catch(() => {});
  return r.blob();
}

async function times(rec) {
  timing[rec] ??= fetch(`data/timing/${rec}.json`).then(r => (r.ok ? r.json() : Promise.reject(r.status)));
  try { return await timing[rec]; } catch { delete timing[rec]; return null; }
}

/** iOS erlaubt Ton nur nach einer Berührung: beim ersten Tippen stumm freischalten. */
export function unlock() {
  if (unlocked) return;
  unlocked = true;
  el.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
  el.play().catch(() => {});
}

export function stop() {
  run++;
  el.pause();
  cancel?.();
  cancel = null;
}
export const playing = () => !!cancel;

function playOnce(src, flat, rate, onWord) {
  return new Promise((resolve, reject) => {
    let raf = 0, last = -1;
    const end = fn => v => {
      cancelAnimationFrame(raf);
      el.onended = el.onerror = null;
      cancel = null;
      fn(v);
    };
    const tick = () => {
      if (flat && onWord) {
        const ms = el.currentTime * 1000;
        let w = -1;
        for (let i = 0; i < flat.length && flat[i + 1] <= ms; i += 2) w = flat[i];
        if (w !== last) onWord((last = w));
      }
      raf = requestAnimationFrame(tick);
    };
    cancel = end(resolve);
    el.onended = end(resolve);
    el.onerror = end(() => reject(new Error('audio')));
    el.src = src;
    el.playbackRate = el.defaultPlaybackRate = rate;
    el.play().then(() => { raf = requestAnimationFrame(tick); }, e => {
      if (e.name !== 'AbortError') end(reject)(e);
    });
  });
}

/** Spielt Verse nacheinander. Gibt true zurück, wenn nicht abgebrochen wurde. */
export async function play(ids, { repeat = 1, onAyah, onWord, onRepeat } = {}) {
  stop();
  const me = ++run, rec = st.settings.reciter;
  cancel = () => {};
  try {
    const table = onWord ? await times(rec) : null;
    for (let k = 0; k < ids.length; k++) {
      if (me !== run) return false;
      const data = await blob(url(ids[k], rec));
      if (me !== run) return false;
      if (ids[k + 1]) blob(url(ids[k + 1], rec)).catch(() => {});
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = URL.createObjectURL(data);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: label([ids[k]]), artist: RECITERS[rec][0] });
      }
      onAyah?.(ids[k]);
      for (let r = 1; r <= repeat; r++) {
        onRepeat?.(r);
        await playOnce(objectUrl, table?.[ids[k] - 1], st.settings.rate, w => onWord?.(ids[k], w));
        if (me !== run) return false;
      }
    }
    return true;
  } finally {
    if (me === run) cancel = null;
  }
}

/** Lädt Verse für die Nutzung ohne Internet. */
export async function download(ids, onProgress) {
  let done = 0, failed = 0;
  const rec = st.settings.reciter, todo = [...ids];
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (todo.length) {
      try { await blob(url(todo.shift(), rec)); } catch { failed++; }
      onProgress(++done / ids.length);
    }
  }));
  return failed;
}
