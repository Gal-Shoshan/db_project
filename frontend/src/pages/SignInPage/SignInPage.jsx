/**
 * @file Sign-in page: country and password form that the server checks before opening the personal area.
 */

import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { fetchCountries, signInCountry } from "@/api/serverApi.js";
import { useAuth } from "@/auth/useAuth.js";
import AuthForm from "@/components/AuthForm/AuthForm.jsx";
import ComboBox from "@/components/ComboBox/ComboBox.jsx";
import FormField from "@/components/FormField/FormField.jsx";
import { APP_NAME } from "@/constants/app.js";
import { COOKIE_CONSENT } from "@/features/cookie-consent/cookieConsent.js";
import { useCookieConsent } from "@/features/cookie-consent/useCookieConsent.js";
import { useDocumentTitle } from "@/hooks/useDocumentTitle.js";
import { LOAD_STATUSES, useServerData } from "@/hooks/useServerData.js";
import { ROUTES } from "@/routes/paths.js";
import { findCountryByName, validateSignIn } from "./validateSignIn.js";

const SIGNING_IN_MESSAGE = "Signing in…";

/**
 * Renders the sign-in form: a country picked from the list and its password.
 *
 * The country list comes from the server and narrows to the countries whose
 * name starts with the typed text. When both fields are valid, the server
 * checks the password; a right one starts a session for the country and
 * opens the personal area, and a wrong one is reported under the form.
 *
 * The session token goes in a cookie only when the user accepted cookies.
 * A user who is already signed in is sent to the personal area. After an
 * expired session, the page opens with the message it was given.
 *
 * @returns {JSX.Element | null} The sign-in page, a redirect, or nothing while the session is being restored.
 */
export default function SignInPage() {
  useDocumentTitle("Sign in");
  const [countryText, setCountryText] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const location = useLocation();
  const [statusMessage, setStatusMessage] = useState(location.state?.notice ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { user, isRestoring, signIn } = useAuth();
  const { consent } = useCookieConsent();
  const navigate = useNavigate();
  const countries = useServerData(fetchCountries);
  const { reload: loadCountries } = countries;

  useEffect(() => {
    loadCountries();
  }, [loadCountries]);

  const countryList = countries.data ?? [];
  const countryHint = {
    [LOAD_STATUSES.LOADING]: "Loading the countries…",
    [LOAD_STATUSES.FAILED]: `The countries could not be loaded: ${countries.errorMessage}`,
    [LOAD_STATUSES.READY]: "The country you import and export for. Type its first letters, then pick it from the list.",
  }[countries.status];

  /**
   * Shows an error under each invalid field, or asks the server to check the password and opens the personal area.
   *
   * @param {import("react").FormEvent<HTMLFormElement>} event - Submit event of the form.
   * @returns {Promise<void>}
   */
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }
    const formErrors = validateSignIn({ countryText, password }, countryList);
    setErrors(formErrors);
    setStatusMessage("");
    if (Object.keys(formErrors).length > 0) {
      return;
    }
    setIsSubmitting(true);
    setStatusMessage(SIGNING_IN_MESSAGE);
    try {
      const country = await signInCountry({
        countryId: findCountryByName(countryList, countryText).id,
        password,
        useCookie: consent === COOKIE_CONSENT.ACCEPTED,
      });
      signIn(country);
      navigate(ROUTES.personalArea, { replace: true });
    } catch (error) {
      setStatusMessage(error.message);
      setIsSubmitting(false);
    }
  };

  if (isRestoring) {
    return null;
  }
  if (user) {
    return <Navigate to={ROUTES.personalArea} replace />;
  }

  return (
    <AuthForm
      title="Sign in"
      subtitle={`Welcome back to ${APP_NAME}.`}
      submitLabel="Sign in"
      onSubmit={handleSubmit}
      noValidate
      statusMessage={statusMessage}
    >
      <ComboBox
        label="Country"
        name="country"
        options={countryList.map((country) => country.name)}
        value={countryText}
        onValueChange={setCountryText}
        emptyMessage="No country starts with that text."
        hint={countryHint}
        error={errors.country}
      />
      <FormField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        error={errors.password}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
    </AuthForm>
  );
}
