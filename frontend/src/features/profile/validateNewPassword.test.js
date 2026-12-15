/**
 * @file Tests for the set password form checks.
 */

import { describe, expect, it } from "vitest";
import {
  CURRENT_PASSWORD_REQUIRED_MESSAGE,
  NEW_PASSWORD_TOO_SHORT_MESSAGE,
  NEW_PASSWORDS_DIFFER_MESSAGE,
  validateNewPassword,
} from "./validateNewPassword.js";

describe("validateNewPassword", () => {
  it("accepts a current password and the same new password of 8 characters twice", () => {
    expect(validateNewPassword({ currentPassword: "old", newPassword: "12345678", confirmPassword: "12345678" })).toEqual(
      {},
    );
  });

  it("refuses a new password of 7 characters", () => {
    expect(validateNewPassword({ currentPassword: "old", newPassword: "1234567", confirmPassword: "1234567" })).toEqual({
      newPassword: NEW_PASSWORD_TOO_SHORT_MESSAGE,
    });
  });

  it("refuses new passwords that differ, and an empty current password", () => {
    expect(validateNewPassword({ currentPassword: "", newPassword: "12345678", confirmPassword: "12345679" })).toEqual({
      currentPassword: CURRENT_PASSWORD_REQUIRED_MESSAGE,
      confirmPassword: NEW_PASSWORDS_DIFFER_MESSAGE,
    });
  });
});
