import { describe, expect, it } from "vitest";

import { parsePrice } from "@/lib/quotes/parse-price";

describe("parsePrice", () => {
  it("parsea números directos", () => {
    expect(parsePrice(99.99)).toEqual({ amount: 99.99, currency: null });
    expect(parsePrice(15)).toEqual({ amount: 15, currency: null });
  });

  it("parsea formato US con símbolo", () => {
    expect(parsePrice("$1,299.99")).toEqual({ amount: 1299.99, currency: "USD" });
    expect(parsePrice("$49")).toEqual({ amount: 49, currency: "USD" });
    expect(parsePrice("$0.99")).toEqual({ amount: 0.99, currency: "USD" });
  });

  it("parsea código ISO explícito", () => {
    expect(parsePrice("USD 99")).toEqual({ amount: 99, currency: "USD" });
    expect(parsePrice("99.99 EUR")).toEqual({ amount: 99.99, currency: "EUR" });
  });

  it("el código ISO tiene prioridad sobre el símbolo", () => {
    expect(parsePrice("$99.99 USD")).toEqual({ amount: 99.99, currency: "USD" });
  });

  it("parsea formato europeo", () => {
    expect(parsePrice("1.299,99 €")).toEqual({ amount: 1299.99, currency: "EUR" });
    expect(parsePrice("99,99")).toEqual({ amount: 99.99, currency: null });
  });

  it("parsea libras", () => {
    expect(parsePrice("£49.50")).toEqual({ amount: 49.5, currency: "GBP" });
  });

  it("toma el primer valor de un rango", () => {
    expect(parsePrice("$10.99 - $20.99")).toEqual({ amount: 10.99, currency: "USD" });
  });

  it("parsea precios con texto alrededor", () => {
    expect(parsePrice("Now: $49.00 with coupon")).toEqual({
      amount: 49,
      currency: "USD",
    });
  });

  it("parsea miles US sin decimales", () => {
    expect(parsePrice("$1,299")).toEqual({ amount: 1299, currency: "USD" });
  });

  it("rechaza valores inválidos", () => {
    expect(parsePrice("")).toBeNull();
    expect(parsePrice("gratis")).toBeNull();
    expect(parsePrice(null)).toBeNull();
    expect(parsePrice(undefined)).toBeNull();
    expect(parsePrice(0)).toBeNull();
    expect(parsePrice(-5)).toBeNull();
    expect(parsePrice({})).toBeNull();
  });
});
