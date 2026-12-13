// Number formatting. Notation is chosen in settings.
const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB', 'RB', 'QB'];
const SHORT = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc', 'Ud', 'Dd', 'Td', 'Qad', 'Qid', 'Sxd', 'Spd', 'Ocd', 'Nod', 'Vg'];

let notation = 'bytes';
export function setNotation(n) { notation = n; }
export function getNotation() { return notation; }

function trim(n, digits) {
  return n.toFixed(digits).replace(/\.0+$|(\.\d*?)0+$/, '$1');
}

export function fmtNum(n, digits = 2) {
  if (!isFinite(n)) return n > 0 ? '∞' : '-∞';
  if (n < 0) return '-' + fmtNum(-n, digits);
  if (n < 1000) return n < 10 && n % 1 !== 0 ? trim(n, digits) : trim(n, n < 100 ? 1 : 0);
  const exp = Math.floor(Math.log10(n));
  if (notation === 'scientific') return trim(n / Math.pow(10, exp), digits) + 'e' + exp;
  if (notation === 'engineering') {
    const e3 = exp - (exp % 3);
    return trim(n / Math.pow(10, e3), digits) + 'e' + e3;
  }
  const tier = Math.floor(exp / 3);
  if (tier < SHORT.length) return trim(n / Math.pow(1000, tier), digits) + SHORT[tier];
  return trim(n / Math.pow(10, exp), digits) + 'e' + exp;
}

// Bytes with SI units, used for the main currency.
export function fmtBytes(n, digits = 2) {
  if (notation !== 'bytes') return fmtNum(n, digits);
  if (!isFinite(n)) return '∞ B';
  if (n < 0) return '-' + fmtBytes(-n, digits);
  if (n < 1000) return trim(n, n < 10 ? 1 : 0) + ' B';
  const tier = Math.floor(Math.log10(n) / 3);
  if (tier < BYTE_UNITS.length) return trim(n / Math.pow(1000, tier), digits) + ' ' + BYTE_UNITS[tier];
  const exp = Math.floor(Math.log10(n));
  return trim(n / Math.pow(10, exp), digits) + 'e' + exp + ' B';
}

export function fmtTime(secs) {
  secs = Math.max(0, Math.floor(secs));
  const d = Math.floor(secs / 86400), h = Math.floor((secs % 86400) / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60;
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s}s`;
  return `${s}s`;
}
