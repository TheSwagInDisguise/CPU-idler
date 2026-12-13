// DOM rendering. Tabs are built once when opened and then cheaply updated ~10×/s.
import { HARDWARE, UPGRADES, JOB_TEMPLATES, RESEARCH, ACHIEVEMENTS, NODES } from './data.js';
import { PRESTIGE_THRESHOLD, THROTTLE_SECS } from './game.js';
import { fmtBytes, fmtNum, fmtTime, setNotation } from './format.js';
import { sfx, setSound } from './audio.js';
import { buzz, setHaptics } from './platform.js';
import { saveState, exportSave, importSave, clearSave } from './save.js';

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';

const $ = sel => document.querySelector(sel);
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null) el.append(c instanceof Node ? c : document.createTextNode(c));
  return el;
}
function setText(el, t) { if (el.textContent !== t) el.textContent = t; }
function setDisabled(el, d) { if (el.disabled !== d) el.disabled = d; }

export class UI {
  constructor(game, hooks) {
    this.g = game;
    this.hooks = hooks; // { onReset(state), onImport(state), openMod() }
    this.tab = 'hardware';
    this.tabView = null;
    this.modalStack = [];
    this.applySettings();
    this.buildChip();
    this.bindStage();
    this.bindTabs();
    this.openTab('hardware');
  }

  get s() { return this.g.s; }

  applySettings() {
    const st = this.s.settings;
    setNotation(st.notation);
    setSound(st.sound);
    setHaptics(st.haptics);
    $('#mod-fab').classList.toggle('hidden', !st.showMod);
  }

  // ---------------- Stage ----------------
  buildChip() {
    const pins = $('.chip .pins');
    const ns = 'http://www.w3.org/2000/svg';
    for (let i = 0; i < 10; i++) {
      const p = 44 + i * 12.4;
      for (const [x, y, w, hh] of [[p, 18, 5, 16], [p, 166, 5, 16], [18, p, 16, 5], [166, p, 16, 5]]) {
        const r = document.createElementNS(ns, 'rect');
        r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', w); r.setAttribute('height', hh); r.setAttribute('rx', 1.5);
        pins.append(r);
      }
    }
    const traces = $('.chip .traces');
    const paths = ['M60 70 H80 V60', 'M140 70 H120 V60', 'M60 130 H80 V140', 'M140 130 H120 V140', 'M70 100 H60', 'M130 100 H140', 'M100 70 V58', 'M100 130 V142'];
    for (const d of paths) {
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', d);
      traces.append(p);
    }
  }

  bindStage() {
    const chip = $('#chip');
    chip.addEventListener('pointerdown', e => {
      e.preventDefault();
      const res = this.g.tap();
      chip.classList.add('pressed');
      setTimeout(() => chip.classList.remove('pressed'), 70);
      const rect = $('#stage').getBoundingClientRect();
      this.floatText(e.clientX - rect.left, e.clientY - rect.top, '+' + fmtBytes(res.value), res.crit);
      if (res.crit) { sfx.crit(); buzz('medium'); } else { sfx.tap(); buzz('light'); }
    });
    chip.addEventListener('contextmenu', e => e.preventDefault());
    $('#golden').addEventListener('pointerdown', e => {
      e.preventDefault();
      const r = this.g.clickGolden();
      if (!r) return;
      sfx.golden(); buzz('heavy');
      const rect = $('#stage').getBoundingClientRect();
      for (let i = 0; i < 18; i++) this.bit(e.clientX - rect.left, e.clientY - rect.top, '#ffd54a');
    });
    $('#oc-minus').addEventListener('click', () => { this.g.setOc(this.s.oc - 1); sfx.tap(); });
    $('#oc-plus').addEventListener('click', () => {
      if (this.g.setOc(this.s.oc + 1)) sfx.buy(); else sfx.deny();
    });
    $('#mod-fab').addEventListener('click', () => this.hooks.openMod());
    $('#wafers').addEventListener('click', () => this.openTab('fab'));
  }

