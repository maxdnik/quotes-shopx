import * as cheerio from "cheerio";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { extractProduct } from "@/lib/quotes/extract-product";
import { safeFetchHtml } from "@/lib/quotes/safe-fetch";
import { resolveAdapter } from "@/lib/quotes/stores";
import { amazonAdapter } from "@/lib/quotes/stores/amazon";
import { runGenericPipeline } from "@/lib/quotes/stores/generic";

vi.mock("@/lib/quotes/safe-fetch", () => ({
  safeFetchHtml: vi.fn(),
}));

const mockedFetch = vi.mocked(safeFetchHtml);

beforeEach(() => {
  mockedFetch.mockReset();
});

/* ------------------------------------------------------------------ */
/* Fixtures                                                            */
/* ------------------------------------------------------------------ */

const JSON_LD_HTML = `<!doctype html><html><head>
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Nike Air Max 90",
  "image": ["https://cdn.store.com/airmax90.jpg"],
  "brand": { "@type": "Brand", "name": "Nike" },
  "offers": {
    "@type": "Offer",
    "price": "129.99",
    "priceCurrency": "USD",
    "availability": "https://schema.org/InStock"
  }
}
</script>
</head><body><h1>Otra cosa</h1></body></html>`;

const JSON_LD_GRAPH_HTML = `<!doctype html><html><head>
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "name": "Tienda" },
    {
      "@type": "Product",
      "name": "Campera The North Face",
      "image": { "@type": "ImageObject", "url": "https://cdn.tnf.com/campera.jpg" },
      "brand": "The North Face",
      "offers": {
        "@type": "AggregateOffer",
        "lowPrice": "249.00",
        "highPrice": "299.00",
        "priceCurrency": "USD"
      }
    }
  ]
}
</script>
</head><body></body></html>`;

const OG_HTML = `<!doctype html><html><head>
<meta property="og:title" content="Walmart TV 55 pulgadas" />
<meta property="og:image" content="https://i5.walmartimages.com/tv55.jpg" />
<meta property="product:price:amount" content="398.00" />
<meta property="product:price:currency" content="usd" />
<meta property="og:availability" content="instock" />
</head><body></body></html>`;

const META_HTML = `<!doctype html><html><head>
<meta name="twitter:title" content="Zapatillas Target" />
<meta name="twitter:image" content="https://target.scene7.com/zapas.jpg" />
<meta itemprop="price" content="59.99" />
<meta itemprop="priceCurrency" content="USD" />
</head><body></body></html>`;

const FALLBACK_HTML = `<!doctype html><html><head>
<title>Remera básica - MiTienda</title>
</head><body>
<h1>Remera básica</h1>
<img src="/logo.svg" width="40" height="40" />
<img src="https://cdn.mitienda.com/remera-roja.jpg" width="600" height="600" />
<div class="product-price">$19.99</div>
</body></html>`;

const AMAZON_HTML = `<!doctype html><html><head><title>Amazon.com</title></head><body>
<span id="productTitle"> Echo Dot (5th Gen) Smart Speaker </span>
<div id="bylineInfo">Visit the Amazon Store</div>
<div id="corePriceDisplay_desktop_feature_div">
  <span class="a-price"><span class="a-offscreen">$49.99</span></span>
</div>
<div id="imgTagWrapperId">
  <img id="landingImage" src="https://m.media-amazon.com/images/I/echo.jpg"
       data-old-hires="https://m.media-amazon.com/images/I/echo-hires.jpg" />
</div>
<div id="availability"><span> In Stock </span></div>
</body></html>`;

const EMPTY_HTML = `<!doctype html><html><head></head><body><p>nada</p></body></html>`;

/* ------------------------------------------------------------------ */
/* Pipeline genérico                                                   */
/* ------------------------------------------------------------------ */

