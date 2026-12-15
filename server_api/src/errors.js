/**
 * @file The errors the matcher reports to its callers, each with a stable code.
 */

/**
 * Codes of the errors a caller can receive.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const ERROR_CODES = Object.freeze({
  INVALID_REQUEST: "invalid_request",
  INVALID_BODY: "invalid_body",
  NOT_A_DEAL_PARTY: "not_a_deal_party",
  NOT_FOUND: "not_found",
  DEAL_NOT_PROPOSED: "deal_not_proposed",
  LISTING_NOT_OPEN: "listing_not_open",
  WRONG_CREDENTIALS: "wrong_credentials",
  AMOUNT_TOO_LOW: "amount_too_low",
  SESSION_EXPIRED: "session_expired",
  NOT_YOUR_COUNTRY: "not_your_country",
  INTERNAL_ERROR: "internal_error",
});

/**
 * A request the matcher refuses, with the reason as a code and a sentence.
 */
export class MatcherError extends Error {
  /**
   * Creates the error.
   *
   * @param {string} code - One of ERROR_CODES.
   * @param {string} message - What went wrong, for the caller to read.
   */
  constructor(code, message) {
    super(message);
    this.name = "MatcherError";
    this.code = code;
  }
}
