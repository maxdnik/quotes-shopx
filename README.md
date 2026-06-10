# ShopX — Cotizaciones (quotes-shopx)

Módulo de **cotizaciones** de ShopX: el usuario pega el link de un producto de una tienda online de USA y el sistema extrae automáticamente nombre, precio, imagen, marca, moneda y disponibilidad. Luego puede completar talle/color/notas y solicitar la cotización.

## Stack

- **Next.js 16** (App Router) + **TypeScript** (strict)
- **cheerio** para parsear HTML
- **vitest** para tests unitarios
- Sin servicios pagos, sin claves de API, persistencia en memoria (lista para migrar a MongoDB)

## Cómo correrlo local

```bash
git clone https://github.com/maxdnik/quotes-shopx.git
cd quotes-shopx
npm install
npm run dev
```

Abrir **http://localhost:3000/quotes**

Otros comandos:

```bash
npm test           # tests unitarios (vitest)
npm run typecheck  # tsc --noEmit
npm run build      # build de producción
npm start          # servir el build
```

## Cómo funciona

### 1. Extracción — `POST /api/quotes/extract`

```bash
curl -s -X POST http://localhost:3000/api/quotes/extract \
  -H "Content-Type: application/json" \
  -d '{"url": "https://www.ebay.com/itm/365508921252"}'
```

Respuesta exitosa:

```json
{
  "ok": true,
  "product": {
    "sourceUrl": "https://...",
    "title": "…",
    "price": 99.99,
    "currency": "USD",
    "image": "https://…",
    "brand": "…",
    "availability": "InStock",
    "store": "ebay",
    "extractedBy": ["json-ld", "store-adapter"]
  }
}
```

Respuesta fallida (la UI muestra el formulario manual):

```json
{
  "ok": false,
  "error": "No pudimos obtener los datos del producto.",
  "needsManualInput": true
}
```

El extractor intenta, **en este orden**:

1. **JSON-LD** `schema.org/Product` (incluye `@graph` y `AggregateOffer`)
2. **Open Graph** (`og:title`, `product:price:amount`, …)
3. **Meta tags comunes** (`twitter:*`, `itemprop=price`, …)
4. **HTML fallback** (`<title>`, `h1`, selectores de precio, primera imagen significativa)

Después corre el **adapter de la tienda** (si existe), cuyos selectores específicos pisan al resultado genérico campo a campo.

### 2. Guardar solicitud — `POST /api/quotes`

```bash
curl -s -X POST http://localhost:3000/api/quotes \
  -H "Content-Type: application/json" \
  -d '{"sourceUrl":"https://www.nike.com/t/air-max-90","title":"Nike Air Max 90","price":129.99,"currency":"USD","size":"10.5 US","color":"Blanco","notes":"Sin apuro"}'
```

`GET /api/quotes` lista las solicitudes guardadas en memoria.

## Tiendas soportadas

| Tienda | Adapter |
|---|---|
| Amazon | dedicado (`stores/amazon.ts`, canonicaliza a `/dp/ASIN`) |
| eBay | dedicado (`stores/ebay.ts`) |
| Nike | dedicado (`stores/nike.ts`) |
| Adidas | dedicado (`stores/adidas.ts`) |
| Polo Ralph Lauren | dedicado (`stores/ralph-lauren.ts`) |
| Walmart, Target, Best Buy, Gap, The North Face, Backcountry y cualquier otra | genérico (JSON-LD / OG / meta / HTML) |

> Nota: algunas tiendas (especialmente Amazon y Nike) bloquean requests automatizados según la IP. En ese caso la API responde `ok:false` y la UI ofrece el formulario manual: es comportamiento esperado, no un error.

### Agregar una tienda nueva

1. Crear `src/lib/quotes/stores/<tienda>.ts` implementando `StoreAdapter` (`id`, `matches(url)`, `extract($, url)` y opcionalmente `canonicalizeUrl`).
2. Agregarlo al array `STORE_ADAPTERS` en `src/lib/quotes/stores/index.ts`.

## Seguridad

- Solo URLs `http://` / `https://`.
- **Anti-SSRF**: bloqueo de `localhost`, dominios internos, IPs privadas/reservadas (IPv4 e IPv6), verificación de DNS previa al fetch y revalidación de cada redirect (máx. 5).
- Timeout de fetch (10s), tope de body (5 MB), verificación de content-type.
- User-Agent de navegador realista.
- Ningún error de scraping rompe la API: siempre responde JSON tipado.

## Migrar a MongoDB

La persistencia está detrás de la interfaz `QuoteRepository` (`src/lib/quotes/quote-store.ts`). Para usar MongoDB: implementar `MongoQuoteRepository` con el driver oficial y devolverla desde `getQuoteRepository()`. Los route handlers no conocen la implementación concreta.

## Estructura

```
src/
  app/
    quotes/page.tsx              # UI: pegar link → ver producto → solicitar cotización
    api/quotes/extract/route.ts  # POST extracción
    api/quotes/route.ts          # POST guardar / GET listar
  lib/quotes/
    types.ts                     # ProductQuoteExtract, QuoteExtractResult, StoreAdapter…
    extract-product.ts           # orquestador
    normalize-url.ts             # validación + anti-SSRF + limpieza de tracking
    parse-price.ts               # parsing de precios US/EU, símbolos → ISO
    safe-fetch.ts                # fetch con timeout, redirects seguros, tope de tamaño
    extractors.ts                # JSON-LD / Open Graph / meta / HTML fallback
    quote-store.ts               # QuoteRepository (in-memory, lista para MongoDB)
    stores/                      # adapters por tienda + registry
    __tests__/                   # tests unitarios (sin red)
```

## Subir a GitHub (repo propio)

```bash
git init
git add .
git commit -m "ShopX quotes v1"
git remote add origin git@github.com:<usuario>/<repo>.git
git push -u origin main
```
