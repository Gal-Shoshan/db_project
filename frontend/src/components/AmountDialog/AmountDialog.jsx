/**
 * @file Window that sets a product's amount, such as the amount ordered or offered, on a ruler, with Cancel and a submit button.
 */

import { useId, useState } from "react";
import AmountRuler from "@/components/AmountRuler/AmountRuler.jsx";
import Button from "@/components/Button/Button.jsx";
import Dialog from "@/components/Dialog/Dialog.jsx";
import { formatCount } from "@/utils/formatters.js";
import styles from "./AmountDialog.module.css";

/**
 * What the window shows and lets the user set.
 *
 * @typedef {object} AmountRequest
 * @property {string} key - Identifies the product, so the ruler starts over for another product.
 * @property {string} productName - Name of the product.
 * @property {ReadonlyArray<{label: string, amount: number}>} facts - Amounts shown under the product name, for example the recommended amount.
 * @property {number} currentAmount - The amount now, where the ruler starts.
 * @property {import("@/components/AmountRuler/rulerScale.js").RulerRange} range - Smallest and largest amount the ruler allows, and its scale.
 * @property {string} hint - Text under the ruler, for example why the range starts where it does.
 */

/**
 * Renders the product, its facts and the ruler, which starts at the current amount.
 *
 * The form is submitted by the window's submit button, or by Enter on the ruler.
 *
 * @param {object} props - Form props.
 * @param {string} props.id - Element id of the form, which the window's submit button submits.
 * @param {AmountRequest} props.request - What the form shows.
 * @param {string} props.rulerLabel - Name of the amount on the ruler, for example "Amount ordered".
 * @param {number} props.amount - Amount chosen on the ruler.
 * @param {function(number): void} props.onAmountChange - Called with the newly chosen amount.
 * @param {function(boolean): void} props.onValidityChange - Called with whether the typed amount is in range.
 * @param {function(number): void} props.onSubmit - Called with the chosen amount.
 * @returns {JSX.Element} The form.
 */
function AmountForm({ id, request, rulerLabel, amount, onAmountChange, onValidityChange, onSubmit }) {
  /**
   * Hands over the chosen amount without reloading the page.
   *
   * @param {import("react").FormEvent<HTMLFormElement>} event - Submit event of the form.
   */
  const handleSubmit = (event) => {
    event.preventDefault();
    onSubmit(amount);
  };

  return (
    <form id={id} className={styles.form} onSubmit={handleSubmit}>
      <dl className={styles.facts}>
        <div className={styles.fact}>
          <dt>Product</dt>
          <dd className={styles.productName}>{request.productName}</dd>
        </div>
        {request.facts.map((fact) => (
          <div key={fact.label} className={styles.fact}>
            <dt>{fact.label}</dt>
            <dd>{formatCount(fact.amount)}</dd>
          </div>
        ))}
      </dl>
      <AmountRuler
        label={rulerLabel}
        value={amount}
        range={request.range}
        hint={request.hint}
        onChange={onAmountChange}
        onValidityChange={onValidityChange}
      />
    </form>
  );
}

const NO_CHOICE = Object.freeze({ key: null, amount: 0, isTypedTextValid: true });

/**
 * Renders the window; it is open while a request is given, and its ruler starts at the current amount each time it opens.
 *
 * The submit button hands over the chosen amount and is disabled until the
 * amount differs from the current one, and while a typed amount is out of range; the caller closes the window. Cancel,
 * Escape and the close button close it without a change. The chosen amount is
 * forgotten whenever the window closes.
 *
 * @param {object} props - Dialog props.
 * @param {AmountRequest | null} props.request - What the window shows, or null when it is closed.
 * @param {string} props.title - Heading of the window, for example "Set order".
 * @param {string} props.rulerLabel - Name of the amount on the ruler, for example "Amount ordered".
 * @param {string} props.submitLabel - Text of the submit button, for example "Set order".
 * @param {function(): void} props.onClose - Called when the window closes without a change.
 * @param {function(number): void} props.onSubmit - Called with the chosen amount.
 * @returns {JSX.Element} The window.
 */
export default function AmountDialog({ request, title, rulerLabel, submitLabel, onClose, onSubmit }) {
  const formId = useId();
  const [choice, setChoice] = useState(NO_CHOICE);
  const hasChoice = request !== null && choice.key === request.key;
  const amount = hasChoice ? choice.amount : request?.currentAmount;
  const isTypedTextValid = !hasChoice || choice.isTypedTextValid;

  /**
   * Forgets the chosen amount and reports that the window closed.
   */
  const close = () => {
    setChoice(NO_CHOICE);
    onClose();
  };

  /**
   * Forgets the chosen amount and hands it over.
   *
   * @param {number} chosenAmount - The amount chosen on the ruler.
   */
  const submit = (chosenAmount) => {
    setChoice(NO_CHOICE);
    onSubmit(chosenAmount);
  };

  const actions = (
    <>
      <Button variant="secondary" onClick={close}>
        Cancel
      </Button>
      <Button
        type="submit"
        form={formId}
        disabled={!hasChoice || !isTypedTextValid || amount === request.currentAmount}
      >
        {submitLabel}
      </Button>
    </>
  );

  return (
    <Dialog isOpen={request !== null} title={title} onClose={close} actions={actions}>
      {request && (
        <AmountForm
          id={formId}
          request={request}
          rulerLabel={rulerLabel}
          amount={amount}
          onAmountChange={(newAmount) => setChoice((current) => ({ ...current, key: request.key, amount: newAmount }))}
          onValidityChange={(isValid) =>
            setChoice((current) => ({
              key: request.key,
              amount: current.key === request.key ? current.amount : request.currentAmount,
              isTypedTextValid: isValid,
            }))
          }
          onSubmit={submit}
        />
      )}
    </Dialog>
  );
}
