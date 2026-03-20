/**
 * reports.constants.js
 *
 * Endpoint paths and constants for the Reports module.
 *
 * Reports APIs use the STRATXBASEURL base:
 *   UAT:   https://onlinereportsuat.motilaloswaluat.com/StratX_API/api/MobileApi/
 *   Pilot: https://moalgo.motilaloswal.com/stratx_api_preprod/api/MobileApi/
 *   Prod:  https://stratx.motilaloswal.com/Stratx_Api_V2/api/MobileApi/
 *
 * Add endpoint paths and their API versions to config/api-versions.js
 * as each API is integrated.
 */

export const REPORTS_ENDPOINTS = {
  // ── P&L Reports ──────────────────────────────────────────────────────────────
  // equityPnl:         'EquityPnL/GetPnL',
  // derivativesPnl:    'DerivativesPnL/GetPnL',

  // ── Ledger ───────────────────────────────────────────────────────────────────
  // ledgerSummary:     'Ledger/Summary',
  // ledgerDetails:     'Ledger/Details',

  // ── Tax Reports ──────────────────────────────────────────────────────────────
  // capitalGains:      'TaxReport/CapitalGains',

  // ── Contract Notes ───────────────────────────────────────────────────────────
  // contractNotes:     'ContractNote/List',
};
