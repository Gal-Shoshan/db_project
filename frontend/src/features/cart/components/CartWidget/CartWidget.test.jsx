/**
 * @file Tests for the cart as a user sees it: where it shows, adding purchases again, the open cart, Clear and Order.
 */

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MAX_QUANTITY_PER_PRODUCT } from "@/features/cart/cartLines.js";
import { SAMPLE_PRODUCTS } from "@/features/catalog/sampleProducts.js";
import { FIRST_NEW_ORDER_NUMBER } from "@/features/orders/sampleOrders.js";
import { SAMPLE_PENDING_ORDERS } from "@/features/orders/samplePendingOrders.js";
import { SAMPLE_PURCHASES } from "@/features/orders/samplePurchases.js";
import { getSeller } from "@/features/sellers/sellers.js";
import { ROUTES } from "@/routes/paths.js";
import { renderApp } from "@/test/renderApp.jsx";
import { signInThroughForm } from "@/test/signInThroughForm.js";
import { formatCurrency } from "@/utils/formatters.js";

const PRODUCTS_BY_ID = new Map(SAMPLE_PRODUCTS.map((product) => [product.id, product]));
const NEXT_ORDER_NUMBER = FIRST_NEW_ORDER_NUMBER;

/**
 * Returns whether every product of a purchase can be ordered now, below the per-product limit.
 *
 * @param {import("@/features/orders/samplePurchases.js").Purchase} purchase - The purchase.
 * @returns {boolean} True when every product is in stock and can take one more unit.
 */
const canAddFully = (purchase) =>
  purchase.items.every(
    (item) => PRODUCTS_BY_ID.get(item.productId).inStock && item.quantity < MAX_QUANTITY_PER_PRODUCT,
  );

const ADDABLE_PURCHASES = SAMPLE_PURCHASES.filter(canAddFully);
const FIRST_PURCHASE = ADDABLE_PURCHASES[0];
const OTHER_SELLER_PURCHASE = ADDABLE_PURCHASES.find((purchase) => purchase.sellerId !== FIRST_PURCHASE.sellerId);
const FIRST_ITEM = FIRST_PURCHASE.items[0];

/**
 * Returns the number of units in a purchase.
 *
 * @param {import("@/features/orders/samplePurchases.js").Purchase} purchase - The purchase.
 * @returns {number} The units.
 */
const unitsOf = (purchase) => purchase.items.reduce((total, item) => total + item.quantity, 0);

/**
 * Returns what a purchase's products cost at today's catalog prices.
 *
 * @param {import("@/features/orders/samplePurchases.js").Purchase} purchase - The purchase.
 * @returns {number} The total in dollars.
 */
const todaysTotalOf = (purchase) =>
  purchase.items.reduce((total, item) => total + PRODUCTS_BY_ID.get(item.productId).price * item.quantity, 0);

/**
 * Returns the top bar of the personal area.
 *
 * @returns {HTMLElement} The navigation region of the personal area.
 */
const personalAreaBar = () => screen.getByRole("navigation", { name: "Personal area" });

/**
 * Picks a mode in the top bar.
 *
 * @param {import("@testing-library/user-event").UserEvent} user - User-event session.
 * @param {string} modeLabel - Visible label of the mode, for example "Import".
 * @returns {Promise<void>} Resolves once the mode is clicked.
 */
const chooseMode = (user, modeLabel) => user.click(within(personalAreaBar()).getByRole("radio", { name: modeLabel }));

/**
 * Signs in through the form and opens the Import mode, whose pages show the cart.
 *
 * @returns {Promise<{user: import("@testing-library/user-event").UserEvent}>} The user-event session.
 */
async function openImportMode() {
  const { user } = renderApp(ROUTES.signIn);
  await signInThroughForm(user);
  await chooseMode(user, "Import");
  return { user };
}

/**
 * Opens the Purchases page and puts the products of each given purchase in the cart.
 *
 * @param {import("@testing-library/user-event").UserEvent} user - User-event session.
 * @param {...import("@/features/orders/samplePurchases.js").Purchase} purchases - The purchases to add.
 * @returns {Promise<void>} Resolves once every purchase is added.
 */
async function addPurchasesToCart(user, ...purchases) {
  const importOptions = screen.getByRole("navigation", {
    name: "Import options",
  });
  await user.click(within(importOptions).getByRole("link", { name: "Purchases" }));
  for (const purchase of purchases) {
    await user.click(
      screen.getByRole("button", {
        name: `Add to cart the products of order ${purchase.id}`,
      }),
    );
  }
}

/**
 * Returns the cart window, or null when it is not shown.
 *
 * @returns {HTMLElement | null} The cart region.
 */
const queryCart = () => screen.queryByRole("complementary", { name: "Cart" });

/**
 * Returns the button that opens and closes the cart.
 *
 * @returns {HTMLElement} The cart's top-row button.
 */
const cartToggle = () => within(queryCart()).getByRole("button", { name: /^Cart,/ });

/**
 * Returns the open cart's panel.
 *
 * @returns {HTMLElement} The panel with the cart items.
 */
const cartPanel = () => screen.getByRole("region", { name: "Cart items" });

