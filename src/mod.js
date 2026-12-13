// In-game mod menu: cheats and debugging tools for your own save.
import { HARDWARE, UPGRADES, RESEARCH, ACHIEVEMENTS } from './data.js';
import { defaultMods } from './game.js';
import { fmtBytes, fmtNum } from './format.js';
import { h } from './ui.js';
import { sfx } from './audio.js';

export function openModMenu(ui) {
  const g = ui.g;
  const s = g.s;
  ui.modal((m, close) => {
    const render = () => {
      const top = m.scrollTop;
      m.innerHTML = '';
      m.append(h('button', { class: 'close-x', onclick: close }, '×'), h('h2', {}, 'MOD MENU'));
      m.append(h('p', {}, `Data ${fmtBytes(s.data)} · Rate ${fmtBytes(g.rate())}/s · Wafers ${fmtNum(s.wafers)}`));

      const group = (title, buttons) => {
        m.append(h('div', { class: 'mod-group' }, title));
        const grid = h('div', { class: 'mod-btns' });
        for (const [label, fn, on] of buttons) {
          grid.append(h('button', { class: on ? 'on' : '', onclick: () => { fn(); sfx.buy(); g.invalidate(); render(); } }, label));
        }
        m.append(grid);
      };
      const choice = (title, key, values, fmt = v => `×${v}`) =>
        group(title, values.map(v => [fmt(v), () => { s.mods[key] = v; }, s.mods[key] === v]));
      const flag = key => () => { s.mods[key] = !s.mods[key]; };

      group('Resources', [
        ['+1 MB', () => g.gain(1e6)],
        ['+1 TB', () => g.gain(1e12)],
        ['+1 EB', () => g.gain(1e18)],
        ['+1 hour', () => g.gain(g.baseRate() * 3600 + 1)],
        ['+1 day', () => g.gain(g.baseRate() * 86400 + 1)],
        ['×1000 data', () => g.gain(Math.max(s.data, 1) * 999)],
        ['+10 wafers', () => { s.wafers += 10; s.prestige.lifetimeWafers += 10; }],
        ['+1K wafers', () => { s.wafers += 1000; s.prestige.lifetimeWafers += 1000; }],
        ['Data → 0', () => { s.data = 0; }],
      ]);
      choice('Game speed', 'speed', [1, 2, 5, 10, 50, 100]);
      choice('Production multiplier', 'prodMult', [1, 10, 100, 1e3, 1e6, 1e9], v => `×${fmtNum(v)}`);
      choice('Tap multiplier', 'tapMult', [1, 10, 100, 1e3, 1e6, 1e9], v => `×${fmtNum(v)}`);
      choice('Auto-tapper (taps/sec)', 'autoTap', [0, 5, 10, 20, 50, 100], v => (v ? `${v}/s` : 'Off'));
      group('Toggles', [
        ['Free shopping', flag('free'), s.mods.free],
        ['No heat', flag('noHeat'), s.mods.noHeat],
        ['Auto-buy all', flag('autoBuy'), s.mods.autoBuy],
        ['Instant jobs', flag('instantJobs'), s.mods.instantJobs],
        ['No malware', flag('noVirus'), s.mods.noVirus],
        ['Golden rain', flag('goldenRain'), s.mods.goldenRain],
      ]);
      group('Unlocks', [
        ['+10 each HW', () => HARDWARE.forEach(hw => { s.hw[hw.id] = g.owned(hw.id) + 10; })],
        ['+100 each HW', () => HARDWARE.forEach(hw => { s.hw[hw.id] = g.owned(hw.id) + 100; })],
        ['All upgrades', () => { s.upgrades = UPGRADES.map(u => u.id); }],
        ['Max research', () => RESEARCH.forEach(r => { s.research[r.id] = r.max; })],
        ['All achievements', () => { s.achievements = ACHIEVEMENTS.map(a => a.id); }],
        ['Max overclock', () => { g.setOc(g.maxOc()); }],
      ]);
      group('Events', [
        ['Golden packet', () => g.spawnGolden()],
        ['Spawn malware', () => g.spawnVirus()],
        ['Cool down', () => { s.heat = 0; s.throttle = 0; }],
        ['Frenzy ×7', () => g.addBuff('prod', 7, 60, 'Compute Frenzy')],
        ['Finish jobs', () => s.jobs.active.forEach(j => { j.left = 0; })],
        ['New contracts', () => g.refreshJobOffers()],
        ['Sim 8h offline', () => { const r = g.applyOffline(8 * 3600); if (r) ui.showOffline(r); }],
        ['Force tape-out', () => { g.prestige(true); ui.rebuildTab(); }],
        ['Reset mods', () => { s.mods = defaultMods(); }],
      ]);
      requestAnimationFrame(() => { m.scrollTop = top; });
      m.append(h('p', { style: 'font-size:11px;margin-top:12px' }, 'Mods affect only this save. Hide the MOD button in More → Settings; tap the version text 5 times to bring it back.'));
    };
    render();
  }, 'mod');
}