  floatText(x, y, text, crit) {
    if (!this.s.settings.particles) return;
    const fx = $('#fx');
    if (fx.childElementCount > 60) return;
    const el = h('div', { class: 'float' + (crit ? ' crit' : '') }, text);
    el.style.left = x + (Math.random() * 30 - 15) + 'px';
    el.style.top = y + 'px';
    fx.append(el);
    setTimeout(() => el.remove(), 900);
    for (let i = 0; i < (crit ? 10 : 4); i++) this.bit(x, y);
  }
  bit(x, y, color) {
    if (!this.s.settings.particles) return;
    const el = h('div', { class: 'bit' });
    const a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 50;
    el.style.left = x + 'px'; el.style.top = y + 'px';
    el.style.setProperty('--dx', Math.cos(a) * d + 'px');
    el.style.setProperty('--dy', Math.sin(a) * d + 'px');
    if (color) el.style.background = color;
    $('#fx').append(el);
    setTimeout(() => el.remove(), 600);
  }

  updateStage() {
    const g = this.g, s = this.s;
    setText($('#data'), fmtBytes(s.data));
    setText($('#rate'), fmtBytes(g.rate()) + '/s');
    setText($('#node'), g.nodeName());
    setText($('#wafers'), '💿 ' + fmtNum(s.wafers));

    // Heat colour drives the chip glow.
    const heat = s.heat;
    const glow = s.throttle > 0 ? '#ff5470' : heat < 50 ? '#3cf0c5' : heat < 80 ? '#ffb547' : '#ff5470';
    document.documentElement.style.setProperty('--glow', glow);
    $('#app').classList.toggle('throttled', s.throttle > 0);
    $('#heat-fill').style.width = heat.toFixed(1) + '%';
    const temp = Math.round(30 + heat * 0.7);
    setText($('#heat-txt'), s.throttle > 0 ? `THROTTLE ${Math.ceil(s.throttle)}s` : `${temp}°C`);

    const max = g.maxOc();
    $('#oc-row').classList.toggle('hidden', max === 0 && s.oc === 0);
    const pips = $('#oc-pips');
    if (pips.childElementCount !== 5) { pips.innerHTML = ''; for (let i = 0; i < 5; i++) pips.append(h('i')); }
    [...pips.children].forEach((p, i) => { p.className = i < s.oc ? 'on' : i >= max ? 'locked' : ''; });
    setDisabled($('#oc-minus'), s.oc === 0);
    setDisabled($('#oc-plus'), s.oc >= max || s.throttle > 0);
    const net = g.netHeat();
    setText($('#oc-txt'), `×${g.ocMult().toFixed(1)}${s.oc > 0 ? (net > 0 ? ' 🔥' : ' ✓') : ''}`);

    // Buffs
    const bw = $('#buffs');
    const items = s.buffs.map(b => [`${b.label} ×${b.mult} ${Math.ceil(b.left)}s`, 'buff gold']);
    if (s.throttle > 0) items.push([`Thermal throttle ×${0.1}`, 'buff bad']);
    if (s.virus.active) items.push(['Malware ×0.5', 'buff bad']);
    const key = items.map(i => i[0]).join('|');
    if (bw.dataset.key !== key) {
      bw.dataset.key = key;
      bw.innerHTML = '';
      items.forEach(([t, c]) => bw.append(h('span', { class: c }, t)));
    }

    // Golden packet
    const gold = $('#golden');
    if (s.golden.active) {
      gold.classList.remove('hidden');
      gold.style.left = s.golden.active.x * 100 + '%';
      gold.style.top = s.golden.active.y * 100 + '%';
      gold.style.opacity = Math.min(1, s.golden.active.left / 2).toFixed(2);
    } else gold.classList.add('hidden');

    // Virus
    const v = $('#virus');
    if (s.virus.active) {
      v.classList.remove('hidden');
      const maxHp = 5 + s.prestige.count;
      $('#virus-hp-bar').style.width = (s.virus.active.hp / maxHp) * 100 + '%';
    } else v.classList.add('hidden');

    // Badges
    const ups = g.availableUpgrades();
    const affordable = ups.filter(u => u.cost <= s.data).length;
    const bu = $('#badge-upgrades');
    bu.classList.toggle('hidden', affordable === 0);
    setText(bu, String(affordable));
    const free = g.jobSlots() - s.jobs.active.length;
    const bj = $('#badge-jobs');
    bj.classList.toggle('hidden', free <= 0);
    setText(bj, String(free));
  }

