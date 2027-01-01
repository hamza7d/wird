// Speichert den Lernstand nur auf diesem Gerät.
import { defaults, revive } from './plan.js';

const KEY = 'wird.v1';
export let st = defaults();

export function open() {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    try {
      st = revive(JSON.parse(raw));
    } catch {
      // Unlesbaren Stand nie überschreiben, sondern beiseitelegen
      localStorage.setItem(`${KEY}.damaged.${Date.now()}`, raw);
    }
  }
  navigator.storage?.persist?.().catch(() => {});
}
export function save() {
  localStorage.setItem(KEY, JSON.stringify(st));
}
export function replace(raw) {
  st = revive(raw);
  save();
}
export function reset() {
  st = defaults();
  save();
}
