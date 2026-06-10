import type { RawExtractedFields, StoreAdapter } from "@/lib/quotes/types";

const EBAY_HOSTS = /(^|\.)ebay\.com$/i;

export const ebayAdapter: StoreAdapter = {
  id: "ebay",

  matches: (url) => EBAY_HOSTS.test(url.hostname),

  extract: ($) => {
    const fields: RawExtractedFields = {};

    const title =
      $("h1.x-item-title__mainTitle span").first().text().trim() ||
      $("h1.x-item-title__mainTitle").first().text().trim();
    if (title) fields.title = title;

    const price =
      $(".x-price-primary .ux-textspans").first().text().trim() ||
      $('[data-testid="x-price-primary"]').first().text().trim();
    if (price && /\d/.test(price)) fields.price = price;

    const carouselImg = $(".ux-image-carousel-item img").first();
    const image =
      carouselImg.attr("data-zoom-src") ||
      carouselImg.attr("src") ||
      $(".ux-image-magnify img").first().attr("src");
    if (image && !image.startsWith("data:")) fields.image = image;

    const condition = $(".x-item-condition-text .ux-textspans").first().text().trim();
    if (condition) fields.availability = condition;

    return fields;
  },
};
