// Static game definitions. Everything here is pure data so it can be unit tested.

export const COST_GROWTH = 1.15;

// Hardware = the generators. `base` is the price of the first one, `rate` is bytes/sec each.
export const HARDWARE = [
  { id: 'transistor', name: 'Transistor', icon: '⏚', base: 15, rate: 0.1, desc: 'A tiny switch. Billions make a brain.' },
  { id: 'gate', name: 'Logic Gate', icon: '⊻', base: 100, rate: 1, desc: 'AND, OR, XOR — the grammar of silicon.' },
  { id: 'alu', name: 'ALU', icon: '±', base: 1.1e3, rate: 8, desc: 'Arithmetic at the speed of light.' },
  { id: 'core', name: 'CPU Core', icon: '▣', base: 1.2e4, rate: 47, desc: 'An independent execution engine.' },
  { id: 'cache', name: 'Cache Block', icon: '▤', base: 1.3e5, rate: 260, desc: 'Keeps hot data close to the cores.' },
  { id: 'ram', name: 'RAM Bank', icon: '▥', base: 1.4e6, rate: 1.4e3, desc: 'Gigabytes of fast scratch space.' },
  { id: 'gpu', name: 'GPU', icon: '▦', base: 2e7, rate: 7.8e3, desc: 'Thousands of shader cores in parallel.' },
  { id: 'rack', name: 'Server Rack', icon: '▧', base: 3.3e8, rate: 4.4e4, desc: '42U of blinking lights.' },
  { id: 'datacenter', name: 'Data Center', icon: '▨', base: 5.1e9, rate: 2.6e5, desc: 'A warehouse that thinks.' },
  { id: 'super', name: 'Supercomputer', icon: '▩', base: 7.5e10, rate: 1.6e6, desc: 'Exaflops on demand.' },
  { id: 'quantum', name: 'Quantum Core', icon: '◈', base: 1e12, rate: 1e7, desc: 'Computes every answer at once.' },
  { id: 'neural', name: 'Neural Mesh', icon: '✺', base: 1.4e13, rate: 6.5e7, desc: 'Self-wiring synthetic neurons.' },
  { id: 'orbital', name: 'Orbital Array', icon: '✦', base: 1.7e14, rate: 4.3e8, desc: 'Solar-powered compute in low orbit.' },
  { id: 'dyson', name: 'Dyson Swarm', icon: '☼', base: 2.1e15, rate: 2.9e9, desc: 'Harvests a star to run your code.' },
  { id: 'matrioshka', name: 'Matrioshka Brain', icon: '◎', base: 2.6e16, rate: 2.1e10, desc: 'Nested shells of thinking matter.' },
  { id: 'kernel', name: 'Reality Kernel', icon: '∞', base: 3.1e17, rate: 1.5e11, desc: 'The operating system of the universe.' },
];

// Owning this many of one hardware doubles its output (each milestone stacks).
export const MILESTONES = [25, 50, 100, 150, 200, 250, 300, 400, 500, 600, 700, 800, 900, 1000];

// Process nodes: each tape-out moves you one node smaller; each step gives a permanent multiplier.
export const NODES = ['180nm', '130nm', '90nm', '65nm', '45nm', '32nm', '22nm', '14nm', '10nm', '7nm', '5nm', '3nm', '2nm', '18Å', '14Å', '10Å', '7Å', '5Å', '3Å', '1Å'];
export const NODE_MULT = 1.5;

// ---- Upgrades ----------------------------------------------------------------
// Types: hw (multiply one hardware), all (multiply everything), tap (tap multiplier),
// tapPct (tap gains % of production), cool (cooling), oc (max overclock level),
// jobs (extra job slot), crit (crit tap chance), luck (golden packet frequency)
const HW_TIERS = [
  { owned: 1, costMul: 20, mult: 2, prefix: 'Optimized' },
  { owned: 10, costMul: 200, mult: 2, prefix: 'Pipelined' },
  { owned: 25, costMul: 5e3, mult: 2, prefix: 'Superscalar' },
  { owned: 50, costMul: 5e4, mult: 3, prefix: 'Hyperthreaded' },
  { owned: 100, costMul: 5e6, mult: 3, prefix: 'Out-of-Order' },
  { owned: 150, costMul: 5e8, mult: 4, prefix: 'Photonic' },
  { owned: 200, costMul: 5e10, mult: 4, prefix: 'Superconducting' },
  { owned: 300, costMul: 5e13, mult: 5, prefix: 'Transcendent' },
];

