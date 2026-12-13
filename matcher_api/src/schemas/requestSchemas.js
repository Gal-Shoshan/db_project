/**
 * @file Checks the data of incoming requests and turns it into the values the service expects.
 */

import { ERROR_CODES, MatcherError } from "../errors.js";
import { DEAL_STATUSES } from "../models/deal.js";
import { LISTING_STATUSES } from "../models/listing.js";

const MAX_ID_LENGTH = 64;
const MAX_AMOUNT = 1_000_000_000_000;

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
 * Reads a user or product id.
 *
 * @param {unknown} value - A non-empty string, or a whole number that is 0 or more.
 * @param {string} field - Name of the field, for the error message.
 * @returns {string} The id as a string without surrounding spaces.
 * @throws {MatcherError} If the value is missing, empty, too long or of another type.
 */
function parseId(value, field) {
  const isWholeNumber = Number.isSafeInteger(value) && value >= 0;
  const text = isWholeNumber ? String(value) : value;
  if (typeof text !== "string" || text.trim() === "" || text.trim().length > MAX_ID_LENGTH) {
    throw invalidRequest(
      `${field} must be a non-empty string of at most ${MAX_ID_LENGTH} characters, or a whole number.`,
    );
  }
  return text.trim();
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
 * Reads the amount of an order or offer.
 *
 * @param {unknown} value - The amount the caller sent.
 * @returns {number} The amount.
 * @throws {MatcherError} If the value is not a whole number between 1 and the largest amount.
 */
function parseAmount(value) {
  if (!Number.isInteger(value) || value < 1 || value > MAX_AMOUNT) {
    throw invalidRequest(`amount must be a whole number between 1 and ${MAX_AMOUNT}.`);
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
    userId: parseId(userId, "userId"),
    productId: parseId(productId, "productId"),
    amount: parseAmount(amount),
  };
}

/**
 * Reads the body of a request that approves or rejects a deal.
 *
 * @param {unknown} body - The parsed request body.
 * @returns {string} The user who answers the deal.
 * @throws {MatcherError} If the body or its userId is invalid.
 */
export function parseDealAnswer(body) {
  return parseId(requireObject(body).userId, "userId");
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
 * @returns {import("../repositories/tradeStore.js").DealQuery} The filters the caller set.
 * @throws {MatcherError} If a filter is invalid.
 */
export function parseDealFilter(query) {
  return {
    userId: parseOptionalId(query.userId, "userId"),
    productId: parseOptionalId(query.productId, "productId"),
    status: parseOptionalStatus(query.status, DEAL_STATUSES),
  };
}