  // ---------------- Events from engine ----------------
  drainEvents() {
    for (const e of this.g.events.splice(0)) {
      switch (e.type) {
        case 'achievement': this.toast(`🏆 ${e.name} — ${e.desc}`, 'toast-ach'); sfx.achievement(); buzz('medium'); break;
        case 'golden':
          this.toast(e.reward === 'lucky' ? `◆ Lucky Packet! +${fmtBytes(e.value)}` : `◆ ${e.text}`, 'toast-ach'); break;
        case 'golden-spawn': break;
        case 'throttle': this.toast('🔥 CPU overheated! Thermal throttling engaged.', 'bad'); sfx.alarm(); buzz('heavy'); break;
        case 'virus-spawn': this.toast('⚠ Malware detected! Tap the chip to purge it.', 'bad'); sfx.alarm(); break;
        case 'virus-killed': this.toast(`🛡 Malware purged! Bounty +${fmtBytes(e.value)}`, 'good'); sfx.job(); break;
        case 'job': this.toast(e.value !== undefined ? `✔ ${e.name} complete: +${fmtBytes(e.value)}` : `✔ ${e.text}`, 'good'); sfx.job(); break;
        case 'prestige': sfx.prestige(); break;
      }
    }
  }

  toast(text, cls = '') {
    const wrap = $('#toasts');
    while (wrap.childElementCount >= 4) wrap.firstChild.remove();
    const t = h('div', { class: 'toast ' + cls }, text);
    wrap.append(t);
    setTimeout(() => t.remove(), 3000);
  }

  // ---------------- Modals ----------------
  modal(build, cls = '') {
    const box = h('div', { class: 'modal ' + cls });
    const bg = h('div', { class: 'modal-bg' }, box);
    const close = () => { bg.remove(); this.modalStack = this.modalStack.filter(m => m !== close); };
    bg.addEventListener('pointerdown', e => { if (e.target === bg) close(); });
    build(box, close);
    $('#modal-root').append(bg);
    this.modalStack.push(close);
    return close;
  }
  closeTopModal() {
    const c = this.modalStack[this.modalStack.length - 1];
    if (c) { c(); return true; }
    return false;
  }
  confirm(title, text, okLabel, onOk, danger = false) {
    this.modal((m, close) => {
      m.append(h('h2', {}, title), h('p', {}, text),
        h('div', { class: 'row-btns' },
          h('button', { class: 'buy ghost', onclick: close }, 'Cancel'),
          h('button', { class: 'buy ' + (danger ? 'danger' : 'gold'), onclick: () => { close(); onOk(); } }, okLabel)));
    });
  }
  showOffline(r) {
    this.modal((m, close) => {
      m.append(
        h('h2', {}, 'Welcome back!'),
        h('p', {}, `Your machines kept crunching for ${fmtTime(r.used)}${r.used < r.secs ? ` (capped — you were away ${fmtTime(r.secs)})` : ''} at ${Math.round(this.g.offlineEfficiency() * 100)}% efficiency.`),
        h('div', { class: 'big' }, '+' + fmtBytes(r.value)),
        h('div', { class: 'row-btns' }, h('button', { class: 'buy', onclick: close }, 'Collect')));
    });
  }
  showHelp() {
    this.modal((m, close) => {
      m.append(
        h('h2', {}, 'How to play'),
        h('p', { html: '<b>Tap the CPU</b> to generate data. Spend data on <b>Hardware</b> that generates bytes every second. Owning 10, 25, 50, 100… of a part doubles its output.' }),
        h('p', { html: '<b>Upgrades</b> multiply output, unlock <b>overclocking</b> and better cooling. Overclocking boosts everything — but if heat hits 100% you get <b>throttled</b>.' }),
        h('p', { html: 'Catch <b>golden packets</b> ◆ for bonuses, purge <b>malware</b> by tapping, and run <b>Jobs</b> for big payouts.' }),
        h('p', { html: 'At 1 TB total, <b>tape out</b> in the <b>Fab</b>: reset for <b>wafers</b> 💿, shrink your process node, and buy permanent <b>Research</b>.' }),
        h('button', { class: 'buy', style: 'width:100%', onclick: close }, "Let's compute"));
    });
  }

