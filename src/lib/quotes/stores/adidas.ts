import type { RawExtractedFields, StoreAdapter } from "@/lib/quotes/types";

const ADIDAS_HOSTS = /(^|\.)adidas\.com$/i;

export const adidasAdapter: StoreAdapter = {
  id: "adidas",

  matches: (url) => ADIDAS_HOSTS.test(url.hostname),

  extract: ($) => {
    const fields: RawExtractedFields = {};

    const title =
      $('h1[data-testid="product-title"]').first().text().trim() ||
      $('h1[data-auto-id="product-title"]').first().text().trim();
    if (title) fields.title = title;

    const price =
      $('[data-testid="main-price"]').first().text().trim() ||
      $('[data-auto-id="gl-price-item"]').first().text().trim() ||
      $(".gl-price-item").first().text().trim();
    if (price && /\d/.test(price)) fields.price = price;

    const image =
      $('img[data-testid="pdp-main-image"]').first().attr("src") ||
      $('[data-testid="image-grid"] img').first().attr("src");
    if (image && !image.startsWith("data:")) fields.image = image;

    fields.brand = "adidas";

    return fields;
  },
};
