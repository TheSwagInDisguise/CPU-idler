// Core game engine. No DOM access here: the UI reads state and calls actions,
// the engine pushes notifications into `game.events` for the UI to drain.
import {
  HARDWARE, MILESTONES, UPGRADES, UPGRADE_BY_ID, JOB_TEMPLATES, RESEARCH, RESEARCH_BY_ID,
  ACHIEVEMENTS, GOLDEN_REWARDS, COST_GROWTH, NODES, NODE_MULT,
} from './data.js';

export const SAVE_VERSION = 1;
export const PRESTIGE_THRESHOLD = 1e12;
export const BASE_JOB_SLOTS = 1;
export const THROTTLE_SECS = 20;
export const THROTTLE_MULT = 0.1;

export function defaultMods() {
  return {
    speed: 1, prodMult: 1, tapMult: 1, noHeat: false, free: false, autoTap: 0,
    autoBuy: false, instantJobs: false, noVirus: false, goldenRain: false,
  };
}

export function defaultSettings() {
  return { notation: 'bytes', sound: true, haptics: true, buyAmt: 1, showMod: true, particles: true };
}

export function newState() {
  return {
    version: SAVE_VERSION,
    data: 0,
    wafers: 0,
    hw: {},
    upgrades: [],
    research: {},
    achievements: [],
    oc: 0,
    heat: 0,
    throttle: 0, // seconds of throttling remaining
    buffs: [], // {kind:'prod'|'tap', mult, left, label}
    jobs: { offers: [], active: [], refresh: 0, uid: 1 },
    golden: { next: 45, active: null }, // active: {left, x, y}
    virus: { next: 300, active: null }, // active: {hp}
    prestige: { count: 0, node: 0, lifetimeWafers: 0 },
    stats: {
      totalData: 0, allTimeData: 0, taps: 0, crits: 0, golden: 0, jobsDone: 0,
      viruses: 0, throttles: 0, playTime: 0, runTime: 0, bestRate: 0, startedAt: Date.now(),
    },
    lastSaved: Date.now(),
    settings: defaultSettings(),
    mods: defaultMods(),
  };
}

// Deep-merge a loaded save over a fresh state so new fields added in updates exist.
export function migrate(loaded) {
  const fresh = newState();
  const merge = (base, over) => {
    if (over === undefined || over === null) return base;
    if (Array.isArray(base)) return Array.isArray(over) ? over : base;
    if (typeof base === 'object' && base !== null) {
      const out = { ...base };
      for (const k of Object.keys(over)) out[k] = k in base ? merge(base[k], over[k]) : over[k];
      return out;
    }
    return typeof over === typeof base ? over : base;
  };
  const s = merge(fresh, loaded);
  s.version = SAVE_VERSION;
  return s;
}

export class Game {
  constructor(state = newState(), rng = Math.random) {
    this.s = state;
    this.rng = rng;
    this.events = [];
    this._achTimer = 0;
    this._autoTimer = 0;
    this._autoTapAcc = 0;
    this._cache = null;
    if (!this.s.jobs.offers.length) this.refreshJobOffers();
  }

  emit(type, payload = {}) { this.events.push({ type, ...payload }); }
  invalidate() { this._cache = null; }

  // ---------- Derived values ----------
  owned(id) { return this.s.hw[id] || 0; }
  hasUpgrade(id) { return this.s.upgrades.includes(id); }
  rlevel(id) { return this.s.research[id] || 0; }
  reffect(id) { return RESEARCH_BY_ID[id].effect(this.rlevel(id)); }

  upgradeProduct(type, target) {
    let m = 1;
    for (const id of this.s.upgrades) {
      const u = UPGRADE_BY_ID[id];
      if (u && u.type === type && (target === undefined || u.target === target)) m *= u.value;
    }
    return m;
  }
  upgradeSum(type) {
    let m = 0;
    for (const id of this.s.upgrades) {
      const u = UPGRADE_BY_ID[id];
      if (u && u.type === type) m += u.value;
    }
    return m;
  }

  milestoneMult(id) {
    const n = this.owned(id);
    let m = 1;
    for (const t of MILESTONES) if (n >= t) m *= 2;
    return m;
  }
  nextMilestone(id) {
    const n = this.owned(id);
    return MILESTONES.find(t => t > n) ?? null;
  }

  hwRateEach(id) {
    const def = HARDWARE.find(h => h.id === id);
    return def.rate * this.milestoneMult(id) * this.upgradeProduct('hw', id);
  }

