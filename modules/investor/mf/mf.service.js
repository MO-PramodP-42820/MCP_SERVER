/**
 * mf.service.js
 *
 * Service functions for the Mutual Fund Compare module.
 * All APIs use JSON transport + XApiKey header (AWS API Gateway).
 */

import { callJsonApi } from '../../../core/http-client.js';
import { getBaseUrl }  from '../../../config/environments.js';
import { getApiKey }   from '../../../config/api-keys.js';
import { MF_ENDPOINTS, MF_TENURE, DEFAULT_TENURE } from './mf.constants.js';

// ── Key normalizer ─────────────────────────────────────────────────────────────
// The API returns PascalCase keys (e.g. SchemeName, FundDetails).
// Convert them to camelCase so the formatter can use consistent field names.

function normalizeKeys(obj) {
  if (Array.isArray(obj)) return obj.map(normalizeKeys);
  if (obj && typeof obj === 'object') {
    return Object.fromEntries(
      Object.entries(obj).map(([k, v]) => [
        k.charAt(0).toLowerCase() + k.slice(1),
        normalizeKeys(v),
      ])
    );
  }
  return obj;
}

/**
 * Fetch full fund details for the given ISINs.
 * Maps to Flutter: CompareMfRepositoryImpl.fetchFundDetails()
 *
 * @param {object}   opts
 * @param {string[]} opts.isins        — Array of ISIN codes (2–4)
 * @param {string}   opts.accessToken  — Bearer token from authorize()
 * @returns {Promise<object>}          FundDetailsResponse.data.fundDetails[]
 */
export async function fetchFundDetails({ isins, accessToken }) {
  const data = await callJsonApi({
    baseUrl:      getBaseUrl('investor'),
    endpoint:     MF_ENDPOINTS.fundDetails,
    method:       'GET',
    queryParams:  { isins },
    apiKey:       getApiKey('mf'),
    bearerToken:  accessToken,
  });
  const raw = data?.data?.FundDetails ?? data?.data?.fundDetails ?? [];
  return normalizeKeys(raw);
}

/**
 * Fetch NAV history for the given ISINs over a tenure period.
 * Maps to Flutter: CompareMfRepositoryImpl.fetchGraphDetails()
 *
 * @param {object}   opts
 * @param {string[]} opts.isins        — Array of ISIN codes
 * @param {string}   [opts.tenure]     — '3M'|'6M'|'1Y'|'3Y'|'5Y'|'MAX' (default '1Y')
 * @param {string}   opts.accessToken
 * @returns {Promise<object[]>}        graphDetails[] — [{ isin, navData: [{navDate, nav, navMultiplier}] }]
 */
export async function fetchFundNav({ isins, tenure = DEFAULT_TENURE, accessToken }) {
  const tenureVal = MF_TENURE[tenure] ?? MF_TENURE[DEFAULT_TENURE];
  const data = await callJsonApi({
    baseUrl:      getBaseUrl('investor'),
    endpoint:     MF_ENDPOINTS.fundNav,
    method:       'GET',
    queryParams:  { isins, tenure: tenureVal },
    apiKey:       getApiKey('mf'),
    bearerToken:  accessToken,
  });
  const raw = data?.data?.GraphDetails ?? data?.data?.graphDetails ?? [];
  return normalizeKeys(raw);
}

/**
 * Fetch portfolio-level details: holdings, sectors, market cap, technical params.
 * Maps to Flutter: CompareMfRepositoryImpl.fetchKnowFundDetails()
 *
 * @param {object}   opts
 * @param {string[]} opts.isins
 * @param {string}   opts.accessToken
 * @returns {Promise<object[]>}   funds[] — KnowMoreFundDetail per ISIN
 */
export async function fetchKnowFund({ isins, accessToken }) {
  const data = await callJsonApi({
    baseUrl:      getBaseUrl('investor'),
    endpoint:     MF_ENDPOINTS.knowFund,
    method:       'GET',
    queryParams:  { isins },
    apiKey:       getApiKey('mf'),
    bearerToken:  accessToken,
  });
  const raw = data?.data?.Funds ?? data?.data?.funds ?? [];
  return normalizeKeys(raw);
}
