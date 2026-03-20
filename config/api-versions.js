/**
 * api-versions.js
 *
 * Centralised registry mapping endpoint paths to their X-Api-Version header value.
 * Mirrors the Flutter app's Constants.API_V* usage in DIOApiService2.dart.
 *
 * Available version strings (from trader_network/lib/models/constants.dart):
 *   1.0  1.1  1.2
 *   2.0  2.1  2.2
 *   3.0  3.1  3.2
 *   4.0  4.1  4.2  4.3  4.4
 *   5.0
 *
 * Add new endpoints here as modules are integrated. Default fallback is '1.0'.
 */

export const API_VERSIONS = {

  // ── Init (requires v4.0) ────────────────────────────────────────────────────
  'api/Init': '4.0',

  // ── Login module ────────────────────────────────────────────────────────────
  'api/Login/IdentifyUser':   '1.0',
  'api/Login/ValidatePanDob': '1.0',
  'api/Login/ValidateOtp':    '1.0',
  'api/Login/GetAccounts':    '1.0',
  'api/Login/Authorize':      '1.0',
  'api/Login/Logout':         '1.0',
  'api/Login/RefreshToken':   '1.0',

  // ── Investor / IPO module ────────────────────────────────────────────────────
  'api/Ipo/List':        '1.0',
  'api/Ipo/Detail':      '1.0',
  'api/Ipo/Orders':      '1.0',
  'api/Ipo/OrderDetail': '1.0',
  'api/Ipo/PlaceOrder':  '1.0',
  'api/Ipo/CancelOrder': '1.0',
  'api/Ipo/HomePage':    '1.0',

  // ── Trader module ───────────────────────────────────────────────────────────
  // Add trader endpoint versions here as APIs are integrated.

  // ── Reports module ──────────────────────────────────────────────────────────
  // Add reports endpoint versions here.

};

/**
 * Get the X-Api-Version value for a given endpoint path.
 * Falls back to '1.0' for unregistered endpoints.
 *
 * @param {string} endpointPath — e.g. 'api/Login/IdentifyUser'
 * @returns {string}
 */
export function getApiVersion(endpointPath) {
  return API_VERSIONS[endpointPath] ?? '1.0';
}
