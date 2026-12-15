/**
 * @file Tests that the DB service takes its SQL from queries.sql: every query it needs is there, and each function runs one of them.
 *
 * They need no database: a stand-in connection records the SQL it is sent.
 */

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, describe, it } from "node:test";
import { createConnectionDbService, loadQueries } from "./dbService.js";
import { readQueryFile } from "./queryFile.js";

const QUERY_FILE_PATH = fileURLToPath(new URL("queries.sql", import.meta.url));
const SAMPLE_ROW = Object.freeze({ NextID: 1, NextPosition: 1, Amount: 0 });
const temporaryFolder = mkdtempSync(join(tmpdir(), "db-service-test-"));

/**
 * A stand-in for a database connection that records every statement it is sent.
 */
class RecordingConnection {
  sentSql = [];

  /**
   * Records a prepared statement and answers with one sample row.
   *
   * @param {string} sql - The statement.
   * @returns {Promise<[Array<Record<string, number>>]>} The sample row.
   */
  async execute(sql) {
    this.sentSql.push(sql);
    return [[SAMPLE_ROW]];
  }

  /**
   * Records a plain statement.
   *
   * @param {string} sql - The statement.
   * @returns {Promise<[[]]>} No rows.
   */
  async query(sql) {
    this.sentSql.push(sql);
    return [[]];
  }
}

after(() => {
  rmSync(temporaryFolder, { recursive: true, force: true });
});

describe("loadQueries", () => {
  it("reads every query the DB service runs, and nothing else, from queries.sql", () => {
    const queries = loadQueries();

    assert.deepEqual(Object.keys(queries).sort(), [...readQueryFile(QUERY_FILE_PATH).keys()].sort());
  });

  it("names the queries the file lacks", () => {
    const filePath = join(temporaryFolder, "queries.sql");
    writeFileSync(filePath, "-- name: listCountries\n-- Lists the countries.\nSELECT CountryID FROM Countries;\n");

    assert.throws(() => loadQueries(filePath), {
      name: "QueryFileError",
      message: /^The query file .+ has no query named findCountryPassword, updatePasswordHash, listProducts, /,
    });
  });
});

describe("createConnectionDbService", () => {
  it("runs a query from queries.sql in every function, and every query of the file in some function", async () => {
    const queries = loadQueries();
    const connection = new RecordingConnection();
    const db = createConnectionDbService(connection, queries);

    for (const [name, queryFunction] of Object.entries(db)) {
      if (name !== "transaction") {
        await queryFunction({});
      }
    }
    await db.transaction(async () => {});
    await assert.rejects(
      db.transaction(async () => {
        throw new Error("The work failed.");
      }),
    );

    assert.deepEqual(new Set(connection.sentSql), new Set(Object.values(queries)));
  });
});
