import type { RawExtractedFields, StoreAdapter } from "@/lib/quotes/types";

const NIKE_HOSTS = /(^|\.)nike\.com$/i;

export const nikeAdapter: StoreAdapter = {
  id: "nike",

  matches: (url) => NIKE_HOSTS.test(url.hostname),

  extract: ($) => {
    const fields: RawExtractedFields = {};

    const title =
      $("#pdp_product_title").first().text().trim() ||
      $('h1[data-testid="product_title"]').first().text().trim();
    if (title) fields.title = title;

    const price =
      $('[data-testid="currentPrice-container"]').first().text().trim() ||
      $('[data-test="product-price"]').first().text().trim();
    if (price && /\d/.test(price)) fields.price = price;

    const image =
      $('img[data-testid="HeroImg"]').first().attr("src") ||
      $('[data-testid="hero-image"] img').first().attr("src");
    if (image && !image.startsWith("data:")) fields.image = image;

    fields.brand = "Nike";

    return fields;
  },
};
