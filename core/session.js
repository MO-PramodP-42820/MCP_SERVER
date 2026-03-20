/**
 * session.js
 *
 * In-memory session state shared across all tool calls within one MCP session.
 *
 * Lifecycle:
 *   appId        — set after initialize()
 *   loginToken   — set after identifyUser(), updated after validatePanDob()
 *   accessToken  — set after authorize(), cleared on logout
 *
 * All token fields are cleared when a new initialize() replaces the appId,
 * since the old encryption keys are no longer valid.
 */

const session = {

  // ── Set by initialize() ──────────────────────────────────────────────────────
  /** appId from Init API — used as AES-128 key + IV for field encryption */
  appId: '',

  /** Device info passed to initialize (reused in subsequent calls) */
  deviceInfo: {
    os:        'android',
    osVersion: '13',
    model:     'sdk_gphone64_arm64',
    uuid:      'mcp-node-client-001',
  },

  // ── Set by identifyUser() ────────────────────────────────────────────────────
  /** Short-lived Bearer token (5-min TTL) for ValidatePanDob / Authorize */
  loginToken: '',
  clientCode: '',
  clientName: '',
  /** Login.ApiCore.UserType enum value */
  userType: 0,
  /** ApiState enum name e.g. 'ValidatePanDob', 'PasswordRequired' */
  identifyStatus: '',

  // ── Set by authorize() ───────────────────────────────────────────────────────
  accessToken:  '',
  refreshToken: '',
  /** Seconds until accessToken expires */
  expiresIn:    0,
  /** Seconds after which silent re-login is recommended */
  reLoginAfter: 0,

  // ── User info (from LoginInfo in AuthResponse) ───────────────────────────────
  sessionNo: 0,
  mobileNo:  '',
  email:     '',
  ucid:      '',

};

export default session;
