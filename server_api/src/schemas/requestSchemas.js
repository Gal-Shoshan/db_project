/**
 * @file Checks the data of incoming requests and turns it into the values the service expects.
 */

import { ERROR_CODES, MatcherError } from "../errors.js";
import { DEAL_STATUSES } from "../models/deal.js";
import { LISTING_STATUSES } from "../models/listing.js";

const MAX_ID = 2_147_483_647;
const ID_PATTERN = /^\d{1,10}$/;
const MAX_AMOUNT = 1_000_000_000_000;
const MAX_PASSWORD_LENGTH = 256;
const MIN_NEW_PASSWORD_LENGTH = 8;

/**
 * Returns an error that tells the caller what is wrong with the request.
 *
 * @param {string} message - What is wrong.
 * @returns {MatcherError} The error to throw.
 */
function invalidRequest(message) {
  return new MatcherError(ERROR_CODES.INVALID_REQUEST, message);
}

/**
 * Returns the request body as an object.
 *
 * @param {unknown} body - The parsed request body.
 * @returns {Record<string, unknown>} The body.
 * @throws {MatcherError} If the body is missing or is not a JSON object.
 */
function requireObject(body) {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw invalidRequest("The request body must be a JSON object.");
  }
  return body;
}

/**
 * Reads a country (user) or product id.
 *
 * @param {unknown} value - A whole number from 0 to MAX_ID, or a string of its digits.
 * @param {string} field - Name of the field, for the error message.
 * @returns {string} The id as a string of digits without leading zeros.
 * @throws {MatcherError} If the value is missing, not a whole number, or out of range.
 */
function parseId(value, field) {
  const text = typeof value === "number" ? String(value) : value;
  const isDigits = typeof text === "string" && ID_PATTERN.test(text.trim());
  const id = isDigits ? Number(text.trim()) : Number.NaN;
  if (!Number.isSafeInteger(id) || id > MAX_ID) {
    throw invalidRequest(`${field} must be a whole number from 0 to ${MAX_ID}, as a number or a string.`);
  }
  return String(id);
}

/**
 * Reads an id filter that the caller may leave out.
 *
 * @param {unknown} value - The query value, or undefined when the filter is not used.
 * @param {string} field - Name of the query parameter, for the error message.
 * @returns {string | undefined} The id, or undefined when the filter is not used.
 * @throws {MatcherError} If the value is not a valid id.
 */
function parseOptionalId(value, field) {
  return value === undefined ? undefined : parseId(value, field);
}

/**
 * Reads a status filter that the caller may leave out.
 *
 * @param {unknown} value - The query value, or undefined when the filter is not used.
 * @param {Readonly<Record<string, string>>} statuses - The statuses the filter accepts.
 * @returns {string | undefined} The status, or undefined when the filter is not used.
 * @throws {MatcherError} If the value is not one of the statuses.
 */
function parseOptionalStatus(value, statuses) {
  const allowedStatuses = Object.values(statuses);
  if (value !== undefined && !allowedStatuses.includes(value)) {
    throw invalidRequest(`status must be one of: ${allowedStatuses.join(", ")}.`);
  }
  return value;
}

/**
 * Reads the amount of an order or offer, or of a total.
 *
 * @param {unknown} value - The amount the caller sent.
 * @param {number} [minAmount=1] - Smallest amount allowed.
 * @returns {number} The amount.
 * @throws {MatcherError} If the value is not a whole number between minAmount and the largest amount.
 */
function parseAmount(value, minAmount = 1) {
  if (!Number.isInteger(value) || value < minAmount || value > MAX_AMOUNT) {
    throw invalidRequest(`amount must be a whole number between ${minAmount} and ${MAX_AMOUNT}.`);
  }
  return value;
}

/**
 * Reads the body of a request that places an order or an offer.
 *
 * @param {unknown} body - The parsed request body.
 * @returns {import("../services/matcherService.js").ListingRequest} The user, product and amount.
 * @throws {MatcherError} If the body or one of its fields is invalid.
 */
export function parseListingRequest(body) {
  const { userId, productId, amount } = requireObject(body);
  return {
    userId: parseOptionalId(userId, "userId"),
    productId: parseId(productId, "productId"),
    amount: parseAmount(amount),
  };
}

/**
 * Reads the body of a request that sets a country's total ordered or offered amount of a product.
 *
 * @param {unknown} body - The parsed request body.
 * @returns {import("../services/matcherService.js").ListingTotalRequest} The country, product and new total, which may be 0.
 * @throws {MatcherError} If the body or one of its fields is invalid.
 */
