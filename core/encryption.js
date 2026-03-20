/**
 * encryption.js
 *
 * Mirrors Flutter's DataEncryption.encryptStringWithAppId():
 *   key    = appId.substring(0, 16)  — first 16 chars of appId (AES-128 key)
 *   IV     = key                      — same 16 bytes used as the IV
 *   cipher = AES-128-CBC + PKCS7 padding
 *   output = Base64-encoded ciphertext
 */

import crypto from 'crypto';

/**
 * Encrypt plaintext using AES-128-CBC (PKCS7 padding).
 * Key and IV are both derived from the first 16 characters of appId.
 *
 * @param {string} plaintext — Raw string to encrypt
 * @param {string} appId     — appId returned by the Init API (must be ≥16 chars)
 * @returns {string}           Base64-encoded ciphertext
 */
export function encryptWithAppId(plaintext, appId) {
  if (!appId || appId.length < 16) {
    throw new Error(
      `appId must be at least 16 characters (got "${appId}"). ` +
      'Call initialize first to obtain a valid appId.'
    );
  }
  const keyBuf = Buffer.from(appId.substring(0, 16), 'utf8');
  const cipher = crypto.createCipheriv('aes-128-cbc', keyBuf, keyBuf);
  return Buffer.concat([
    cipher.update(Buffer.from(plaintext, 'utf8')),
    cipher.final(),
  ]).toString('base64');
}

/**
 * Decrypt a Base64-encoded AES-128-CBC ciphertext.
 * Inverse of encryptWithAppId — useful for debugging.
 *
 * @param {string} ciphertext — Base64-encoded ciphertext
 * @param {string} appId      — The appId used during encryption
 * @returns {string}            Decrypted plaintext
 */
export function decryptWithAppId(ciphertext, appId) {
  if (!appId || appId.length < 16) {
    throw new Error('appId must be at least 16 characters.');
  }
  const keyBuf  = Buffer.from(appId.substring(0, 16), 'utf8');
  const decipher = crypto.createDecipheriv('aes-128-cbc', keyBuf, keyBuf);
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}
