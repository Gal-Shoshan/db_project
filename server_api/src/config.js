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

const DATABASE_VARIABLES = Object.freeze(["DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME"]);
const DATABASE_PORT_SETTING = Object.freeze({ name: "DB_PORT", defaultValue: 3306, maximum: 65_535 });

/**
 * Where the database is and how to sign in to it.
 *
 * @typedef {object} DatabaseConfig
 * @property {string} host - Host name of the MySQL server.
 * @property {number} port - TCP port of the MySQL server.
 * @property {string} user - User the server signs in as.
 * @property {string} password - Password of that user.
 * @property {string} database - Name of the schema that holds the tables.
 * @property {boolean} allowPublicKeyRetrieval - Whether the client may fetch the server's RSA key to sign in without TLS; only for a trusted local network such as Docker Compose.
 */

/**
 * Reads a setting that has no default.
 *
 * @param {Record<string, string | undefined>} env - Environment variables.
 * @param {string} name - Environment variable that holds the value.
 * @returns {string} The value.
 * @throws {RangeError} If the variable is unset or empty.
 */
function readRequiredText(env, name) {
  const text = env[name];
  if (text === undefined || text.trim() === "") {
    throw new RangeError(`${name} must be set; see .env.example.`);
  }
  return text;
}

/**
 * Reads the database connection settings.
 *
 * @param {Record<string, string | undefined>} [env=process.env] - Environment variables.
 * @returns {Readonly<DatabaseConfig>} The settings.
 * @throws {RangeError} If DB_HOST, DB_USER, DB_PASSWORD or DB_NAME is missing, or DB_PORT is out of range.
 */
export function loadDatabaseConfig(env = process.env) {
  const [host, user, password, database] = DATABASE_VARIABLES.map((name) => readRequiredText(env, name));
  return Object.freeze({
    host,
    port: readSetting(env, DATABASE_PORT_SETTING),
    user,
    password,
    database,
    allowPublicKeyRetrieval: env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === "true",
  });
}

const SESSION_SECRET_VARIABLE = "SESSION_SECRET";
const MIN_SESSION_SECRET_LENGTH = 32;
const SESSION_TIMEOUT_SETTING = Object.freeze({
  name: "SESSION_TIMEOUT_SECONDS",
  defaultValue: 300,
  maximum: SECONDS_PER_DAY,
});

/**
 * How session tokens are signed and how long they last.
 *
 * @typedef {object} SessionConfig
 * @property {string} secret - Key that signs the session tokens.
 * @property {number} lifetimeMs - How long a token stays valid after it is issued or renewed, in milliseconds.
 */

/**
 * Reads the session settings.
 *
 * @param {Record<string, string | undefined>} [env=process.env] - Environment variables.
 * @returns {Readonly<SessionConfig>} The settings.
 * @throws {RangeError} If SESSION_SECRET is missing or shorter than 32 characters, or SESSION_TIMEOUT_SECONDS is out of range.
 */
export function loadSessionConfig(env = process.env) {
  const secret = readRequiredText(env, SESSION_SECRET_VARIABLE);
  if (secret.length < MIN_SESSION_SECRET_LENGTH) {
    throw new RangeError(`${SESSION_SECRET_VARIABLE} must have at least ${MIN_SESSION_SECRET_LENGTH} characters.`);
  }
  return Object.freeze({
    secret,
    lifetimeMs: readSetting(env, SESSION_TIMEOUT_SETTING) * MILLISECONDS_PER_SECOND,
  });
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
