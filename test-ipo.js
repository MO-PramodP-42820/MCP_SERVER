/**
 * test-ipo.js — IPO module smoke test
 *
 * Runs full login flow, then tests:
 *   1. get_ipo_list   — IpoDashboardResponse
 *   2. get_ipo_detail — IpoDetailResponse for first open IPO found
 *
 * Required env vars:
 *   TEST_CLIENT_CODE, TEST_PAN_DOB, TEST_PASSWORD
 *
 * Optional:
 *   MOSL_ENV — uat | pilot | prod (default: uat)
 */

import { loadProtos } from './core/proto-loader.js';
import { initialize, identifyUser, validatePanDob, authorize } from './modules/login/login.service.js';
import { fetchIpoList, fetchIpoDetail } from './modules/investor/ipo/ipo.service.js';
import { formatIpoList, formatIpoDetail } from './modules/investor/ipo/ipo.formatter.js';
import { ENV_NAME, ENV } from './config/environments.js';

const DEVICE = { os: 'android', osVersion: '13', model: 'sdk_gphone64_arm64', uuid: 'mcp-test-client-001' };

function pass(msg) { console.log(`  ✅  ${msg}`); }
function fail(msg) { console.log(`  ❌  ${msg}`); process.exit(1); }
function info(msg) { console.log(`  ℹ️   ${msg}`); }

async function doLogin() {
  const clientCode = process.env.TEST_CLIENT_CODE;
  const panDob     = process.env.TEST_PAN_DOB;
  const password   = process.env.TEST_PASSWORD;
  if (!clientCode || !panDob || !password) {
    fail('Set TEST_CLIENT_CODE, TEST_PAN_DOB, TEST_PASSWORD to run this test');
  }

  console.log('\n── Login Flow ──────────────────────────────────────────────');
  const initRes  = await initialize({ ...DEVICE });
  const appId    = initRes.appId;
  pass(`Initialize → appId=${appId}`);

  const identRes = await identifyUser({ input: clientCode, appId, deviceInfo: DEVICE });
  const loginToken1 = identRes.loginToken ?? '';
  pass(`IdentifyUser → apiState=${identRes.statusName}`);

  let loginToken = loginToken1;
  if (identRes.statusName === 'ValidatePanDob') {
    const vpRes = await validatePanDob({ panDob, appId, loginToken, deviceInfo: DEVICE });
    loginToken = vpRes.loginToken || loginToken;
    pass(`ValidatePanDob → nextStep=${vpRes.nextStepName}`);
  }

  const authRes   = await authorize({ password, appId, loginToken, deviceInfo: DEVICE });
  const accessToken = authRes.tokenInfo?.accessToken ?? '';
  if (!accessToken) fail('No accessToken from authorize');
  pass(`Authorize → accessToken obtained (expiresIn=${authRes.tokenInfo?.expiresIn}s)`);

  return { appId, accessToken };
}

async function main() {
  console.log(`\n${'═'.repeat(58)}`);
  console.log(`   🧪  IPO Module Test — ${ENV_NAME.toUpperCase()}`);
  console.log(`${'═'.repeat(58)}`);
  info(`Trader URL : ${ENV.trader}`);

  await loadProtos();

  // ── Login ──────────────────────────────────────────────────────────────────
  const { appId, accessToken } = await doLogin();

  // ── Test 1: IPO List ────────────────────────────────────────────────────────
  console.log('\n── Test 1: get_ipo_list ────────────────────────────────────');
  const dashboard = await fetchIpoList({ accessToken, appId, deviceInfo: DEVICE });

  const current  = dashboard.currentlst?.ipolist  ?? [];
  const upcoming = dashboard.upcomminglst?.ipolist ?? [];
  const closed   = dashboard.closedlst?.ipolist   ?? [];
  const listed   = dashboard.listedlst?.ipolist   ?? [];

  pass(`Received IPO dashboard:`);
  info(`  Open Now : ${current.length}`);
  info(`  Upcoming : ${upcoming.length}`);
  info(`  Closed   : ${closed.length}`);
  info(`  Listed   : ${listed.length}`);

  // Print formatted output
  console.log('\n' + formatIpoList(dashboard, ENV_NAME));

  // ── Test 2: IPO Detail ──────────────────────────────────────────────────────
  const testIpo = current[0] ?? upcoming[0] ?? closed[0] ?? listed[0];
  if (!testIpo) {
    info('No IPO found in any category — skipping detail test');
    console.log('\n=== Done ===\n');
    return;
  }

  const issueId  = testIpo.issueId;
  const isActive = current.includes(testIpo) || upcoming.includes(testIpo) ? 1 : 0;

  console.log(`\n── Test 2: get_ipo_detail (issueId=${issueId}, isActive=${isActive}) ──`);
  const detail = await fetchIpoDetail({ issueId, isActive, accessToken, appId, deviceInfo: DEVICE });

  pass(`Received detail for: ${detail.ipodetail?.companyName ?? '(no name)'}`);
  info(`  Issue Type     : ${detail.ipodetail?.issueType ?? '—'}`);
  info(`  Issue Size     : ${detail.ipodetail?.issueSize ? `₹${detail.ipodetail.issueSize} Cr` : '—'}`);
  info(`  Subscription   : ${detail.ipodetail?.overAllSubscription ?? '—'}`);
  info(`  Timeline start : ${detail.ipoTimeline?.BiddingStart ? new Date(Number(detail.ipoTimeline.BiddingStart) * 1000).toDateString() : '—'}`);
  info(`  Categories     : ${detail.ipoCategory?.length ?? 0}`);
  info(`  Company desc   : ${detail.companyFinanceDetail?.companyDescription ? 'present' : 'absent'}`);

  // Print formatted detail output
  console.log('\n' + formatIpoDetail(detail, ENV_NAME));

  console.log('\n=== Done ===\n');
}

main().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
