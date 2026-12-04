"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  addHolding,
  deleteHolding,
  latestCloseFor,
  searchSecurities,
  type LatestCloseInfo,
  type SecurityHit,
} from "./actions";
import { formatPrice, formatShortDate } from "@/lib/format";
import { checkPurchasePrice, type PurchasePriceCheck } from "@/lib/holdings/purchase-price";

/** "£" / "$" for the field label; the ISO code for anything else. */
function currencySymbol(code: string): string {
  return { GBP: "£", USD: "$", EUR: "€" }[code.toUpperCase()] ?? code;
}

/** A close as the market quotes it: "107.00p (£1.07)" for pence, else "$308.88". */
function quoteLine(l: LatestCloseInfo): string {
  const major = formatPrice(l.close, l.currency);
  return l.quotedInPence ? `${(Math.round(l.close * 10000) / 100).toFixed(2)}p (${major})` : major;
}

/**
 * Client controls for the My Portfolio page: an add flow (search → quantity →
 * optional price/date, "add another" loop) and per-row delete. Kept minimal —
 * the target is a first holding added in under 30 seconds with nothing
 * mandatory beyond ticker + quantity.
 */

export function AddHolding() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SecurityHit[]>([]);
  const [selected, setSelected] = useState<SecurityHit | null>(null);
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  // The latest close for the picked name: shown beside the price field and
  // used to sense-check the typed price before it's saved.
  const [latest, setLatest] = useState<LatestCloseInfo | null>(null);
  /** A price that needs a second look, held until the reader decides. */
  const [priceCheck, setPriceCheck] = useState<PurchasePriceCheck | null>(null);
  const [searching, startSearch] = useTransition();
  const [saving, startSave] = useTransition();

  function runSearch(next: string) {
    setQuery(next);
    setSelected(null);
    if (next.trim().length < 1) {
      setHits([]);
      return;
    }
    startSearch(async () => {
      const res = await searchSecurities(next);
      setHits(res.ok ? (res.data ?? []) : []);
    });
  }

  function reset(keepMessage: string | null) {
    setQuery("");
    setHits([]);
    setSelected(null);
    setQuantity("");
    setPrice("");
    setDate("");
    setError(null);
    setJustAdded(keepMessage);
    setLatest(null);
    setPriceCheck(null);
  }

  function pick(h: SecurityHit) {
    setSelected(h);
    setHits([]);
    setJustAdded(null);
    setLatest(null);
    setPriceCheck(null);
    // Fail-soft: without a close the form still works, just unchecked.
    void latestCloseFor(h.id).then((res) => {
      if (res.ok) setLatest(res.data ?? null);
    });
  }

  function submit(confirmed = false) {
    setError(null);
    if (!selected) {
      setError("Pick a security first.");
      return;
    }
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setError("Enter a quantity greater than zero.");
      return;
    }
    const parsedPrice = price.trim() === "" ? null : Number(price.replace(/[£$€,\s]/g, ""));
    if (parsedPrice != null && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      setError("Price paid per share must be a positive number, or left blank.");
      return;
    }
    // A price far from today's is usually pence typed as pounds, or the total
    // paid typed as the price per share. Ask once; never block.
    if (parsedPrice != null && !confirmed) {
      const check = checkPurchasePrice(parsedPrice, {
        latestClose: latest && latest.currency === selected.currency.toUpperCase() ? latest.close : null,
        quantity: qty,
        currency: selected.currency,
      });
      if (check.kind !== "ok") {
        setPriceCheck(check);
        return;
      }
    }
    setPriceCheck(null);
    startSave(async () => {
      const res = await addHolding({
        securityId: selected.id,
        quantity: qty,
        purchasePrice: parsedPrice,
        purchaseCurrency: selected.currency,
        purchaseDate: date.trim() === "" ? null : date,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      reset(`Added ${selected.ticker}.`);
      router.refresh();
    });
  }

  return (
    <div className="card-cli p-5">
      <div className="font-mono-cli text-base font-bold text-il-navy">
        Add a holding
      </div>

      {!selected ? (
        <div className="mt-3">
          <label htmlFor="sec-search" className="label-cli">
            search by ticker or company name
          </label>
          <input
            id="sec-search"
            value={query}
            onChange={(e) => runSearch(e.target.value)}
            placeholder="e.g. VOD, Aviva, AAPL"
            autoComplete="off"
            className="input-cli"
          />
          {searching && (
            <p className="mt-2 font-mono-cli text-sm text-muted-foreground">
              ~ searching…
            </p>
          )}
          {!searching && query.trim().length >= 1 && hits.length === 0 && (
            <p className="mt-2 text-sm text-muted-foreground">
              No tracked security matches “{query}”. The screener currently
              covers the S&amp;P 500, FTSE 350 and the curated watchlists.
            </p>
          )}
          {hits.length > 0 && (
            <ul className="mt-2 divide-y divide-border rounded-lg border-2 border-border">
              {hits.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => pick(h)}
                    className="flex w-full items-baseline justify-between px-3 py-2 text-left hover:bg-il-tint"
                  >
                    <span>
                      <span className="font-mono-cli font-bold text-il-navy">
                        {h.ticker}
                      </span>
                      <span className="ml-2 text-base text-muted-foreground">
                        {h.name}
                      </span>
                    </span>
                    <span className="font-mono-cli text-sm text-muted-foreground">
                      {h.exchange}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="mt-3">
          <div className="flex items-center justify-between rounded-lg border-2 border-border bg-il-tint px-3 py-2">
            <span>
              <span className="font-mono-cli font-bold text-il-navy">
                {selected.ticker}
              </span>
              <span className="ml-2 text-base text-muted-foreground">
                {selected.name} · {selected.exchange}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                setSelected(null);
                setLatest(null);
                setPriceCheck(null);
              }}
              className="font-mono-cli text-sm text-muted-foreground hover:text-il-orange"
            >
              change
            </button>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="qty" className="label-cli">
                quantity *
              </label>
              <input
                id="qty"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                inputMode="decimal"
                placeholder="100"
                className="input-cli"
              />
            </div>
            <div>
              {/* Per share, in pounds/dollars: "purchase price (GBP)" left it
                  open whether to type the total paid or pence, and both slips
                  recorded a cost basis tens of times too high. */}
              <label htmlFor="price" className="label-cli">
                price paid per share ({currencySymbol(selected.currency)}) — optional
              </label>
              <input
                id="price"
                value={price}
                onChange={(e) => {
                  setPrice(e.target.value);
                  setPriceCheck(null);
                }}
                inputMode="decimal"
                placeholder={
                  latest
                    ? `e.g. ${latest.close.toFixed(2)}`
                    : "leave blank if unknown"
                }
                aria-describedby="price-hint"
                className="input-cli"
              />
              <p id="price-hint" className="mt-1 text-sm text-muted-foreground">
                {latest
                  ? `latest close ${quoteLine(latest)}, ${formatShortDate(latest.date)}`
                  : "used for your P/L only"}
                {latest?.quotedInPence ? " — enter pounds, not pence" : ""}
              </p>
            </div>
            <div>
              <label htmlFor="date" className="label-cli">
                purchase date — optional
              </label>
              <input
                id="date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="input-cli"
              />
            </div>
          </div>

          {priceCheck && priceCheck.kind !== "ok" && latest && (
            <PriceCheckNote
              check={priceCheck}
              entered={Number(price.replace(/[£$€,\s]/g, ""))}
              latest={latest}
              onUse={(v) => {
                setPrice(v.toFixed(2));
                setPriceCheck(null);
              }}
              onConfirm={() => submit(true)}
              saving={saving}
            />
          )}

          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              onClick={() => submit()}
              disabled={saving}
              className="btn-cli btn-cli-sm"
            >
              {saving ? "adding…" : "add holding"}
            </button>
            <button
              type="button"
              onClick={() => reset(null)}
              className="font-mono-cli text-sm text-muted-foreground hover:text-il-orange"
            >
              cancel
            </button>
          </div>
        </div>
      )}

      {error && (
        <p
          className="mt-3 border-l-2 py-1 pl-3 font-mono-cli text-sm"
          style={{ borderColor: "#EE1D23", color: "#EE1D23" }}
        >
          ~ {error}
        </p>
      )}
      {justAdded && !error && (
        <p className="mt-3 font-mono-cli text-sm" style={{ color: "#22a87b" }}>
          ~ {justAdded} Add another above, or scroll down to see it valued.
        </p>
      )}
    </div>
  );
}

