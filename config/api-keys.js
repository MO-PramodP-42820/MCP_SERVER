/**
 * api-keys.js
 *
 * XApiKey values per environment for Superapp JSON APIs.
 * These keys are sent as the 'XApiKey' header (AWS API Gateway key).
 *
 * Source: apps/super_app/.env_uat  /  .env_pilot  /  .env_prod
 */

import { ENV_NAME } from './environments.js';

const KEYS = {
  uat: {
    mf:     'zwVg+GMlJU23KAZ8CkLa0w==',
    master: 'A1K6V8N8u0+JNZJLbPUwHw==',
    user:   '+QaeWJn9lE6ALC4iwNsxuw==',
  },
  pilot: {
    mf:     'zwVg+GMlJU23KAZ8CkLa0w==',
    master: 'LE2hFKGCvZ+PQ3ZqZhnMw==',
    user:   '9to3RJ2_AUSErE9OG5VbbA',
  },
  prod: {
    mf:     'zwVg+GMlJU23KAZ8CkLa0w==',
    master: 'GbbrMMRneU-dPKXt_6lIog',
    user:   '',
  },
};

/**
 * Get an API key for the active environment.
 * @param {'mf'|'master'|'user'} keyType
 * @returns {string}
 */
export function getApiKey(keyType) {
  const envKeys = KEYS[ENV_NAME] ?? KEYS.uat;
  const key = envKeys[keyType];
  if (!key) throw new Error(`Unknown API key type "${keyType}". Valid: mf, master, user`);
  return key;
}
