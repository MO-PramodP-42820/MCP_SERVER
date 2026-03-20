/**
 * trader.service.js
 *
 * Service functions for the Trader module.
 *
 * All Trader APIs:
 *   - Use protobuf transport (application/x-protobuf)
 *   - Require a valid accessToken from the Login module as Bearer token
 *   - Use the 'trader' base URL (see config/environments.js)
 *
 * Add functions here as trader APIs are integrated.
 * Each function should follow this pattern:
 *
 *   export async function placeOrder({ accessToken, appId, deviceInfo, ...params }) {
 *     return callApi({
 *       baseUrl:     getBaseUrl('trader'),
 *       endpoint:    TRADER_ENDPOINTS.placeOrder,
 *       reqRoot:     getRoot('trader'),
 *       reqType:     'Trader.PlaceOrderRequest',
 *       reqData:     { ... },
 *       resRoot:     getRoot('trader'),
 *       resType:     'Trader.PlaceOrderResponse',
 *       appId,
 *       bearerToken: accessToken,
 *       deviceInfo,
 *     });
 *   }
 */

// import { callApi } from '../../core/http-client.js';
// import { getRoot } from '../../core/proto-loader.js';
// import { getBaseUrl } from '../../config/environments.js';
// import { TRADER_ENDPOINTS } from './trader.constants.js';