  achievementMult() { return 1 + this.s.achievements.length * this.reffect('r_ach'); }
  nodeMult() { return Math.pow(NODE_MULT, this.s.prestige.node); }
  waferMult() { return 1 + 0.02 * this.s.prestige.lifetimeWafers; }
  ocPerLevel() { return this.reffect('r_oc'); }
  maxOc() { return this.upgradeSum('oc'); }
  ocMult() { return 1 + this.s.oc * this.ocPerLevel(); }
  buffMult(kind) {
    let m = 1;
    for (const b of this.s.buffs) if (b.kind === kind) m *= b.mult;
    return m;
  }

  // Permanent multiplier (no temporary effects) — used for offline & job payouts.
  permanentMult() {
    return this.upgradeProduct('all') * this.achievementMult() * this.nodeMult() * this.waferMult()
      * this.reffect('r_prod') * this.s.mods.prodMult;
  }
  baseRate() {
    let sum = 0;
    for (const h of HARDWARE) {
      const n = this.owned(h.id);
      if (n) sum += n * this.hwRateEach(h.id);
    }
    return sum * this.permanentMult();
  }
  tempMult() {
    let m = this.ocMult() * this.buffMult('prod');
    if (this.s.throttle > 0) m *= THROTTLE_MULT;
    if (this.s.virus.active) m *= 0.5;
    return m;
  }
  rate() { return this.baseRate() * this.tempMult(); }

  tapValue() {
    const base = 1 * this.upgradeProduct('tap') * this.reffect('r_tap');
    const pct = this.upgradeSum('tapPct');
    return (base + this.rate() * pct) * this.buffMult('tap') * this.s.mods.tapMult;
  }
  critChance() { return Math.min(0.5, this.upgradeSum('crit')); }
  coolingPower() { return 2 * (1 + this.upgradeSum('cool')); }
  heatGen() {
    if (this.s.mods.noHeat || this.s.oc === 0) return 0;
    return 3 * Math.pow(this.s.oc, 1.6) * this.reffect('r_heat');
  }
  netHeat() { return this.heatGen() - this.coolingPower(); }
  jobSlots() { return BASE_JOB_SLOTS + this.upgradeSum('jobs'); }

  // ---------- Hardware costs ----------
  costMult() { return this.reffect('r_cost'); }
  hwCost(id, amount = 1) {
    const def = HARDWARE.find(h => h.id === id);
    const n = this.owned(id);
    const r = COST_GROWTH;
    const first = def.base * Math.pow(r, n) * this.costMult();
    return first * (Math.pow(r, amount) - 1) / (r - 1);
  }
  maxAffordable(id) {
    const def = HARDWARE.find(h => h.id === id);
    const r = COST_GROWTH;
    const first = def.base * Math.pow(r, this.owned(id)) * this.costMult();
    if (this.s.mods.free) return 100;
    if (this.s.data < first) return 0;
    return Math.max(0, Math.floor(Math.log(this.s.data * (r - 1) / first + 1) / Math.log(r)));
  }
  resolveBuyAmount(id, amt = this.s.settings.buyAmt) {
    if (amt === 'max') return Math.max(1, this.maxAffordable(id));
    return amt;
  }
  isHwUnlocked(index) {
    if (index === 0) return true;
    const prev = HARDWARE[index - 1];
    return this.owned(prev.id) > 0 || this.owned(HARDWARE[index].id) > 0 || this.s.stats.totalData >= HARDWARE[index].base * 0.5;
  }

  buyHardware(id, amt) {
    const n = this.resolveBuyAmount(id, amt);
    const cost = this.hwCost(id, n);
    if (!this.s.mods.free) {
      if (this.s.data < cost) return false;
      this.s.data -= cost;
    }
    this.s.hw[id] = this.owned(id) + n;
    this.invalidate();
    return true;
  }

  // ---------- Upgrades ----------
  upgradeAvailable(u) {
    if (this.hasUpgrade(u.id)) return false;
    if (u.req.hw) return this.owned(u.req.hw) >= u.req.owned;
    if (u.req.total !== undefined) return this.s.stats.totalData >= u.req.total;
    return true;
  }
  availableUpgrades() {
    return UPGRADES.filter(u => this.upgradeAvailable(u)).sort((a, b) => a.cost - b.cost);
  }
  buyUpgrade(id) {
    const u = UPGRADE_BY_ID[id];
    if (!u || !this.upgradeAvailable(u)) return false;
    if (!this.s.mods.free) {
      if (this.s.data < u.cost) return false;
      this.s.data -= u.cost;
    }
    this.s.upgrades.push(id);
    this.invalidate();
    return true;
  }
  buyAllUpgrades() {
    let n = 0;
    for (const u of this.availableUpgrades()) if (this.buyUpgrade(u.id)) n++;
    return n;
  }

