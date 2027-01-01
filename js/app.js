// Einstieg: Daten laden, Ansichten schalten, Offline-Dienst anmelden.
import { load } from './data.js';
import { open, save, st } from './store.js';
import { stop, unlock } from './audio.js';
import { h, icon } from './ui.js';
import { homeView, progressView, settingsView, surahsView, welcomeView } from './views.js';
import { freeView, lessonView, reviewView } from './study.js';
import { mushafView } from './mushaf.js';

const ROUTES = { welcome: welcomeView, home: homeView, mushaf: mushafView, surahs: surahsView, progress: progressView, settings: settingsView, lesson: lessonView, review: reviewView, free: freeView };
const TABS = [['home', 'today', 'اليوم'], ['mushaf', 'book', 'المصحف'], ['surahs', 'list', 'السور'], ['progress', 'chart', 'تقدّمي']];
const view = document.getElementById('view'), nav = document.getElementById('nav');
let cleanup = null;

function route() {
  let [name, arg] = location.hash.slice(1).split('/');
  if (!ROUTES[name]) name = 'home';
  if (!st.onboarded) name = 'welcome';
  else if (name === 'welcome') name = 'home';
  cleanup?.();
  stop();
  document.querySelectorAll('dialog').forEach(d => d.close());
  nav.hidden = !TABS.some(t => t[0] === name);
  nav.replaceChildren(...TABS.map(([id, ic, t]) => h('a', { href: '#' + id, 'aria-current': id === name && 'page' }, icon(ic), t)));
  cleanup = ROUTES[name](view, arg) || null;
  if (name !== 'mushaf') scrollTo(0, 0);
}

addEventListener('pointerup', unlock, { once: true });
load().then(() => {
  open(); // erst nach den Korandaten: der Lernstand wird gegen sie geprüft
  route();
  addEventListener('hashchange', route);
  // Über Nacht offen gelassen: beim Zurückkehren den neuen Tag zeigen
  let seen = new Date().toDateString();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return save();
    const now = new Date().toDateString();
    if (now !== seen) { seen = now; if (['', '#home'].includes(location.hash)) route(); }
  });
}).catch(() => {
  view.replaceChildren(h('div', { class: 'finish' }, h('h1', {}, 'تعذّر فتح المصحف'), h('p', { class: 'soft' }, 'تحقّق من الاتصال بالإنترنت ثم أعد المحاولة.'),
    h('button', { class: 'btn main', onclick: () => location.reload() }, 'إعادة المحاولة')));
});

// Lokal beim Entwickeln ohne Zwischenspeicher, außer mit ?sw
if ('serviceWorker' in navigator && (location.hostname !== 'localhost' || location.search === '?sw')) {
  navigator.serviceWorker.register('sw.js');
}
