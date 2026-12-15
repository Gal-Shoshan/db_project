/**
 * @file Opens the MySQL connection pool that the database service runs its queries on.
 */

import mysql from "mysql2/promise";

const CONNECTION_LIMIT = 10;

/**
 * Creates a connection pool for the database.
 *
 * Times are read and written in UTC, and SUM and AVG results come back as
 * numbers rather than decimal strings.
 *
 * @param {import("../config.js").DatabaseConfig} databaseConfig - Where the database is and how to sign in.
 * @returns {import("mysql2/promise").Pool} The pool; it connects on first use.
 */
export function createConnectionPool(databaseConfig) {
  return mysql.createPool({
    ...databaseConfig,
    connectionLimit: CONNECTION_LIMIT,
    timezone: "Z",
    decimalNumbers: true,
  });
}