describe("runGenericPipeline", () => {
  it("A) extrae desde JSON-LD Product", () => {
    const { fields, methods } = runGenericPipeline(cheerio.load(JSON_LD_HTML));
    expect(fields.title).toBe("Nike Air Max 90");
    expect(fields.price).toBe("129.99");
    expect(fields.currency).toBe("USD");
    expect(fields.image).toBe("https://cdn.store.com/airmax90.jpg");
    expect(fields.brand).toBe("Nike");
    expect(fields.availability).toBe("InStock");
    expect(methods).toContain("json-ld");
  });

  it("A) soporta @graph y AggregateOffer", () => {
    const { fields } = runGenericPipeline(cheerio.load(JSON_LD_GRAPH_HTML));
    expect(fields.title).toBe("Campera The North Face");
    expect(fields.price).toBe("249.00");
    expect(fields.image).toBe("https://cdn.tnf.com/campera.jpg");
    expect(fields.brand).toBe("The North Face");
  });

  it("B) extrae desde Open Graph", () => {
    const { fields, methods } = runGenericPipeline(cheerio.load(OG_HTML));
    expect(fields.title).toBe("Walmart TV 55 pulgadas");
    expect(fields.price).toBe("398.00");
    expect(fields.currency).toBe("USD");
    expect(fields.image).toBe("https://i5.walmartimages.com/tv55.jpg");
    expect(methods).toContain("open-graph");
  });

  it("C) extrae desde meta tags comunes", () => {
    const { fields, methods } = runGenericPipeline(cheerio.load(META_HTML));
    expect(fields.title).toBe("Zapatillas Target");
    expect(fields.price).toBe("59.99");
    expect(fields.currency).toBe("USD");
    expect(methods).toContain("meta-tags");
  });

  it("D) extrae desde HTML como fallback", () => {
    const { fields, methods } = runGenericPipeline(cheerio.load(FALLBACK_HTML));
    expect(fields.title).toBe("Remera básica");
    expect(fields.price).toBe("$19.99");
    expect(fields.image).toBe("https://cdn.mitienda.com/remera-roja.jpg");
    expect(methods).toContain("html-fallback");
  });

  it("JSON-LD tiene prioridad sobre OG para el mismo campo", () => {
    const html = JSON_LD_HTML.replace(
      "</head>",
      '<meta property="og:title" content="Otro título OG" /></head>',
    );
    const { fields } = runGenericPipeline(cheerio.load(html));
    expect(fields.title).toBe("Nike Air Max 90");
  });
});

/* ------------------------------------------------------------------ */
/* Adapters                                                            */
/* ------------------------------------------------------------------ */

describe("resolveAdapter", () => {
  it.each([
    ["https://www.amazon.com/dp/B08N5WRWNW", "amazon"],
    ["https://www.ebay.com/itm/123", "ebay"],
    ["https://www.nike.com/t/air-max-90", "nike"],
    ["https://www.adidas.com/us/samba-og/B75806.html", "adidas"],
    ["https://www.ralphlauren.com/men-polo-shirts", "ralph-lauren"],
    ["https://www.walmart.com/ip/123", "generic"],
    ["https://www.target.com/p/abc", "generic"],
    ["https://www.backcountry.com/x", "generic"],
  ])("%s → adapter %s", (url, adapterId) => {
    expect(resolveAdapter(new URL(url)).id).toBe(adapterId);
  });

  it("no matchea dominios que contienen el nombre de la tienda", () => {
    expect(resolveAdapter(new URL("https://fakeamazon.com/x")).id).toBe("generic");
    expect(resolveAdapter(new URL("https://amazon.com.evil.io/x")).id).toBe("generic");
  });
});

describe("amazonAdapter", () => {
  it("extrae con selectores específicos de Amazon", () => {
    const fields = amazonAdapter.extract(
      cheerio.load(AMAZON_HTML),
      new URL("https://www.amazon.com/dp/B09B8V1LZ3"),
    );
    expect(fields.title).toBe("Echo Dot (5th Gen) Smart Speaker");
    expect(fields.price).toBe("$49.99");
    expect(fields.image).toBe("https://m.media-amazon.com/images/I/echo-hires.jpg");
    expect(fields.brand).toBe("Amazon");
    expect(fields.availability).toBe("In Stock");
  });

  it("canonicaliza la URL a /dp/ASIN", () => {
    const url = new URL(
      "https://www.amazon.com/Echo-Dot-5th-Gen/dp/B09B8V1LZ3/ref=sr_1_1?keywords=echo",
    );
    expect(amazonAdapter.canonicalizeUrl?.(url).toString()).toBe(
      "https://www.amazon.com/dp/B09B8V1LZ3",
    );
  });
});

/* ------------------------------------------------------------------ */
/* Orquestador extractProduct (con fetch mockeado)                     */
/* ------------------------------------------------------------------ */

