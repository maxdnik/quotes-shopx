import type { CheerioAPI } from "cheerio";

import type { RawExtractedFields } from "@/lib/quotes/types";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > 0 ? text.slice(0, 500) : null;
}

/** Convierte una URL de imagen (posiblemente relativa o protocol-relative) a absoluta. */
export function resolveImageUrl(src: string | undefined | null, baseUrl: URL): string | null {
  const raw = cleanText(src ?? null);
  if (!raw || raw.startsWith("data:")) return null;
  try {
    const resolved = new URL(raw, baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return null;
    return resolved.toString();
  } catch {
    return null;
  }
}

/** Normaliza disponibilidad schema.org/OG: "https://schema.org/InStock" → "InStock". */
function normalizeAvailability(value: unknown): string | null {
  const text = cleanText(value);
  if (!text) return null;
  const last = text.split("/").pop() ?? text;
  return last.replace(/^schema:/i, "").trim() || null;
}

/* ------------------------------------------------------------------ */
/* A) JSON-LD schema.org Product                                       */
/* ------------------------------------------------------------------ */

type JsonLdNode = Record<string, unknown>;

function isProductNode(node: unknown): node is JsonLdNode {
  if (typeof node !== "object" || node === null) return false;
  const type = (node as JsonLdNode)["@type"];
  if (typeof type === "string") {
    return type.toLowerCase().includes("product");
  }
  if (Array.isArray(type)) {
    return type.some((t) => typeof t === "string" && t.toLowerCase().includes("product"));
  }
  return false;
}

/** Busca recursivamente un nodo Product dentro de un documento JSON-LD. */
function findProductNode(data: unknown, depth = 0): JsonLdNode | null {
  if (depth > 4 || data === null || typeof data !== "object") return null;

  if (Array.isArray(data)) {
    for (const item of data) {
      const found = findProductNode(item, depth + 1);
      if (found) return found;
    }
    return null;
  }

  const node = data as JsonLdNode;
  if (isProductNode(node)) return node;

  const graph = node["@graph"];
  if (graph) {
    const found = findProductNode(graph, depth + 1);
    if (found) return found;
  }

  const mainEntity = node["mainEntity"];
  if (mainEntity) {
    const found = findProductNode(mainEntity, depth + 1);
    if (found) return found;
  }

  return null;
}

function jsonLdImage(image: unknown): string | null {
  if (typeof image === "string") return cleanText(image);
  if (Array.isArray(image)) {
    for (const item of image) {
      const found = jsonLdImage(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof image === "object" && image !== null) {
    const url = (image as JsonLdNode)["url"] ?? (image as JsonLdNode)["contentUrl"];
    return typeof url === "string" ? cleanText(url) : null;
  }
  return null;
}

function jsonLdBrand(brand: unknown): string | null {
  if (typeof brand === "string") return cleanText(brand);
  if (Array.isArray(brand)) return jsonLdBrand(brand[0]);
  if (typeof brand === "object" && brand !== null) {
    return cleanText((brand as JsonLdNode)["name"]);
  }
  return null;
}

function jsonLdOffer(offers: unknown): {
  price: string | number | null;
  currency: string | null;
  availability: string | null;
} {
  const empty = { price: null, currency: null, availability: null };
  if (offers === null || typeof offers !== "object") return empty;

  if (Array.isArray(offers)) {
    for (const offer of offers) {
      const parsed = jsonLdOffer(offer);
      if (parsed.price !== null) return parsed;
    }
    return empty;
  }

  const node = offers as JsonLdNode;
  const price = node["price"] ?? node["lowPrice"] ?? node["highPrice"];
  const priceValue =
    typeof price === "number" || typeof price === "string" ? price : null;

  // AggregateOffer puede anidar offers concretas.
  if (priceValue === null && node["offers"]) {
    return jsonLdOffer(node["offers"]);
  }

  const currencyRaw = cleanText(node["priceCurrency"]);
  return {
    price: priceValue,
    currency: currencyRaw ? currencyRaw.toUpperCase() : null,
    availability: normalizeAvailability(node["availability"]),
  };
}

export function extractFromJsonLd($: CheerioAPI): RawExtractedFields {
  const result: RawExtractedFields = {};

  $('script[type="application/ld+json"]').each((_i, el) => {
    if (result.title && result.price != null) return;

    const rawJson = $(el).contents().text();
    if (!rawJson || rawJson.trim().length === 0) return;

    let data: unknown;
    try {
      data = JSON.parse(rawJson.trim());
    } catch {
      return; // JSON-LD malformado: ignorar este bloque.
    }

    const product = findProductNode(data);
    if (!product) return;

    const offer = jsonLdOffer(product["offers"]);

    result.title = result.title ?? cleanText(product["name"]);
    result.image = result.image ?? jsonLdImage(product["image"]);
    result.brand = result.brand ?? jsonLdBrand(product["brand"]);
    result.price = result.price ?? offer.price;
    result.currency = result.currency ?? offer.currency;
    result.availability = result.availability ?? offer.availability;
  });

  return result;
}

/* ------------------------------------------------------------------ */
/* B) Open Graph                                                       */
/* ------------------------------------------------------------------ */

function metaContent($: CheerioAPI, selectors: string[]): string | null {
  for (const selector of selectors) {
    const content = cleanText($(selector).first().attr("content"));
    if (content) return content;
  }
  return null;
}

export function extractFromOpenGraph($: CheerioAPI): RawExtractedFields {
  const currency = metaContent($, [
    'meta[property="product:price:currency"]',
    'meta[property="og:price:currency"]',
  ]);

  return {
    title: metaContent($, ['meta[property="og:title"]']),
    image: metaContent($, [
      'meta[property="og:image:secure_url"]',
      'meta[property="og:image"]',
    ]),
    price: metaContent($, [
      'meta[property="product:price:amount"]',
      'meta[property="og:price:amount"]',
    ]),
    currency: currency ? currency.toUpperCase() : null,
    brand: metaContent($, ['meta[property="product:brand"]', 'meta[property="og:brand"]']),
    availability: normalizeAvailability(
      metaContent($, [
        'meta[property="og:availability"]',
        'meta[property="product:availability"]',
      ]),
    ),
  };
}

/* ------------------------------------------------------------------ */
/* C) Meta tags comunes (twitter, itemprop, etc.)                      */
/* ------------------------------------------------------------------ */

export function extractFromMetaTags($: CheerioAPI): RawExtractedFields {
  const itempropPrice =
    cleanText($('meta[itemprop="price"]').first().attr("content")) ??
    cleanText($('[itemprop="price"]').first().attr("content")) ??
    cleanText($('[itemprop="price"]').first().text());

  const itempropCurrency = cleanText(
    $('meta[itemprop="priceCurrency"]').first().attr("content"),
  );

  return {
    title:
      metaContent($, ['meta[name="twitter:title"]', 'meta[name="title"]']) ??
      cleanText($('[itemprop="name"]').first().text()),
    image:
      metaContent($, ['meta[name="twitter:image"]', 'meta[name="twitter:image:src"]']) ??
      cleanText($('img[itemprop="image"]').first().attr("src")),
    price: itempropPrice,
    currency: itempropCurrency ? itempropCurrency.toUpperCase() : null,
    brand: cleanText($('[itemprop="brand"]').first().text()),
    availability: normalizeAvailability(
      $('link[itemprop="availability"]').first().attr("href") ??
        $('meta[itemprop="availability"]').first().attr("content"),
    ),
  };
}

/* ------------------------------------------------------------------ */
/* D) HTML fallback básico                                             */
/* ------------------------------------------------------------------ */

const PRICE_SELECTORS = [
  "[data-price]",
  '[data-testid*="price" i]',
  '[data-test*="price" i]',
  '[class*="product-price" i]',
  '[class*="price" i]',
  '[id*="price" i]',
];

const IGNORED_IMAGE_PATTERN = /(logo|sprite|icon|placeholder|loading|banner|\.svg)/i;

/** Limpia sufijos tipo " | Amazon.com" o " - Nike" del <title>. */
function cleanPageTitle(title: string | null): string | null {
  if (!title) return null;
  const cleaned = title.split(/\s+[|\u2013\u2014-]\s+(?=[^|]*$)/)[0]?.trim();
  return cleaned && cleaned.length >= 3 ? cleaned : title;
}

export function extractFromHtml($: CheerioAPI): RawExtractedFields {
  const result: RawExtractedFields = {};

  result.title =
    cleanText($("h1").first().text()) ?? cleanPageTitle(cleanText($("title").first().text()));

  for (const selector of PRICE_SELECTORS) {
    const candidates = $(selector).slice(0, 5);
    let found: string | null = null;
    candidates.each((_i, el) => {
      if (found) return;
      const text = cleanText($(el).attr("content") ?? $(el).text());
      if (text && /\d/.test(text) && text.length <= 60) {
        found = text;
      }
    });
    if (found) {
      result.price = found;
      break;
    }
  }

  $("img").each((_i, el) => {
    if (result.image) return;
    const src = $(el).attr("src") ?? $(el).attr("data-src") ?? "";
    if (!src || src.startsWith("data:") || IGNORED_IMAGE_PATTERN.test(src)) return;
    const width = Number.parseInt($(el).attr("width") ?? "0", 10);
    const height = Number.parseInt($(el).attr("height") ?? "0", 10);
    // Descartar imágenes declaradas como muy chicas (trackers, badges).
    if ((width > 0 && width < 100) || (height > 0 && height < 100)) return;
    result.image = src;
  });

  return result;
}
