import type { CheerioAPI } from "cheerio";

import {
  extractFromHtml,
  extractFromJsonLd,
  extractFromMetaTags,
  extractFromOpenGraph,
} from "@/lib/quotes/extractors";
import type {
  ExtractionMethod,
  RawExtractedFields,
  StoreAdapter,
} from "@/lib/quotes/types";

const FIELD_KEYS: (keyof RawExtractedFields)[] = [
  "title",
  "price",
  "currency",
  "image",
  "brand",
  "availability",
];

export interface GenericExtraction {
  fields: RawExtractedFields;
  methods: ExtractionMethod[];
}

/**
 * Pipeline genérico en el orden requerido:
 *   A) JSON-LD schema.org Product
 *   B) Open Graph
 *   C) Meta tags comunes
 *   D) HTML fallback
 * Por cada campo gana el primer valor no nulo (A tiene prioridad sobre D).
 */
export function runGenericPipeline($: CheerioAPI): GenericExtraction {
  const steps: { method: ExtractionMethod; fields: RawExtractedFields }[] = [
    { method: "json-ld", fields: extractFromJsonLd($) },
    { method: "open-graph", fields: extractFromOpenGraph($) },
    { method: "meta-tags", fields: extractFromMetaTags($) },
    { method: "html-fallback", fields: extractFromHtml($) },
  ];

  const merged: RawExtractedFields = {};
  const methods: ExtractionMethod[] = [];

  for (const step of steps) {
    let contributed = false;
    for (const key of FIELD_KEYS) {
      const value = step.fields[key];
      if (merged[key] == null && value != null && value !== "") {
        (merged as Record<string, unknown>)[key] = value;
        contributed = true;
      }
    }
    if (contributed) {
      methods.push(step.method);
    }
  }

  return { fields: merged, methods };
}

/**
 * Adapter genérico: aplica para cualquier tienda sin adapter dedicado
 * (Walmart, Target, Best Buy, Gap, The North Face, Backcountry, etc.).
 */
export const genericAdapter: StoreAdapter = {
  id: "generic",
  matches: () => true,
  extract: ($) => runGenericPipeline($).fields,
};
