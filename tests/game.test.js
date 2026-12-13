import { describe, it, expect } from 'vitest';
import { Game, newState, migrate, PRESTIGE_THRESHOLD, THROTTLE_SECS } from '../src/game.js';
import { HARDWARE, UPGRADES, RESEARCH, ACHIEVEMENTS, JOB_TEMPLATES } from '../src/data.js';
import { fmtBytes, fmtNum, fmtTime, setNotation } from '../src/format.js';

const seq = (...vals) => { let i = 0; return () => vals[i++ % vals.length]; };

describe('data integrity', () => {
  it('has unique ids', () => {
    for (const list of [HARDWARE, UPGRADES, RESEARCH, ACHIEVEMENTS, JOB_TEMPLATES]) {
      const ids = list.map(x => x.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
  it('hardware gets strictly more expensive and productive', () => {
    for (let i = 1; i < HARDWARE.length; i++) {
      expect(HARDWARE[i].base).toBeGreaterThan(HARDWARE[i - 1].base);
      expect(HARDWARE[i].rate).toBeGreaterThan(HARDWARE[i - 1].rate);
    }
  });
});

describe('economy', () => {
  it('tapping earns bytes', () => {
    const g = new Game(newState(), () => 0.99);
    g.tap();
    expect(g.s.data).toBe(1);
    expect(g.s.stats.taps).toBe(1);
  });

  it('buys hardware with geometric cost', () => {
    const g = new Game();
    g.s.data = 1000;
    expect(g.buyHardware('transistor', 1)).toBe(true);
    expect(g.s.data).toBe(985);
    expect(g.hwCost('transistor', 1)).toBeCloseTo(15 * 1.15);
    expect(g.hwCost('transistor', 3)).toBeCloseTo(15 * 1.15 * (1 + 1.15 + 1.15 ** 2));
  });

  it('refuses purchases it cannot afford', () => {
    const g = new Game();
    expect(g.buyHardware('gate', 1)).toBe(false);
    expect(g.owned('gate')).toBe(0);
  });

  it('maxAffordable matches bulk cost', () => {
    const g = new Game();
    g.s.data = 12345;
    const n = g.maxAffordable('transistor');
    expect(g.hwCost('transistor', n)).toBeLessThanOrEqual(12345);
    expect(g.hwCost('transistor', n + 1)).toBeGreaterThan(12345);
  });

  it('produces over time and milestones double output', () => {
    const g = new Game();
    g.s.hw.gate = 24;
    expect(g.rate()).toBeCloseTo(24);
    g.s.hw.gate = 25;
    expect(g.rate()).toBeCloseTo(50);
    g.tick(1);
    expect(g.s.data).toBeCloseTo(50, 0);
  });

  it('upgrades multiply hardware', () => {
    const g = new Game();
    g.s.hw.gate = 1;
    g.s.data = 1e9;
    expect(g.buyUpgrade('gate_0')).toBe(true);
    expect(g.rate()).toBeCloseTo(2);
    expect(g.buyUpgrade('gate_0')).toBe(false);
  });

  it('upgrades stay locked until requirements met', () => {
    const g = new Game();
    g.s.data = 1e30;
    expect(g.buyUpgrade('core_2')).toBe(false);
  });
});

describe('heat & overclock', () => {
  it('overheating throttles production', () => {
    const g = new Game();
    g.s.upgrades.push('oc_0', 'oc_1', 'oc_2');
    g.s.hw.gate = 1;
    g.setOc(3);
    expect(g.rate()).toBeCloseTo(2.5);
    for (let i = 0; i < 200 && g.s.throttle === 0; i++) g.tick(0.5);
    expect(g.s.throttle).toBeGreaterThan(0);
    expect(g.s.oc).toBe(0);
    expect(g.s.stats.throttles).toBe(1);
    expect(g.rate()).toBeCloseTo(0.1);
    expect(g.setOc(1)).toBe(false);
    for (let i = 0; i < THROTTLE_SECS + 2; i++) g.tick(1);
    expect(g.s.throttle).toBe(0);
  });
  it('cooling keeps low overclock stable', () => {
    const g = new Game();
    g.s.upgrades.push('oc_0', 'cool_0');
    g.setOc(1);
    expect(g.netHeat()).toBeLessThan(0);
  });
});

describe('events', () => {
  it('golden packet frenzy applies buff', () => {
    const g = new Game(newState(), seq(0.5, 0.5, 0.5));
    g.s.hw.gate = 20;
    g.spawnGolden();
    // weights: lucky 5, frenzy 4, tapstorm 2, cooldown 1 -> 0.5*12 = 6 → frenzy
    g.clickGolden();
    expect(g.s.buffs[0].label).toBe('Compute Frenzy');
    expect(g.rate()).toBeCloseTo(20 * 7);
  });
  it('viruses halve production until tapped away', () => {
    const g = new Game(newState(), () => 0.99);
    g.s.hw.gate = 20;
    g.spawnVirus();
    expect(g.rate()).toBeCloseTo(10);
    for (let i = 0; i < 5; i++) g.tap();
    expect(g.s.virus.active).toBe(null);
    expect(g.s.stats.viruses).toBe(1);
  });
});

describe('jobs', () => {
  it('runs a job to completion and pays out', () => {
    const g = new Game(newState(), () => 0);
    g.s.hw.gate = 20;
    const offer = g.s.jobs.offers[0];
    expect(g.startJob(offer.uid)).toBe(true);
    expect(g.startJob(g.s.jobs.offers[1].uid)).toBe(false); // 1 slot
    const before = g.s.data;
    for (let i = 0; i < 40; i++) g.tick(1);
    expect(g.s.stats.jobsDone).toBe(1);
    expect(g.s.data - before).toBeGreaterThan(20 * 40);
  });
});

describe('prestige & research', () => {
  it('requires threshold, awards wafers, resets run', () => {
    const g = new Game();
    expect(g.prestige()).toBe(false);
    g.gain(PRESTIGE_THRESHOLD * 100);
    g.s.hw.core = 5;
    g.s.research.r_prod = 2;
    const gain = g.prestige();
    expect(gain).toBe(10);
    expect(g.s.wafers).toBe(10);
    expect(g.s.hw).toEqual({});
    expect(g.s.research.r_prod).toBe(2);
    expect(g.nodeName()).toBe('130nm');
    expect(g.s.stats.allTimeData).toBeGreaterThan(0);
  });
  it('research costs wafers and boosts production', () => {
    const g = new Game();
    g.s.hw.gate = 1;
    g.s.wafers = 1;
    expect(g.buyResearch('r_prod')).toBe(true);
    expect(g.rate()).toBeCloseTo(1.25);
    expect(g.buyResearch('r_prod')).toBe(false);
  });
});

describe('offline & saves', () => {
  it('credits offline progress, capped', () => {
    const g = new Game();
    g.s.hw.gate = 1;
    const r = g.applyOffline(100 * 3600);
    expect(r.used).toBe(2 * 3600);
    expect(r.value).toBeCloseTo(2 * 3600 * 0.25);
  });
  it('migrates partial saves', () => {
    const s = migrate({ data: 42, stats: { taps: 7 } });
    expect(s.data).toBe(42);
    expect(s.stats.taps).toBe(7);
    expect(s.mods.speed).toBe(1);
    expect(Array.isArray(s.upgrades)).toBe(true);
  });
  it('achievements unlock', () => {
    const g = new Game();
    g.gain(2000);
    g.checkAchievements();
    expect(g.s.achievements).toContain('data_1000');
    expect(g.events.some(e => e.type === 'achievement')).toBe(true);
  });
});

describe('mods', () => {
  it('free shopping and speed', () => {
    const g = new Game();
    g.s.mods.free = true;
    expect(g.buyHardware('kernel', 1)).toBe(true);
    g.s.mods.free = false;
    g.s.hw = { gate: 20 };
    g.s.mods.speed = 10;
    g.s.data = 0;
    g.tick(1);
    expect(g.s.data).toBeCloseTo(200, 0);
  });
});

describe('formatting', () => {
  it('formats bytes and numbers', () => {
    setNotation('bytes');
    expect(fmtBytes(5)).toBe('5 B');
    expect(fmtBytes(0.25)).toBe('0.3 B');
    expect(fmtBytes(1500)).toBe('1.5 KB');
    expect(fmtBytes(2.5e12)).toBe('2.5 TB');
    expect(fmtBytes(1e40)).toBe('1e40 B');
    setNotation('scientific');
    expect(fmtNum(12345)).toBe('1.23e4');
    setNotation('bytes');
    expect(fmtNum(1234567)).toBe('1.23M');
    expect(fmtTime(3725)).toBe('1h 2m');
  });
});
