/**
 * @file Sign-in form checks: a country picked from the list and a password filled in.
 */

export const COUNTRY_REQUIRED_MESSAGE = "Choose your country.";
export const COUNTRY_NOT_IN_LIST_MESSAGE = "Choose a country from the list.";
export const PASSWORD_REQUIRED_MESSAGE = "Enter your password.";

/**
 * Returns whether a field value is empty or holds only spaces.
 *
 * @param {string} value - Field value.
 * @returns {boolean} True when the value has no visible characters.
 */
const isBlank = (value) => value.trim() === "";

/**
 * Returns the country whose name is the typed text, ignoring upper and lower case and spaces around it.
 *
 * @param {ReadonlyArray<{id: string, name: string}>} countries - The countries to choose from.
 * @param {string} countryText - Text in the country box.
 * @returns {{id: string, name: string} | undefined} The country, or undefined when no country has that name.
 */
export function findCountryByName(countries, countryText) {
  const name = countryText.trim().toLocaleLowerCase();
  return countries.find((country) => country.name.toLocaleLowerCase() === name);
}

/**
 * Returns the sign-in form's errors keyed by field name; an empty object means the form is valid.
 *
 * @param {{countryText: string, password: string}} values - Current form values.
 * @param {ReadonlyArray<{id: string, name: string}>} countries - The countries to choose from.
 * @returns {Record<string, string>} Error message of each invalid field.
 */
export function validateSignIn({ countryText, password }, countries) {
  const errors = {};
  if (isBlank(countryText)) {
    errors.country = COUNTRY_REQUIRED_MESSAGE;
  } else if (findCountryByName(countries, countryText) === undefined) {
    errors.country = COUNTRY_NOT_IN_LIST_MESSAGE;
  }
  if (isBlank(password)) {
    errors.password = PASSWORD_REQUIRED_MESSAGE;
  }
  return errors;
}