  // ---------------- Tabs ----------------
  bindTabs() {
    document.querySelectorAll('#tabs button').forEach(b => b.addEventListener('click', () => this.openTab(b.dataset.tab)));
  }
  openTab(name) {
    this.tab = name;
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    const panel = $('#panel');
    panel.innerHTML = '';
    panel.scrollTop = 0;
    const views = { hardware: HardwareView, upgrades: UpgradesView, jobs: JobsView, fab: FabView, stats: StatsView, settings: SettingsView };
    this.tabView = new views[name](this, panel);
    this.tabView.update();
  }
  rebuildTab() { this.openTab(this.tab); }

  update() {
    this.updateStage();
    this.tabView?.update();
  }
}

// ======================= Tab views =======================
class HardwareView {
  constructor(ui, el) {
    this.ui = ui; this.g = ui.g;
    const seg = h('div', { class: 'seg' });
    for (const a of [1, 10, 100, 'max']) {
      const b = h('button', { class: ui.s.settings.buyAmt === a ? 'on' : '', onclick: () => { ui.s.settings.buyAmt = a; [...seg.children].forEach(c => c.classList.toggle('on', c === b)); } }, a === 'max' ? 'MAX' : '×' + a);
      seg.append(b);
    }
    el.append(h('div', { class: 'section-title' }, h('span', {}, 'Hardware'), seg));
    this.rows = HARDWARE.map((hw, i) => {
      const count = h('b', {}, '0');
      const name = h('div', { class: 'name' }, hw.name);
      const sub = h('div', { class: 'sub' });
      const bar = h('div');
      const btn = h('button', { class: 'buy' });
      btn.addEventListener('click', () => {
        if (this.g.buyHardware(hw.id)) { sfx.buy(); buzz('light'); } else { sfx.deny(); }
        this.update();
      });
      const card = h('div', { class: 'card' }, h('div', { class: 'ico' }, hw.icon, count), h('div', { class: 'body' }, name, sub, h('div', { class: 'prog' }, bar)), btn);
      el.append(card);
      return { hw, i, card, count, name, sub, bar, btn };
    });
  }
  update() {
    const g = this.g, s = g.s;
    let shownLocked = false;
    for (const r of this.rows) {
      const unlocked = g.isHwUnlocked(r.i);
      if (!unlocked) {
        r.card.classList.toggle('hidden', shownLocked);
        r.card.classList.add('locked');
        if (!shownLocked) { setText(r.name, '???'); setText(r.sub, `Unlocks at ${fmtBytes(r.hw.base * 0.5)} total`); }
        shownLocked = true;
        setDisabled(r.btn, true);
        setText(r.btn, 'Locked');
        continue;
      }
      r.card.classList.remove('hidden', 'locked');
      setText(r.name, r.hw.name);
      const n = g.owned(r.hw.id);
      setText(r.count, String(n));
      const each = g.hwRateEach(r.hw.id) * g.permanentMult();
      setText(r.sub, n ? `${fmtBytes(each)}/s each · ${fmtBytes(each * n)}/s total` : `${fmtBytes(each)}/s each — ${r.hw.desc}`);
      const next = g.nextMilestone(r.hw.id);
      const prevIdx = [0, 25, 50, 100, 150, 200, 250, 300, 400, 500, 600, 700, 800, 900, 1000].filter(m => m <= n).pop();
      r.bar.style.width = next ? ((n - prevIdx) / (next - prevIdx)) * 100 + '%' : '100%';
      const amt = g.resolveBuyAmount(r.hw.id);
      const cost = g.hwCost(r.hw.id, amt);
      const label = `${s.mods.free ? 'FREE' : fmtBytes(cost)}`;
      if (r.btn.dataset.l !== label + amt) { r.btn.dataset.l = label + amt; r.btn.innerHTML = `${label}<small>buy ${amt}</small>`; }
      setDisabled(r.btn, !s.mods.free && cost > s.data);
    }
  }
}

