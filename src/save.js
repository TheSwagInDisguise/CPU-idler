import { migrate, newState } from './game.js';

const KEY = 'cpuidler.save.v1';

export function saveState(state) {
  state.lastSaved = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}

export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return migrate(JSON.parse(raw));
  } catch { return null; }
}

export function clearSave() { localStorage.removeItem(KEY); }

export function exportSave(state) {
  const json = JSON.stringify(state);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function importSave(text) {
  const bin = atob(text.trim());
  const json = new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
  const obj = JSON.parse(json);
  if (typeof obj !== 'object' || obj === null || !('data' in obj)) throw new Error('Not a CPU Idler save');
  return migrate(obj);
}

export { newState };
