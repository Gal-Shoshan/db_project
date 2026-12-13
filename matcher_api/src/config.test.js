/**
 * @file Tests for reading the server's settings from environment variables.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadConfig } from "./config.js";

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
