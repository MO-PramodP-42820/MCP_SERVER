/**
 * mf.formatter.js
 *
 * Rich text formatter for Mutual Fund comparison data.
 *
 * Sections rendered:
 *   1. Fund Overview       — name, category, risk, rating, age, AUM
 *   2. Investment Details  — min SIP, min lumpsum, expense ratio, exit load
 *   3. Returns Comparison  — 1M / 3M / 6M / 1Y / 3Y / 5Y / 10Y with winner 🏆
 *   4. Category Ranking    — rank 1Y / 3Y / 5Y
 *   5. NAV Performance     — mini sparkline from graph data
 *   6. Fund Management     — manager names & experience
 *   7. Top Holdings        — side-by-side top 5
 *   8. Market Cap Mix      — bar chart for Large / Mid / Small cap
 *   9. Top Sectors         — side-by-side
 *  10. Technical Params    — Sharpe, Alpha, Beta, Std Dev with winner
 */

import {
  riskBadge, starRating,
  formatReturn, formatReturnWinner,
  formatAUM, formatPercent2, formatRupee, formatFundAge,
  formatTimestamp, formatNav,
} from './mf.constants.js';

const DIVIDER      = '─'.repeat(62);
const THICK_DIV    = '═'.repeat(62);
const HALF_DIV     = '─'.repeat(28);

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Pad/truncate a string to exactly `n` chars */
function col(str, n, align = 'left') {
  const s = (str ?? '—').toString();
  if (align === 'right') return s.length >= n ? s.substring(0, n) : s.padStart(n);
  return s.length >= n ? s.substring(0, n) : s.padEnd(n);
}

/** Shorten a fund name to max N chars */
function shortName(name, max = 28) {
  if (!name) return '(Unknown)';
  return name.length > max ? name.substring(0, max - 1) + '…' : name;
}

/**
 * Build a single comparison row with N fund columns.
 * label      — left label (padded to 16)
 * values[]   — one string per fund (padded to colW)
 */
function row(label, values, colW = 20) {
  const l = col(label, 17);
  const v = values.map(v => col(v, colW)).join(' │ ');
  return `  ${l}: ${v}`;
}

/** Mini bar chart: fill █ for fill, ░ for empty, out of 10 blocks */
function miniBar(percent) {
  const n = Math.round(Math.min(Math.max(percent, 0), 100) / 10);
  return '█'.repeat(n) + '░'.repeat(10 - n);
}

/** Sparkline from NAV data array (8 points) */
function sparkline(navData = []) {
  if (!navData.length) return '(no data)';
  const step    = Math.max(1, Math.floor(navData.length / 8));
  const samples = navData.filter((_, i) => i % step === 0).slice(-8);
  const navs    = samples.map(d => (d.nav ?? 0) / (d.navMultiplier || 100));
  const min     = Math.min(...navs), max = Math.max(...navs);
  const range   = max - min || 1;
  const BARS    = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
  const line    = navs.map(v => BARS[Math.round(((v - min) / range) * 7)]).join('');
  const latest  = navs[navs.length - 1];
  const first   = navs[0];
  const chg     = ((latest - first) / first * 100).toFixed(2);
  const arrow   = latest >= first ? '↑' : '↓';
  return `${line}  ${arrow}${Math.abs(chg)}%`;
}

// ── Main formatter ────────────────────────────────────────────────────────────

/**
 * Format a full MF comparison.
 *
 * @param {object[]}  funds     — from fetchFundDetails()
 * @param {object[]}  navData   — from fetchFundNav()
 * @param {object[]}  knowFunds — from fetchKnowFund()
 * @param {string}    tenure    — e.g. '1Y'
 * @param {string}    envName
 * @returns {string}
 */
