/**
 * encryption.js
 *
 * Mirrors Flutter's DataEncryption.encryptStringWithAppId():
 *   key = appId.substring(0, 16)   (first 16 chars of appId)
 *   iv  = key                       (same 16 bytes used as IV)
 *   cipher = AES-128-CBC + PKCS7 padding
 *   output = Base64-encoded ciphertext
 */

import crypto from 'crypto';

/**
 * Encrypt plaintext using AES-128-CBC with PKCS7 padding.
 * Key and IV are both derived from the first 16 chars of appId.
 *
 * @param {string} plaintext - The raw string to encrypt
 * @param {string} appId     - The appId returned by the Init API
 * @returns {string}          Base64-encoded ciphertext
 */
export function encryptWithAppId(plaintext, appId) {
  if (!appId || appId.length < 16) {
    throw new Error(
      `appId must be at least 16 characters. Got "${appId}". ` +
      'Call the initialize tool first to obtain a valid appId.'
    );
  }

  const key16 = appId.substring(0, 16);           // 16-byte key
  const keyBuf = Buffer.from(key16, 'utf8');       // AES-128 key
  const ivBuf  = Buffer.from(key16, 'utf8');       // IV = same as key

  const cipher = crypto.createCipheriv('aes-128-cbc', keyBuf, ivBuf);
  const encrypted = Buffer.concat([
    cipher.update(Buffer.from(plaintext, 'utf8')),
    cipher.final(),
  ]);

  return encrypted.toString('base64');
}

/**
 * Decrypt a Base64-encoded AES-128-CBC ciphertext.
 * Inverse of encryptWithAppId — useful for debugging.
 *
 * @param {string} ciphertext - Base64-encoded ciphertext
 * @param {string} appId      - The appId used during encryption
 * @returns {string}           Decrypted plaintext
 */
export function decryptWithAppId(ciphertext, appId) {
  if (!appId || appId.length < 16) {
    throw new Error('appId must be at least 16 characters.');
  }

  const key16 = appId.substring(0, 16);
  const keyBuf = Buffer.from(key16, 'utf8');
  const ivBuf  = Buffer.from(key16, 'utf8');

  const decipher = crypto.createDecipheriv('aes-128-cbc', keyBuf, ivBuf);
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64')),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
}