class UpgradesView {
  constructor(ui, el) { this.ui = ui; this.g = ui.g; this.el = el; this.key = ''; }
  build() {
    const g = this.g, el = this.el;
    el.innerHTML = '';
    const ups = g.availableUpgrades();
    const buyAll = h('button', { class: 'buy gold', onclick: () => { const n = g.buyAllUpgrades(); if (n) { sfx.buy(); this.ui.toast(`Bought ${n} upgrade${n > 1 ? 's' : ''}`, 'good'); } else sfx.deny(); } }, 'Buy all affordable');
    this.buyAll = buyAll;
    el.append(h('div', { class: 'section-title' }, h('span', {}, `Upgrades · ${g.s.upgrades.length}/${UPGRADES.length} owned`)));
    el.append(h('div', { class: 'row-btns' }, buyAll));
    if (!ups.length) el.append(h('div', { class: 'empty' }, 'No upgrades available right now. Buy more hardware and keep generating data to unlock more.'));
    this.rows = ups.map(u => {
      const btn = h('button', { class: 'buy', onclick: () => { if (g.buyUpgrade(u.id)) { sfx.buy(); buzz('light'); } else sfx.deny(); } }, g.s.mods.free ? 'FREE' : fmtBytes(u.cost));
      const icon = { hw: '⇡', all: '✦', tap: '☝', tapPct: '⌘', cool: '❄', oc: '⚡', jobs: '☰', crit: '✧', luck: '◆' }[u.type];
      el.append(h('div', { class: 'card' }, h('div', { class: 'ico' }, icon), h('div', { class: 'body' }, h('div', { class: 'name' }, u.name), h('div', { class: 'sub' }, u.desc)), btn));
      return { u, btn };
    });
  }
  update() {
    const g = this.g;
    const key = g.availableUpgrades().map(u => u.id).join(',');
    if (key !== this.key) { this.key = key; this.build(); }
    for (const r of this.rows) setDisabled(r.btn, !g.s.mods.free && r.u.cost > g.s.data);
    setDisabled(this.buyAll, !this.rows.some(r => g.s.mods.free || r.u.cost <= g.s.data));
  }
}