  // ---------- Overclock ----------
  setOc(level) {
    if (this.s.throttle > 0) return false;
    this.s.oc = Math.max(0, Math.min(this.maxOc(), level));
    return true;
  }

  // ---------- Tapping ----------
  tap() {
    let v = this.tapValue();
    const crit = this.rng() < this.critChance();
    if (crit) { v *= 10; this.s.stats.crits++; }
    this.gain(v);
    this.s.stats.taps++;
    if (this.s.virus.active) {
      this.s.virus.active.hp--;
      if (this.s.virus.active.hp <= 0) this.killVirus();
    }
    return { value: v, crit };
  }

  gain(v) {
    this.s.data += v;
    this.s.stats.totalData += v;
    this.s.stats.allTimeData += v;
  }

  // ---------- Buffs ----------
  addBuff(kind, mult, secs, label) {
    const existing = this.s.buffs.find(b => b.label === label);
    if (existing) { existing.left = Math.max(existing.left, secs); return; }
    this.s.buffs.push({ kind, mult, left: secs, max: secs, label });
  }

  // ---------- Golden packets ----------
  goldenInterval() {
    const luck = 1 + this.upgradeSum('luck') + 0.1 * this.reffect('r_golden');
    return (60 + this.rng() * 120) / luck;
  }
  goldenDuration() { return 12 + this.reffect('r_golden'); }
  spawnGolden() {
    this.s.golden.active = { left: this.goldenDuration(), x: 0.1 + this.rng() * 0.8, y: 0.15 + this.rng() * 0.6 };
    this.emit('golden-spawn');
  }
  clickGolden() {
    if (!this.s.golden.active) return null;
    this.s.golden.active = null;
    this.s.golden.next = this.goldenInterval();
    this.s.stats.golden++;
    const total = GOLDEN_REWARDS.reduce((a, r) => a + r.weight, 0);
    let roll = this.rng() * total;
    let reward = GOLDEN_REWARDS[0];
    for (const r of GOLDEN_REWARDS) { if ((roll -= r.weight) < 0) { reward = r; break; } }
    let text = reward.label;
    switch (reward.id) {
      case 'lucky': {
        const v = this.baseRate() * 600 + 100;
        this.gain(v);
        text = `Lucky Packet! +${v}`;
        this.emit('golden', { reward: reward.id, value: v });
        return { reward: reward.id, value: v };
      }
      case 'frenzy': this.addBuff('prod', 7, 30, 'Compute Frenzy'); break;
      case 'tapstorm': this.addBuff('tap', 50, 15, 'Tap Storm'); break;
      case 'cooldown': this.s.heat = 0; this.s.throttle = 0; this.addBuff('prod', 2, 60, 'Cool Breeze'); break;
    }
    this.emit('golden', { reward: reward.id, text });
    return { reward: reward.id };
  }

  // ---------- Viruses ----------
  spawnVirus() {
    this.s.virus.active = { hp: 5 + this.s.prestige.count };
    this.emit('virus-spawn');
  }
  killVirus() {
    this.s.virus.active = null;
    this.s.virus.next = 240 + this.rng() * 360;
    this.s.stats.viruses++;
    const v = this.baseRate() * 60 + 50;
    this.gain(v);
    this.emit('virus-killed', { value: v });
  }

