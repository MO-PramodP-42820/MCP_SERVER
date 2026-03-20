/**
 * test-apis.js — Full login flow smoke test
 *
 * Covers all 4 API steps in sequence:
 *   1. Initialize         → appId
 *   2. IdentifyUser       → loginToken + apiState
 *   3. ValidatePanDob     → updated loginToken + nextStep  (only when required)
 *   4. Authorize          → accessToken + loginInfo
 *
 * Required env vars:
 *   TEST_CLIENT_CODE  — e.g. EMUM378474
 *   TEST_PAN_DOB      — PAN (e.g. ABCDE1234F) or DOB (e.g. 15/08/1990)
 *   TEST_PASSWORD     — login password
 *
 * Optional:
 *   MOSL_ENV          — uat | pilot | prod (default: uat)
 */

import { loadProtos } from './core/proto-loader.js';
import { initialize, identifyUser, validatePanDob, authorize } from './modules/login/login.service.js';
import { ENV_NAME, ENV } from './config/environments.js';

const clientCode = process.env.TEST_CLIENT_CODE;
const panDob     = process.env.TEST_PAN_DOB;
const password   = process.env.TEST_PASSWORD;

const DEVICE = { os: 'android', osVersion: '13', model: 'sdk_gphone64_arm64', uuid: 'mcp-test-client-001' };

function pass(msg) { console.log(`  ✅  ${msg}`); }
function fail(msg) { console.log(`  ❌  ${msg}`); }
function info(msg) { console.log(`  ℹ️   ${msg}`); }
function skip(msg) { console.log(`  ⏭️   ${msg}`); }

async function main() {
  console.log(`\n=== MOSL Login API Full Flow Smoke Test — ${ENV_NAME.toUpperCase()} ===\n`);
  info(`Init  URL: ${ENV.init}`);
  info(`Login URL: ${ENV.login}`);
  console.log();

  await loadProtos();

  // ── Step 1: Initialize ───────────────────────────────────────────────────────
  console.log('1️⃣  Initialize');
  const initResult = await initialize({ ...DEVICE });
  const appId = initResult.appId ?? '';
  if (!appId) { fail('appId missing in response'); process.exit(1); }
  pass(`appId = ${appId}`);

  // ── Step 2: IdentifyUser ─────────────────────────────────────────────────────
  if (!clientCode) {
    skip('TEST_CLIENT_CODE not set — skipping steps 2-4');
    info('Run: TEST_CLIENT_CODE=<code> TEST_PAN_DOB=<pan/dob> TEST_PASSWORD=<pwd> node test-apis.js');
    console.log('\n=== Done (partial) ===\n');
    return;
  }

  console.log(`\n2️⃣  IdentifyUser  (clientCode=${clientCode})`);
  const identResult = await identifyUser({ input: clientCode, appId, deviceInfo: DEVICE });
  const apiState   = identResult.statusName;
  let loginToken   = identResult.loginToken ?? '';
  pass(`apiState=${apiState}, clientName=${identResult.clientName ?? '?'}, loginToken=${loginToken ? '(set)' : '(missing)'}`);

  // ── Step 3: ValidatePanDob ───────────────────────────────────────────────────
  const skipValidateStates = ['PasswordRequired', 'FirstTimePasswordLogin', 'PasswordExpired'];

  if (apiState === 'ValidatePanDob' || apiState === 'FirstTimePasswordLogin') {
    if (!panDob) {
      skip(`apiState=${apiState} requires ValidatePanDob — set TEST_PAN_DOB to continue`);
    } else {
      console.log('\n3️⃣  ValidatePanDob');
      if (!loginToken) { fail('No loginToken from IdentifyUser'); process.exit(1); }
      const vpResult = await validatePanDob({ panDob, appId, loginToken, deviceInfo: DEVICE });
      loginToken = vpResult.loginToken || loginToken;
      pass(`nextStep=${vpResult.nextStepName}, loginToken=${vpResult.loginToken ? '(updated)' : '(unchanged)'}`);
    }
  } else if (skipValidateStates.includes(apiState)) {
    skip(`apiState=${apiState} — ValidatePanDob not required`);
  } else {
    skip(`apiState=${apiState} — not a password flow (OTP/PIN flows not covered here)`);
    console.log('\n=== Done (partial) ===\n');
    return;
  }

  // ── Step 4: Authorize ────────────────────────────────────────────────────────
  if (!password) {
    skip('TEST_PASSWORD not set — skipping Authorize');
    info('Set TEST_PASSWORD=<pwd> to test the final authorization step');
    console.log('\n=== Done (partial) ===\n');
    return;
  }

  console.log('\n4️⃣  Authorize');
  if (!loginToken) { fail('No loginToken available'); process.exit(1); }

  const authResult = await authorize({ password, appId, loginToken, deviceInfo: DEVICE });
  const tokenInfo  = authResult.tokenInfo ?? {};
  const loginInfo  = authResult.loginInfo ?? {};

  pass('Login SUCCESS');
  info(`clientCode=${loginInfo.clientCode ?? '?'}, clientName=${loginInfo.clientName ?? '?'}`);
  info(`accessToken=${tokenInfo.accessToken ? tokenInfo.accessToken.substring(0, 20) + '…' : '(missing)'}`);
  info(`refreshToken=${tokenInfo.refreshToken ? '(set)' : '(missing)'}`);
  info(`expiresIn=${tokenInfo.expiresIn ?? '?'} seconds`);

  console.log('\n=== Done ===\n');
}

main().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
