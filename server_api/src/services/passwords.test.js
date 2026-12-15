/**
 * @file Tests for hashing passwords and checking them against stored hashes.
 */

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { hashPassword, verifyPassword } from "./passwords.js";

const DEFAULT_PASSWORD = "give us 100 please";
const PASSWORD_TABLE_FILE = new URL("../../../tables/country_password.sql", import.meta.url);
const STORED_HASH_PATTERN = /'(scrypt\$[0-9a-f]+\$[0-9a-f]+)'/;

describe("passwords", () => {
  it("hashes a password without its plain text and accepts only that password", async () => {
    const storedHash = await hashPassword("open sesame");

    assert.match(storedHash, /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    assert.ok(!storedHash.includes("open sesame"));
    assert.equal(await verifyPassword("open sesame", storedHash), true);
    assert.equal(await verifyPassword("Open sesame", storedHash), false);
    assert.equal(await verifyPassword("", storedHash), false);
  });

  it("uses a new salt for each hash", async () => {
    assert.notEqual(await hashPassword("same"), await hashPassword("same"));
  });

  it("refuses every password for a hash it cannot read", async () => {
    const storedHash = await hashPassword("secret");
    const [, salt, key] = storedHash.split("$");

    for (const badHash of ["", "secret", `md5$${salt}$${key}`, `scrypt$${salt}$${key.slice(2)}`, `${storedHash}$00`]) {
      assert.equal(await verifyPassword("secret", badHash), false, badHash);
    }
  });

  it("stores the default password's hash in the password table file", async () => {
    const tableFile = await readFile(PASSWORD_TABLE_FILE, "utf8");
    const [, storedHash] = tableFile.match(STORED_HASH_PATTERN);

    assert.ok(!tableFile.includes(DEFAULT_PASSWORD));
    assert.equal(await verifyPassword(DEFAULT_PASSWORD, storedHash), true);
  });
});
