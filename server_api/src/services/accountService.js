/**
 * @file Signs countries in and changes their passwords, checking each password against the stored hash.
 */

import { ERROR_CODES, MatcherError } from "../errors.js";
import { hashPassword, verifyPassword } from "./passwords.js";

const WRONG_CREDENTIALS_MESSAGE = "The country or the password is wrong.";
const WRONG_CURRENT_PASSWORD_MESSAGE = "The current password is wrong.";
const SESSION_COUNTRY_GONE_MESSAGE = "The country of this session can no longer sign in. Please sign in again.";

/**
 * Checks and changes the countries' passwords through the DB service.
 */
export class AccountService {
  #db;

  /**
   * Creates the service.
   *
   * @param {import("../database/dbService.js").DbService} db - The database service.
   */
  constructor(db) {
    this.#db = db;
  }

  /**
   * Returns the country's password row when the password matches its stored hash.
   *
   * @param {string} countryId - The country.
   * @param {string} password - The password the user typed.
   * @returns {Promise<Record<string, any> | null>} The row, or null for an unknown country or a wrong password.
   */
  async #findMatchingRow(countryId, password) {
    const row = await this.#db.findCountryPassword(countryId);
    const isMatch = row !== undefined && (await verifyPassword(password, row.PasswordHash));
    return isMatch ? row : null;
  }

  /**
   * Returns the country when the password matches its stored hash.
   *
   * An unknown country and a wrong password get the same error, so the
   * answer does not tell which of the two was wrong.
   *
   * @param {{countryId: string, password: string}} request - The country and the password the user typed.
   * @returns {Promise<{id: string, name: string}>} The signed-in country.
   * @throws {MatcherError} If the country has no password or the password is wrong.
   */
  async signIn({ countryId, password }) {
    const row = await this.#findMatchingRow(countryId, password);
    if (row === null) {
      throw new MatcherError(ERROR_CODES.WRONG_CREDENTIALS, WRONG_CREDENTIALS_MESSAGE);
    }
    return { id: String(row.CountryID), name: row.CountryName };
  }

  /**
   * Returns the signed-in country of a session, without its password hash.
   *
   * @param {string} countryId - The country the session token names.
   * @returns {Promise<{id: string, name: string}>} The country.
   * @throws {MatcherError} With the code session_expired if the country no longer has a password row.
   */
  async findCountry(countryId) {
    const row = await this.#db.findCountryPassword(countryId);
    if (row === undefined) {
      throw new MatcherError(ERROR_CODES.SESSION_EXPIRED, SESSION_COUNTRY_GONE_MESSAGE);
    }
    return { id: String(row.CountryID), name: row.CountryName };
  }

  /**
   * Stores a new password for a country after checking its current one.
   *
   * The new password is hashed with a new random salt. The update changes
   * only this country's row, and only while it still holds the hash that was
   * checked, so a change made at the same moment is not overwritten.
   *
   * @param {{countryId: string, currentPassword: string, newPassword: string}} request - The country and both passwords, as typed.
   * @returns {Promise<{id: string, name: string}>} The country whose password changed.
   * @throws {MatcherError} If the current password is wrong, or the row changed since it was checked.
   */
  async changePassword({ countryId, currentPassword, newPassword }) {
    const row = await this.#findMatchingRow(countryId, currentPassword);
    const isUpdated =
      row !== null && (await this.#db.updatePasswordHash(countryId, row.PasswordHash, await hashPassword(newPassword)));
    if (!isUpdated) {
      throw new MatcherError(ERROR_CODES.WRONG_CREDENTIALS, WRONG_CURRENT_PASSWORD_MESSAGE);
    }
    return { id: String(row.CountryID), name: row.CountryName };
  }
}
