/**
 * @file Set password form: current password, new password and its confirmation, checked by the server.
 */

import { useId, useState } from "react";
import { changePassword } from "@/api/serverApi.js";
import Button from "@/components/Button/Button.jsx";
import FormField from "@/components/FormField/FormField.jsx";
import { validateNewPassword } from "@/features/profile/validateNewPassword.js";
import styles from "./SetPasswordForm.module.css";

const HTTP_UNAUTHORIZED = 401;
const EMPTY_VALUES = Object.freeze({ currentPassword: "", newPassword: "", confirmPassword: "" });
const SUCCESS_MESSAGE = "Your password has been changed.";

/**
 * Renders the form that changes the signed-in country's password.
 *
 * The length and the match of the new passwords are checked before
 * anything is sent. The server checks the current password; a wrong one is
 * shown under its field. After a change the fields are cleared, their text
 * is hidden again, and a success message is announced.
 *
 * @param {object} props - Form props.
 * @param {string} props.countryId - The signed-in country.
 * @returns {JSX.Element} The form.
 */
export default function SetPasswordForm({ countryId }) {
  const [values, setValues] = useState(EMPTY_VALUES);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [clearCount, setClearCount] = useState(0);
  const titleId = useId();

  /**
   * Stores the changed field's value under the field's name.
   *
   * @param {import("react").ChangeEvent<HTMLInputElement>} event - Change event of a password field.
   */
  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
  };

  /**
   * Shows the errors of the form, or asks the server to change the password and reports the result.
   *
   * @param {import("react").FormEvent<HTMLFormElement>} event - Submit event of the form.
   * @returns {Promise<void>}
   */
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }
    const formErrors = validateNewPassword(values);
    setErrors(formErrors);
    setStatus(null);
    if (Object.keys(formErrors).length > 0) {
      return;
    }
    setIsSubmitting(true);
    try {
      await changePassword(countryId, values);
      setValues(EMPTY_VALUES);
      setClearCount((count) => count + 1);
      setStatus({ isError: false, text: SUCCESS_MESSAGE });
    } catch (error) {
      if (error.status === HTTP_UNAUTHORIZED) {
        setErrors({ currentPassword: error.message });
      } else {
        setStatus({ isError: true, text: error.message });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate aria-labelledby={titleId}>
      <h3 id={titleId} className={styles.title}>
        Set password
      </h3>
      <FormField
        key={`currentPassword-${clearCount}`}
        label="Current password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        error={errors.currentPassword}
        value={values.currentPassword}
        onChange={handleChange}
      />
      <FormField
        key={`newPassword-${clearCount}`}
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        error={errors.newPassword}
        value={values.newPassword}
        onChange={handleChange}
      />
      <FormField
        key={`confirmPassword-${clearCount}`}
        label="Confirm new password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        error={errors.confirmPassword}
        value={values.confirmPassword}
        onChange={handleChange}
      />
      <Button type="submit" fullWidth disabled={isSubmitting}>
        Set password
      </Button>
      <div role="status">
        {status && <p className={status.isError ? styles.failure : styles.success}>{status.text}</p>}
      </div>
    </form>
  );
}