  // ---------- Jobs ----------
  makeOffer() {
    const taken = new Set(this.s.jobs.offers.map(o => o.tid));
    let pool = JOB_TEMPLATES.filter(t => (!t.minPrestige || this.s.prestige.count >= t.minPrestige) && !taken.has(t.id));
    if (!pool.length) pool = JOB_TEMPLATES;
    const t = pool[Math.floor(this.rng() * pool.length)];
    return { uid: this.s.jobs.uid++, tid: t.id };
  }
  refreshJobOffers() {
    this.s.jobs.offers = [];
    for (let i = 0; i < 3; i++) this.s.jobs.offers.push(this.makeOffer());
    this.s.jobs.refresh = 300;
  }
  jobDuration(tid) {
    const t = JOB_TEMPLATES.find(j => j.id === tid);
    return t.secs * this.reffect('r_jobs');
  }
  jobRewardValue(tid) {
    const t = JOB_TEMPLATES.find(j => j.id === tid);
    if (t.reward.type === 'bytes') return Math.max(100, this.baseRate() * t.reward.prodSecs * this.reffect('r_jobpay'));
    if (t.reward.type === 'wafers') return t.reward.amount;
    return t.reward.mult;
  }
  startJob(uid) {
    if (this.s.jobs.active.length >= this.jobSlots()) return false;
    const i = this.s.jobs.offers.findIndex(o => o.uid === uid);
    if (i < 0) return false;
    const offer = this.s.jobs.offers[i];
    const dur = this.s.mods.instantJobs ? 0.1 : this.jobDuration(offer.tid);
    this.s.jobs.active.push({ uid: offer.uid, tid: offer.tid, left: dur, total: dur });
    this.s.jobs.offers.splice(i, 1);
    this.s.jobs.offers.splice(i, 0, this.makeOffer());
    return true;
  }
  completeJob(job) {
    const t = JOB_TEMPLATES.find(j => j.id === job.tid);
    this.s.stats.jobsDone++;
    let text = '';
    if (t.reward.type === 'bytes') {
      const v = this.jobRewardValue(t.id);
      this.gain(v);
      this.emit('job', { name: t.name, value: v });
      return;
    }
    if (t.reward.type === 'buff') {
      this.addBuff(t.reward.buff, t.reward.mult, t.reward.dur, t.name);
      text = `${t.name}: ×${t.reward.mult} ${t.reward.buff === 'tap' ? 'tap' : 'production'} buff!`;
    } else if (t.reward.type === 'wafers') {
      this.s.wafers += t.reward.amount;
      this.s.prestige.lifetimeWafers += t.reward.amount;
      text = `${t.name}: +${t.reward.amount} wafer`;
    }
    this.emit('job', { name: t.name, text });
  }

  // ---------- Prestige ----------
  prestigeGain() {
    const t = this.s.stats.totalData;
    if (t < PRESTIGE_THRESHOLD) return 0;
    return Math.floor(Math.sqrt(t / PRESTIGE_THRESHOLD) * this.reffect('r_wafer'));
  }
  nextNodeName() { return NODES[Math.min(this.s.prestige.node + 1, NODES.length - 1)]; }
  nodeName() {
    const n = this.s.prestige.node;
    return n < NODES.length ? NODES[n] : `${NODES[NODES.length - 1]}+${n - NODES.length + 1}`;
  }
  prestige(force = false) {
    const gain = this.prestigeGain();
    if (gain <= 0 && !force) return false;
    const s = this.s;
    s.wafers += gain;
    s.prestige.lifetimeWafers += gain;
    s.prestige.count++;
    s.prestige.node++;
    s.data = this.reffect('r_start');
    s.hw = {};
    s.upgrades = [];
    s.oc = 0; s.heat = 0; s.throttle = 0;
    s.buffs = [];
    s.jobs.active = [];
    s.golden = { next: 30, active: null };
    s.virus = { next: 300, active: null };
    s.stats.totalData = 0;
    s.stats.runTime = 0;
    this.refreshJobOffers();
    this.invalidate();
    this.emit('prestige', { gain });
    return gain;
  }

  // ---------- Research ----------
  researchCost(id) {
    const r = RESEARCH_BY_ID[id];
    return Math.ceil(r.base * Math.pow(r.growth, this.rlevel(id)));
  }
  buyResearch(id) {
    const r = RESEARCH_BY_ID[id];
    if (this.rlevel(id) >= r.max) return false;
    const c = this.researchCost(id);
    if (!this.s.mods.free) {
      if (this.s.wafers < c) return false;
      this.s.wafers -= c;
    }
    this.s.research[id] = this.rlevel(id) + 1;
    this.invalidate();
    return true;
  }

  // ---------- Achievements ----------
  checkAchievements() {
    for (const a of ACHIEVEMENTS) {
      if (!this.s.achievements.includes(a.id) && a.check(this.s)) {
        this.s.achievements.push(a.id);
        this.emit('achievement', { name: a.name, desc: a.desc });
      }
    }
  }