function buildUpgrades() {
  const list = [];
  for (const hw of HARDWARE) {
    HW_TIERS.forEach((t, i) => {
      list.push({
        id: `${hw.id}_${i}`,
        name: `${t.prefix} ${hw.name}s`,
        type: 'hw',
        target: hw.id,
        value: t.mult,
        cost: hw.base * t.costMul,
        req: { hw: hw.id, owned: t.owned },
        desc: `${hw.name} output ×${t.mult}`,
      });
    });
  }
  const tapUps = [
    [1e2, 2], [5e3, 2], [2.5e5, 3], [1e7, 3], [5e8, 4], [5e10, 5], [5e12, 5], [5e14, 10],
  ];
  tapUps.forEach(([cost, v], i) => list.push({ id: `tap_${i}`, name: `Mechanical Keyboard Mk.${i + 1}`, type: 'tap', value: v, cost, req: { total: cost / 4 }, desc: `Tap power ×${v}` }));
  const tapPct = [[5e4, 0.01], [5e6, 0.01], [5e9, 0.02], [5e12, 0.02], [5e15, 0.04]];
  tapPct.forEach(([cost, v], i) => list.push({ id: `tappct_${i}`, name: `Macro Script v${i + 1}`, type: 'tapPct', value: v, cost, req: { total: cost / 4 }, desc: `Taps also earn +${v * 100}% of your bytes/sec` }));
  const globals = [
    ['Compiler Flags -O2', 1e4, 1.5], ['Branch Predictor', 1e6, 1.5], ['SIMD Instructions', 1e8, 2],
    ['Garbage Collector', 1e10, 2], ['JIT Compilation', 1e12, 2], ['Speculative Execution', 1e14, 2.5],
    ['Kernel Bypass', 1e16, 3], ['Distributed Consensus', 1e18, 3], ['Self-Modifying Code', 1e20, 4],
    ['Hypercomputation', 1e23, 5],
  ];
  globals.forEach(([name, cost, v], i) => list.push({ id: `all_${i}`, name, type: 'all', value: v, cost, req: { total: cost / 5 }, desc: `All production ×${v}` }));
  const cooling = [
    ['Case Fan', 500, 1], ['Copper Heatsink', 2e4, 1], ['Tower Cooler', 1e6, 1.5], ['AIO Liquid Loop', 1e8, 2],
    ['Custom Water Loop', 1e10, 2], ['Phase-Change Unit', 1e12, 3], ['Liquid Nitrogen', 1e15, 4], ['Cryogenic Vault', 1e18, 6],
  ];
  cooling.forEach(([name, cost, v], i) => list.push({ id: `cool_${i}`, name, type: 'cool', value: v, cost, req: { total: cost / 5 }, desc: `+${v} cooling (heat dissipates faster)` }));
  const oc = [[2e3, 'Unlocked Multiplier'], [2e5, 'Voltage Tuning'], [5e7, 'BIOS Mod'], [5e10, 'Delidded Die'], [5e13, 'Golden Silicon']];
  oc.forEach(([cost, name], i) => list.push({ id: `oc_${i}`, name, type: 'oc', value: 1, cost, req: { total: cost / 5 }, desc: `Max overclock level +1` }));
  const jobs = [[5e4, 'Task Scheduler'], [5e8, 'Job Queue Cluster'], [5e13, 'Orchestration Mesh']];
  jobs.forEach(([cost, name], i) => list.push({ id: `jobs_${i}`, name, type: 'jobs', value: 1, cost, req: { total: cost / 5 }, desc: `+1 concurrent job slot` }));
  const crit = [[1e5, 'Lucky Bit-Flip', 0.05], [1e9, 'Cosmic Ray Catcher', 0.05], [1e13, 'Quantum Tunnelling', 0.1]];
  crit.forEach(([cost, name, v], i) => list.push({ id: `crit_${i}`, name, type: 'crit', value: v, cost, req: { total: cost / 5 }, desc: `+${v * 100}% chance for a ×10 critical tap` }));
  const luck = [[1e6, 'Packet Sniffer', 0.15], [1e11, 'Deep Packet Inspection', 0.15]];
  luck.forEach(([cost, name, v], i) => list.push({ id: `luck_${i}`, name, type: 'luck', value: v, cost, req: { total: cost / 5 }, desc: `Golden packets appear ${v * 100}% more often` }));
  return list;
}
export const UPGRADES = buildUpgrades();
export const UPGRADE_BY_ID = Object.fromEntries(UPGRADES.map(u => [u.id, u]));

