/**
 * mf.constants.js
 *
 * Constants for the Mutual Fund Compare module.
 */

// ── API Endpoints ─────────────────────────────────────────────────────────────

export const MF_ENDPOINTS = {
  fundDetails: 'master/v2/api/MFComparison/fundetails',
  fundNav:     'master/v2/api/MFComparison/fundnav',
  knowFund:    'master/v2/api/MFComparison/knowthisfund',
};

// ── Tenure options ────────────────────────────────────────────────────────────
// Map user-friendly labels → API tenure string (months)

export const MF_TENURE = {
  '3M':  '3',
  '6M':  '6',
  '1Y':  '12',
  '3Y':  '36',
  '5Y':  '60',
  'MAX': 'MAX',
};

export const DEFAULT_TENURE = '1Y';

// ── Risk level display ────────────────────────────────────────────────────────

export function riskBadge(level = '') {
  const l = (level ?? '').toLowerCase();
  if (l.includes('very high') || l.includes('veryhigh')) return '🔴 Very High';
  if (l.includes('high'))                                  return '🟠 High';
  if (l.includes('moderate') && l.includes('high'))       return '🟡 Mod. High';
  if (l.includes('moderate'))                              return '🟡 Moderate';
  if (l.includes('low'))                                   return '🟢 Low';
  return level || '—';
}

// ── Star rating ───────────────────────────────────────────────────────────────

export function starRating(rating) {
  const n = parseInt(rating, 10);
  if (!n || n < 1) return '—';
  return '⭐'.repeat(Math.min(n, 5)) + (n > 5 ? `(${n})` : '');
}

// ── Return formatters ─────────────────────────────────────────────────────────

/**
 * Returns are stored as integer percentages × 100  (e.g. 2456 = 24.56%)
 */
export function formatReturn(val) {
  if (val === undefined || val === null || val === 0) return '  —      ';
  const pct = val / 100;
  const sign = pct >= 0 ? '+' : '';
  const emoji = pct >= 0 ? '🟢' : '🔴';
  return `${emoji} ${sign}${pct.toFixed(2)}%`;
}

export function formatReturnWinner(val1, val2) {
  if (!val1 || !val2) return ['', ''];
  return val1 >= val2 ? [' 🏆', ''] : ['', ' 🏆'];
}

/**
 * AUM is stored in Crores (integer)
 */
export function formatAUM(val) {
  if (!val) return '—';
  return `₹${Number(val).toLocaleString('en-IN')} Cr`;
}

/**
 * Expense ratio / exit load stored as integer × 100  (e.g. 152 = 1.52%)
 */
export function formatPercent2(val) {
  if (!val && val !== 0) return '—';
  return `${(val / 100).toFixed(2)}%`;
}

/**
 * Rupee amounts (min SIP, min lumpsum) stored as actual rupees
 */
export function formatRupee(val) {
  if (!val) return '—';
  return `₹${Number(val).toLocaleString('en-IN')}`;
}

/**
 * Fund age stored as months integer
 */
export function formatFundAge(months) {
  if (!months) return '—';
  const yrs = (months / 12).toFixed(1);
  return `${yrs} yrs`;
}

/**
 * Unix timestamp (seconds) → readable date
 */
export function formatTimestamp(ts) {
  if (!ts) return '—';
  return new Date(Number(ts) * 1000).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

/**
 * NAV value with multiplier (actual = nav / navMultiplier)
 */
export function formatNav(nav, multiplier) {
  if (!nav) return '—';
  const divisor = multiplier || 100;
  return `₹${(nav / divisor).toFixed(4)}`;
}
