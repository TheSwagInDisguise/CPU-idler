import './style.css';
import { Game, newState } from './game.js';
import { loadState, saveState } from './save.js';
import { UI } from './ui.js';
import { openModMenu } from './mod.js';
import { initPlatform } from './platform.js';

let game, ui;
let last = performance.now();
let uiAcc = 0, saveAcc = 0;
let paused = false;

function boot(state, { offline = true, firstRun = false } = {}) {
  game = new Game(state);
  const hooks = {
    openMod: () => openModMenu(ui),
    onReset: () => { boot(newState(), { offline: false, firstRun: true }); },
    onImport: st => { boot(st, { offline: false }); saveState(game.s); ui.toast('Save imported', 'good'); },
  };
  document.querySelector('#modal-root').innerHTML = '';
  ui = new UI(game, hooks);
  window.__game = game; // handy for debugging in devtools
  if (offline) {
    const r = game.applyOffline((Date.now() - game.s.lastSaved) / 1000);
    if (r && r.value > 0) ui.showOffline(r);
  }
  if (firstRun) ui.showHelp();
  ui.update();
}

function frame(now) {
  const dt = Math.min(1, (now - last) / 1000);
  last = now;
  if (!paused) {
    game.tick(dt);
    uiAcc += dt;
    saveAcc += dt;
    ui.drainEvents();
    if (uiAcc >= 0.1) { uiAcc = 0; ui.update(); }
    if (saveAcc >= 10) { saveAcc = 0; saveState(game.s); }
  }
  requestAnimationFrame(frame);
}

const saved = loadState();
boot(saved || newState(), { offline: !!saved, firstRun: !saved });

initPlatform({
  onPause: () => { if (!paused) { saveState(game.s); paused = true; } },
  onResume: () => {
    if (!paused) return;
    paused = false;
    last = performance.now();
    const r = game.applyOffline((Date.now() - game.s.lastSaved) / 1000);
    if (r && r.value > 0) ui.showOffline(r);
  },
  onBack: () => ui.closeTopModal(),
});

requestAnimationFrame(frame);
