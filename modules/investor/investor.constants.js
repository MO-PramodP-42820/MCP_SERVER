/**
 * investor.constants.js
 *
 * Endpoint paths and constants for the Investor module.
 *
 * Investor APIs use the SUPERAPPBASEURL base (AWS API Gateway):
 *   UAT:   https://dic541g2t9.execute-api.ap-south-1.amazonaws.com/dev/
 *   Pilot: https://r8jqgcdx92.execute-api.ap-south-1.amazonaws.com/test/
 *   Prod:  https://api.riseapp.in/
 *
 * Investor APIs are typically REST/JSON (not protobuf). When integrating,
 * check whether the specific endpoint uses protobuf or JSON transport.
 *
 * Add endpoint paths and their API versions to config/api-versions.js
 * as each API is integrated.
 */

export const INVESTOR_ENDPOINTS = {
  // ── Portfolio ────────────────────────────────────────────────────────────────
  // portfolioSummary:  'api/Portfolio/Summary',
  // holdingsList:      'api/Portfolio/Holdings',

  // ── Mutual Funds ─────────────────────────────────────────────────────────────
  // mfSchemes:         'api/MutualFund/Schemes',
  // mfPortfolio:       'api/MutualFund/Portfolio',

  // ── IPO ──────────────────────────────────────────────────────────────────────
  // ipoList:           'api/IPO/List',
  // ipoApply:          'api/IPO/Apply',

  // ── Home / Explore ───────────────────────────────────────────────────────────
  // homeData:          'api/Home/Data',
  // exploreData:       'api/Explore/Data',

  // ── US Equities ──────────────────────────────────────────────────────────────
  // usStocks:          'api/USEquity/Stocks',
};
