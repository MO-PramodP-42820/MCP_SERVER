/**
 * session.js
 *
 * In-memory session state shared across all tool calls within one MCP session.
 * Persists: appId (from Init), loginToken (from IdentifyUser / ValidatePanDob),
 * and basic user info returned after Authorize.
 */

const session = {
  /** appId returned by Init API — required for AES encryption */
  appId: '',

  /** Short-lived login token (5-min TTL) passed as Bearer in subsequent calls */
  loginToken: '',

  /** Populated after IdentifyUser succeeds */
  clientCode: '',
  clientName: '',
  userType: 0,        // Login.ApiCore.UserType enum value
  identifyStatus: '', // ApiState enum name

  /** Populated after Authorize succeeds */
  accessToken: '',
  refreshToken: '',
  expiresIn: 0,
  sessionNo: 0,
  mobileNo: '',
  email: '',
  ucid: '',
};

export default session;
