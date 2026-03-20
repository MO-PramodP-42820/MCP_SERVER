/**
 * login.tools.js
 *
 * MCP tool definitions for the Login module.
 *
 * Tools registered:
 *   initialize        — Init API → appId (required first call)
 *   identify_user     — IdentifyUser → loginToken + apiState
 *   validate_pan_dob  — ValidatePanDob → updated loginToken + nextStep
 *   authorize         — Authorize → accessToken + loginInfo
 *   get_session       — Utility: dump current session state
 */

import { z } from 'zod';
import { initialize, identifyUser, validatePanDob, authorize } from './login.service.js';
import {
  PAN_DOB_PURPOSE,
  NEXT_ACTION_FOR_STATE,
  NEXT_ACTION_FOR_STEP,
} from './login.constants.js';
import session from '../../core/session.js';
import { ENV_NAME } from '../../config/environments.js';

// ── Response helpers ──────────────────────────────────────────────────────────

function ok(data) {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
}

function err(message) {
  return {
    content: [{ type: 'text', text: JSON.stringify({ status: 'error', message }) }],
    isError: true,
  };
}

// ── Tool registration ─────────────────────────────────────────────────────────

/**
 * Register all Login module tools on the MCP server.
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 */
export function registerLoginTools(server) {

  // ── initialize ─────────────────────────────────────────────────────────────
  server.tool(
    'initialize',
    'Call the MOSL Init API to register the client and retrieve the appId. ' +
    'appId is required for AES-128 field-level encryption in all subsequent calls. ' +
    'Must be the first tool called in every session.',
    {
      os: z.enum(['android', 'ios'])
        .default('android')
        .describe('Target platform (android or ios)'),
      os_version: z.string()
        .default('13')
        .describe('OS version string, e.g. "13" (Android) or "17.2" (iOS)'),
      device_model: z.string()
        .default('sdk_gphone64_arm64')
        .describe('Device model identifier'),
      device_vendor: z.string()
        .default('Google')
        .describe('Device manufacturer'),
      device_uuid: z.string()
        .default('mcp-node-client-001')
        .describe('Stable unique device UUID. Use a consistent value across sessions.'),
    },
    async ({ os, os_version, device_model, device_vendor, device_uuid }) => {
      const result = await initialize({
        os,
        osVersion:    os_version,
        model:        device_model,
        vendor:       device_vendor,
        uuid:         device_uuid,
        existingAppId: session.appId || '0',
      });

      // Persist appId and device info for subsequent calls
      session.appId = result.appId ?? session.appId;
      session.deviceInfo = { os: os.toLowerCase(), osVersion: os_version, model: device_model, uuid: device_uuid };

      return ok({
        status:      'success',
        environment: ENV_NAME,
        appId:       result.appId,
        currentTime: result.currentTime,
        message:     "appId stored in session. Call 'identify_user' next.",
      });
    }
  );

  // ── identify_user ──────────────────────────────────────────────────────────
  server.tool(
    'identify_user',
    'Identify the user by clientCode, mobile number, or email. ' +
    'Returns the login apiState (e.g. PasswordRequired, ValidatePanDob) and a ' +
    'short-lived loginToken. Call initialize first.',
    {
      input: z.string()
        .min(1)
        .describe(
          'ClientCode (e.g. "EMUM378474"), mobile number (e.g. "+919876543210"), ' +
          'or email address. AES-128 encrypted before transmission.'
        ),
      is_mobile: z.boolean()
        .default(false)
        .describe('Set true when input is a mobile number'),
      biometric_enabled: z.boolean()
        .default(false)
        .describe('Whether biometric authentication is available on the device'),
    },
    async ({ input, is_mobile, biometric_enabled }) => {
      if (!session.appId) return err("appId not set. Call 'initialize' first.");

      const result = await identifyUser({
        input,
        appId:            session.appId,
        isMobile:         is_mobile,
        biometricEnabled: biometric_enabled,
        deviceInfo:       session.deviceInfo,
      });

      // Persist to session
      session.loginToken     = result.loginToken      ?? session.loginToken;
      session.clientCode     = result.clientCode      ?? session.clientCode;
      session.clientName     = result.clientName      ?? session.clientName;
      session.userType       = result.userType        ?? session.userType;
      session.identifyStatus = result.statusName;

      return ok({
        status:     'success',
        apiState:   result.statusName,
        clientCode: result.clientCode,
        clientName: result.clientName,
        userType:   result.userType,
        loginToken: result.loginToken ? '(stored in session)' : '(not returned)',
        nextAction: NEXT_ACTION_FOR_STATE[result.statusName] ?? `Unknown state: ${result.statusName}`,
      });
    }
  );

  // ── validate_pan_dob ───────────────────────────────────────────────────────
  server.tool(
    'validate_pan_dob',
    "Validate the user's PAN card number OR date of birth (DD/MM/YYYY). " +
    'Required when identify_user returns apiState "ValidatePanDob". ' +
    'On success returns an updated loginToken and the next step toward authorization.',
    {
      pan_or_dob: z.string()
        .min(1)
        .describe(
          'PAN card number (e.g. "ABCDE1234F") OR date of birth in DD/MM/YYYY ' +
          '(e.g. "15/08/1990"). AES-128 encrypted before transmission.'
        ),
      purpose: z.enum([
        'Login', 'SetNewPin', 'ChangePin', 'InteractiveLogin',
        'SetNewPassword', 'ChangePassword', 'TwoFactor',
      ])
        .default('Login')
        .describe('Validation purpose. Use "Login" for the standard login flow.'),
    },
    async ({ pan_or_dob, purpose }) => {
      if (!session.appId)    return err("appId not set. Call 'initialize' first.");
      if (!session.loginToken) return err("No loginToken in session. Call 'identify_user' first.");

      const result = await validatePanDob({
        panDob:     pan_or_dob,
        appId:      session.appId,
        loginToken: session.loginToken,
        purpose:    PAN_DOB_PURPOSE[purpose] ?? 0,
        deviceInfo: session.deviceInfo,
      });

      session.loginToken = result.loginToken || session.loginToken;

      return ok({
        status:     'success',
        nextStep:   result.nextStepName,
        loginToken: result.loginToken ? '(updated in session)' : '(unchanged)',
        message:    NEXT_ACTION_FOR_STEP[result.nextStepName] ?? `Unknown next step: ${result.nextStepName}`,
      });
    }
  );

  // ── authorize ──────────────────────────────────────────────────────────────
  server.tool(
    'authorize',
    'Authorize the identified user with their password. ' +
    'Final step in the password-based login flow. ' +
    'Returns accessToken, refreshToken, expiresIn, and full LoginInfo.',
    {
      password: z.string()
        .min(1)
        .describe(
          "User's login password in plain text. " +
          'AES-128 encrypted before transmission.'
        ),
    },
    async ({ password }) => {
      if (!session.appId)    return err("appId not set. Call 'initialize' first.");
      if (!session.loginToken) return err(
        "No loginToken in session. Call 'identify_user' " +
        "(and 'validate_pan_dob' if required) first."
      );

      const result     = await authorize({
        password,
        appId:      session.appId,
        loginToken: session.loginToken,
        deviceInfo: session.deviceInfo,
      });

      const tokenInfo = result.tokenInfo ?? {};
      const loginInfo = result.loginInfo ?? {};

      // Persist auth state
      session.accessToken  = tokenInfo.accessToken  ?? '';
      session.refreshToken = tokenInfo.refreshToken ?? '';
      session.expiresIn    = tokenInfo.expiresIn    ?? 0;
      session.reLoginAfter = tokenInfo.reLoginAfter ?? 0;
      session.sessionNo    = loginInfo.sessionNo    ?? 0;
      session.mobileNo     = loginInfo.mobileNo     ?? '';
      session.email        = loginInfo.email        ?? '';
      session.ucid         = loginInfo.ucid         ?? '';
      session.loginToken   = ''; // consumed after authorize

      return ok({
        status:  'success',
        message: 'Login successful. Access token stored in session.',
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
          accessToken:  tokenInfo.accessToken  ? `${tokenInfo.accessToken.substring(0, 20)}…` : '(empty)',
          refreshToken: tokenInfo.refreshToken ? '(set)' : '(empty)',
          expiresIn:    tokenInfo.expiresIn,
          reLoginAfter: tokenInfo.reLoginAfter,
        },
      });
    }
  );

  // ── get_session ────────────────────────────────────────────────────────────
  server.tool(
    'get_session',
    'Return current session state — useful for debugging or confirming which ' +
    'login steps have been completed. Sensitive tokens are partially masked.',
    {},
    async () => ok({
      environment:    ENV_NAME,
      appId:          session.appId        ? `${session.appId.substring(0, 8)}…` : '(not set)',
      loginToken:     session.loginToken   ? '(set)' : '(not set)',
      clientCode:     session.clientCode   || '(not set)',
      clientName:     session.clientName   || '(not set)',
      identifyStatus: session.identifyStatus || '(not set)',
      accessToken:    session.accessToken  ? `${session.accessToken.substring(0, 20)}…` : '(not set)',
      refreshToken:   session.refreshToken ? '(set)' : '(not set)',
      expiresIn:      session.expiresIn,
      mobileNo:       session.mobileNo     || '(not set)',
      email:          session.email        || '(not set)',
    })
  );
}
