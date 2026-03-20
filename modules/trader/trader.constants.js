/**
 * trader.constants.js
 *
 * Endpoint paths and constants for the Trader module.
 *
 * Trader APIs use the TRADERAPPBASEURL / SUPERAPPCOMMONURL base:
 *   UAT:   https://tradingapi.motilaloswaluat.com/TradingApiV2/
 *   Pilot: https://stagingapi.motilaloswal.com/TradingApiV2/
 *   Prod:  https://tradingapi.mofsl.net/TradingApiV2/
 *
 * Add endpoint paths and their corresponding API versions to
 * config/api-versions.js as each API is integrated.
 */

export const TRADER_ENDPOINTS = {
  // ── Orders ──────────────────────────────────────────────────────────────────
  // placeOrder:        'api/Order/PlaceOrder',
  // modifyOrder:       'api/Order/ModifyOrder',
  // cancelOrder:       'api/Order/CancelOrder',
  // getOrderBook:      'api/Order/OrderBook',
  // getTradeBook:      'api/Order/TradeBook',

  // ── Watchlist ────────────────────────────────────────────────────────────────
  // getWatchlist:      'api/Watchlist/GetWatchlist',
  // addScrip:          'api/Watchlist/AddScrip',
  // removeScrip:       'api/Watchlist/RemoveScrip',

  // ── Positions & Holdings ─────────────────────────────────────────────────────
  // getPositions:      'api/Position/GetPositions',
  // getHoldings:       'api/Holdings/GetHoldings',

  // ── Scrip / Market Data ──────────────────────────────────────────────────────
  // searchScrip:       'api/Scrip/Search',
  // getScripDetails:   'api/Scrip/Details',
  // getQuote:          'api/Quote/GetQuote',
};
