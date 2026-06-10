import type { CheerioAPI } from "cheerio";

import type { RawExtractedFields, StoreAdapter } from "@/lib/quotes/types";

const AMAZON_HOSTS = /(^|\.)amazon\.com$/i;
const ASIN_REGEX = /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?]|$)/i;

function cleanBrand(raw: string): string {
  return raw
    .replace(/^visit the\s+/i, "")
    .replace(/\s+store$/i, "")
    .replace(/^brand:\s*/i, "")
    .trim();
}

function extractImage($: CheerioAPI): string | null {
  const landing = $("#landingImage").first();
  const direct = landing.attr("data-old-hires") || landing.attr("src");
  if (direct && !direct.startsWith("data:")) return direct;

  // data-a-dynamic-image: JSON {"url": [w, h], ...} → tomar la más grande.
  const dynamicRaw = landing.attr("data-a-dynamic-image");
  if (dynamicRaw) {
    try {
      const parsed = JSON.parse(dynamicRaw) as Record<string, [number, number]>;
      const urls = Object.entries(parsed).sort(
        (a, b) => (b[1]?.[0] ?? 0) - (a[1]?.[0] ?? 0),
      );
      if (urls.length > 0) return urls[0][0];
    } catch {
      // atributo malformado: seguir con otros candidatos
    }
  }

  const wrapper = $("#imgTagWrapperId img").first().attr("src");
  return wrapper && !wrapper.startsWith("data:") ? wrapper : null;
}

export const amazonAdapter: StoreAdapter = {
  id: "amazon",

  matches: (url) => AMAZON_HOSTS.test(url.hostname),

  /** Canonicaliza a https://www.amazon.com/dp/ASIN (sin tracking ni slug). */
  canonicalizeUrl: (url) => {
    const match = url.pathname.match(ASIN_REGEX);
    if (match) {
      return new URL(`https://www.amazon.com/dp/${match[1].toUpperCase()}`);
    }
    return url;
  },

  extract: ($) => {
    const fields: RawExtractedFields = {};

    const title = $("#productTitle").first().text().trim();
    if (title) fields.title = title;

    const priceCandidates = [
      $("#corePriceDisplay_desktop_feature_div .a-price .a-offscreen").first().text(),
      $("#corePrice_feature_div .a-price .a-offscreen").first().text(),
      $(".a-price .a-offscreen").first().text(),
      $("#priceblock_ourprice").first().text(),
      $("#priceblock_dealprice").first().text(),
    ];
    for (const candidate of priceCandidates) {
      const text = candidate.trim();
      if (text && /\d/.test(text)) {
        fields.price = text;
        break;
      }
    }

    const image = extractImage($);
    if (image) fields.image = image;

    const byline = $("#bylineInfo").first().text().trim();
    if (byline) fields.brand = cleanBrand(byline);

    const availability = $("#availability span").first().text().trim();
    if (availability) fields.availability = availability;

    return fields;
  },
};
