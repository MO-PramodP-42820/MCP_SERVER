/**
 * ipo.formatter.js
 *
 * Rich text formatters for IPO data.
 * Converts raw proto response objects into human-readable, visually structured
 * text for MCP tool responses.
 *
 * Design principles:
 *   - Section dividers for scannability
 *   - Emoji status badges (🟢 open, 🔵 upcoming, ⚫ closed, 🏆 listed)
 *   - Subscription demand highlights (🔥 hot, ✅ good, 📉 low)
 *   - Urgency indicators for closing-soon IPOs
 *   - Listing gain/loss with directional arrows
 *   - Company financial snapshot in detail view
 */

import {
  IPO_CATEGORY,
  subscriptionLabel,
  formatDate,
  formatPrice,
  formatFloat,
  formatGain,
  closingBadge,
  daysLeft,
} from './ipo.constants.js';

const DIVIDER      = '─'.repeat(58);
const THICK_DIV    = '═'.repeat(58);
const SECTION_SEP  = '\n';

// ── List formatter ─────────────────────────────────────────────────────────────

/**
 * Format IpoDashboardResponse into a rich multi-section text block.
 *
 * @param {object} dashboard  — decoded IpoDashboardResponse
 * @param {string} envName    — environment name (uat/pilot/prod)
 * @returns {string}
 */
export function formatIpoList(dashboard, envName = 'uat') {
  const now = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const lines = [];

  lines.push(THICK_DIV);
  lines.push(`   📋  IPO DASHBOARD  ·  ${envName.toUpperCase()}  ·  ${now} IST`);
  lines.push(THICK_DIV);

  const sections = [
    { key: 'currentlst',   cat: 'current'  },
    { key: 'upcomminglst', cat: 'upcoming' },
    { key: 'closedlst',    cat: 'closed'   },
    { key: 'listedlst',    cat: 'listed'   },
  ];

  let totalIpos = 0;

  for (const { key, cat } of sections) {
    const list  = dashboard[key]?.ipolist ?? [];
    const cfg   = IPO_CATEGORY[cat];
    totalIpos  += list.length;

    lines.push('');
    lines.push(`${cfg.emoji}  ${cfg.label.toUpperCase()}  (${list.length} IPO${list.length !== 1 ? 's' : ''})`);
    lines.push(DIVIDER);

    if (list.length === 0) {
      lines.push('   No IPOs in this category.');
      continue;
    }

    list.forEach((ipo, idx) => {
      lines.push(...formatIpoCard(ipo, idx + 1, cat));
    });
  }

  lines.push('');
  lines.push(THICK_DIV);
  lines.push(`   Total: ${totalIpos} IPO${totalIpos !== 1 ? 's' : ''}  ·  Use get_ipo_detail with an issueId for full details`);
  lines.push(THICK_DIV);

  return lines.join('\n');
}

/**
 * Format a single IpoOfsList entry as a compact card (used in the list view).
 */
function formatIpoCard(ipo, index, category) {
  const lines = [];
  const priceMin   = formatPrice(ipo.minPrice);
  const priceMax   = formatPrice(ipo.maxPrice);
  const sub        = subscriptionLabel(ipo.overAllSubscription);
  const closing    = closingBadge(ipo.endDate);
  const isHot      = sub.value >= 5;
  const isClosing  = closing.includes('TODAY') || closing.includes('TOMORROW');

  // ── Card header ──
  const hotBadge     = isHot    ? ' 🔥 HOT'   : '';
  const closingAlert = isClosing ? ' ⚡'        : '';
  lines.push(`  ${index}. ${ipo.companyName ?? '(Unknown)'}${hotBadge}${closingAlert}`);

  // ── Price band ──
  if (ipo.minPrice || ipo.maxPrice) {
    const band = ipo.minPrice === ipo.maxPrice
      ? `${priceMax} (Fixed)`
      : `${priceMin} — ${priceMax}`;
    lines.push(`     ├─ Price Band   : ${band}`);
  }

  // ── Min investment ──
  if (ipo.minQty) {
    const minInv = ipo.maxPrice > 0
      ? `  (min investment ≈ ${formatPrice(ipo.minQty * ipo.maxPrice)})`
      : '';
    lines.push(`     ├─ Min Qty      : ${ipo.minQty} shares${minInv}`);
  }

  // ── Dates ──
  if (category === 'current' || category === 'upcoming') {
    if (ipo.issueDate)  lines.push(`     ├─ Opens        : ${formatDate(ipo.issueDate)}`);
    if (ipo.endDate) {
      const d = daysLeft(ipo.endDate);
      const urgency = d !== null && d <= 3 && d >= 0 ? ` ← ${closing.trim()}` : '';
      lines.push(`     ├─ Closes       : ${formatDate(ipo.endDate)}${urgency}`);
    }
  }

  if (category === 'listed') {
    if (ipo.listingDate)  lines.push(`     ├─ Listed On    : ${formatDate(ipo.listingDate)}`);
    if (ipo.issuePrice)   lines.push(`     ├─ Issue Price  : ${formatFloat(ipo.issuePrice)}`);
    if (ipo.listingPrice) lines.push(`     ├─ Listing Price: ${formatFloat(ipo.listingPrice)}`);
    if (ipo.listingGain)  lines.push(`     ├─ Listing Gain : ${formatGain(ipo.listingGain)}`);
    if (ipo.currentClose) lines.push(`     ├─ Current CMP  : ${formatFloat(ipo.currentClose)}`);
    if (ipo.dayChangePercentage) {
      lines.push(`     ├─ Day Change   : ${formatGain(ipo.dayChangePercentage)}`);
    }
  }

  // ── Subscription ──
  if (ipo.overAllSubscription && ipo.overAllSubscription !== '0') {
    lines.push(`     ├─ Subscribed   : ${sub.label}`);
    if (ipo.overAllSubscriptionTime) {
      lines.push(`     │  (as of ${ipo.overAllSubscriptionTime})`);
    }
  }

  // ── Our view ──
  if (ipo.ourView && ipo.ourView.trim()) {
    const view = ipo.ourView.length > 80 ? ipo.ourView.substring(0, 77) + '…' : ipo.ourView;
    lines.push(`     ├─ Our View     : "${view}"`);
  }

  // ── Category ──
  if (ipo.issueCategory) lines.push(`     ├─ Category     : ${ipo.issueCategory}`);

  // ── Issue ID ──
  lines.push(`     └─ Issue ID     : ${ipo.issueId ?? '—'}`);
  lines.push('');

  return lines;
}