class JobsView {
  constructor(ui, el) { this.ui = ui; this.g = ui.g; this.el = el; this.key = ''; }
  build() {
    const g = this.g, s = g.s, el = this.el;
    el.innerHTML = '';
    this.title = h('span');
    el.append(h('div', { class: 'section-title' }, this.title));
    this.active = s.jobs.active.map(j => {
      const t = JOB_TEMPLATES.find(x => x.id === j.tid);
      const bar = h('div'); const sub = h('div', { class: 'sub' });
      el.append(h('div', { class: 'card' }, h('div', { class: 'ico' }, '⟳'), h('div', { class: 'body' }, h('div', { class: 'name' }, t.name), sub, h('div', { class: 'prog' }, bar))));
      return { j, bar, sub };
    });
    if (!s.jobs.active.length) el.append(h('div', { class: 'empty' }, 'No jobs running. Pick a contract below.'));
    this.refresh = h('span');
    el.append(h('div', { class: 'section-title' }, h('span', {}, 'Contracts'), this.refresh));
    this.offers = s.jobs.offers.map(o => {
      const t = JOB_TEMPLATES.find(x => x.id === o.tid);
      const sub = h('div', { class: 'sub' });
      const btn = h('button', { class: 'buy', onclick: () => { if (g.startJob(o.uid)) { sfx.buy(); this.key = ''; } else sfx.deny(); } }, 'Start');
      el.append(h('div', { class: 'card' }, h('div', { class: 'ico' }, t.reward.type === 'bytes' ? '▤' : t.reward.type === 'wafers' ? '💿' : '⚡'), h('div', { class: 'body' }, h('div', { class: 'name' }, t.name), sub), btn));
      return { o, t, sub, btn };
    });
  }
  update() {
    const g = this.g, s = g.s;
    const key = s.jobs.active.map(j => j.uid).join(',') + '|' + s.jobs.offers.map(o => o.uid).join(',');
    if (key !== this.key) { this.key = key; this.build(); }
    setText(this.title, `Running · ${s.jobs.active.length}/${g.jobSlots()} slots`);
    setText(this.refresh, `new in ${fmtTime(s.jobs.refresh)}`);
    for (const a of this.active) {
      a.bar.style.width = (1 - a.j.left / a.j.total) * 100 + '%';
      setText(a.sub, `${fmtTime(a.j.left)} remaining`);
    }
    const full = s.jobs.active.length >= g.jobSlots();
    for (const o of this.offers) {
      const r = o.t.reward;
      const reward = r.type === 'bytes' ? `+${fmtBytes(g.jobRewardValue(o.t.id))}` : r.type === 'wafers' ? `+${r.amount} wafer` : `×${r.mult} ${r.buff === 'tap' ? 'tap' : 'prod'} for ${fmtTime(r.dur)}`;
      setText(o.sub, `${fmtTime(g.jobDuration(o.t.id))} · ${reward}`);
      setDisabled(o.btn, full);
    }
  }
}

class FabView {
  constructor(ui, el) {
    this.ui = ui; this.g = ui.g;
    const g = this.g;
    this.gain = h('div', { class: 'big' });
    this.info = h('p');
    this.btn = h('button', { class: 'buy gold', style: 'width:100%', onclick: () => this.doPrestige() }, 'Tape out');
    el.append(h('div', { class: 'fab-hero' }, h('div', { class: 'name' }, 'Silicon Fab'), this.gain, this.info, this.btn));
    el.append(h('div', { class: 'section-title' }, h('span', {}, 'Research'), this.waferTxt = h('span')));
    this.rows = RESEARCH.map(r => {
      const sub = h('div', { class: 'sub' });
      const lvl = h('b', {}, '0');
      const btn = h('button', { class: 'buy gold', onclick: () => { if (g.buyResearch(r.id)) { sfx.buy(); buzz('light'); } else sfx.deny(); } });
      el.append(h('div', { class: 'card' }, h('div', { class: 'ico' }, '⚗', lvl), h('div', { class: 'body' }, h('div', { class: 'name' }, r.name), sub), btn));
      return { r, sub, lvl, btn };
    });
  }
  doPrestige() {
    const g = this.g;
    const gain = g.prestigeGain();
    if (gain <= 0 && !g.s.mods.free) { sfx.deny(); return; }
    this.ui.confirm('Tape out?', `Reset your data, hardware, upgrades and jobs to shrink to the ${g.nextNodeName()} process node and earn ${fmtNum(gain)} wafers. Research, achievements and stats are kept.`, 'Tape out', () => {
      g.prestige(true);
      saveState(g.s);
      this.ui.toast(`💿 Taped out at ${g.nodeName()}! +${fmtNum(gain)} wafers`, 'toast-ach');
      this.ui.rebuildTab();
    });
  }
  update() {
    const g = this.g, s = g.s;
    const gain = g.prestigeGain();
    setText(this.gain, `+${fmtNum(gain)} 💿`);
    const need = s.stats.totalData < PRESTIGE_THRESHOLD;
    setText(this.info, need
      ? `Generate ${fmtBytes(PRESTIGE_THRESHOLD)} this run to tape out (${fmtBytes(s.stats.totalData)} so far). Next node: ${g.nextNodeName()} (×${1.5} production).`
      : `Shrink from ${g.nodeName()} to ${g.nextNodeName()}. Each node gives ×1.5 production, every wafer ever earned gives +2%. Current bonus: ×${fmtNum(g.nodeMult() * g.waferMult())}.`);
    setDisabled(this.btn, gain <= 0 && !s.mods.free);
    setText(this.waferTxt, `💿 ${fmtNum(s.wafers)} wafers`);
    for (const row of this.rows) {
      const l = g.rlevel(row.r.id);
      setText(row.lvl, String(l));
      const maxed = l >= row.r.max;
      setText(row.sub, `${row.r.desc} · Lv ${l}/${row.r.max}`);
      const cost = g.researchCost(row.r.id);
      setText(row.btn, maxed ? 'MAX' : s.mods.free ? 'FREE' : `💿 ${fmtNum(cost)}`);
      setDisabled(row.btn, maxed || (!s.mods.free && cost > s.wafers));
    }
  }
}