describe("Cart", () => {
  it("shows only in the Import mode, on both of its pages", async () => {
    const { user } = renderApp(ROUTES.signIn);
    await signInThroughForm(user);
    expect(queryCart()).not.toBeInTheDocument();

    await chooseMode(user, "Import");
    expect(queryCart()).toBeInTheDocument();
    const buyOptions = screen.getByRole("navigation", {
      name: "Import options",
    });
    await user.click(within(buyOptions).getByRole("link", { name: "Pending Orders" }));
    expect(queryCart()).toBeInTheDocument();

    await chooseMode(user, "Export");
    expect(queryCart()).not.toBeInTheDocument();
  });

  it("starts closed and empty, showing the total", async () => {
    await openImportMode();

    expect(cartToggle()).toHaveAccessibleName("Cart, 0 items, $0.00");
    expect(cartToggle()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "Cart items" })).not.toBeInTheDocument();
  });

  it("adds a purchase's products at today's prices and updates the total", async () => {
    const { user } = await openImportMode();

    await addPurchasesToCart(user, FIRST_PURCHASE);

    const units = unitsOf(FIRST_PURCHASE);
    expect(cartToggle()).toHaveAccessibleName(
      `Cart, ${units} ${units === 1 ? "item" : "items"}, ${formatCurrency(todaysTotalOf(FIRST_PURCHASE))}`,
    );
  });

  it("opens to list the products, changes quantities with + and −, and removes a product", async () => {
    const { user } = await openImportMode();
    await addPurchasesToCart(user, FIRST_PURCHASE, OTHER_SELLER_PURCHASE);
    const productCount = FIRST_PURCHASE.items.length + OTHER_SELLER_PURCHASE.items.length;

    await user.click(cartToggle());
    expect(cartToggle()).toHaveAttribute("aria-expanded", "true");
    expect(within(cartPanel()).getAllByRole("listitem")).toHaveLength(productCount);

    const quantity = within(cartPanel()).getByRole("group", {
      name: `Quantity of ${FIRST_ITEM.title}`,
    });
    await user.click(
      within(quantity).getByRole("button", {
        name: `Increase quantity of ${FIRST_ITEM.title}`,
      }),
    );
    expect(quantity).toHaveTextContent(String(FIRST_ITEM.quantity + 1));
    const decrease = within(quantity).getByRole("button", {
      name: `Decrease quantity of ${FIRST_ITEM.title}`,
    });
    for (let press = 0; press <= FIRST_ITEM.quantity; press += 1) {
      await user.click(decrease);
    }
    expect(quantity).toHaveTextContent("1");
    expect(decrease).toHaveAttribute("aria-disabled", "true");

    await user.click(
      within(cartPanel()).getByRole("button", {
        name: `Remove ${FIRST_ITEM.title}`,
      }),
    );
    expect(within(cartPanel()).getAllByRole("listitem")).toHaveLength(productCount - 1);
  });

  it("clears every product", async () => {
    const { user } = await openImportMode();
    await addPurchasesToCart(user, FIRST_PURCHASE);
    await user.click(cartToggle());

    await user.click(within(cartPanel()).getByRole("button", { name: "Clear" }));

    expect(within(cartPanel()).getByText("Your cart is empty.")).toBeInTheDocument();
    expect(cartToggle()).toHaveAccessibleName("Cart, 0 items, $0.00");
    expect(within(cartPanel()).getByRole("button", { name: "Order" })).toBeDisabled();
  });

  it("closes with Escape and returns focus to its top row", async () => {
    const { user } = await openImportMode();
    await user.click(cartToggle());

    await user.keyboard("{Escape}");

    expect(cartToggle()).toHaveAttribute("aria-expanded", "false");
    expect(cartToggle()).toHaveFocus();
  });

  it("places one pending order per seller, empties the cart and links to Pending Orders", async () => {
    const { user } = await openImportMode();
    await addPurchasesToCart(user, FIRST_PURCHASE, OTHER_SELLER_PURCHASE);
    await user.click(cartToggle());

    await user.click(within(cartPanel()).getByRole("button", { name: "Order" }));

    const firstOrderId = `ORD-${NEXT_ORDER_NUMBER}`;
    const secondOrderId = `ORD-${NEXT_ORDER_NUMBER + 1}`;
    const confirmation = within(cartPanel()).getByText(/^Your order was placed/);
    expect(confirmation).toHaveTextContent(`${firstOrderId} (${getSeller(FIRST_PURCHASE.sellerId).name})`);
    expect(confirmation).toHaveTextContent(`${secondOrderId} (${getSeller(OTHER_SELLER_PURCHASE.sellerId).name})`);
    expect(confirmation).toHaveFocus();
    expect(cartToggle()).toHaveAccessibleName("Cart, 0 items, $0.00");

    await user.click(within(cartPanel()).getByRole("link", { name: "View pending orders" }));

    expect(screen.getByText(`${SAMPLE_PENDING_ORDERS.length + 2} pending orders`)).toBeInTheDocument();
    const firstOrderRow = screen.getByRole("button", { name: `Cancel order ${firstOrderId}` }).closest("tr");
    expect(firstOrderRow).toHaveTextContent(formatCurrency(todaysTotalOf(FIRST_PURCHASE)));
    expect(firstOrderRow).toHaveTextContent(getSeller(FIRST_PURCHASE.sellerId).name);
  });

  it("keeps its products when the user moves to another mode and back", async () => {
    const { user } = await openImportMode();
    await addPurchasesToCart(user, FIRST_PURCHASE);

    await chooseMode(user, "Export");
    await chooseMode(user, "Import");

    const units = unitsOf(FIRST_PURCHASE);
    expect(cartToggle()).toHaveAccessibleName(
      `Cart, ${units} ${units === 1 ? "item" : "items"}, ${formatCurrency(todaysTotalOf(FIRST_PURCHASE))}`,
    );
  });
});
