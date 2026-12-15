/**
 * @file Tests for the round flag icon: the country's flag, or a neutral circle for an unknown country.
 */

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import CountryFlag from "./CountryFlag.jsx";

describe("CountryFlag", () => {
  it("shows the square flag file of the country, as a decorative image", () => {
    const { container } = render(<CountryFlag countryId="9" />);
    const flag = container.firstChild;

    expect(flag.tagName).toBe("IMG");
    expect(flag.getAttribute("src")).toMatch(/flag-icons\/flags\/1x1\/ar\.svg/);
    expect(flag).toHaveAttribute("alt", "");
    expect(flag).toHaveAttribute("data-flag", "ar");
  });

  it("shows a neutral circle for a country without a known flag", () => {
    const { container } = render(<CountryFlag countryId="999999" />);

    expect(container.firstChild.tagName).toBe("SPAN");
    expect(container.firstChild).toHaveAttribute("data-flag", "none");
  });
});
