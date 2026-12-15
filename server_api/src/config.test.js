/**
 * @file Tests for reading the server's, the database's and the sessions' settings from environment variables.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadConfig, loadDatabaseConfig, loadSessionConfig } from "./config.js";

describe("loadConfig", () => {
  it("uses the defaults when no variable is set", () => {
    assert.deepEqual(loadConfig({}), {
      port: 3000,
      dealApprovalTimeoutMs: 86_400_000,
      expiryCheckIntervalMs: 60_000,
    });
  });

  it("uses the default for an empty variable", () => {
    assert.equal(loadConfig({ PORT: " " }).port, 3000);
  });

  it("reads the variables and turns seconds into milliseconds", () => {
    const config = loadConfig({
      PORT: "8081",
      DEAL_APPROVAL_TIMEOUT_SECONDS: "90",
      EXPIRY_CHECK_INTERVAL_SECONDS: "5",
    });

    assert.deepEqual(config, { port: 8081, dealApprovalTimeoutMs: 90_000, expiryCheckIntervalMs: 5000 });
  });

  it("refuses values that are not whole numbers in range", () => {
    assert.throws(() => loadConfig({ PORT: "abc" }), RangeError);
    assert.throws(() => loadConfig({ PORT: "70000" }), RangeError);
    assert.throws(() => loadConfig({ DEAL_APPROVAL_TIMEOUT_SECONDS: "0" }), RangeError);
    assert.throws(() => loadConfig({ EXPIRY_CHECK_INTERVAL_SECONDS: "1.5" }), RangeError);
  });
});

describe("loadDatabaseConfig", () => {
  const databaseEnv = Object.freeze({
    DB_HOST: "localhost",
    DB_USER: "app",
    DB_PASSWORD: "secret",
    DB_NAME: "DBWorkshop",
  });

  it("reads the connection settings, with port 3306 and no key retrieval by default", () => {
    assert.deepEqual(loadDatabaseConfig(databaseEnv), {
      host: "localhost",
      port: 3306,
      user: "app",
      password: "secret",
      database: "DBWorkshop",
      allowPublicKeyRetrieval: false,
    });
  });

  it("reads the port and the key retrieval switch", () => {
    const config = loadDatabaseConfig({ ...databaseEnv, DB_PORT: "3307", DB_ALLOW_PUBLIC_KEY_RETRIEVAL: "true" });

    assert.equal(config.port, 3307);
    assert.equal(config.allowPublicKeyRetrieval, true);
  });

  it("refuses missing settings", () => {
    assert.throws(() => loadDatabaseConfig({ ...databaseEnv, DB_PASSWORD: "" }), RangeError);
    assert.throws(() => loadDatabaseConfig({ ...databaseEnv, DB_HOST: undefined }), RangeError);
  });
});

describe("loadSessionConfig", () => {
  const secret = "s".repeat(32);

  it("reads the secret and a 5-minute lifetime by default", () => {
    assert.deepEqual(loadSessionConfig({ SESSION_SECRET: secret }), { secret, lifetimeMs: 300_000 });
  });

  it("reads the lifetime in seconds", () => {
    assert.equal(loadSessionConfig({ SESSION_SECRET: secret, SESSION_TIMEOUT_SECONDS: "10" }).lifetimeMs, 10_000);
  });

  it("refuses a missing or short secret and an invalid lifetime", () => {
    assert.throws(() => loadSessionConfig({}), RangeError);
    assert.throws(() => loadSessionConfig({ SESSION_SECRET: "s".repeat(31) }), RangeError);
    assert.throws(() => loadSessionConfig({ SESSION_SECRET: secret, SESSION_TIMEOUT_SECONDS: "0" }), RangeError);
  });
});
