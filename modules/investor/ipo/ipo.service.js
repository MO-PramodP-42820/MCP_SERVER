/**
 * ipo.service.js
 *
 * Service functions for the IPO module.
 *
 * APIs use the 'trader' base URL (TRADERAPPBASEURL in Flutter app),
 * protobuf binary transport, and require a valid accessToken as Bearer.
 */

import { callApi } from '../../../core/http-client.js';
import { getRoot } from '../../../core/proto-loader.js';
import { getBaseUrl } from '../../../config/environments.js';
import { IPO_ENDPOINTS } from './ipo.constants.js';

/**
 * Fetch the full IPO dashboard — current, upcoming, closed, and listed.
 * Maps to Flutter: IpoRepositoryImpl.fetchIpoList()
 *
 * @param {object} opts
 * @param {string} opts.accessToken — Bearer token from authorize()
 * @param {string} opts.appId       — appId from initialize()
 * @param {object} [opts.deviceInfo]
 * @returns {Promise<object>} IpoDashboardResponse { currentlst, upcomminglst, closedlst, listedlst }
 */
export async function fetchIpoList({ accessToken, appId, deviceInfo = {} }) {
  return callApi({
    baseUrl:     getBaseUrl('trader'),
    endpoint:    IPO_ENDPOINTS.list,
    method:      'GET',
    resRoot:     getRoot('ipo'),
    resType:     'IpoOfsModels.IpoDashboardResponse',
    appId,
    bearerToken: accessToken,
    deviceInfo,
  });
}

/**
 * Fetch full details for a single IPO by issueId.
 * Maps to Flutter: IpoRepositoryImpl.fetchIpoDetails()
 *
 * @param {object} opts
 * @param {string} opts.issueId      — IPO issue ID (from list response)
 * @param {number} [opts.isActive=1] — 1 for open/upcoming, 0 for listed/closed
 * @param {string} opts.accessToken
 * @param {string} opts.appId
 * @param {object} [opts.deviceInfo]
 * @returns {Promise<object>} IpoDetailResponse { ipodetail, ipoSubscription, ipoTimeline, ipoCategory, companyFinanceDetail }
 */
export async function fetchIpoDetail({ issueId, isActive = 1, accessToken, appId, deviceInfo = {} }) {
  return callApi({
    baseUrl:     getBaseUrl('trader'),
    endpoint:    IPO_ENDPOINTS.detail,
    method:      'GET',
    queryParams: { issueId, isActive },
    resRoot:     getRoot('ipo'),
    resType:     'IpoOfsModels.IpoDetailResponse',
    appId,
    bearerToken: accessToken,
    deviceInfo,
  });
}
