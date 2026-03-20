/**
 * login.service.js
 *
 * Pure async functions implementing the 4-step MOSL login flow.
 * No side effects — callers own session state.
 *
 * Flow:
 *   initialize()    → appId
 *   identifyUser()  → loginToken + apiState
 *   validatePanDob()→ updated loginToken + nextStep   (if required by apiState)
 *   authorize()     → accessToken + refreshToken + loginInfo
 */

import { callApi } from '../../core/http-client.js';
import { encryptWithAppId } from '../../core/encryption.js';
import { getRoot } from '../../core/proto-loader.js';
import { getBaseUrl } from '../../config/environments.js';
import {
  INIT_ENDPOINT,
  LOGIN_ENDPOINTS,
  resolveApiState,
  resolveNextStep,
  PAN_DOB_PURPOSE,
} from './login.constants.js';

const APP_VERSION      = process.env.MOSL_APP_VERSION      ?? '6.0.75(UAT-1)';
const APP_VERSION_CODE = parseInt(process.env.MOSL_APP_VERSION_CODE ?? '6071', 10);

// ── Step 1 ─────────────────────────────────────────────────────────────────────

/**
 * Call the Init API to obtain an appId.
 *
 * @param {object} [opts]
 * @param {string} [opts.os='android']
 * @param {string} [opts.osVersion='13']
 * @param {string} [opts.model='sdk_gphone64_arm64']
 * @param {string} [opts.vendor='Google']
 * @param {string} [opts.uuid='mcp-node-client-001']
 * @param {string} [opts.existingAppId='0']
 * @returns {Promise<object>} Decoded InitResponseV4
 */
export async function initialize({
  os = 'android',
  osVersion = '13',
  model = 'sdk_gphone64_arm64',
  vendor = 'Google',
  uuid = 'mcp-node-client-001',
  existingAppId = '0',
} = {}) {
  const initRoot = getRoot('init');
  const platform = os.toLowerCase() === 'ios' ? 1 : 0;

  return callApi({
    baseUrl:  getBaseUrl('init'),
    endpoint: INIT_ENDPOINT,
    reqRoot:  initRoot,
    reqType:  'Init.InitRequest',
    reqData: {
      appId:            existingAppId,
      appVersion:       APP_VERSION,
      appVersionCode:   APP_VERSION_CODE,
      updatedTimeStamp: 0,
      appInfo: {
        os: platform,
        osVersion,
        devInfo: { model, vendor, screenSize: '1080 x 2337', uuid },
      },
    },
    resRoot:    initRoot,
    resType:    'Init.InitResponseV4',
    deviceInfo: { os: os.toLowerCase(), osVersion, model, uuid },
  });
}

// ── Step 2 ─────────────────────────────────────────────────────────────────────

/**
 * Call IdentifyUser to look up the account and determine the next auth step.
 *
 * @param {object} opts
 * @param {string} opts.input              — clientCode / mobile / email (plain text)
 * @param {string} opts.appId              — appId from initialize()
 * @param {boolean} [opts.isMobile=false]
 * @param {boolean} [opts.biometricEnabled=false]
 * @param {object}  [opts.deviceInfo={}]
 * @returns {Promise<object>} IdentifyUserResponse + resolved statusName string
 */
export async function identifyUser({
  input,
  appId,
  isMobile = false,
  biometricEnabled = false,
  deviceInfo = {},
}) {
  const loginRoot  = getRoot('login');
  const encInput   = encryptWithAppId(input, appId);

  const result = await callApi({
    baseUrl:  getBaseUrl('login'),
    endpoint: LOGIN_ENDPOINTS.identifyUser,
    reqRoot:  loginRoot,
    reqType:  'Login.IdentifyUserRequest',
    reqData:  { input: encInput, biometricEnabled, isMobile, authMethod: 1 },
    resRoot:  loginRoot,
    resType:  'Login.IdentifyUserResponse',
    appId,
    deviceInfo,
  });

  return { ...result, statusName: resolveApiState(result.status) };
}

// ── Step 3 ─────────────────────────────────────────────────────────────────────

/**
 * Call ValidatePanDob to verify PAN card number or date of birth.
 * Required when identifyUser returns apiState 'ValidatePanDob'.
 *
 * @param {object} opts
 * @param {string} opts.panDob       — PAN (e.g. "ABCDE1234F") or DOB (e.g. "15/08/1990")
 * @param {string} opts.appId
 * @param {string} opts.loginToken   — Bearer token from identifyUser()
 * @param {number} [opts.purpose=0]  — PanDobValidationPurpose enum value (0 = Login)
 * @param {object} [opts.deviceInfo={}]
 * @returns {Promise<object>} ValidatePanDobResponse + resolved nextStepName string
 */
export async function validatePanDob({
  panDob,
  appId,
  loginToken,
  purpose = PAN_DOB_PURPOSE.Login,
  deviceInfo = {},
}) {
  const loginRoot  = getRoot('login');
  const encPanDob  = encryptWithAppId(panDob, appId);

  const result = await callApi({
    baseUrl:     getBaseUrl('login'),
    endpoint:    LOGIN_ENDPOINTS.validatePanDob,
    reqRoot:     loginRoot,
    reqType:     'Login.ValidatePanDobRequest',
    reqData:     { purpose, panDob: encPanDob },
    resRoot:     loginRoot,
    resType:     'Login.ValidatePanDobResponse',
    appId,
    bearerToken: loginToken,
    deviceInfo,
  });

  return { ...result, nextStepName: resolveNextStep(result.nextStep) };
}

// ── Step 4 ─────────────────────────────────────────────────────────────────────

/**
 * Call Authorize with the user's password — final step.
 * Returns accessToken + refreshToken + LoginInfo on success.
 *
 * @param {object} opts
 * @param {string} opts.password     — Plain text password (AES-encrypted internally)
 * @param {string} opts.appId
 * @param {string} opts.loginToken   — Bearer token from identifyUser() or validatePanDob()
 * @param {object} [opts.deviceInfo={}]
 * @returns {Promise<object>} AuthResponse { loginInfo, tokenInfo }
 */
export async function authorize({ password, appId, loginToken, deviceInfo = {} }) {
  const loginRoot = getRoot('login');
  const encPwd    = encryptWithAppId(password, appId);

  return callApi({
    baseUrl:     getBaseUrl('login'),
    endpoint:    LOGIN_ENDPOINTS.authorize,
    reqRoot:     loginRoot,
    reqType:     'Login.AuthRequest',
    reqData:     { password: encPwd },
    resRoot:     loginRoot,
    resType:     'Login.AuthResponse',
    appId,
    bearerToken: loginToken,
    deviceInfo,
  });
}
