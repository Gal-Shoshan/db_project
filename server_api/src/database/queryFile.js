/**
 * @file Reads the server's named SQL queries from a query file such as queries.sql.
 *
 * A query starts at a `-- name: <name>` line and holds the SQL lines up to the
 * next one. Other comment lines and blank lines are left out, and so is the
 * semicolon that ends the query.
 */

import { readFileSync } from "node:fs";

const NAME_LINE_PATTERN = /^--\s*name:(?<name>.*)$/;
const QUERY_NAME_PATTERN = /^\w+$/;
const COMMENT_PREFIX = "--";
const LINE_BREAK_PATTERN = /\r?\n/;
const FINAL_SEMICOLON_PATTERN = /;\s*$/;
const MISSING_FILE_CODE = "ENOENT";

/**
 * A query file that is missing or breaks the file's rules.
 */
export class QueryFileError extends Error {
  /**
   * Creates the error.
   *
   * @param {string} message - What is wrong, and where.
   * @param {ErrorOptions} [options] - The error that caused it, if any.
   */
  constructor(message, options) {
    super(message, options);
    this.name = "QueryFileError";
  }
}

/**
 * A query while its lines are being read.
 *
 * @typedef {object} QueryDraft
 * @property {string} name - The name on its `-- name:` line.
 * @property {number} lineNumber - The line its name is on, counted from 1.
 * @property {string[]} sqlLines - Its SQL lines so far.
 */

/**
 * Tells whether a line holds SQL, rather than a comment or nothing.
 *
 * @param {string} trimmedLine - The line, without the spaces around it.
 * @returns {boolean} Whether the line holds SQL.
 */
const isSqlLine = (trimmedLine) => trimmedLine !== "" && !trimmedLine.startsWith(COMMENT_PREFIX);

/**
 * Splits a query file's text into one draft per `-- name:` line.
 *
 * @param {string} text - The file's text.
 * @param {string} filePath - The file, for the error message.
 * @returns {QueryDraft[]} The drafts, in the file's order.
 * @throws {QueryFileError} If SQL comes before the first `-- name:` line.
 */
function splitIntoDrafts(text, filePath) {
  const drafts = [];
  for (const [index, line] of text.split(LINE_BREAK_PATTERN).entries()) {
    const trimmedLine = line.trim();
    const nameMatch = NAME_LINE_PATTERN.exec(trimmedLine);
    if (nameMatch !== null) {
      drafts.push({ name: nameMatch.groups.name.trim(), lineNumber: index + 1, sqlLines: [] });
    } else if (isSqlLine(trimmedLine)) {
      if (drafts.length === 0) {
        throw new QueryFileError(`${filePath}, line ${index + 1}: SQL comes before the first "-- name:" line.`);
      }
      drafts.at(-1).sqlLines.push(line.trimEnd());
    }
  }
  return drafts;
}

/**
 * Checks that a draft has a one-word name that no earlier query uses, and some SQL.
 *
 * @param {QueryDraft} draft - The draft.
 * @param {Map<string, number>} nameLineNumbers - The line of each name read before it.
 * @param {string} filePath - The file, for the error messages.
 * @throws {QueryFileError} If the name is not one word, is already used, or has no SQL under it.
 */
function checkDraft(draft, nameLineNumbers, filePath) {
  const place = `${filePath}, line ${draft.lineNumber}`;
  if (!QUERY_NAME_PATTERN.test(draft.name)) {
    throw new QueryFileError(
      `${place}: the query name "${draft.name}" must be one word of letters, digits and underscores.`,
    );
  }
  if (nameLineNumbers.has(draft.name)) {
    throw new QueryFileError(
      `${place}: the query name "${draft.name}" is already used on line ${nameLineNumbers.get(draft.name)}.`,
    );
  }
  if (draft.sqlLines.length === 0) {
    throw new QueryFileError(`${place}: the query "${draft.name}" has no SQL.`);
  }
}

/**
 * Collects the queries of a query file's text, by name.
 *
 * @param {string} text - The file's text.
 * @param {string} filePath - The file, for the error messages.
 * @returns {Map<string, string>} Each query's SQL, by name, without its final semicolon.
 * @throws {QueryFileError} If SQL comes before the first name, a name is not one word or is used twice, or a query has no SQL.
 */
export function parseQueryFile(text, filePath) {
  const queries = new Map();
  const nameLineNumbers = new Map();
  for (const draft of splitIntoDrafts(text, filePath)) {
    checkDraft(draft, nameLineNumbers, filePath);
    nameLineNumbers.set(draft.name, draft.lineNumber);
    queries.set(draft.name, draft.sqlLines.join("\n").replace(FINAL_SEMICOLON_PATTERN, ""));
  }
  return queries;
}

/**
 * Reads a file's text.
 *
 * @param {string} filePath - The file.
 * @returns {string} Its text.
 * @throws {QueryFileError} If there is no file at the path.
 */
function readText(filePath) {
  try {
    return readFileSync(filePath, "utf8");
  } catch (error) {
    if (error.code === MISSING_FILE_CODE) {
      throw new QueryFileError(`The query file ${filePath} is missing.`, { cause: error });
    }
    throw error;
  }
}

/**
 * Reads a query file and collects its queries, by name.
 *
 * @param {string} filePath - The query file.
 * @returns {Map<string, string>} Each query's SQL, by name, without its final semicolon.
 * @throws {QueryFileError} If the file is missing or breaks the file's rules.
 */
export function readQueryFile(filePath) {
  return parseQueryFile(readText(filePath), filePath);
}
