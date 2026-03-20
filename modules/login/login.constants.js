/**
 * login.constants.js
 *
 * All constants for the Login module:
 *   - Endpoint paths
 *   - Proto enum mappings (ApiState, NextStep, PanDobPurpose)
 *   - Next-action hint strings for MCP tool responses
 */

// ── Endpoint paths ─────────────────────────────────────────────────────────────
export const INIT_ENDPOINT = 'api/Init';

export const LOGIN_ENDPOINTS = {
  identifyUser:   'api/Login/IdentifyUser',
  validatePanDob: 'api/Login/ValidatePanDob',
  validateOtp:    'api/Login/ValidateOtp',
  getAccounts:    'api/Login/GetAccounts',
  authorize:      'api/Login/Authorize',
  logout:         'api/Login/Logout',
  refreshToken:   'api/Login/RefreshToken',
};

// ── ApiState enum (mirrors Login.ApiState in LoginModels.proto) ───────────────
export const API_STATE = {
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

/** Resolve numeric ApiState → string name */
export function resolveApiState(raw) {
  return typeof raw === 'string' ? raw : (API_STATE[raw] ?? `Unknown(${raw})`);
}

// ── NextStep enum (mirrors Login.NextStep in LoginModels.proto) ───────────────
export const NEXT_STEP = {
  0: 'None',
  1: 'ValidatePanDobLogin',
  2: 'ValidatePanDobOnly',
  3: 'SetPinAndAuthorize',
  4: 'AuthorizeOrValidatePanDob',
  5: 'Authorize',
  6: 'SetPasswordAndAuthorize',
};

/** Resolve numeric NextStep → string name */
export function resolveNextStep(raw) {
  return typeof raw === 'string' ? raw : (NEXT_STEP[raw] ?? `Unknown(${raw})`);
}

// ── PanDobValidationPurpose enum (mirrors Login.PanDobValidationPurpose) ──────
export const PAN_DOB_PURPOSE = {
  Login:            0,
  SetNewPin:        1,
  ChangePin:        2,
  InteractiveLogin: 3,
  SetNewPassword:   4,
  ChangePassword:   5,
  TwoFactor:        6,
};

// ── Next-action hints for MCP tool responses ───────────────────────────────────

/** Map ApiState name → human-readable next-action hint */
export const NEXT_ACTION_FOR_STATE = {
  PasswordRequired:        "Call 'authorize' with the user's password.",
  PasswordExpired:         "Password has expired. User must reset it before logging in.",
  ValidatePanDob:          "Call 'validate_pan_dob' to verify PAN or date of birth.",
  FirstTimePasswordLogin:  "First login. Call 'validate_pan_dob', then 'authorize'.",
  OtpSent:                 "OTP has been sent. Handle OTP flow (out of scope for this module).",
  MultiClientOtpSent:      "Multi-account OTP sent. Handle OTP + account selection flow.",
  PinRequired:             "This account uses mPIN, not password. Use the mPIN flow.",
  NotFound:                "User not found. Check clientCode / mobile / email and retry.",
  Dormant:                 "Account is dormant. User must reactivate through the app.",
  ForceUpdate:             "App update is required before login.",
  AccountClosureInitiated: "Account closure is in progress.",
  MinKyc:                  "Minimum KYC required. Complete KYC through the app.",
  FirstLogin:              "First login detected. OTP has been sent.",
};

/** Map NextStep name → human-readable next-action hint */
export const NEXT_ACTION_FOR_STEP = {
  Authorize:               "Call 'authorize' with the user's password.",
  SetPasswordAndAuthorize: "Set a new password, then call 'authorize'.",
  AuthorizeOrValidatePanDob: "Either call 'authorize' directly, or call 'validate_pan_dob' again.",
  SetPinAndAuthorize:      "Set mPIN and authorize (mPIN flow — out of scope).",
  ValidatePanDobLogin:     "Call 'validate_pan_dob' again with 'Login' purpose.",
  ValidatePanDobOnly:      "PAN/DOB validation complete. No further auth required.",
  None:                    "No further step indicated.",
};
