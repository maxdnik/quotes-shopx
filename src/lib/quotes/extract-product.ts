import * as cheerio from "cheerio";

import { resolveImageUrl } from "@/lib/quotes/extractors";
import { validateAndNormalizeUrl } from "@/lib/quotes/normalize-url";
import { parsePrice } from "@/lib/quotes/parse-price";
import { safeFetchHtml } from "@/lib/quotes/safe-fetch";
import { resolveAdapter } from "@/lib/quotes/stores";
import { runGenericPipeline } from "@/lib/quotes/stores/generic";
import type {
  ExtractionMethod,
  ProductQuoteExtract,
  QuoteExtractResult,
  RawExtractedFields,
} from "@/lib/quotes/types";

export const EXTRACT_ERROR_MESSAGE = "No pudimos obtener los datos del producto.";

const FAILURE: QuoteExtractResult = {
  ok: false,
  error: EXTRACT_ERROR_MESSAGE,
  needsManualInput: true,
};

/**
 * Títulos típicos de páginas anti-bot / challenge (Walmart, Cloudflare,
 * Akamai, PerimeterX, Amazon). Si la "extracción" devuelve esto, no es un
 * producto: hay que degradar al flujo manual.
 */
const BOT_CHALLENGE_PATTERNS: RegExp[] = [
  /robot or human/i,
  /are you a (?:robot|human)/i,
  /verify (?:you are|that you're|you're) (?:a )?human/i,
  /just a moment/i,
  /access denied/i,
  /request blocked/i,
  /attention required/i,
  /security check/i,
  /captcha/i,
  /pardon our interruption/i,
  /unusual traffic/i,
  /sorry! something went wrong/i,
];

function looksLikeBotChallenge(title: string): boolean {
  return BOT_CHALLENGE_PATTERNS.some((pattern) => pattern.test(title));
}

export type ExtractProductOutcome =
  | { kind: "invalid-url"; reason: string }
  | { kind: "result"; result: QuoteExtractResult };

/**
 * Orquestador completo: valida la URL, resuelve el adapter de la tienda,
 * descarga el HTML de forma segura y corre el pipeline de extracción
 * (genérico + adapter específico, donde el adapter pisa campo a campo).
 *
 * Nunca lanza excepciones: URL inválida/bloqueada se distingue del resto
 * para que el route handler pueda responder 400 vs 200.
 */
export async function extractProduct(rawUrl: string): Promise<ExtractProductOutcome> {
  try {
    const validation = validateAndNormalizeUrl(rawUrl);
    if (!validation.ok) {
      return { kind: "invalid-url", reason: validation.reason };
    }

    const adapter = resolveAdapter(validation.url);
    const targetUrl = adapter.canonicalizeUrl
      ? adapter.canonicalizeUrl(validation.url)
      : validation.url;

    const fetched = await safeFetchHtml(targetUrl);
    if (!fetched.ok) {
      if (fetched.reason === "ssrf-blocked") {
        return { kind: "invalid-url", reason: "Esa dirección no está permitida." };
      }
      console.warn(
        `[quotes/extract] fetch falló para ${targetUrl.hostname}: ${fetched.reason}` +
          (fetched.detail ? ` (${fetched.detail})` : ""),
      );
      return { kind: "result", result: FAILURE };
    }

    const $ = cheerio.load(fetched.html);
    const finalUrl = new URL(fetched.finalUrl);

    // 1) Pipeline genérico: JSON-LD → OG → meta → HTML fallback.
    const generic = runGenericPipeline($);
    const methods: ExtractionMethod[] = [...generic.methods];
    let fields: RawExtractedFields = { ...generic.fields };

    // 2) Adapter dedicado: sus campos pisan a los del genérico.
    if (adapter.id !== "generic") {
      const storeFields = adapter.extract($, finalUrl);
      const overridden = mergeAdapterFields(fields, storeFields);
      if (overridden) {
        methods.push("store-adapter");
      }
      fields = overridden ?? fields;
    }

    // Sin título no hay nada que mostrar → flujo manual.
    if (!fields.title) {
      return { kind: "result", result: FAILURE };
    }

    // Página anti-bot disfrazada de contenido → flujo manual.
    if (looksLikeBotChallenge(fields.title)) {
      console.warn(
        `[quotes/extract] página anti-bot detectada en ${targetUrl.hostname}: "${fields.title}"`,
      );
      return { kind: "result", result: FAILURE };
    }

    const parsedPrice = parsePrice(fields.price ?? null);
    const explicitCurrency = normalizeCurrency(fields.currency);

    const product: ProductQuoteExtract = {
      sourceUrl: targetUrl.toString(),
      title: fields.title,
      price: parsedPrice?.amount ?? null,
      currency:
        explicitCurrency ??
        parsedPrice?.currency ??
        (parsedPrice ? "USD" : null), // tiendas de USA: default razonable
      image: resolveImageUrl(fields.image ?? null, finalUrl),
      brand: fields.brand ?? null,
      availability: fields.availability ?? null,
      store: adapter.id,
      extractedBy: methods,
    };

    return { kind: "result", result: { ok: true, product } };
  } catch (error) {
    console.error("[quotes/extract] error inesperado:", error);
    return { kind: "result", result: FAILURE };
  }
}

/** Mergea campos del adapter sobre el resultado genérico. Null si no aportó nada. */
function mergeAdapterFields(
  base: RawExtractedFields,
  override: RawExtractedFields,
): RawExtractedFields | null {
  let contributed = false;
  const merged: RawExtractedFields = { ...base };
  for (const key of Object.keys(override) as (keyof RawExtractedFields)[]) {
    const value = override[key];
    if (value != null && value !== "") {
      (merged as Record<string, unknown>)[key] = value;
      contributed = true;
    }
  }
  return contributed ? merged : null;
}

function normalizeCurrency(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(upper) ? upper : null;
}
