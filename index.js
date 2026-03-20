/**
 * MOSL Rise App — Password-Based Login MCP Server
 *
 * Tools exposed (in flow order):
 *   1. initialize        — Call Init API to obtain appId (required for encryption)
 *   2. identify_user     — Identify user by clientCode / mobile / email
 *   3. validate_pan_dob  — Validate PAN or DOB for the identified user
 *   4. authorize         — Authorize with password to obtain access/refresh tokens
 *
 * Transport: stdio (compatible with Claude Desktop and any MCP client)
 *
 * Base URLs (dev environment):
 *   Init:  https://api.dev.riseapp.in/
 *   Login: https://api.dev.riseapp.in/userlogin/
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

import {
  loadProtos,
  getInitRoot,
  getLoginRoot,
  callProtoApi,
} from './src/proto-client.js';

import { encryptWithAppId } from './src/encryption.js';
import session from './src/session.js';

// ---------------------------------------------------------------------------
// Configuration — override via environment variables
// ---------------------------------------------------------------------------
const INIT_BASE_URL  = process.env.MOSL_INIT_BASE_URL  ?? 'https://api.dev.riseapp.in/';
const LOGIN_BASE_URL = process.env.MOSL_LOGIN_BASE_URL ?? 'https://api.dev.riseapp.in/userlogin/';

const APP_VERSION      = process.env.MOSL_APP_VERSION       ?? '6.0.75(UAT-1)';
const APP_VERSION_CODE = parseInt(process.env.MOSL_APP_VERSION_CODE ?? '6071', 10);

// ApiState numeric → human-readable map (mirrors Login.ApiState enum)
const API_STATE = {
  0:  'NotFound',
  1:  'Dormant',
  2:  'ForceUpdate',
  3:  'FirstLogin',
  4:  'OtpSent',
  5:  'ValidatePanDob',
  6:  'MultiClientOtpSent',
  7:  'PinRequired',
  8:  'AccountClosureInitiated',
  9:  'MinKyc',
  10: 'PasswordRequired',
  11: 'PasswordExpired',
  12: 'FirstTimePasswordLogin',
};

// NextStep numeric → human-readable map (mirrors Login.NextStep enum)
const NEXT_STEP = {
  0: 'None',
  1: 'ValidatePanDobLogin',
  2: 'ValidatePanDobOnly',
  3: 'SetPinAndAuthorize',
  4: 'AuthorizeOrValidatePanDob',
  5: 'Authorize',
  6: 'SetPasswordAndAuthorize',
};

// ---------------------------------------------------------------------------
// MCP server instance
// ---------------------------------------------------------------------------
const server = new McpServer({
  name:    'mosl-login-mcp',
  version: '1.0.0',
});

// ---------------------------------------------------------------------------
// Tool 1 — initialize
// ---------------------------------------------------------------------------
server.tool(
  'initialize',
  'Call the MOSL Init API to register the client and retrieve the appId. ' +
  'This appId is required for field-level AES encryption in all subsequent calls. ' +
  'Must be the first tool called in every session.',
  {
    os: z
      .enum(['ANDROID', 'IOS'])
      .default('ANDROID')
      .describe('Target platform (ANDROID or IOS)'),

    os_version: z
      .string()
      .default('13')
      .describe('OS version string, e.g. "13" or "17.2"'),

    device_model: z
      .string()
      .default('sdk_gphone64_arm64')
      .describe('Device model identifier'),

    device_vendor: z
      .string()
      .default('Google')
      .describe('Device manufacturer'),

    device_uuid: z
      .string()
      .default('mcp-node-client-001')
      .describe(
        'Unique device UUID. Use a stable value so the server recognises repeat sessions.'
      ),
  },

  
  async ({ os, os_version, device_model, device_vendor, device_uuid }) => {
    const initRoot = getInitRoot();

    // Platform enum: Android=0, Ios=1
    const platform = os === 'IOS' ? 1 : 0;

    const reqData = {
      appId:           session.appId || '0',
      appVersion:      APP_VERSION,
      appVersionCode:  APP_VERSION_CODE,
      updatedTimeStamp: 0,
      appInfo: {
        os:        platform,
        osVersion: os_version,
        devInfo: {
          model:      device_model,
          vendor:     device_vendor,
          screenSize: '1080 x 2337',
          uuid:       device_uuid,
        },
      },
    };

    const result = await callProtoApi({
      url:     `${INIT_BASE_URL}api/Init`,
      reqRoot: initRoot,
      reqType: 'Init.InitRequest',
      reqData,
      resRoot: initRoot,
      resType: 'Init.InitResponse',
    });

    // Persist appId for encryption in subsequent calls
    if (result.appId) {
      session.appId = result.appId;
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              status:       'success',
              appId:        result.appId,
              currentTime:  result.currentTime,
              config:       result.config,
              updateInfo:   result.updateInfo,
              message:
                'appId stored in session. You can now call identify_user.',
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

// ---------------------------------------------------------------------------
// Tool 2 — identify_user
// ---------------------------------------------------------------------------
server.tool(
  'identify_user',
  'Identify the user by clientCode, mobile number, or email address. ' +
  'Returns the login status (e.g. PasswordRequired, ValidatePanDob) and a ' +
  'short-lived loginToken used in subsequent steps. ' +
  'Requires initialize to have been called first so appId is available for encryption.',
  {
    input: z
      .string()
      .min(1)
      .describe(
        'ClientCode (e.g. "EMUM378474"), mobile number (e.g. "+919876543210"), ' +
        'or email address. The value is AES-encrypted before transmission.'
      ),

    is_mobile: z
      .boolean()
      .default(false)
      .describe('Set true when input is a mobile number'),

    biometric_enabled: z
      .boolean()
      .default(false)
      .describe('Whether biometric authentication is available on the device'),
  },
  async ({ input, is_mobile, biometric_enabled }) => {
    if (!session.appId) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              status: 'error',
              message:
                'appId not set. Call the initialize tool first to obtain an appId.',
            }),
          },
        ],
        isError: true,
      };
    }

    const loginRoot = getLoginRoot();
    const encryptedInput = encryptWithAppId(input, session.appId);

    const reqData = {
      input:            encryptedInput,
      biometricEnabled: biometric_enabled,
      isMobile:         is_mobile,
      authMethod:       1, // Password = 1 (we are in password-based flow)
    };

    const result = await callProtoApi({
      url:     `${LOGIN_BASE_URL}api/Login/IdentifyUser`,
      reqRoot: loginRoot,
      reqType: 'Login.IdentifyUserRequest',
      reqData,
      resRoot: loginRoot,
      resType: 'Login.IdentifyUserResponse',
    });

    // Persist session fields
    const statusName =
      typeof result.status === 'string'
        ? result.status
        : (API_STATE[result.status] ?? `Unknown(${result.status})`);

    if (result.loginToken) session.loginToken = result.loginToken;
    if (result.clientCode)  session.clientCode  = result.clientCode;
    if (result.clientName)  session.clientName  = result.clientName;
    if (result.userType  !== undefined) session.userType = result.userType;
    session.identifyStatus = statusName;

    // Derive the recommended next action
    const nextAction = resolveNextActionForStatus(statusName);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              status:      'success',
              apiState:    statusName,
              clientCode:  result.clientCode,
              clientName:  result.clientName,
              userType:    result.userType,
              loginToken:  result.loginToken ? '(stored in session)' : '(not returned)',
              otpResponse: result.otpResponse,
              nextAction,
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

// ---------------------------------------------------------------------------
// Tool 3 — validate_pan_dob
// ---------------------------------------------------------------------------
server.tool(
  'validate_pan_dob',
  'Validate the user\'s PAN card number OR date of birth (DD/MM/YYYY). ' +
  'Required when identify_user returns apiState "ValidatePanDob". ' +
  'On success returns an updated loginToken and the next step toward authorization.',
  {
    pan_or_dob: z
      .string()
      .min(1)
      .describe(
        'PAN card number (e.g. "ABCDE1234F") OR date of birth in DD/MM/YYYY format ' +
        '(e.g. "15/08/1990"). The value is AES-encrypted before transmission.'
      ),

    purpose: z
      .enum([
        'Login',
        'SetNewPin',
        'ChangePin',
        'InteractiveLogin',
        'SetNewPassword',
        'ChangePassword',
        'TwoFactor',
      ])
      .default('Login')
      .describe('Validation purpose. Use "Login" for the standard login flow.'),
  },
  async ({ pan_or_dob, purpose }) => {
    if (!session.appId) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              status:  'error',
              message: 'appId not set. Call initialize first.',
            }),
          },
        ],
        isError: true,
      };
    }

    if (!session.loginToken) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              status:  'error',
              message:
                'No loginToken in session. Call identify_user first to obtain a loginToken.',
            }),
          },
        ],
        isError: true,
      };
    }

    const loginRoot = getLoginRoot();

    // PanDobValidationPurpose enum values
    const purposeMap = {
      Login:            0,
      SetNewPin:        1,
      ChangePin:        2,
      InteractiveLogin: 3,
      SetNewPassword:   4,
      ChangePassword:   5,
      TwoFactor:        6,
    };

    const encryptedPanDob = encryptWithAppId(pan_or_dob, session.appId);

    const reqData = {
      purpose: purposeMap[purpose] ?? 0,
      panDob:  encryptedPanDob,
    };

    const result = await callProtoApi({
      url:          `${LOGIN_BASE_URL}api/Login/ValidatePanDob`,
      reqRoot:      loginRoot,
      reqType:      'Login.ValidatePanDobRequest',
      reqData,
      resRoot:      loginRoot,
      resType:      'Login.ValidatePanDobResponse',
      bearerToken:  session.loginToken, // loginToken sent as Authorization Bearer
    });

    // Update loginToken with the newly issued one
    if (result.loginToken) session.loginToken = result.loginToken;

    const nextStepName =
      typeof result.nextStep === 'string'
        ? result.nextStep
        : (NEXT_STEP[result.nextStep] ?? `Unknown(${result.nextStep})`);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              status:     'success',
              nextStep:   nextStepName,
              loginToken: result.loginToken ? '(updated in session)' : '(not returned)',
              message:    resolveNextActionForStep(nextStepName),
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

// ---------------------------------------------------------------------------
// Tool 4 — authorize
// ---------------------------------------------------------------------------
server.tool(
  'authorize',
  'Authorize the identified user with their password. ' +
  'This is the final step in the password-based login flow. ' +
  'On success returns the accessToken, refreshToken, and full LoginInfo. ' +
  'Requires a valid loginToken from either identify_user or validate_pan_dob.',
  {
    password: z
      .string()
      .min(1)
      .describe(
        'User\'s login password in plain text. ' +
        'It will be AES-encrypted using the appId before being sent to the server.'
      ),
  },
  async ({ password }) => {
    if (!session.appId) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              status:  'error',
              message: 'appId not set. Call initialize first.',
            }),
          },
        ],
        isError: true,
      };
    }

    if (!session.loginToken) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              status:  'error',
              message:
                'No loginToken in session. Call identify_user (and validate_pan_dob if required) first.',
            }),
          },
        ],
        isError: true,
      };
    }

    const loginRoot = getLoginRoot();
    const encryptedPassword = encryptWithAppId(password, session.appId);

    // AuthRequest uses a oneof: set the "password" field
    const reqData = {
      password: encryptedPassword,
    };

    const result = await callProtoApi({
      url:         `${LOGIN_BASE_URL}api/Login/Authorize`,
      reqRoot:     loginRoot,
      reqType:     'Login.AuthRequest',
      reqData,
      resRoot:     loginRoot,
      resType:     'Login.AuthResponse',
      bearerToken: session.loginToken,
    });

    // Persist auth tokens and user info
    const tokenInfo = result.tokenInfo ?? {};
    const loginInfo = result.loginInfo ?? {};

    session.accessToken  = tokenInfo.accessToken  ?? '';
    session.refreshToken = tokenInfo.refreshToken ?? '';
    session.expiresIn    = tokenInfo.expiresIn    ?? 0;
    session.sessionNo    = loginInfo.sessionNo    ?? 0;
    session.mobileNo     = loginInfo.mobileNo     ?? '';
    session.email        = loginInfo.email        ?? '';
    session.ucid         = loginInfo.ucid         ?? '';

    // Clear loginToken — it's consumed after successful authorize
    session.loginToken = '';

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              status:       'success',
              message:      'Login successful. Access token stored in session.',
              loginInfo: {
                clientCode: loginInfo.clientCode,
                clientName: loginInfo.clientName,
                userType:   loginInfo.userType,
                mobileNo:   loginInfo.mobileNo,
                email:      loginInfo.email,
                ucid:       loginInfo.ucid,
                sessionNo:  loginInfo.sessionNo,
              },
              tokenInfo: {
                accessToken:  tokenInfo.accessToken
                  ? `${tokenInfo.accessToken.substring(0, 20)}…(truncated)`
                  : '(empty)',
                refreshToken: tokenInfo.refreshToken
                  ? `${tokenInfo.refreshToken.substring(0, 20)}…(truncated)`
                  : '(empty)',
                expiresIn:   tokenInfo.expiresIn,
                reLoginAfter: tokenInfo.reLoginAfter,
              },
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

// ---------------------------------------------------------------------------
// Tool 5 — get_session (utility / debugging)
// ---------------------------------------------------------------------------
server.tool(
  'get_session',
  'Return current session state — useful for debugging or confirming which ' +
  'steps have been completed. Sensitive tokens are partially masked.',
  {},
  async () => {
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              appId:          session.appId
                ? `${session.appId.substring(0, 8)}…`
                : '(not set)',
              loginToken:     session.loginToken ? '(set)' : '(not set)',
              clientCode:     session.clientCode  || '(not set)',
              clientName:     session.clientName  || '(not set)',
              userType:       session.userType,
              identifyStatus: session.identifyStatus || '(not set)',
              accessToken:    session.accessToken
                ? `${session.accessToken.substring(0, 20)}…`
                : '(not set)',
              refreshToken:   session.refreshToken ? '(set)' : '(not set)',
              sessionNo:      session.sessionNo,
              mobileNo:       session.mobileNo || '(not set)',
              email:          session.email    || '(not set)',
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Map ApiState → recommended next tool call */
function resolveNextActionForStatus(statusName) {
  const map = {
    PasswordRequired:        'Call authorize with the user\'s password.',
    PasswordExpired:         'Password has expired. User must reset it before logging in.',
    ValidatePanDob:          'Call validate_pan_dob to verify PAN or date of birth.',
    FirstTimePasswordLogin:  'First login. Call validate_pan_dob, then authorize.',
    OtpSent:                 'OTP has been sent. Handle OTP flow (not in this MCP server).',
    MultiClientOtpSent:      'Multi-account OTP sent. Handle OTP + account selection flow.',
    PinRequired:             'This account uses mPIN, not password. Use the mPIN flow.',
    NotFound:                'User not found. Check clientCode/mobile/email and retry.',
    Dormant:                 'Account is dormant. User must reactivate through the app.',
    ForceUpdate:             'App update required before login.',
    AccountClosureInitiated: 'Account closure is in progress.',
    MinKyc:                  'Minimum KYC required. Complete KYC through the app.',
    FirstLogin:              'First login detected. OTP has been sent.',
  };
  return map[statusName] ?? `Unknown status: ${statusName}`;
}

