export interface ParsedPrice {
  amount: number;
  /** Código ISO 4217 si se pudo inferir; null si no. */
  currency: string | null;
}

/** Símbolo de moneda → código ISO. Contexto: tiendas de USA → "$" = USD. */
const SYMBOL_TO_ISO: Record<string, string> = {
  $: "USD",
  "€": "EUR",
  "£": "GBP",
  "¥": "JPY",
};

const ISO_CODE_REGEX = /\b(USD|EUR|GBP|CAD|AUD|JPY|MXN|BRL|ARS|CLP|COP|UYU)\b/i;

/**
 * Parsea un precio crudo proveniente de HTML/JSON-LD/meta tags.
 *
 * Soporta:
 * - números: 99.99
 * - strings US: "$1,299.99", "USD 99", "1299.99"
 * - strings EU: "1.299,99 €", "99,99"
 * - rangos: "$10 - $20" (toma el primero)
 * - texto alrededor: "Now: $49.00 with coupon"
 */
export function parsePrice(input: unknown): ParsedPrice | null {
  if (typeof input === "number") {
    return isValidAmount(input) ? { amount: round2(input), currency: null } : null;
  }

  if (typeof input !== "string") {
    return null;
  }

  const text = input.trim();
  if (text.length === 0 || text.length > 200) {
    return null;
  }

  const currency = detectCurrency(text);

  // Primer token numérico (admite separadores de miles y decimales , o .)
  const match = text.match(/\d{1,3}(?:[.,\s\u00a0]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?/);
  if (!match) {
    return null;
  }

  const amount = parseNumericToken(match[0]);
  if (amount === null || !isValidAmount(amount)) {
    return null;
  }

  return { amount: round2(amount), currency };
}

function detectCurrency(text: string): string | null {
  const isoMatch = text.match(ISO_CODE_REGEX);
  if (isoMatch) {
    return isoMatch[1].toUpperCase();
  }
  for (const [symbol, iso] of Object.entries(SYMBOL_TO_ISO)) {
    if (text.includes(symbol)) {
      return iso;
    }
  }
  return null;
}

/** Convierte un token numérico con separadores ambiguos ("1.299,99", "1,299.99") a número. */
function parseNumericToken(token: string): number | null {
  let cleaned = token.replace(/[\s\u00a0]/g, "");

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");

  if (lastComma !== -1 && lastDot !== -1) {
    // Ambos presentes: el que está más a la derecha es el separador decimal.
    if (lastComma > lastDot) {
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      cleaned = cleaned.replace(/,/g, "");
    }
  } else if (lastComma !== -1) {
    const decimals = cleaned.length - lastComma - 1;
    const commaCount = (cleaned.match(/,/g) ?? []).length;
    if (commaCount === 1 && decimals !== 3) {
      // "99,99" → decimal europeo
      cleaned = cleaned.replace(",", ".");
    } else {
      // "1,299" / "1,299,000" → separador de miles US
      cleaned = cleaned.replace(/,/g, "");
    }
  } else if (lastDot !== -1) {
    const decimals = cleaned.length - lastDot - 1;
    const dotCount = (cleaned.match(/\./g) ?? []).length;
    if (dotCount > 1 || (decimals === 3 && dotCount === 1 && cleaned.length > 4)) {
      // "1.299.000" / "1.299" → separador de miles europeo
      cleaned = cleaned.replace(/\./g, "");
    }
  }

  const value = Number.parseFloat(cleaned);
  return Number.isFinite(value) ? value : null;
}

function isValidAmount(value: number): boolean {
  return Number.isFinite(value) && value > 0 && value < 10_000_000;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
