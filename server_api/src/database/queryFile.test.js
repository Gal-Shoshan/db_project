/**
 * @file Tests for reading named SQL queries from a query file, and for the clear errors on a missing or broken file.
 */

import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { parseQueryFile, readQueryFile } from "./queryFile.js";

const FILE_PATH = "queries.sql";

describe("parseQueryFile", () => {
  it("reads each query's SQL by name, without comments, blank lines or the final semicolon", () => {
    const text = [
      "-- ===== Things =====",
      "",
      "-- name: listThings",
      "-- Lists the things.",
      "SELECT",
      "    ThingID",
      "FROM Things;",
      "",
      "-- name: countThings",
      "-- Counts the things.",
      "SELECT COUNT(*) AS Total",
      "FROM Things;",
    ].join("\r\n");

    assert.deepEqual(
      parseQueryFile(text, FILE_PATH),
      new Map([
        ["listThings", "SELECT\n    ThingID\nFROM Things"],
        ["countThings", "SELECT COUNT(*) AS Total\nFROM Things"],
      ]),
    );
  });

  it("refuses a name used twice, with both lines", () => {
    const text = "-- name: listThings\nSELECT 1;\n\n-- name: listThings\nSELECT 2;";

    assert.throws(() => parseQueryFile(text, FILE_PATH), {
      name: "QueryFileError",
      message: 'queries.sql, line 4: the query name "listThings" is already used on line 1.',
    });
  });

  it("refuses a name with no SQL under it", () => {
    const text = "-- name: listThings\n-- Lists the things.\n\n-- name: countThings\nSELECT 1;";

    assert.throws(() => parseQueryFile(text, FILE_PATH), {
      name: "QueryFileError",
      message: 'queries.sql, line 1: the query "listThings" has no SQL.',
    });
  });

  it("refuses SQL before the first name", () => {
    assert.throws(() => parseQueryFile("-- Things\nSELECT 1;\n-- name: listThings\nSELECT 2;", FILE_PATH), {
      name: "QueryFileError",
      message: 'queries.sql, line 2: SQL comes before the first "-- name:" line.',
    });
  });

  it("refuses a name that is not one word", () => {
    assert.throws(() => parseQueryFile("-- name: list things\nSELECT 1;", FILE_PATH), {
      name: "QueryFileError",
      message: 'queries.sql, line 1: the query name "list things" must be one word of letters, digits and underscores.',
    });
  });
});

describe("readQueryFile", () => {
  it("says which query file is missing", () => {
    const missingPath = join(tmpdir(), "no-such-query-folder", "queries.sql");

    assert.throws(() => readQueryFile(missingPath), {
      name: "QueryFileError",
      message: `The query file ${missingPath} is missing.`,
    });
  });
});