class StatsView {
  constructor(ui, el) {
    this.ui = ui; this.g = ui.g;
    el.append(h('div', { class: 'section-title' }, h('span', {}, 'Statistics')));
    this.list = h('div');
    el.append(this.list);
    el.append(this.achTitle = h('div', { class: 'section-title' }));
    const grid = h('div', { class: 'ach-grid' });
    const icons = { data: '💾', own: '🔧', taps: '☝', pres: '💿', gold: '◆', jobs: '☰', virus: '🛡', throttle: '🔥', oc: '⚡', upg: '⚙', crit: '✧' };
    this.achEls = ACHIEVEMENTS.map(a => {
      const el2 = h('button', { class: 'ach', title: a.name, onclick: () => ui.toast(`${this.g.s.achievements.includes(a.id) ? '🏆' : '🔒'} ${a.name} — ${a.desc}`, 'toast-ach') }, icons[a.id.split('_')[0]] || '★');
      grid.append(el2);
      return { a, el: el2 };
    });
    el.append(grid);
    this.rows = {};
  }
  update() {
    const g = this.g, s = g.s, st = s.stats;
    const data = [
      ['Data this run', fmtBytes(st.totalData)], ['Data all time', fmtBytes(st.allTimeData)], ['Current rate', fmtBytes(g.rate()) + '/s'],
      ['Best rate', fmtBytes(st.bestRate) + '/s'], ['Tap value', fmtBytes(g.tapValue())], ['Crit chance', Math.round(g.critChance() * 100) + '%'],
      ['Taps', fmtNum(st.taps)], ['Critical taps', fmtNum(st.crits)], ['Golden packets', fmtNum(st.golden)], ['Jobs completed', fmtNum(st.jobsDone)],
      ['Malware purged', fmtNum(st.viruses)], ['Thermal throttles', fmtNum(st.throttles)], ['Tape-outs', fmtNum(s.prestige.count)],
      ['Process node', g.nodeName()], ['Lifetime wafers', fmtNum(s.prestige.lifetimeWafers)], ['Achievement bonus', '+' + Math.round((g.achievementMult() - 1) * 100) + '%'],
      ['Cooling power', fmtNum(g.coolingPower()) + '°/s'], ['Offline cap', fmtTime(g.offlineCapSecs())],
      ['Run time', fmtTime(st.runTime)], ['Total play time', fmtTime(st.playTime)],
    ];
    for (const [k, v] of data) {
      if (!this.rows[k]) { this.rows[k] = h('span'); this.list.append(h('div', { class: 'stat' }, h('span', {}, k), this.rows[k])); }
      setText(this.rows[k], v);
    }
    setText(this.achTitle, `Achievements · ${s.achievements.length}/${ACHIEVEMENTS.length}`);
    for (const a of this.achEls) a.el.classList.toggle('on', s.achievements.includes(a.a.id));
  }
}