// ── Detail formatter ──────────────────────────────────────────────────────────

/**
 * Format IpoDetailResponse into a rich multi-section detail view.
 *
 * @param {object} detail   — decoded IpoDetailResponse
 * @param {string} envName
 * @returns {string}
 */
export function formatIpoDetail(detail, envName = 'uat') {
  const lines = [];
  const d    = detail.ipodetail   ?? {};
  const sub  = detail.ipoSubscription ?? {};
  const tl   = detail.ipoTimeline ?? {};
  const cats = detail.ipoCategory ?? [];
  const co   = detail.companyFinanceDetail ?? {};

  const priceMin = formatPrice(d.minPrice);
  const priceMax = formatPrice(d.maxPrice);
  const priceBand = d.minPrice === d.maxPrice
    ? `${priceMax} (Fixed)`
    : `${priceMin} — ${priceMax}`;

  // ── Header ──────────────────────────────────────────────────────────────────
  lines.push(THICK_DIV);
  lines.push(`   🏦  ${(d.companyName ?? 'IPO DETAILS').toUpperCase()}`);
  lines.push(THICK_DIV);

  // ── Issue Overview ──────────────────────────────────────────────────────────
  lines.push(SECTION_SEP + '📋  ISSUE OVERVIEW');
  lines.push(DIVIDER);
  _row(lines, 'Issue ID',     d.issueId);
  _row(lines, 'Category',     d.IssueCategory || d.issueCategory);
  _row(lines, 'Issue Type',   d.issueType);
  _row(lines, 'Issue Size',   d.issueSize ? `₹${d.issueSize} Cr` : null);
  _row(lines, 'Price Band',   priceBand);
  _row(lines, 'Face Value',   d.faceValue);
  _row(lines, 'Min Lot',      d.minQty ? `${d.minQty} shares` : null);
  _row(lines, 'Listing At',   d.listingAt);
  _row(lines, 'OIB Shares',   d.OibShares);
  _row(lines, 'Retail Share', d.retailShare);
  _row(lines, 'NII Share',    d.niiShares);

  // ── Key Dates ───────────────────────────────────────────────────────────────
  if (tl.BiddingStart || tl.BiddingEnds) {
    lines.push(SECTION_SEP + '📅  KEY DATES');
    lines.push(DIVIDER);
    _row(lines, 'Bidding Opens',       formatDate(tl.BiddingStart));
    _row(lines, 'Bidding Closes',      formatDate(tl.BiddingEnds));
    _row(lines, 'Allotment Date',      formatDate(tl.AllotmetFinalisation));
    _row(lines, 'Refund Initiation',   formatDate(tl.RefundInitiation));
    _row(lines, 'Demat Transfer',      formatDate(tl.DematTransfer));
    _row(lines, 'Listing Date',        formatDate(tl.Listing));
    if (d.listingPrice) {
      _row(lines, 'Listing Price',     formatFloat(d.listingPrice));
    }
  }

  // ── Subscription Status ─────────────────────────────────────────────────────
  if (sub.QIB || sub.NII || sub.Retail || sub.Employee) {
    lines.push(SECTION_SEP + '📊  SUBSCRIPTION STATUS');
    lines.push(DIVIDER);
    if (d.overAllSubscription && d.overAllSubscription !== '0') {
      const overall = subscriptionLabel(d.overAllSubscription);
      lines.push(`   Overall   : ${overall.label}`);
      if (d.overAllSubscriptionTime) {
        lines.push(`              (as of ${d.overAllSubscriptionTime})`);
      }
      lines.push('');
    }
    _subRow(lines, 'QIB',      sub.QIB);
    _subRow(lines, 'NII',      sub.NII);
    _subRow(lines, 'Retail',   sub.Retail);
    _subRow(lines, 'Employee', sub.Employee);
    _subRow(lines, 'Others',   sub.Others);
  }

  // ── Investor Categories ─────────────────────────────────────────────────────
  if (cats.length > 0) {
    lines.push(SECTION_SEP + '👥  INVESTOR CATEGORIES');
    lines.push(DIVIDER);
    const typeNames = { 0: 'Individual (Retail)', 1: 'Employee', 2: 'Policy Holder', 3: 'Share Holder' };
    cats.forEach(cat => {
      const name = typeNames[cat.investorType] ?? `Type ${cat.investorType}`;
      lines.push(`   ${name}`);
      if (cat.discountPrice > 0) lines.push(`     ├─ Discount  : ₹${cat.discountPrice}`);
      if (cat.upiLimit > 0)      lines.push(`     └─ UPI Limit : ₹${cat.upiLimit.toLocaleString('en-IN')}`);
    });
  }

  // ── Research & Documents ────────────────────────────────────────────────────
  if (d.ourView || d.isResearchPDFAvailable || d.isRhpPDFAvailable) {
    lines.push(SECTION_SEP + '🔬  RESEARCH & DOCUMENTS');
    lines.push(DIVIDER);
    if (d.ourView && d.ourView.trim()) {
      lines.push(`   Analyst View:`);
      // Word-wrap at ~54 chars
      const words = d.ourView.split(' ');
      let line = '   ';
      for (const w of words) {
        if (line.length + w.length > 56) { lines.push(line); line = '   '; }
        line += w + ' ';
      }
      if (line.trim()) lines.push(line);
    }
    _row(lines, 'Research PDF', d.isResearchPDFAvailable ? '✅ Available' : '❌ Not Available');
    _row(lines, 'RHP PDF',      d.isRhpPDFAvailable      ? '✅ Available' : '❌ Not Available');
  }

  // ── Company Profile ─────────────────────────────────────────────────────────
  if (co.companyName || co.companyDescription) {
    lines.push(SECTION_SEP + '🏢  COMPANY PROFILE');
    lines.push(DIVIDER);
    _row(lines, 'Company',     co.companyName);
    _row(lines, 'Founded',     co.foundedIn);
    _row(lines, 'MD / CEO',    co.mdName ? `${co.mdName}${co.mdDesignation ? ` (${co.mdDesignation})` : ''}` : null);
    if (co.companyDescription && co.companyDescription.trim()) {
      lines.push('');
      lines.push('   About:');
      const words = co.companyDescription.split(' ');
      let ln = '   ';
      for (const w of words) {
        if (ln.length + w.length > 56) { lines.push(ln); ln = '   '; }
        ln += w + ' ';
      }
      if (ln.trim()) lines.push(ln);
    }
  }

  // ── Financials ──────────────────────────────────────────────────────────────
  const fin = co.financialDetails;
  if (fin) {
    lines.push(SECTION_SEP + '💰  FINANCIALS (₹ Cr)');
    lines.push(DIVIDER);
    lines.push(`   ${'Year'.padEnd(10)} ${'Revenue'.padEnd(12)} ${'Net Profit'.padEnd(12)} Net Worth`);
    lines.push(`   ${'-'.repeat(50)}`);
    for (const yr of [fin.firstYear, fin.secondYear, fin.thirdYear]) {
      if (!yr || !yr.year) continue;
      const rev   = yr.revenue    || yr.conRevenue    || '—';
      const prof  = yr.netProfit  || yr.conNetProfit  || '—';
      const nw    = yr.netWorth   || yr.conNetWorth   || '—';
      lines.push(`   ${(yr.year || '—').padEnd(10)} ${rev.padEnd(12)} ${prof.padEnd(12)} ${nw}`);
    }
  }

  // ── Footer ──────────────────────────────────────────────────────────────────
  lines.push('');
  lines.push(THICK_DIV);
  lines.push(`   Issue ID: ${d.issueId ?? '—'}  ·  Data from ${envName.toUpperCase()} environment`);
  lines.push(THICK_DIV);

  return lines.join('\n');
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Add a labelled row, skipping null/undefined/empty values */
function _row(lines, label, value) {
  if (value == null || value === '' || value === '—') return;
  const pad = label.padEnd(15);
  lines.push(`   ${pad}: ${value}`);
}

/** Add a subscription row with demand indicator */
function _subRow(lines, label, rawVal) {
  if (!rawVal || rawVal === '0' || rawVal === '') return;
  const s   = subscriptionLabel(rawVal);
  const pad = label.padEnd(9);
  lines.push(`   ${pad}: ${s.label}`);
}
