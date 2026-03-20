/**
 * test-apis.js — Full login flow smoke test
 *
 * Covers all 4 API steps in sequence:
 *   1. Initialize         → appId
 *   2. IdentifyUser       → loginToken + apiState
 *   3. ValidatePanDob     → updated loginToken + nextStep  (skipped if not ValidatePanDob state)
 *   4. Authorize          → accessToken + loginInfo
 *
 * Required env vars:
 *   TEST_CLIENT_CODE  — e.g. EMUM378474
 *   TEST_PAN_DOB      — PAN (e.g. ABCDE1234F) or DOB (e.g. 15/08/1990)
 *   TEST_PASSWORD     — login password
 *
 * Optional overrides:
 *   MOSL_INIT_BASE_URL   — defaults to tradingapi.motilaloswaluat.com/TradingApiV2/
 *   MOSL_LOGIN_BASE_URL  — defaults to api.dev.riseapp.in/userlogin/
 */

import { loadProtos, getInitRoot, getLoginRoot } from './src/proto-client.js';
import { encryptWithAppId } from './src/encryption.js';
import axios from 'axios';

const INIT_BASE_URL  = process.env.MOSL_INIT_BASE_URL  ?? 'https://tradingapi.motilaloswaluat.com/TradingApiV2/';
const LOGIN_BASE_URL = process.env.MOSL_LOGIN_BASE_URL ?? 'https://api.dev.riseapp.in/userlogin/';
const APP_VERSION      = '6.0.75(UAT-1)';
const APP_VERSION_CODE = 6071;

const DEVICE = { os: 'android', osVersion: '13', model: 'sdk_gphone64_arm64', uuid: 'mcp-test-client-001' };

// ── Manual wire-format helpers ────────────────────────────────────────────────
function readVarint(buf, pos) {
  let value = 0, shift = 0, b;
  do { b = buf[pos++]; value |= (b & 0x7f) << shift; shift += 7; } while (b & 0x80);
  return { value, nextPos: pos };
}

function parseBaseResponseManually(rawBuf) {
  let pos = 0;
  while (pos < rawBuf.length) {
    const tagByte = rawBuf[pos++];
    const fieldNum = tagByte >>> 3, wireType = tagByte & 0x7;
    if (wireType !== 2) { if (wireType === 0) { while (rawBuf[pos++] & 0x80) {} } continue; }
    const { value: fieldLen, nextPos } = readVarint(rawBuf, pos); pos = nextPos;
    const fieldStart = pos; pos += fieldLen;
    if (fieldNum === 1) {
      let anyPos = fieldStart, typeUrl = '', valueStart = -1, valueLen = 0;
      while (anyPos < fieldStart + fieldLen) {
        const anyTag = rawBuf[anyPos++]; const anyField = anyTag >>> 3, anyWire = anyTag & 0x7;
        if (anyWire !== 2) { if (anyWire === 0) { while (rawBuf[anyPos++] & 0x80) {} } continue; }
        const { value: aLen, nextPos: aN } = readVarint(rawBuf, anyPos); anyPos = aN;
        if (anyField === 1) typeUrl = rawBuf.slice(anyPos, anyPos + aLen).toString('utf8');
        else if (anyField === 2) { valueStart = anyPos; valueLen = aLen; }
        anyPos += aLen;
      }
      if (valueStart >= 0) return { valueBytes: rawBuf.slice(valueStart, valueStart + valueLen), typeUrl };
    } else if (fieldNum === 2) {
      // Parse ApiError { code[1]: int32, message[2]: string }
      let errPos = fieldStart, errCode = 0, errMsg = '';
      while (errPos < fieldStart + fieldLen) {
        const errTag = rawBuf[errPos++]; const ef = errTag >>> 3, ew = errTag & 0x7;
        if (ew === 0) { let v=0,s=0,b; do{b=rawBuf[errPos++];v|=(b&0x7f)<<s;s+=7;}while(b&0x80); if(ef===1)errCode=v; }
        else if (ew === 2) { const {value:eLen,nextPos:eN}=readVarint(rawBuf,errPos);errPos=eN; if(ef===2)errMsg=rawBuf.slice(errPos,errPos+eLen).toString('utf8'); errPos+=eLen; }
        else break;
      }
      throw new Error(`Server error [${errCode}]: ${errMsg}`);
    }
  }
  throw new Error('No data field found in BaseResponse');
}