// ---- Jobs (contracts) ------------------------------------------------------------
// `secs` is duration; reward is either bytes (prodSecs × current production) or a buff.
export const JOB_TEMPLATES = [
  { id: 'spreadsheet', name: 'Recalculate a Spreadsheet', secs: 30, reward: { type: 'bytes', prodSecs: 120 } },
  { id: 'compile', name: 'Compile a Kernel', secs: 60, reward: { type: 'bytes', prodSecs: 300 } },
  { id: 'render', name: 'Render a 4K Film', secs: 180, reward: { type: 'bytes', prodSecs: 1000 } },
  { id: 'weather', name: 'Weather Forecast', secs: 300, reward: { type: 'bytes', prodSecs: 1800 } },
  { id: 'protein', name: 'Fold a Protein', secs: 600, reward: { type: 'bytes', prodSecs: 4000 } },
  { id: 'llm', name: 'Train a Language Model', secs: 1200, reward: { type: 'bytes', prodSecs: 9000 } },
  { id: 'genome', name: 'Sequence a Genome', secs: 2400, reward: { type: 'bytes', prodSecs: 20000 } },
  { id: 'turbo', name: 'Benchmark Suite', secs: 90, reward: { type: 'buff', buff: 'prod', mult: 3, dur: 120 } },
  { id: 'tapfest', name: 'Input Latency Test', secs: 45, reward: { type: 'buff', buff: 'tap', mult: 10, dur: 60 } },
  { id: 'crypto', name: 'Crack an Old Cipher', secs: 900, reward: { type: 'buff', buff: 'prod', mult: 5, dur: 300 } },
  { id: 'wafer', name: 'Fab Partnership', secs: 3600, reward: { type: 'wafers', amount: 1 }, minPrestige: 1 },
];

// ---- Research (bought with wafers) -------------------------------------------------
// cost(level) = base × growth^level
export const RESEARCH = [
  { id: 'r_prod', name: 'Lithography', desc: '+25% production per level', base: 1, growth: 1.6, max: 100, effect: l => 1 + 0.25 * l },
  { id: 'r_tap', name: 'Haptic Interface', desc: 'Tap power ×(1+level)', base: 1, growth: 1.8, max: 50, effect: l => 1 + l },
  { id: 'r_cost', name: 'Supply Chain', desc: 'Hardware 3% cheaper per level', base: 2, growth: 2, max: 15, effect: l => Math.pow(0.97, l) },
  { id: 'r_offline', name: 'Background Daemon', desc: '+10% offline efficiency per level (base 25%)', base: 1, growth: 1.7, max: 7, effect: l => 0.25 + 0.1 * l },
  { id: 'r_offcap', name: 'Persistent Storage', desc: '+2h max offline time per level (base 2h)', base: 2, growth: 1.8, max: 11, effect: l => 2 + 2 * l },
  { id: 'r_jobs', name: 'Parallel Workers', desc: 'Jobs finish 10% faster per level', base: 2, growth: 1.9, max: 8, effect: l => Math.pow(0.9, l) },
  { id: 'r_jobpay', name: 'Better Clients', desc: '+50% job rewards per level', base: 2, growth: 1.8, max: 20, effect: l => 1 + 0.5 * l },
  { id: 'r_heat', name: 'Thermal Paste R&D', desc: 'Heat generation -10% per level', base: 3, growth: 2, max: 8, effect: l => Math.pow(0.9, l) },
  { id: 'r_oc', name: 'Overvolting', desc: 'Each overclock level gives +10% more', base: 3, growth: 2.2, max: 10, effect: l => 0.5 + 0.1 * l },
  { id: 'r_golden', name: 'Packet Routing', desc: 'Golden packets 10% more frequent & last longer', base: 2, growth: 2, max: 10, effect: l => l },
  { id: 'r_start', name: 'Seed Funding', desc: 'Start each run with 1,000× more bytes (per level)', base: 3, growth: 3, max: 6, effect: l => (l === 0 ? 0 : Math.pow(1000, l)) },
  { id: 'r_autobuy', name: 'Procurement Bot', desc: 'Automatically buys hardware (level = buys per second)', base: 5, growth: 2.5, max: 10, effect: l => l },
  { id: 'r_autoup', name: 'Upgrade Daemon', desc: 'Automatically buys affordable upgrades', base: 10, growth: 1, max: 1, effect: l => l },
  { id: 'r_wafer', name: 'Yield Engineering', desc: '+10% wafers from tape-outs per level', base: 5, growth: 2.5, max: 20, effect: l => 1 + 0.1 * l },
  { id: 'r_ach', name: 'Trophy Case', desc: 'Achievements give +1% more each, per level', base: 4, growth: 2.2, max: 10, effect: l => 0.01 + 0.01 * l },
];
export const RESEARCH_BY_ID = Object.fromEntries(RESEARCH.map(r => [r.id, r]));

