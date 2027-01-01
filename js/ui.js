// Kleine Helfer für die Oberfläche
import { ar, ayah, words } from './data.js';

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(x => x != null && x !== false));
  return el;
}

const PATHS = {
  today: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  book: '<path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500v13"/>',
  list: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  chart: '<path d="M5 20v-7M12 20V5M19 20V10"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  back: '<path d="m9 5 7 7-7 7"/>',
  fwd: '<path d="m15 5-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  play: '<path d="M8 5v14l11-7z" fill="currentColor"/>',
  stop: '<path d="M7 7h10v10H7z" fill="currentColor"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  repeat: '<path d="M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5"/>',
  mark: '<path d="M7 4h10v16l-5-4-5 4z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
export function icon(name) {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]}</svg>`;
  return t.content.firstChild;
}

let toastTimer;
export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 3200);
}

export function sheet(...kids) {
  const d = h('dialog', { onclick: e => e.target === d && d.close(), onclose: () => d.remove() }, h('div', { class: 'sheet' }, kids));
  document.body.append(d);
  d.showModal();
  return d;
}
export function confirmSheet(title, text, action, fn) {
  const d = sheet(h('h2', {}, title), h('p', { class: 'soft' }, text),
    h('button', { class: 'btn danger wide', onclick: () => { d.close(); fn(); } }, action),
    h('button', { class: 'btn wide', onclick: () => d.close() }, 'إلغاء'));
}

/** Auswahlgruppe. items: [[wert, text], ...] */
export function options(items, value, onPick) {
  const box = h('div', { class: 'opts', role: 'group' });
  for (const [v, text] of items) {
    box.append(h('button', { class: 'opt', type: 'button', 'aria-pressed': String(v === value), onclick: e => {
      for (const b of box.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
      onPick(v);
    } }, text));
  }
  return box;
}
export const field = (title, control) => h('div', { class: 'field' }, h('span', {}, title), control);
export function select(items, value, onPick) {
  const s = h('select', { onchange: () => onPick(s.value) }, items.map(([v, t]) => h('option', { value: v }, t)));
  s.value = value;
  return s;
}

/** Ein Vers als einzelne Wörter plus Verszeichen */
export function verse(id) {
  const ws = words(id).map((t, i) => h('span', { class: 'w', 'data-id': id, 'data-i': i }, t));
  const out = [];
  ws.forEach(w => out.push(w, ' '));
  out.push(h('span', { class: 'end' }, ar(ayah(id).a)), ' ');
  return { ws, nodes: out };
}
export const bar = p => h('div', { class: 'bar' }, h('i', { style: `width:${Math.round(p * 100)}%` }));
