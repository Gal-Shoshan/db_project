/**
 * @file Tests for the shop's sample products and product codes.
 */

import { describe, expect, it } from "vitest";
import { CURRENT_USER } from "@/features/users/users.js";
import { MAX_SAMPLE_STOCK, SAMPLE_SHOP_PRODUCT_COUNT, SAMPLE_SHOP_PRODUCTS } from "./sampleShopProducts.js";
import { formatShopProductId } from "./shopProducts.js";

describe("SAMPLE_SHOP_PRODUCTS", () => {
  it("has 24 products of the user's shop with their own codes", () => {
    expect(SAMPLE_SHOP_PRODUCTS).toHaveLength(SAMPLE_SHOP_PRODUCT_COUNT);
    SAMPLE_SHOP_PRODUCTS.forEach((product, index) => {
      expect(product.id).toBe(`S${String(index + 1).padStart(4, "0")}`);
      expect(product.sellerId).toBe(CURRENT_USER.id);
    });
  });

  it("is available exactly when its quantity in stock is above 0, and some products start unavailable", () => {
    SAMPLE_SHOP_PRODUCTS.forEach((product) => {
      expect(product.inStock).toBe(product.stock > 0);
      expect(product.stock).toBeGreaterThanOrEqual(0);
      expect(product.stock).toBeLessThanOrEqual(MAX_SAMPLE_STOCK);
    });
    expect(SAMPLE_SHOP_PRODUCTS.some((product) => product.stock === 0)).toBe(true);
    expect(SAMPLE_SHOP_PRODUCTS.some((product) => product.stock > 0)).toBe(true);
  });
});

describe("formatShopProductId", () => {
  it("formats codes with four digits", () => {
    expect(formatShopProductId(7)).toBe("S0007");
  });
});
