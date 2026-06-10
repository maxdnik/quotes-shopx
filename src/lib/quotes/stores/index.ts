import type { StoreAdapter } from "@/lib/quotes/types";

import { adidasAdapter } from "@/lib/quotes/stores/adidas";
import { amazonAdapter } from "@/lib/quotes/stores/amazon";
import { ebayAdapter } from "@/lib/quotes/stores/ebay";
import { genericAdapter } from "@/lib/quotes/stores/generic";
import { nikeAdapter } from "@/lib/quotes/stores/nike";
import { ralphLaurenAdapter } from "@/lib/quotes/stores/ralph-lauren";

/**
 * Registry de adapters por tienda.
 *
 * Para agregar una tienda nueva:
 *   1. Crear src/lib/quotes/stores/<tienda>.ts implementando StoreAdapter.
 *   2. Agregarlo a este array.
 * Las tiendas sin adapter dedicado usan el pipeline genérico
 * (JSON-LD → Open Graph → meta tags → HTML fallback).
 */
const STORE_ADAPTERS: StoreAdapter[] = [
  amazonAdapter,
  ebayAdapter,
  nikeAdapter,
  adidasAdapter,
  ralphLaurenAdapter,
];

/** Devuelve el adapter dedicado que matchea la URL, o el genérico. */
export function resolveAdapter(url: URL): StoreAdapter {
  return STORE_ADAPTERS.find((adapter) => adapter.matches(url)) ?? genericAdapter;
}

export { genericAdapter };