export function formatMfComparison(funds, navData = [], knowFunds = [], tenure = '1Y', envName = 'uat') {
  const now   = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const lines = [];
  const n     = funds.length;

  // Build nav map: isin → navData[]
  const navMap = {};
  for (const g of navData) navMap[g.isin ?? ''] = g.navData ?? [];

  // Build know map: isin → KnowMoreFundDetail
  const knowMap = {};
  for (const k of knowFunds) knowMap[k.isin ?? ''] = k;

  const names  = funds.map(f => shortName(f.schemeName, 26));
  const colW   = Math.max(22, Math.floor(48 / n));

  // ── Header ────────────────────────────────────────────────────────────────
  lines.push(THICK_DIV);
  lines.push(`   📊  MUTUAL FUND COMPARISON  ·  ${envName.toUpperCase()}  ·  ${now} IST`);
  lines.push(THICK_DIV);
  lines.push('');
  lines.push(`   Comparing ${n} fund${n !== 1 ? 's' : ''}:`);
  funds.forEach((f, i) => {
    lines.push(`   ${i + 1}. ${f.schemeName ?? '(Unknown)'}`);
    lines.push(`      ISIN: ${f.isinCode ?? '—'}`);
  });

  // ── Fund Overview ─────────────────────────────────────────────────────────
  lines.push('');
  lines.push(`📋  FUND OVERVIEW`);
  lines.push(DIVIDER);
  lines.push(`  ${''.padEnd(17)}  ${names.map(n => col(n, colW)).join(' │ ')}`);
  lines.push(`  ${''.padEnd(17)}  ${names.map(() => HALF_DIV.substring(0, colW)).join(' │ ')}`);

  lines.push(row('Category',    funds.map(f => f.category     ?? '—'), colW));
  lines.push(row('Sub-Category',funds.map(f => f.subCategory  ?? '—'), colW));
  lines.push(row('Risk Level',  funds.map(f => riskBadge(f.risklevel)), colW));
  lines.push(row('Rating',      funds.map(f => starRating(f.ratings)), colW));
  lines.push(row('Fund Age',    funds.map(f => formatFundAge(f.fundBasics?.fundAge)), colW));
  lines.push(row('AUM',         funds.map(f => formatAUM(f.fundBasics?.fundAum)), colW));
  lines.push(row('Inception',   funds.map(f => formatTimestamp(f.inceptionDateTime)), colW));

  // ── Investment Details ────────────────────────────────────────────────────
  lines.push('');
  lines.push(`💰  INVESTMENT DETAILS`);
  lines.push(DIVIDER);
  lines.push(row('Min SIP',      funds.map(f => formatRupee(f.fundOverview?.minSipInvestment)),     colW));
  lines.push(row('Min Lumpsum',  funds.map(f => formatRupee(f.fundOverview?.minLumsumInvestment)), colW));
  lines.push(row('Expense Ratio',funds.map(f => formatPercent2(f.fundOverview?.expenseRatio)),      colW));
  lines.push(row('Exit Load',    funds.map(f => formatPercent2(f.fundOverview?.exitLoad)),          colW));

  // ── Returns Comparison ────────────────────────────────────────────────────
  lines.push('');
  lines.push(`📈  RETURNS COMPARISON  (${tenure} chart period selected)`);
  lines.push(DIVIDER);

  const RETURN_PERIODS = [
    { label: '1 Month',  key: 'oneMonth'   },
    { label: '3 Month',  key: 'threeMonth' },
    { label: '6 Month',  key: 'sixMonth'   },
    { label: '1 Year',   key: 'oneYear'    },
    { label: '2 Year',   key: 'twoYear'    },
    { label: '3 Year',   key: 'threeYear'  },
    { label: '5 Year',   key: 'fiveYear'   },
    { label: '10 Year',  key: 'tenYear'    },
  ];

  for (const { label, key } of RETURN_PERIODS) {
    const vals = funds.map(f => f.returns?.[key]);
    const hasSome = vals.some(v => v && v !== 0);
    if (!hasSome) continue;

    const maxVal = Math.max(...vals.filter(v => v));
    const formatted = vals.map((v, i) => {
      const ret = formatReturn(v);
      const trophy = (v && v === maxVal) ? ' 🏆' : '';
      return (ret + trophy).substring(0, colW);
    });
    lines.push(row(label, formatted, colW));
  }

  // ── Category Ranking ──────────────────────────────────────────────────────
  const hasRanks = funds.some(f =>
    f.returnsComparison?.rank1Year || f.returnsComparison?.rank3Year || f.returnsComparison?.rank5Year
  );
  if (hasRanks) {
    lines.push('');
    lines.push(`🏆  CATEGORY RANKING`);
    lines.push(DIVIDER);
    lines.push(row('Rank (1 Year)',  funds.map(f => f.returnsComparison?.rank1Year ? `#${f.returnsComparison.rank1Year}` : '—'), colW));
    lines.push(row('Rank (3 Year)',  funds.map(f => f.returnsComparison?.rank3Year ? `#${f.returnsComparison.rank3Year}` : '—'), colW));
    lines.push(row('Rank (5 Year)',  funds.map(f => f.returnsComparison?.rank5Year ? `#${f.returnsComparison.rank5Year}` : '—'), colW));
    lines.push(row('Cat Avg Return', funds.map(f => formatReturn(f.returnsComparison?.categoryAvg)), colW));
    lines.push(row('Fund vs Avg',    funds.map(f => {
      const diff = (f.returnsComparison?.fundReturns ?? 0) - (f.returnsComparison?.categoryAvg ?? 0);
      if (!diff) return '—';
      return (diff >= 0 ? '🟢 +' : '🔴 ') + (diff / 100).toFixed(2) + '%';
    }), colW));
  }

  // ── NAV Performance Chart ─────────────────────────────────────────────────
  const hasNav = funds.some(f => navMap[f.isinCode]?.length > 0);
  if (hasNav) {
    lines.push('');
    lines.push(`📉  NAV PERFORMANCE  (${tenure})`);
    lines.push(DIVIDER);
    for (let i = 0; i < n; i++) {
      const f    = funds[i];
      const isin = f.isinCode ?? '';
      const nd   = navMap[isin] ?? [];
      lines.push(`  ${i + 1}. ${shortName(f.schemeName, 38)}`);
      if (nd.length) {
        const first  = nd[0],  last = nd[nd.length - 1];
        const fNav   = (first.nav ?? 0) / (first.navMultiplier || 100);
        const lNav   = (last.nav  ?? 0) / (last.navMultiplier  || 100);
        const chgPct = fNav ? ((lNav - fNav) / fNav * 100).toFixed(2) : '—';
        const arrow  = lNav >= fNav ? '↑' : '↓';
        lines.push(`     Trend  : ${sparkline(nd)}`);
        lines.push(`     Start  : ${formatNav(first.nav, first.navMultiplier)}  →  Latest: ${formatNav(last.nav, last.navMultiplier)}  (${arrow}${Math.abs(chgPct)}%)`);
        lines.push(`     Points : ${nd.length} data points  (${formatTimestamp(first.navDate)} → ${formatTimestamp(last.navDate)})`);
      } else {
        lines.push(`     (no NAV data)`);
      }
      if (i < n - 1) lines.push('');
    }
  }

  // ── Fund Management ───────────────────────────────────────────────────────
  const hasMgmt = funds.some(f => f.fundManagement?.managers?.length > 0);
  if (hasMgmt) {
    lines.push('');
    lines.push(`👨‍💼  FUND MANAGEMENT`);
    lines.push(DIVIDER);
    for (let i = 0; i < n; i++) {
      const f     = funds[i];
      const mgmt  = f.fundManagement;
      if (!mgmt) { lines.push(`  ${i + 1}. ${shortName(f.schemeName, 38)} — no data`); continue; }
      lines.push(`  ${i + 1}. ${shortName(f.schemeName, 38)}`);
      for (const m of (mgmt.managers ?? [])) {
        lines.push(`     Manager    : ${m.name ?? '—'}`);
        if (m.experience) lines.push(`     Experience : ${m.experience}`);
        if (m.education)  lines.push(`     Education  : ${m.education}`);
      }
      if (mgmt.description) {
        const desc = mgmt.description.length > 120 ? mgmt.description.substring(0, 117) + '…' : mgmt.description;
        lines.push(`     Strategy   : ${desc}`);
      }
      if (i < n - 1) lines.push('');
    }
  }

  // ── Top Holdings ──────────────────────────────────────────────────────────
  const hasHoldings = knowFunds.some(k => k.topHoldings?.length > 0);
  if (hasHoldings) {
    lines.push('');
    lines.push(`🏦  TOP HOLDINGS`);
    lines.push(DIVIDER);
    for (let i = 0; i < n; i++) {
      const f    = funds[i];
      const know = knowMap[f.isinCode ?? ''];
      if (!know) continue;
      lines.push(`  ${i + 1}. ${shortName(f.schemeName, 38)}`);
      const holdings = (know.topHoldings ?? []).slice(0, 5);
      holdings.forEach((h, idx) => {
        const pct  = h.companyAssetPercent != null
          ? ` (${(h.companyAssetPercent / 100).toFixed(2)}%)`
          : '';
        lines.push(`     ${idx + 1}. ${h.name ?? '—'}${pct}`);
      });
      if (i < n - 1) lines.push('');
    }
  }

  // ── Market Cap Allocation ─────────────────────────────────────────────────
  const hasMarketCap = knowFunds.some(k => k.equity?.marketCap?.length > 0);
  if (hasMarketCap) {
    lines.push('');
    lines.push(`📊  MARKET CAP ALLOCATION`);
    lines.push(DIVIDER);
    for (let i = 0; i < n; i++) {
      const f    = funds[i];
      const know = knowMap[f.isinCode ?? ''];
      if (!know?.equity?.marketCap?.length) continue;
      lines.push(`  ${i + 1}. ${shortName(f.schemeName, 38)}`);
      for (const mc of know.equity.marketCap) {
        const pct = (mc.percent ?? 0) / 100;
        const bar = miniBar(pct);
        lines.push(`     ${col(mc.name ?? '—', 12)} : ${bar}  ${pct.toFixed(1)}%`);
      }
      if (i < n - 1) lines.push('');
    }
  }

  // ── Top Sectors ───────────────────────────────────────────────────────────
  const hasSectors = knowFunds.some(k => k.equity?.topSectors?.length > 0);
  if (hasSectors) {
    lines.push('');
    lines.push(`🏢  TOP SECTORS`);
    lines.push(DIVIDER);
    for (let i = 0; i < n; i++) {
      const f       = funds[i];
      const know    = knowMap[f.isinCode ?? ''];
      const sectors = (know?.equity?.topSectors ?? []).slice(0, 5);
      if (!sectors.length) continue;
      lines.push(`  ${i + 1}. ${shortName(f.schemeName, 38)}`);
      sectors.forEach(s => {
        const pct = s.assetPercent != null ? ` (${(s.assetPercent / 100).toFixed(1)}%)` : '';
        lines.push(`     • ${s.name ?? '—'}${pct}`);
      });
      if (i < n - 1) lines.push('');
    }
  }

  // ── Technical Parameters ──────────────────────────────────────────────────
  const hasTech = knowFunds.some(k => k.technicalParameters);
  if (hasTech) {
    lines.push('');
    lines.push(`🔬  TECHNICAL PARAMETERS`);
    lines.push(DIVIDER);

    const techVals = (key) => funds.map(f => {
      const know = knowMap[f.isinCode ?? ''];
      return know?.technicalParameters?.[key];
    });

    const _techRow = (label, key, higher = true) => {
      const vals = techVals(key);
      const nums = vals.map(v => parseFloat(v) || 0);
      const best = higher ? Math.max(...nums) : Math.min(...nums.filter(v => v !== 0));
      const formatted = vals.map((v, i) => {
        if (!v && v !== 0) return '—';
        const trophy = nums[i] === best ? ' 🏆' : '';
        return `${parseFloat(v).toFixed(2)}${trophy}`;
      });
      lines.push(row(label, formatted, colW));
    };

    _techRow('Sharpe Ratio',     'sharpeRatio',     true);
    _techRow('Alpha (%)',         'alpha',            true);
    _techRow('Beta',              'beta',             false);
    _techRow('Std Deviation (%)', 'standardDeviation',false);
    _techRow('Sortino Ratio',     'sortinoRatio',     true);
  }

  // ── Footer ────────────────────────────────────────────────────────────────
  lines.push('');
  lines.push(THICK_DIV);
  lines.push(`   ${n} fund${n !== 1 ? 's' : ''} compared  ·  ${envName.toUpperCase()} environment  ·  Tenure: ${tenure}`);
  lines.push(`   💡 Tip: Call compare_mf again with tenure=3Y or 5Y to see longer charts`);
  lines.push(THICK_DIV);

  return lines.join('\n');
}