describe("extractProduct", () => {
  it("devuelve invalid-url para URLs bloqueadas o malformadas", async () => {
    expect((await extractProduct("http://localhost/x")).kind).toBe("invalid-url");
    expect((await extractProduct("http://169.254.169.254/x")).kind).toBe("invalid-url");
    expect((await extractProduct("no-es-url")).kind).toBe("invalid-url");
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("extrae producto completo desde JSON-LD", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      html: JSON_LD_HTML,
      finalUrl: "https://www.nike.com/t/air-max-90",
    });

    const outcome = await extractProduct("https://www.nike.com/t/air-max-90");
    expect(outcome.kind).toBe("result");
    if (outcome.kind !== "result" || !outcome.result.ok) {
      throw new Error("se esperaba extracción exitosa");
    }
    const product = outcome.result.product;
    expect(product.title).toBe("Nike Air Max 90");
    expect(product.price).toBe(129.99);
    expect(product.currency).toBe("USD");
    expect(product.image).toBe("https://cdn.store.com/airmax90.jpg");
    expect(product.brand).toBe("Nike");
    expect(product.availability).toBe("InStock");
    expect(product.store).toBe("nike");
    expect(product.extractedBy).toContain("json-ld");
  });

  it("el adapter pisa al pipeline genérico", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      html: AMAZON_HTML,
      finalUrl: "https://www.amazon.com/dp/B09B8V1LZ3",
    });

    const outcome = await extractProduct("https://www.amazon.com/dp/B09B8V1LZ3");
    if (outcome.kind !== "result" || !outcome.result.ok) {
      throw new Error("se esperaba extracción exitosa");
    }
    const product = outcome.result.product;
    expect(product.title).toBe("Echo Dot (5th Gen) Smart Speaker");
    expect(product.price).toBe(49.99);
    expect(product.currency).toBe("USD"); // inferida del símbolo $
    expect(product.store).toBe("amazon");
    expect(product.extractedBy).toContain("store-adapter");
    expect(product.sourceUrl).toBe("https://www.amazon.com/dp/B09B8V1LZ3");
  });

  it("devuelve ok:false amigable cuando la tienda bloquea", async () => {
    mockedFetch.mockResolvedValue({ ok: false, reason: "blocked-by-store" });

    const outcome = await extractProduct("https://www.amazon.com/dp/B09B8V1LZ3");
    expect(outcome.kind).toBe("result");
    if (outcome.kind !== "result") throw new Error("unreachable");
    expect(outcome.result).toEqual({
      ok: false,
      error: "No pudimos obtener los datos del producto.",
      needsManualInput: true,
    });
  });

  it("devuelve ok:false ante una página anti-bot (ej. Walmart)", async () => {
    const botHtml = `<!doctype html><html><head><title>Robot or human?</title></head>
      <body><h1>Robot or human?</h1><p>Activate and hold the button…</p></body></html>`;
    mockedFetch.mockResolvedValue({
      ok: true,
      html: botHtml,
      finalUrl: "https://www.walmart.com/ip/123",
    });

    const outcome = await extractProduct("https://www.walmart.com/ip/123");
    if (outcome.kind !== "result") throw new Error("unreachable");
    expect(outcome.result).toEqual({
      ok: false,
      error: "No pudimos obtener los datos del producto.",
      needsManualInput: true,
    });
  });

  it("devuelve ok:false cuando no hay título extraíble", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      html: EMPTY_HTML,
      finalUrl: "https://store.example.com/p/1",
    });

    const outcome = await extractProduct("https://store.example.com/p/1");
    if (outcome.kind !== "result") throw new Error("unreachable");
    expect(outcome.result.ok).toBe(false);
  });

  it("resuelve imágenes relativas contra la URL final", async () => {
    const html = `<!doctype html><html><head>
      <meta property="og:title" content="Producto Relativo" />
      <meta property="og:image" content="/images/foto.jpg" />
      </head><body></body></html>`;
    mockedFetch.mockResolvedValue({
      ok: true,
      html,
      finalUrl: "https://store.example.com/p/1",
    });

    const outcome = await extractProduct("https://store.example.com/p/1");
    if (outcome.kind !== "result" || !outcome.result.ok) {
      throw new Error("se esperaba extracción exitosa");
    }
    expect(outcome.result.product.image).toBe(
      "https://store.example.com/images/foto.jpg",
    );
  });
});