// Manual fallback decoder — extracts top-level string/scalar fields only
function manualDecodeStrings(root, typeName, buf, start = 0, end = buf.length) {
  const InnerType = root.lookupType(typeName);
  let pos = start;
  const result = {};
  while (pos < end) {
    let tag = 0, shift = 0, b;
    do { b = pos < end ? buf[pos++] : 0; tag |= (b & 0x7f) << shift; shift += 7; } while (b & 0x80);
    if (tag === 0) break;
    const fieldNum = tag >>> 3, wireType = tag & 0x7;
    const fieldDesc = Object.values(InnerType.fields).find(f => f.id === fieldNum);
    const key = fieldDesc ? fieldDesc.name : null;
    if (wireType === 0) {
      let v = 0, s = 0;
      do { b = pos < end ? buf[pos++] : 0; v |= (b & 0x7f) << s; s += 7; } while (b & 0x80);
      if (key) result[key] = v;
    } else if (wireType === 2) {
      let len = 0, s = 0;
      do { b = pos < end ? buf[pos++] : 0; len |= (b & 0x7f) << s; s += 7; } while (b & 0x80);
      const ds = pos; pos = Math.min(pos + len, end);
      if (key && fieldDesc.type === 'string') {
        const val = buf.slice(ds, ds + len).toString('utf8');
        if (fieldDesc.repeated) { if (!result[key]) result[key] = []; result[key].push(val); }
        else result[key] = val;
      }
    } else if (wireType === 1) { pos += 8; }
    else if (wireType === 5) { pos += 4; }
    else break;
  }
  return result;
}

// ── HTTP helpers ──────────────────────────────────────────────────────────────
function buildHeaders({ apiVersion = '1.0', bearerToken = '', appId = '' } = {}) {
  const h = {
    'Content-Type':  'application/x-protobuf',
    'Accept':        'application/x-protobuf',
    'X-Api-Version': apiVersion,
    'User-Agent':    'MoslRiseApp/6.0.75 (Android; sdk_gphone64_arm64; 13)',
    'os':            DEVICE.os,
    'osVersion':     DEVICE.osVersion,
    'model':         DEVICE.model,
    'uuid':          DEVICE.uuid,
  };
  if (appId)       h['AppId']         = appId;
  if (bearerToken) h['Authorization'] = `Bearer ${bearerToken}`;
  return h;
}

async function callApi({ url, root, reqType, resType, data, headers }) {
  const Type = root.lookupType(reqType);
  const err  = Type.verify(data);
  if (err) throw new Error(`Proto verify [${reqType}]: ${err}`);
  const body = Buffer.from(Type.encode(Type.create(data)).finish());

  const res = await axios.post(url, body, {
    headers, responseType: 'arraybuffer', timeout: 30_000, validateStatus: () => true,
  });

  const rawBuf = Buffer.from(res.data ?? []);
  let responseData = null;

  if (rawBuf.byteLength > 0 && res.status === 200) {
    const { valueBytes } = parseBaseResponseManually(rawBuf);
    const InnerType = root.lookupType(resType);
    try {
      responseData = InnerType.toObject(InnerType.decode(valueBytes), {
        longs: String, enums: String, defaults: true,
      });
    } catch (pbErr) {
      if (!pbErr.message.startsWith('index out of range')) throw pbErr;
      responseData = manualDecodeStrings(root, resType, valueBytes);
    }
  } else if (rawBuf.byteLength > 0 && res.status !== 200) {
    const txt = rawBuf.toString('utf8').replace(/[^\x20-\x7E]/g, '.');
    responseData = { rawError: txt };
  }

  return { status: res.status, responseData };
}

