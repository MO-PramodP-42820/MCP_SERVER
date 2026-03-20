/**
 * ipo.constants.js
 *
 * Constants for the IPO module.
 * Note: IPO APIs use the trader base URL (TRADERAPPBASEURL in Flutter)
 * even though they are conceptually an investor feature.
 */

// ── Endpoint paths ─────────────────────────────────────────────────────────────
export const IPO_ENDPOINTS = {
  list:   'api/Ipo/List',
  detail: 'api/Ipo/Detail',
};

// ── DionOrderStatus enum (mirrors IpoOfsModels.proto) ─────────────────────────
export const DION_ORDER_STATUS = {
  0: 'NotApplied',
  1: 'Applied',
  2: 'MandatePending',
  3: 'MandateSuccess',
  4: 'Cancelled',
  5: 'MandateRejected',
  6: 'Alloted',
  7: 'NotAlloted',
};

// ── Category config — display label, emoji badge ──────────────────────────────
export const IPO_CATEGORY = {
  current:  { label: 'Open Now',  emoji: '🟢', badge: '[ OPEN ]'     },
  upcoming: { label: 'Upcoming',  emoji: '🔵', badge: '[ UPCOMING ]' },
  closed:   { label: 'Closed',    emoji: '⚫', badge: '[ CLOSED ]'   },
  listed:   { label: 'Listed',    emoji: '🏆', badge: '[ LISTED ]'   },
};

// ── Subscription demand thresholds ────────────────────────────────────────────
export const SUBSCRIPTION_TIERS = [
  { min: 50,  label: '🚀🔥 MEGA OVERSUBSCRIBED', tag: 'MEGA'   },
  { min: 10,  label: '🔥🔥 HEAVILY OVERSUBSCRIBED', tag: 'HOT'  },
  { min: 5,   label: '🔥 OVERSUBSCRIBED',        tag: 'HIGH'   },
  { min: 2,   label: '✅ OVERSUBSCRIBED',         tag: 'GOOD'   },
  { min: 1,   label: '📈 SUBSCRIBED',             tag: 'OK'     },
  { min: 0.1, label: '📉 PARTIALLY SUBSCRIBED',   tag: 'LOW'    },
  { min: 0,   label: '⬜ NOT YET OPEN',            tag: 'WAIT'   },
];

/**
 * Get subscription display label + tag for a raw subscription string like "4.25x" or "0.80x"
 */
export function subscriptionLabel(raw) {
  if (!raw || raw === '' || raw === '0' || raw === '0x') {
    return { label: '⬜ NOT YET OPEN', tag: 'WAIT', value: 0 };
  }
  const num = parseFloat(raw.replace(/[^0-9.]/g, ''));
  if (isNaN(num)) return { label: raw, tag: '-', value: 0 };
  const tier = SUBSCRIPTION_TIERS.find(t => num >= t.min) ?? SUBSCRIPTION_TIERS.at(-1);
  return { label: `${tier.label} (${num.toFixed(2)}x)`, tag: tier.tag, value: num };
}

/**
 * Convert epoch ms/s timestamp to readable date string.
 * Handles both millisecond (13-digit) and second (10-digit) epochs.
 */
export function formatDate(epoch) {
  if (!epoch || epoch === 0) return '—';
  const ts  = epoch > 1e12 ? epoch : epoch * 1000;
  const d   = new Date(ts);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Format price (proto stores as integer × 100, e.g. 15000 → ₹150.00)
 * If value > 1000, assume it's raw × 100 encoding.
 */
export function formatPrice(raw) {
  if (!raw || raw === 0) return '—';
  const val = raw > 999 ? raw / 100 : raw;
  return `₹${val.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

/** Format a float price directly (issuePrice, listingPrice, etc.) */
export function formatFloat(val) {
  if (!val || val === 0) return '—';
  return `₹${Number(val).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Format listing gain with colour indicator */
export function formatGain(gainPct) {
  if (!gainPct || gainPct === 0) return '—';
  const sign = gainPct > 0 ? '+' : '';
  const icon = gainPct > 10 ? '🚀' : gainPct > 0 ? '📈' : '📉';
  return `${icon} ${sign}${gainPct.toFixed(2)}%`;
}

/** Days left until a date */
export function daysLeft(epoch) {
  if (!epoch || epoch === 0) return null;
  const ts   = epoch > 1e12 ? epoch : epoch * 1000;
  const diff = ts - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

/** Urgency badge for closing soon IPOs */
export function closingBadge(endEpoch) {
  const d = daysLeft(endEpoch);
  if (d === null) return '';
  if (d < 0)  return ' ⏰ CLOSED';
  if (d === 0) return ' ⚡ CLOSES TODAY';
  if (d === 1) return ' ⚡ CLOSES TOMORROW';
  if (d <= 3)  return ` ⏰ ${d} DAYS LEFT`;
  return '';
}