class SettingsView {
  constructor(ui, el) {
    this.ui = ui; const g = ui.g, s = g.s;
    const toggle = (label, key, after) => {
      const t = h('button', { class: 'toggle' + (s.settings[key] ? ' on' : ''), 'aria-label': label });
      t.addEventListener('click', () => { s.settings[key] = !s.settings[key]; t.classList.toggle('on', s.settings[key]); ui.applySettings(); after?.(); });
      return h('div', { class: 'setting' }, h('span', {}, label), t);
    };
    el.append(h('div', { class: 'section-title' }, h('span', {}, 'Settings')));
    const sel = h('select', { onchange: e => { s.settings.notation = e.target.value; ui.applySettings(); } },
      ...[['bytes', 'Bytes (KB, MB, GB…)'], ['short', 'Short (K, M, B…)'], ['scientific', 'Scientific'], ['engineering', 'Engineering']].map(([v, l]) => {
        const o = h('option', { value: v }, l); if (s.settings.notation === v) o.selected = true; return o;
      }));
    el.append(h('div', { class: 'setting' }, h('span', {}, 'Number format'), sel));
    el.append(toggle('Sound effects', 'sound'), toggle('Haptics', 'haptics'), toggle('Tap particles', 'particles'), toggle('Show MOD button', 'showMod'));

    el.append(h('div', { class: 'section-title' }, h('span', {}, 'Save data')));
    el.append(h('div', { class: 'row-btns' },
      h('button', { class: 'buy', onclick: () => { saveState(s); ui.toast('Game saved', 'good'); } }, 'Save now'),
      h('button', { class: 'buy ghost', onclick: () => this.exportModal() }, 'Export'),
      h('button', { class: 'buy ghost', onclick: () => this.importModal() }, 'Import')));
    el.append(h('div', { class: 'row-btns' },
      h('button', { class: 'buy ghost', onclick: () => ui.showHelp() }, 'How to play'),
      h('button', { class: 'buy ghost', onclick: () => ui.hooks.openMod() }, 'Mod menu'),
      h('button', { class: 'buy danger', onclick: () => ui.confirm('Hard reset?', 'This wipes ALL progress, including wafers, research and achievements. This cannot be undone.', 'Wipe everything', () => { clearSave(); ui.hooks.onReset(); }, true) }, 'Hard reset')));
    let taps = 0;
    el.append(h('div', { class: 'version', onclick: () => { if (++taps >= 5) { taps = 0; s.settings.showMod = true; ui.applySettings(); ui.toast('Mod button restored', 'good'); } } }, `CPU Idler v${APP_VERSION} · ${NODES.length} process nodes · ${HARDWARE.length} hardware tiers`));
  }
  exportModal() {
    const code = exportSave(this.ui.g.s);
    this.ui.modal((m, close) => {
      const ta = h('textarea', { readonly: 'readonly' }); ta.value = code;
      m.append(h('h2', {}, 'Export save'), h('p', {}, 'Copy this code somewhere safe.'), ta,
        h('div', { class: 'row-btns' },
          h('button', { class: 'buy', onclick: async () => { try { await navigator.clipboard.writeText(code); this.ui.toast('Copied to clipboard', 'good'); } catch { ta.select(); } } }, 'Copy'),
          h('button', { class: 'buy ghost', onclick: close }, 'Close')));
    });
  }
  importModal() {
    this.ui.modal((m, close) => {
      const ta = h('textarea', { placeholder: 'Paste save code…' });
      m.append(h('h2', {}, 'Import save'), h('p', {}, 'This replaces your current progress.'), ta,
        h('div', { class: 'row-btns' },
          h('button', { class: 'buy ghost', onclick: close }, 'Cancel'),
          h('button', { class: 'buy gold', onclick: () => { try { const st = importSave(ta.value); close(); this.ui.hooks.onImport(st); } catch { this.ui.toast('Invalid save code', 'bad'); } } }, 'Import')));
    });
  }
  update() {}
}

export { h, THROTTLE_SECS };
