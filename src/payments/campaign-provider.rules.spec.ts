import {
  checkoutUrl,
  exactProviderCents,
  providerId,
} from "./campaign-provider.rules";

describe("campaign provider normalization", () => {
  it("accepts exact decimal amounts and rejects fractions of a cent or unrepresentable evidence", () => {
    expect(exactProviderCents("3000.01")).toBe(300_001);
    expect(exactProviderCents(2999.99)).toBe(299_999);
    expect(exactProviderCents("0.001")).toBeNull();
    expect(exactProviderCents(0.1 + 0.2)).toBeNull();
    expect(exactProviderCents("21474836.48")).toBeNull();
    expect(exactProviderCents("-0.01")).toBeNull();
  });

  it("keeps provider IDs exact and rejects untrusted checkout origins", () => {
    expect(providerId("9007199254740997")).toBe("9007199254740997");
    expect(providerId(Number.MAX_SAFE_INTEGER + 1)).toBeNull();
    expect(
      checkoutUrl("https://www.mercadopago.com.ar/checkout"),
    ).not.toBeNull();
    expect(checkoutUrl("http://www.mercadopago.com.ar/checkout")).toBeNull();
    expect(
      checkoutUrl("https://mercadopago.com.ar.ejemplo.test/checkout"),
    ).toBeNull();
  });
});
