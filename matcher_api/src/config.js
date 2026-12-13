/**
 * @file Settings of the matcher server, read from environment variables with defaults.
 */

const MILLISECONDS_PER_SECOND = 1000;
const SECONDS_PER_DAY = 86_400;

const PORT_SETTING = Object.freeze({ name: "PORT", defaultValue: 3000, maximum: 65_535 });
const DEAL_APPROVAL_TIMEOUT_SETTING = Object.freeze({
  name: "DEAL_APPROVAL_TIMEOUT_SECONDS",
  defaultValue: SECONDS_PER_DAY,
  maximum: 365 * SECONDS_PER_DAY,
});
const EXPIRY_CHECK_INTERVAL_SETTING = Object.freeze({
  name: "EXPIRY_CHECK_INTERVAL_SECONDS",
  defaultValue: 60,
  maximum: SECONDS_PER_DAY,
});

/**
 * The settings the server runs with.
 *
 * @typedef {object} Config
 * @property {number} port - TCP port the server listens on.
 * @property {number} dealApprovalTimeoutMs - How long both sides have to approve a proposed deal, in milliseconds.
 * @property {number} expiryCheckIntervalMs - How often overdue proposed deals are expired, in milliseconds.
 */

/**
 * A whole-number setting and the range it accepts.
 *
 * @typedef {object} Setting
 * @property {string} name - Environment variable that holds the value.
 * @property {number} defaultValue - Value used when the variable is unset or empty.
 * @property {number} maximum - Largest value accepted; the smallest is 1.
 */

/**
 * Reads one whole-number setting.
 *
 * @param {Record<string, string | undefined>} env - Environment variables.
 * @param {Setting} setting - The setting to read.
 * @returns {number} The value, or the default when the variable is unset or empty.
 * @throws {RangeError} If the value is not a whole number between 1 and the maximum.
 */
function readSetting(env, setting) {
  const text = env[setting.name];
  if (text === undefined || text.trim() === "") {
    return setting.defaultValue;
  }
  const value = Number(text);
  if (!Number.isInteger(value) || value < 1 || value > setting.maximum) {
    throw new RangeError(
      `${setting.name} must be a whole number between 1 and ${setting.maximum}, but it is "${text}".`,
    );
  }
  return value;
}

/**
 * Reads the server's settings.
 *
 * @param {Record<string, string | undefined>} [env=process.env] - Environment variables.
 * @returns {Readonly<Config>} The settings.
 * @throws {RangeError} If a variable holds a value outside its range.
 */
export function loadConfig(env = process.env) {
  return Object.freeze({
    port: readSetting(env, PORT_SETTING),
    dealApprovalTimeoutMs: readSetting(env, DEAL_APPROVAL_TIMEOUT_SETTING) * MILLISECONDS_PER_SECOND,
    expiryCheckIntervalMs: readSetting(env, EXPIRY_CHECK_INTERVAL_SETTING) * MILLISECONDS_PER_SECOND,
  });
}