// ---- Achievements ------------------------------------------------------------------
function buildAchievements() {
  const a = [];
  const dataTiers = [[1e3, 'Kilobyte Club', '1 KB'], [1e6, 'Megabyte Maker', '1 MB'], [1e9, 'Gigabyte Giant', '1 GB'], [1e12, 'Terabyte Titan', '1 TB'], [1e15, 'Petabyte Pioneer', '1 PB'], [1e18, 'Exabyte Emperor', '1 EB'], [1e21, 'Zettabyte Zealot', '1 ZB'], [1e24, 'Yottabyte Yogi', '1 YB'], [1e27, 'Ronnabyte Royalty', '1 RB'], [1e30, 'Quettabyte Quasar', '1 QB'], [1e36, 'Beyond Bytes', '1e36 B']];
  dataTiers.forEach(([v, name, label]) => a.push({ id: `data_${v}`, name, desc: `Generate ${label} in a single run`, check: s => s.stats.totalData >= v }));
  for (const hw of HARDWARE) {
    [1, 50, 100, 200].forEach(n => a.push({ id: `own_${hw.id}_${n}`, name: n === 1 ? `First ${hw.name}` : `${n} ${hw.name}s`, desc: `Own ${n} ${hw.name}${n > 1 ? 's' : ''}`, check: s => (s.hw[hw.id] || 0) >= n }));
  }
  [[100, 'Tap Tap'], [1000, 'Carpal Tunnel'], [10000, 'Machine Gun Finger'], [100000, 'Human Autoclicker']].forEach(([n, name]) => a.push({ id: `taps_${n}`, name, desc: `Tap the chip ${n} times`, check: s => s.stats.taps >= n }));
  [[1, 'Tape-Out'], [5, 'Die Shrinker'], [10, 'Moore\'s Law'], [20, 'Sub-Atomic']].forEach(([n, name]) => a.push({ id: `pres_${n}`, name, desc: `Tape out ${n} time${n > 1 ? 's' : ''}`, check: s => s.prestige.count >= n }));
  [[1, 'Packet Catcher'], [25, 'Packet Hoarder'], [100, 'Golden Network']].forEach(([n, name]) => a.push({ id: `gold_${n}`, name, desc: `Catch ${n} golden packets`, check: s => s.stats.golden >= n }));
  [[1, 'Freelancer'], [25, 'Contractor'], [100, 'Compute Cloud']].forEach(([n, name]) => a.push({ id: `jobs_${n}`, name, desc: `Complete ${n} jobs`, check: s => s.stats.jobsDone >= n }));
  [[1, 'Antivirus'], [20, 'Firewall']].forEach(([n, name]) => a.push({ id: `virus_${n}`, name, desc: `Remove ${n} viruses`, check: s => s.stats.viruses >= n }));
  a.push({ id: 'throttle', name: 'Thermal Event', desc: 'Overheat your CPU', check: s => s.stats.throttles >= 1 });
  a.push({ id: 'oc_max', name: 'Redline', desc: 'Run at overclock level 5', check: s => s.oc >= 5 });
  a.push({ id: 'upg_50', name: 'Tinkerer', desc: 'Buy 50 upgrades', check: s => s.upgrades.length >= 50 });
  a.push({ id: 'upg_150', name: 'Overengineered', desc: 'Buy 150 upgrades', check: s => s.upgrades.length >= 150 });
  a.push({ id: 'crit_100', name: 'Bit Flipper', desc: 'Land 100 critical taps', check: s => s.stats.crits >= 100 });
  return a;
}
export const ACHIEVEMENTS = buildAchievements();

export const GOLDEN_REWARDS = [
  { id: 'lucky', weight: 5, label: 'Lucky Packet!' },
  { id: 'frenzy', weight: 4, label: 'Compute Frenzy ×7!' },
  { id: 'tapstorm', weight: 2, label: 'Tap Storm ×50!' },
  { id: 'cooldown', weight: 1, label: 'Instant Cooldown!' },
];