  // ---------- Automation ----------
  autoBuyCheapest(times) {
    for (let i = 0; i < times; i++) {
      let best = null, bestCost = Infinity;
      HARDWARE.forEach((h, idx) => {
        if (!this.isHwUnlocked(idx)) return;
        const c = this.hwCost(h.id, 1);
        if (c <= this.s.data && c < bestCost) { best = h.id; bestCost = c; }
      });
      if (!best) return;
      this.buyHardware(best, 1);
    }
  }
  autoBuyMax() {
    for (let i = HARDWARE.length - 1; i >= 0; i--) {
      if (!this.isHwUnlocked(i)) continue;
      const n = this.s.mods.free ? 10 : this.maxAffordable(HARDWARE[i].id);
      if (n > 0) this.buyHardware(HARDWARE[i].id, n);
    }
  }

  // ---------- Main tick ----------
  tick(realDt) {
    const s = this.s;
    const dt = realDt * s.mods.speed;
    s.stats.playTime += dt;
    s.stats.runTime += dt;

    // Heat & throttling
    if (s.throttle > 0) {
      s.throttle = Math.max(0, s.throttle - dt);
      s.heat = Math.max(0, s.heat - this.coolingPower() * dt);
    } else {
      s.heat = Math.max(0, Math.min(100, s.heat + this.netHeat() * dt));
      if (s.heat >= 100) {
        s.throttle = THROTTLE_SECS;
        s.oc = 0;
        s.stats.throttles++;
        this.emit('throttle');
      }
    }
    if (s.mods.noHeat) s.heat = Math.max(0, s.heat - 50 * dt);

    // Production
    const r = this.rate();
    if (r > s.stats.bestRate) s.stats.bestRate = r;
    this.gain(r * dt);

    // Buffs
    for (const b of s.buffs) b.left -= dt;
    s.buffs = s.buffs.filter(b => b.left > 0);

    // Golden packets
    if (s.golden.active) {
      s.golden.active.left -= dt;
      if (s.golden.active.left <= 0) { s.golden.active = null; s.golden.next = this.goldenInterval(); }
    } else {
      s.golden.next -= dt * (s.mods.goldenRain ? 20 : 1);
      if (s.golden.next <= 0) this.spawnGolden();
    }

    // Viruses (only once the player has some infrastructure)
    if (!s.virus.active && s.stats.totalData > 1e6 && !s.mods.noVirus) {
      s.virus.next -= dt;
      if (s.virus.next <= 0) this.spawnVirus();
    }
    if (s.virus.active && s.mods.noVirus) this.killVirus();

    // Jobs
    for (const j of s.jobs.active) j.left -= dt;
    const done = s.jobs.active.filter(j => j.left <= 0);
    if (done.length) {
      s.jobs.active = s.jobs.active.filter(j => j.left > 0);
      done.forEach(j => this.completeJob(j));
    }
    s.jobs.refresh -= dt;
    if (s.jobs.refresh <= 0) this.refreshJobOffers();

    // Auto-tap mod
    if (s.mods.autoTap > 0) {
      this._autoTapAcc += realDt * s.mods.autoTap;
      while (this._autoTapAcc >= 1) { this._autoTapAcc--; this.tap(); }
    }

    // Once-per-second housekeeping
    this._autoTimer += realDt;
    if (this._autoTimer >= 1) {
      this._autoTimer = 0;
      const ab = this.reffect('r_autobuy');
      if (ab > 0) this.autoBuyCheapest(ab);
      if (this.reffect('r_autoup') > 0) this.buyAllUpgrades();
      if (s.mods.autoBuy) { this.autoBuyMax(); this.buyAllUpgrades(); }
    }
    this._achTimer += realDt;
    if (this._achTimer >= 1) { this._achTimer = 0; this.checkAchievements(); }
  }

  // ---------- Offline progress ----------
  offlineCapSecs() { return this.reffect('r_offcap') * 3600; }
  offlineEfficiency() { return this.reffect('r_offline'); }
  applyOffline(secs) {
    if (secs < 10) return null;
    const used = Math.min(secs, this.offlineCapSecs());
    const value = this.baseRate() * used * this.offlineEfficiency();
    this.gain(value);
    // Advance timers (jobs keep running while away; buffs expire).
    for (const j of this.s.jobs.active) j.left -= used;
    for (const b of this.s.buffs) b.left -= used;
    this.s.buffs = this.s.buffs.filter(b => b.left > 0);
    this.s.heat = 0; this.s.throttle = 0;
    this.s.golden.active = null;
    return { secs, used, value };
  }
}