/** Map NextStep → recommended next tool call */
function resolveNextActionForStep(nextStepName) {
  const map = {
    Authorize:               'Call authorize with the user\'s password.',
    SetPasswordAndAuthorize: 'Set a new password, then call authorize.',
    AuthorizeOrValidatePanDob:
      'Either call authorize directly, or call validate_pan_dob again.',
    SetPinAndAuthorize:      'Set mPIN and authorize (mPIN flow — out of scope).',
    ValidatePanDobLogin:     'Call validate_pan_dob again with Login purpose.',
    ValidatePanDobOnly:      'PAN/DOB validation complete. No further auth required.',
    None:                    'No further step indicated.',
  };
  return map[nextStepName] ?? `Unknown next step: ${nextStepName}`;
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
async function main() {
  // Load proto definitions before accepting requests
  await loadProtos();

  const transport = new StdioServerTransport();
  await server.connect(transport);

  // Log to stderr only (stdout is reserved for MCP protocol messages)
  console.error('[mosl-login-mcp] Server running — waiting for requests…');
  console.error(`[mosl-login-mcp] Init  base URL: ${INIT_BASE_URL}`);
  console.error(`[mosl-login-mcp] Login base URL: ${LOGIN_BASE_URL}`);
}

main().catch((err) => {
  console.error('[mosl-login-mcp] Fatal error:', err);
  process.exit(1);
});
