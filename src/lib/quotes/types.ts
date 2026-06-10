import type { CheerioAPI } from "cheerio";

/** Método del pipeline que aportó datos a la extracción. */
export type ExtractionMethod =
  | "json-ld"
  | "open-graph"
  | "meta-tags"
  | "html-fallback"
  | "store-adapter";

/** Resultado de extraer datos de un producto desde una URL de tienda. */
export interface ProductQuoteExtract {
  sourceUrl: string;
  title: string | null;
  price: number | null;
  /** Código ISO 4217 (ej. "USD") si se detectó. */
  currency: string | null;
  /** URL absoluta de la imagen principal. */
  image: string | null;
  brand: string | null;
  /** Disponibilidad normalizada desde schema.org/OG (ej. "InStock"). */
  availability: string | null;
  /** Id del adapter de tienda usado ("amazon", "generic", ...). */
  store: string;
  /** Métodos que aportaron datos, en orden de aplicación. */
  extractedBy: ExtractionMethod[];
}

/** Contrato de respuesta de POST /api/quotes/extract. */
export type QuoteExtractResult =
  | { ok: true; product: ProductQuoteExtract }
  | { ok: false; error: string; needsManualInput: true };

/** Campos crudos que un extractor/adapter puede aportar (precio sin parsear). */
export interface RawExtractedFields {
  title?: string | null;
  /** Precio crudo: puede ser "1,299.99", "$49", número, etc. */
  price?: string | number | null;
  currency?: string | null;
  image?: string | null;
  brand?: string | null;
  availability?: string | null;
}

/** Adapter de extracción específico de una tienda. */
export interface StoreAdapter {
  /** Identificador único, ej. "amazon". */
  id: string;
  /** ¿Este adapter maneja la URL dada? (match por hostname). */
  matches(url: URL): boolean;
  /** Normalización opcional de la URL (ej. Amazon → /dp/ASIN). */
  canonicalizeUrl?(url: URL): URL;
  /**
   * Extrae campos usando selectores específicos de la tienda.
   * Sus valores PISAN a los del pipeline genérico (campo a campo).
   */
  extract($: CheerioAPI, url: URL): RawExtractedFields;
}

/** Input para crear una solicitud de cotización (POST /api/quotes). */
export interface QuoteRequestInput {
  sourceUrl: string;
  title: string;
  price?: number | null;
  currency?: string | null;
  image?: string | null;
  size?: string | null;
  color?: string | null;
  notes?: string | null;
}

/** Solicitud de cotización persistida. */
export interface QuoteRequest extends QuoteRequestInput {
  id: string;
  status: "pending";
  createdAt: string;
}