export function parseListingTotalRequest(body) {
  const { userId, productId, amount } = requireObject(body);
  return {
    userId: parseOptionalId(userId, "userId"),
    productId: parseId(productId, "productId"),
    amount: parseAmount(amount, 0),
  };
}

/**
 * Reads the body of a request that approves or rejects a deal.
 *
 * @param {unknown} body - The parsed request body, or undefined when the request has none.
 * @returns {string | undefined} The user the caller says answers the deal, or undefined when it names none.
 * @throws {MatcherError} If the body is not an object or its userId is invalid.
 */
export function parseDealAnswer(body) {
  return body === undefined ? undefined : parseOptionalId(requireObject(body).userId, "userId");
}

/**
 * Reads the query of a request that lists orders or offers.
 *
 * @param {Record<string, unknown>} query - The query parameters.
 * @returns {import("../services/matcherService.js").ListingFilter} The filters the caller set.
 * @throws {MatcherError} If a filter is invalid.
 */
export function parseListingFilter(query) {
  return {
    userId: parseOptionalId(query.userId, "userId"),
    productId: parseOptionalId(query.productId, "productId"),
    status: parseOptionalStatus(query.status, LISTING_STATUSES),
  };
}

/**
 * Reads the query of a request that lists deals.
 *
 * @param {Record<string, unknown>} query - The query parameters.
 * @returns {import("../services/matcherService.js").DealFilter} The filters the caller set.
 * @throws {MatcherError} If a filter is invalid.
 */
export function parseDealFilter(query) {
  return {
    userId: parseOptionalId(query.userId, "userId"),
    productId: parseOptionalId(query.productId, "productId"),
    status: parseOptionalStatus(query.status, DEAL_STATUSES),
  };
}

/**
 * Reads a password field.
 *
 * @param {unknown} value - The password the caller sent.
 * @param {string} field - Name of the field, for the error message.
 * @param {number} [minLength=1] - Fewest characters the password may have.
 * @returns {string} The password, unchanged.
 * @throws {MatcherError} If the value is not a string of minLength to MAX_PASSWORD_LENGTH characters.
 */
function parsePassword(value, field, minLength = 1) {
  if (typeof value !== "string" || value.length < minLength || value.length > MAX_PASSWORD_LENGTH) {
    throw invalidRequest(`${field} must be a string of ${minLength} to ${MAX_PASSWORD_LENGTH} characters.`);
  }
  return value;
}

/**
 * Reads whether the browser wants its session token in a cookie.
 *
 * @param {unknown} value - The useCookie field, or undefined when it is left out.
 * @returns {boolean} The choice; false when the field is left out.
 * @throws {MatcherError} If the value is not a boolean.
 */
function parseUseCookie(value) {
  if (value !== undefined && typeof value !== "boolean") {
    throw invalidRequest("useCookie must be true or false.");
  }
  return value === true;
}

/**
 * Reads the body of a sign-in request.
 *
 * @param {unknown} body - The parsed request body.
 * @returns {{countryId: string, password: string, useCookie: boolean}} The country, the password and whether the token goes in a cookie.
 * @throws {MatcherError} If the body or one of its fields is invalid.
 */
export function parseSignInRequest(body) {
  const { countryId, password, useCookie } = requireObject(body);
  return {
    countryId: parseId(countryId, "countryId"),
    password: parsePassword(password, "password"),
    useCookie: parseUseCookie(useCookie),
  };
}

/**
 * Reads the body of a request that changes a country's password.
 *
 * @param {unknown} body - The parsed request body.
 * @returns {{currentPassword: string, newPassword: string}} Both passwords, unchanged.
 * @throws {MatcherError} If the body is invalid or the new password is shorter than MIN_NEW_PASSWORD_LENGTH.
 */
export function parsePasswordChange(body) {
  const { currentPassword, newPassword } = requireObject(body);
  return {
    currentPassword: parsePassword(currentPassword, "currentPassword"),
    newPassword: parsePassword(newPassword, "newPassword", MIN_NEW_PASSWORD_LENGTH),
  };
}

/**
 * Reads the country id in the path of a screen data request.
 *
 * @param {unknown} value - The path parameter.
 * @returns {string} The country id.
 * @throws {MatcherError} If the value is not a whole-number id.
 */
export function parseCountryId(value) {
  return parseId(value, "countryId");
}
