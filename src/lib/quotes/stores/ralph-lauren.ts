import type { RawExtractedFields, StoreAdapter } from "@/lib/quotes/types";

const RALPH_LAUREN_HOSTS = /(^|\.)ralphlauren\.com$/i;

export const ralphLaurenAdapter: StoreAdapter = {
  id: "ralph-lauren",

  matches: (url) => RALPH_LAUREN_HOSTS.test(url.hostname),

  extract: ($) => {
    const fields: RawExtractedFields = {};

    const title =
      $("h1.product-name").first().text().trim() ||
      $(".product-detail__name").first().text().trim() ||
      $('h1[itemprop="name"]').first().text().trim();
    if (title) fields.title = title;

    const price =
      $(".price-sales").first().text().trim() ||
      $(".product-price .price").first().text().trim() ||
      $('[itemprop="price"]').first().attr("content")?.trim() ||
      $('[itemprop="price"]').first().text().trim();
    if (price && /\d/.test(price)) fields.price = price;

    const image =
      $(".primary-image").first().attr("src") ||
      $('img[itemprop="image"]').first().attr("src") ||
      $(".product-detail__images img").first().attr("src");
    if (image && !image.startsWith("data:")) fields.image = image;

    if (!fields.brand) fields.brand = "Polo Ralph Lauren";

    return fields;
  },
};