function pass(msg) { console.log(`  ✅  ${msg}`); }
function fail(msg) { console.log(`  ❌  ${msg}`); }
function info(msg) { console.log(`  ℹ️   ${msg}`); }
function skip(msg) { console.log(`  ⏭️   ${msg}`); }

// ── Main test flow ─────────────────────────────────────────────────────────────
async function main() {
  console.log('\n=== MOSL Login API Full Flow Smoke Test ===\n');
  await loadProtos();

  const clientCode = process.env.TEST_CLIENT_CODE;
  const panDob     = process.env.TEST_PAN_DOB;
  const password   = process.env.TEST_PASSWORD;

  // ── Step 1: Initialize ───────────────────────────────────────────────────────
  console.log('1️⃣  Initialize');
  const initResult = await callApi({
    url:     `${INIT_BASE_URL}api/Init`,
    root:    getInitRoot(),
    reqType: 'Init.InitRequest',
    resType: 'Init.InitResponseV4',
    data: {
      appId: '0', appVersion: APP_VERSION, appVersionCode: APP_VERSION_CODE,
      updatedTimeStamp: 0,
      appInfo: { os: 0, osVersion: DEVICE.osVersion, devInfo: { model: DEVICE.model, vendor: 'Google', screenSize: '1080 x 2337', uuid: DEVICE.uuid } },
    },
    headers: buildHeaders({ apiVersion: '4.0' }),
  });

  console.log(`  HTTP: ${initResult.status}`);
  if (initResult.status !== 200) { fail(`Expected 200, got ${initResult.status}`); process.exit(1); }
  const appId = initResult.responseData?.appId ?? '';
  if (!appId) { fail('appId missing in response'); process.exit(1); }
  pass(`appId = ${appId}`);

  // ── Step 2: IdentifyUser ─────────────────────────────────────────────────────
  if (!clientCode) {
    skip('TEST_CLIENT_CODE not set — skipping steps 2-4');
    info('Run: TEST_CLIENT_CODE=<code> TEST_PAN_DOB=<pan/dob> TEST_PASSWORD=<pwd> node test-apis.js');
    console.log('\n=== Done (partial) ===\n'); return;
  }

  console.log(`\n2️⃣  IdentifyUser  (clientCode=${clientCode})`);
  const encInput = encryptWithAppId(clientCode, appId);
  const identResult = await callApi({
    url:     `${LOGIN_BASE_URL}api/Login/IdentifyUser`,
    root:    getLoginRoot(),
    reqType: 'Login.IdentifyUserRequest',
    resType: 'Login.IdentifyUserResponse',
    data:    { input: encInput, biometricEnabled: false, isMobile: false, authMethod: 1 },
    headers: buildHeaders({ appId }),
  });

  console.log(`  HTTP: ${identResult.status}`);
  if (identResult.status !== 200) { fail(`Expected 200, got ${identResult.status}`); console.log('  Raw error:', identResult.responseData?.rawError); process.exit(1); }
  const d2          = identResult.responseData ?? {};
  const apiState    = typeof d2.status === 'string' ? d2.status : (d2.status ?? '?');
  const loginToken1 = d2.loginToken ?? '';
  pass(`apiState=${apiState}, clientName=${d2.clientName ?? '?'}, loginToken=${loginToken1 ? '(set)' : '(missing)'}`);

  let loginToken = loginToken1;

  // States that can proceed without ValidatePanDob
  const skipValidate = ['PasswordRequired', 'FirstTimePasswordLogin', 'PasswordExpired'];
  const needsValidate = apiState === 'ValidatePanDob' || apiState === 'ValidatePanDob' || !skipValidate.includes(apiState);

  // ── Step 3: ValidatePanDob ───────────────────────────────────────────────────
  if (apiState === 'ValidatePanDob' || apiState === 'FirstTimePasswordLogin') {
    if (!panDob) {
      skip(`apiState=${apiState} requires ValidatePanDob — set TEST_PAN_DOB to continue`);
    } else {
      console.log(`\n3️⃣  ValidatePanDob  (purpose=Login)`);
      if (!loginToken) { fail('No loginToken from IdentifyUser — cannot call ValidatePanDob'); process.exit(1); }
      const encPanDob = encryptWithAppId(panDob, appId);
      const vpResult = await callApi({
        url:     `${LOGIN_BASE_URL}api/Login/ValidatePanDob`,
        root:    getLoginRoot(),
        reqType: 'Login.ValidatePanDobRequest',
        resType: 'Login.ValidatePanDobResponse',
        data:    { purpose: 0, panDob: encPanDob },
        headers: buildHeaders({ appId, bearerToken: loginToken }),
      });
      console.log(`  HTTP: ${vpResult.status}`);
      if (vpResult.status !== 200) {
        fail(`Expected 200, got ${vpResult.status}`);
        console.log('  Raw error:', vpResult.responseData?.rawError);
      } else {
        const d3       = vpResult.responseData ?? {};
        const nextStep = typeof d3.nextStep === 'string' ? d3.nextStep : (d3.nextStep ?? '?');
        loginToken     = d3.loginToken || loginToken;
        pass(`nextStep=${nextStep}, loginToken=${d3.loginToken ? '(updated)' : '(unchanged)'}`);
      }
    }
  } else if (skipValidate.includes(apiState)) {
    skip(`apiState=${apiState} — ValidatePanDob not required`);
  } else {
    skip(`apiState=${apiState} — not a password flow (OTP/PIN flows not covered here)`);
    console.log('\n=== Done (partial) ===\n'); return;
  }

  // ── Step 4: Authorize ────────────────────────────────────────────────────────
  if (!password) {
    skip('TEST_PASSWORD not set — skipping Authorize');
    info('Set TEST_PASSWORD=<pwd> to test the final authorization step');
    console.log('\n=== Done (partial) ===\n'); return;
  }

  console.log(`\n4️⃣  Authorize`);
  if (!loginToken) { fail('No loginToken available — cannot call Authorize'); process.exit(1); }
  const encPwd = encryptWithAppId(password, appId);
  const authResult = await callApi({
    url:     `${LOGIN_BASE_URL}api/Login/Authorize`,
    root:    getLoginRoot(),
    reqType: 'Login.AuthRequest',
    resType: 'Login.AuthResponse',
    data:    { password: encPwd },
    headers: buildHeaders({ appId, bearerToken: loginToken }),
  });

  console.log(`  HTTP: ${authResult.status}`);
  if (authResult.status !== 200) {
    fail(`Expected 200, got ${authResult.status}`);
    console.log('  Raw error:', authResult.responseData?.rawError);
  } else {
    const d4        = authResult.responseData ?? {};
    const tokenInfo = d4.tokenInfo ?? {};
    const loginInfo = d4.loginInfo ?? {};
    pass(`Login SUCCESS`);
    info(`clientCode=${loginInfo.clientCode ?? '?'}, clientName=${loginInfo.clientName ?? '?'}`);
    info(`accessToken=${tokenInfo.accessToken ? tokenInfo.accessToken.substring(0, 20) + '…' : '(missing)'}`);
    info(`refreshToken=${tokenInfo.refreshToken ? '(set)' : '(missing)'}`);
    info(`expiresIn=${tokenInfo.expiresIn ?? '?'}`);
  }

  console.log('\n=== Done ===\n');
}

main().catch((e) => { console.error('Fatal:', e.message); process.exit(1); });
