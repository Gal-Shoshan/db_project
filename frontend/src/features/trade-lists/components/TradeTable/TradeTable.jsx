/**
 * @file Table of a trade list: the product name, its amount columns, and an action button in each row, such as Order or Offer.
 */

import styles from "./TradeTable.module.css";

/**
 * One amount column of the table.
 *
 * @typedef {object} TradeTableColumn
 * @property {string} label - Column heading, for example "Amount ordered".
 * @property {function(object): import("react").ReactNode} render - Returns the cell content of a product.
 */

/**
 * Renders one product: its name, its amount cells and its action button.
 *
 * @param {object} props - Row props.
 * @param {{id: string, productName: string}} props.item - The product.
 * @param {ReadonlyArray<TradeTableColumn>} props.columns - The amount columns.
 * @param {string} props.actionLabel - Text of the action button.
 * @param {function(object): void} props.onAction - Called with the product when its action button is pressed.
 * @returns {JSX.Element} The table row.
 */
function TradeRow({ item, columns, actionLabel, onAction }) {
  return (
    <tr>
      <th scope="row" className={styles.name}>
        {item.productName}
      </th>
      {columns.map((column) => (
        <td key={column.label} className={styles.number}>
          {column.render(item)}
        </td>
      ))}
      <td className={styles.actionCell}>
        <button type="button" className={styles.actionButton} onClick={() => onAction(item)}>
          {actionLabel} <span className="visually-hidden">{item.productName}</span>
        </button>
      </td>
    </tr>
  );
}

/**
 * Renders the table with a Product name column, the amount columns and an action column.
 *
 * @param {object} props - Table props.
 * @param {ReadonlyArray<{id: string, productName: string}>} props.items - Products in display order.
 * @param {string} props.caption - Name of the table for screen readers.
 * @param {ReadonlyArray<TradeTableColumn>} props.columns - The amount columns, after the product name.
 * @param {string} props.actionLabel - Heading of the action column and text of each action button, for example "Order".
 * @param {function(object): void} props.onAction - Called with a product when its action button is pressed.
 * @returns {JSX.Element} The table.
 */
export default function TradeTable({ items, caption, columns, actionLabel, onAction }) {
  return (
    <div className={styles.scroller}>
      <table className={styles.table}>
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Product name</th>
            {columns.map((column) => (
              <th key={column.label} scope="col" className={styles.number}>
                {column.label}
              </th>
            ))}
            <th scope="col" className={styles.actionCell}>
              {actionLabel}
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <TradeRow key={item.id} item={item} columns={columns} actionLabel={actionLabel} onAction={onAction} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
