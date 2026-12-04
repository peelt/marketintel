import { describe, expect, it } from "vitest";
import { checkPurchasePrice } from "@/lib/holdings/purchase-price";

const vod = { latestClose: 1.0685, quantity: 100, currency: "GBP" };

describe("checkPurchasePrice", () => {
  it("accepts a plausible price, near or well away from today's", () => {
    expect(checkPurchasePrice(1.2, vod).kind).toBe("ok");
    expect(checkPurchasePrice(0.6, vod).kind).toBe("ok");
    expect(checkPurchasePrice(3, vod).kind).toBe("ok"); // down 64% — real holdings do this
    expect(checkPurchasePrice(0.06, vod).kind).toBe("ok"); // up ~18×
  });

  it("spots pence typed into the pounds field", () => {
    expect(checkPurchasePrice(107, vod)).toMatchObject({ kind: "pence", suggested: 1.07 });
    expect(checkPurchasePrice(250, vod)).toMatchObject({ kind: "pence", suggested: 2.5 });
  });

  it("spots the total paid typed as the price per share", () => {
    // 100 shares, £110 in total → £1.10 a share.
    expect(checkPurchasePrice(110, { ...vod, currency: "USD" })).toMatchObject({
      kind: "total",
      suggested: 1.1,
    });
  });

  it("the live VOD and MKS entries are flagged, with no slip that explains them", () => {
    expect(checkPurchasePrice(30, vod)).toMatchObject({ kind: "far" });
    expect(
      checkPurchasePrice(20, { latestClose: 4.439, quantity: 100, currency: "GBP" }),
    ).toMatchObject({ kind: "far" });
  });

  it("asks about a price far BELOW today's too", () => {
    expect(checkPurchasePrice(0.01, vod).kind).toBe("far");
  });

  it("pence is only suggested for a UK price", () => {
    expect(checkPurchasePrice(107, { ...vod, currency: "USD", quantity: 1 }).kind).toBe("far");
  });

  it("never guesses without a latest close, or for a blank/invalid entry", () => {
    expect(checkPurchasePrice(30, { ...vod, latestClose: null }).kind).toBe("ok");
    expect(checkPurchasePrice(30, { ...vod, latestClose: 0 }).kind).toBe("ok");
    expect(checkPurchasePrice(Number.NaN, vod).kind).toBe("ok");
    expect(checkPurchasePrice(0, vod).kind).toBe("ok");
  });
});