/**
 * The second look a far-off price gets: what was typed, what it implies, and
 * — when pence or a total explains it — the likely intended figure, one click
 * away. "Save anyway" stays: shares do fall 90%.
 */
function PriceCheckNote({
  check,
  entered,
  latest,
  onUse,
  onConfirm,
  saving,
}: {
  check: Exclude<PurchasePriceCheck, { kind: "ok" }>;
  entered: number;
  latest: LatestCloseInfo;
  onUse: (v: number) => void;
  onConfirm: () => void;
  saving: boolean;
}) {
  const money = (v: number) => formatPrice(v, latest.currency);
  const implied = (entered: number) => {
    const r = latest.close / entered - 1;
    return `${r > 0 ? "+" : "−"}${Math.abs(r * 100).toFixed(0)}%`;
  };
  return (
    <div
      role="alert"
      className="mt-4 rounded border-l-2 bg-il-tint px-3 py-2 text-sm leading-relaxed"
      style={{ borderColor: "#F6881C" }}
    >
      <p className="text-il-navy">
        {money(entered)} a share is{" "}
        {check.ratio >= 1
          ? `${check.ratio.toFixed(check.ratio < 10 ? 1 : 0)}× the latest close`
          : `1/${(1 / check.ratio).toFixed(0)} of the latest close`}{" "}
        ({money(latest.close)}), so your P/L would show {implied(entered)}.
        {check.kind === "pence" && " Was it typed in pence?"}
        {check.kind === "total" && " Was that the total you paid?"}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-cli">
        {check.kind !== "far" && (
          <button
            type="button"
            onClick={() => onUse(check.suggested)}
            className="text-il-accent hover:text-il-orange"
          >
            use {money(check.suggested)} a share
          </button>
        )}
        <button
          type="button"
          onClick={onConfirm}
          disabled={saving}
          className="text-muted-foreground hover:text-il-orange"
        >
          {saving ? "adding…" : `save ${money(entered)} anyway`}
        </button>
      </div>
    </div>
  );
}

export function DeleteHoldingButton({ holdingId }: { holdingId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      aria-label="remove holding"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await deleteHolding(holdingId);
          router.refresh();
        })
      }
      className="font-mono-cli text-sm text-muted-foreground hover:text-il-orange"
    >
      {pending ? "…" : "remove"}
    </button>
  );
}
