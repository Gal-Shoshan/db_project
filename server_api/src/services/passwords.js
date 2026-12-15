/**
 * @file Hashes passwords with scrypt and checks a password against a stored hash.
 *
 * A stored hash reads `scrypt$<salt>$<key>`, with the random salt and the
 * derived key in hex. Passwords are never stored or compared as plain text.
 */

import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const SCHEME = "scrypt";
const SEPARATOR = "$";
const SALT_BYTES = 16;
const KEY_BYTES = 64;
const HEX_PATTERN = /^(?:[0-9a-f]{2})+$/;

const deriveKey = promisify(scrypt);

/**
 * Hashes a password with a new random salt.
 *
 * @param {string} password - The password.
 * @returns {Promise<string>} The hash to store, as `scrypt$<salt>$<key>`.
 */
export async function hashPassword(password) {
  const salt = randomBytes(SALT_BYTES);
  const key = await deriveKey(password, salt, KEY_BYTES);
  return [SCHEME, salt.toString("hex"), key.toString("hex")].join(SEPARATOR);
}

/**
 * Returns whether a password matches a stored hash, comparing the keys in constant time.
 *
 * @param {string} password - The password the user typed.
 * @param {string} storedHash - The hash from the database.
 * @returns {Promise<boolean>} True when the password matches; false also for a hash in another format.
 */
export async function verifyPassword(password, storedHash) {
  const [scheme, saltHex, keyHex, ...rest] = storedHash.split(SEPARATOR);
  const isReadable =
    scheme === SCHEME &&
    rest.length === 0 &&
    HEX_PATTERN.test(saltHex ?? "") &&
    HEX_PATTERN.test(keyHex ?? "") &&
    keyHex.length === KEY_BYTES * 2;
  if (!isReadable) {
    return false;
  }
  const storedKey = Buffer.from(keyHex, "hex");
  const typedKey = await deriveKey(password, Buffer.from(saltHex, "hex"), KEY_BYTES);
  return timingSafeEqual(typedKey, storedKey);
}
