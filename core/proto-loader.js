/**
 * proto-loader.js
 *
 * Lazily loads and caches protobuf roots by bundle name.
 *
 * Bundle registry maps a logical name to the .proto entry files it needs.
 * Add new bundles here as modules are integrated.
 *
 * Usage:
 *   await loadProtos();           // boot-time: load all bundles
 *   const root = getRoot('login'); // runtime: get cached root
 */

import protobuf from 'protobufjs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROTOS_DIR = path.resolve(__dirname, '..', 'protos');

/** @type {Map<string, protobuf.Root>} */
const _roots = new Map();

/**
 * Build a protobufjs Root whose import resolution is pinned to PROTOS_DIR.
 * @param {string[]} entryFiles — relative paths under PROTOS_DIR
 * @returns {Promise<protobuf.Root>}
 */
async function buildRoot(entryFiles) {
  const root = new protobuf.Root();
  root.resolvePath = (_origin, target) =>
    path.isAbsolute(target) ? target : path.join(PROTOS_DIR, target);
  await root.load(
    entryFiles.map(f => path.join(PROTOS_DIR, f)),
    { keepCase: true }
  );
  return root;
}

/**
 * Bundle registry.
 * Maps bundle name → entry .proto files to load.
 *
 * Add trader / investor / reports bundles here when their .proto files
 * are added to the protos/ directory.
 */
const BUNDLES = {
  init: [
    'Base/BaseResponse.proto',
    'Init/InitRequest.proto',
    'Init/InitResponse.proto',
  ],
  login: [
    'Base/BaseResponse.proto',
    'Login/LoginModels.proto',
  ],
  // trader: [
  //   'Base/BaseResponse.proto',
  //   'Trader/OrderModels.proto',
  //   ...
  // ],
  // investor: [
  //   'Base/BaseResponse.proto',
  //   'Investor/PortfolioModels.proto',
  //   ...
  // ],
  // reports: [
  //   'Base/BaseResponse.proto',
  //   'Reports/ReportModels.proto',
  //   ...
  // ],
};

/**
 * Load all registered proto bundles. Safe to call multiple times — cached.
 */
export async function loadProtos() {
  for (const [name, files] of Object.entries(BUNDLES)) {
    if (!_roots.has(name)) {
      _roots.set(name, await buildRoot(files));
    }
  }
}

/**
 * Get the cached proto root for a bundle.
 * @param {'init'|'login'|'trader'|'investor'|'reports'} bundle
 * @returns {protobuf.Root}
 */
export function getRoot(bundle) {
  const root = _roots.get(bundle);
  if (!root) {
    throw new Error(
      `Proto bundle "${bundle}" not loaded. Ensure loadProtos() is called at startup.`
    );
  }
  return root;
}
