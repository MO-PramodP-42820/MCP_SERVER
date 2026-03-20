/**
 * investor.service.js
 *
 * Service functions for the Investor module.
 *
 * Investor APIs use the 'investor' base URL (see config/environments.js).
 * They require a valid accessToken from the Login module as Bearer token.
 *
 * NOTE: Investor APIs may use REST/JSON (not protobuf) depending on the endpoint.
 * For JSON endpoints, use axios directly instead of callApi() from http-client.js.
 *
 * Protobuf endpoint pattern:
 *   export async function getPortfolioSummary({ accessToken, appId, deviceInfo }) {
 *     return callApi({
 *       baseUrl:     getBaseUrl('investor'),
 *       endpoint:    INVESTOR_ENDPOINTS.portfolioSummary,
 *       reqRoot:     getRoot('investor'),
 *       reqType:     'Investor.PortfolioSummaryRequest',
 *       reqData:     {},
 *       resRoot:     getRoot('investor'),
 *       resType:     'Investor.PortfolioSummaryResponse',
 *       appId,
 *       bearerToken: accessToken,
 *       deviceInfo,
 *     });
 *   }
 */

// import { callApi } from '../../core/http-client.js';
// import { getRoot } from '../../core/proto-loader.js';
// import { getBaseUrl } from '../../config/environments.js';
// import { INVESTOR_ENDPOINTS } from './investor.constants.js';
