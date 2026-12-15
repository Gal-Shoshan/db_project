/**
 * @file Express handlers that turn unknown routes and thrown errors into JSON error responses.
 */

import { ERROR_CODES, MatcherError } from "../errors.js";

const HTTP_BAD_REQUEST = 400;
const HTTP_INTERNAL_SERVER_ERROR = 500;

const UNREADABLE_BODY_MESSAGE = "The request body could not be read.";
const MESSAGE_BY_BODY_ERROR_TYPE = Object.freeze({
  "entity.parse.failed": "The request body is not valid JSON.",
  "entity.too.large": "The request body is too large.",
});

const STATUS_BY_ERROR_CODE = Object.freeze({
  [ERROR_CODES.INVALID_REQUEST]: HTTP_BAD_REQUEST,
  [ERROR_CODES.AMOUNT_TOO_LOW]: HTTP_BAD_REQUEST,
  [ERROR_CODES.NOT_A_DEAL_PARTY]: 403,
  [ERROR_CODES.NOT_FOUND]: 404,
  [ERROR_CODES.DEAL_NOT_PROPOSED]: 409,
  [ERROR_CODES.LISTING_NOT_OPEN]: 409,
  [ERROR_CODES.WRONG_CREDENTIALS]: 401,
  [ERROR_CODES.SESSION_EXPIRED]: 401,
  [ERROR_CODES.NOT_YOUR_COUNTRY]: 403,
});

/**
 * Writes an error response.
 *
 * @param {import("express").Response} response - The response to write.
 * @param {number} status - HTTP status code.
 * @param {{code: string, message: string}} error - The error code and the sentence for the caller.
 * @returns {void}
 */
function sendError(response, status, { code, message }) {
  response.status(status).json({ error: { code, message } });
}

/**
 * Returns whether an error came from a request body that could not be read.
 *
 * @param {unknown} error - The thrown error.
 * @returns {boolean} True for the errors of the JSON body parser, such as malformed JSON or a body that is too large; they carry their own HTTP status.
 */
function isBodyParserError(error) {
  const status = error?.status;
  return typeof error?.type === "string" && status >= HTTP_BAD_REQUEST && status < HTTP_INTERNAL_SERVER_ERROR;
}

/**
 * Answers a request to a path or method that the server does not have.
 *
 * @param {import("express").Request} request - The request.
 * @param {import("express").Response} response - The response to write.
 * @returns {void}
 */
export function handleUnknownRoute(request, response) {
  sendError(response, STATUS_BY_ERROR_CODE[ERROR_CODES.NOT_FOUND], {
    code: ERROR_CODES.NOT_FOUND,
    message: `There is no route ${request.method} ${request.path}.`,
  });
}

/**
 * Answers a request whose handling threw an error.
 *
 * Errors of the matcher keep their code and message. Any other error is
 * logged and answered without its details.
 *
 * @param {unknown} error - The thrown error.
 * @param {import("express").Request} request - The request.
 * @param {import("express").Response} response - The response to write.
 * @param {import("express").NextFunction} _next - Unused; Express recognizes an error handler by its four parameters.
 * @returns {void}
 */
export function handleError(error, request, response, _next) {
  if (error instanceof MatcherError) {
    sendError(response, STATUS_BY_ERROR_CODE[error.code], error);
    return;
  }
  if (isBodyParserError(error)) {
    sendError(response, error.status, {
      code: ERROR_CODES.INVALID_BODY,
      message: MESSAGE_BY_BODY_ERROR_TYPE[error.type] ?? UNREADABLE_BODY_MESSAGE,
    });
    return;
  }
  console.error(error);
  sendError(response, HTTP_INTERNAL_SERVER_ERROR, {
    code: ERROR_CODES.INTERNAL_ERROR,
    message: "The server could not handle the request.",
  });
}
