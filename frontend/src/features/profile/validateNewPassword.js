/**
 * @file Set password form checks: the current password filled in, a new password long enough, and the same new password twice.
 */

export const MIN_NEW_PASSWORD_LENGTH = 8;
export const CURRENT_PASSWORD_REQUIRED_MESSAGE = "Enter your current password.";
export const NEW_PASSWORD_TOO_SHORT_MESSAGE = `The new password must be at least ${MIN_NEW_PASSWORD_LENGTH} characters.`;
export const NEW_PASSWORDS_DIFFER_MESSAGE = "The new passwords don't match.";

/**
 * Returns the set password form's errors keyed by field name; an empty object means the form is valid.
 *
 * @param {{currentPassword: string, newPassword: string, confirmPassword: string}} values - Current form values.
 * @returns {Record<string, string>} Error message of each invalid field.
 */
export function validateNewPassword({ currentPassword, newPassword, confirmPassword }) {
  const errors = {};
  if (currentPassword === "") {
    errors.currentPassword = CURRENT_PASSWORD_REQUIRED_MESSAGE;
  }
  if (newPassword.length < MIN_NEW_PASSWORD_LENGTH) {
    errors.newPassword = NEW_PASSWORD_TOO_SHORT_MESSAGE;
  }
  if (confirmPassword !== newPassword) {
    errors.confirmPassword = NEW_PASSWORDS_DIFFER_MESSAGE;
  }
  return errors;
}
