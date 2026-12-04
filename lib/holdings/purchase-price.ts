/**
 * A sense check on the purchase price a reader types, against the latest
 * close — pure, so the add-holding form and the tests share it.
 *
 * Two slips are easy and silent: a UK price typed in PENCE into a field that
 * wants pounds ("107" for £1.07), and the TOTAL paid typed into a field that
 * wants the price per share. Either records a cost basis tens of times too
 * high and the P/L column reads −96%. Live case: VOD stored at £30.00 and MKS
 * at £20.00 a share, against closes of £1.07 and £4.44.
 *
 * This never blocks: shares do fall 90% and rise 20×. It only asks before
 * saving a price that far from today's, and offers the likely intended figure
 * when one of the two slips explains it.
 */

export type PurchasePriceCheck =
  | { kind: "ok" }
  /** Looks like pence: `suggested` is the same figure in pounds. */
  | { kind: "pence"; suggested: number; ratio: number }
  /** Looks like the total paid: `suggested` is that divided by quantity. */
  | { kind: "total"; suggested: number; ratio: number }
  /** Far from the latest close, with no obvious slip to explain it. */
  | { kind: "far"; ratio: number };

/**
 * Paying more than this multiple of today's price means the holding is down
 * over two-thirds — possible, but worth one click to confirm before it's
 * saved. (At 5× the live MKS entry, £20 against £4.44, slipped through.)
 */
export const HIGH_RATIO = 3;
/** Paying under 1/LOW_RATIO of today's price means up over 20× — likewise. */
export const LOW_RATIO = 20;
/** A suggested correction must land within this factor of the latest close. */
const NEAR = 3;

const near = (value: number, latest: number) =>
  value >= latest / NEAR && value <= latest * NEAR;

export function checkPurchasePrice(
  entered: number,
  ctx: {
    /** Latest close in the MAJOR unit (pounds, not pence). */
    latestClose: number | null;
    quantity: number | null;
    /** ISO currency of the price field — "GBP", "USD", … */
    currency: string;
  },
): PurchasePriceCheck {
  const { latestClose, quantity, currency } = ctx;
  if (!Number.isFinite(entered) || entered <= 0) return { kind: "ok" };
  if (latestClose == null || !Number.isFinite(latestClose) || latestClose <= 0) {
    return { kind: "ok" }; // nothing to compare against — never guess
  }
  const ratio = entered / latestClose;
  if (ratio <= HIGH_RATIO && ratio >= 1 / LOW_RATIO) return { kind: "ok" };

  if (ratio > HIGH_RATIO) {
    // Pence first: on a UK name it is the commoner slip, and for a single
    // share "total" and "per share" are the same number anyway.
    if (currency.toUpperCase() === "GBP" && near(entered / 100, latestClose)) {
      return { kind: "pence", suggested: round2(entered / 100), ratio };
    }
    if (quantity != null && quantity > 1 && near(entered / quantity, latestClose)) {
      return { kind: "total", suggested: round2(entered / quantity), ratio };
    }
  }
  return { kind: "far", ratio };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
