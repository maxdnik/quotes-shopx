import dns from "node:dns/promises";
import net from "node:net";

import {
  isBlockedHostname,
  isPrivateAddress,
  validateAndNormalizeUrl,
} from "@/lib/quotes/normalize-url";

const FETCH_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 5;
const MAX_BODY_BYTES = 5 * 1024 * 1024; // 5 MB

/** User-Agent realista de Chrome desktop para no ser rechazados de entrada. */
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const REQUEST_HEADERS: Record<string, string> = {
  "User-Agent": USER_AGENT,
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "Cache-Control": "no-cache",
  Pragma: "no-cache",
  "Upgrade-Insecure-Requests": "1",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-User": "?1",
};

export type SafeFetchReason =
  | "ssrf-blocked"
  | "dns-error"
  | "timeout"
  | "blocked-by-store"
  | "http-error"
  | "not-html"
  | "too-large"
  | "too-many-redirects"
  | "network-error";

export type SafeFetchResult =
  | { ok: true; html: string; finalUrl: string }
  | { ok: false; reason: SafeFetchReason; detail?: string };

/**
 * Verifica que el hostname no resuelva a una IP privada/reservada
 * (anti-SSRF, mitiga DNS rebinding básico resolviendo antes del fetch).
 */
async function assertPublicHost(hostname: string): Promise<SafeFetchResult | null> {
  const bareHost = hostname.replace(/^\[|\]$/g, "");

  if (isBlockedHostname(bareHost) && net.isIP(bareHost) === 0) {
    return { ok: false, reason: "ssrf-blocked", detail: bareHost };
  }

  if (net.isIP(bareHost) !== 0) {
    return isPrivateAddress(bareHost)
      ? { ok: false, reason: "ssrf-blocked", detail: bareHost }
      : null;
  }

  try {
    const records = await dns.lookup(bareHost, { all: true, verbatim: true });
    if (records.length === 0) {
      return { ok: false, reason: "dns-error", detail: bareHost };
    }
    for (const record of records) {
      if (isPrivateAddress(record.address)) {
        return { ok: false, reason: "ssrf-blocked", detail: record.address };
      }
    }
  } catch {
    return { ok: false, reason: "dns-error", detail: bareHost };
  }

  return null;
}

/** Lee el body como texto con un tope de bytes para no agotar memoria. */
async function readBodyCapped(response: Response): Promise<string | null> {
  const reader = response.body?.getReader();
  if (!reader) {
    const text = await response.text();
    return text.length <= MAX_BODY_BYTES ? text : null;
  }

  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8").decode(merged);
}

/**
 * Descarga el HTML de una URL pública con protecciones:
 * timeout global, redirects revalidados manualmente, tope de tamaño,
 * verificación de content-type y headers de navegador realistas.
 * Nunca lanza: siempre devuelve un resultado tipado.
 */
export async function safeFetchHtml(initialUrl: URL): Promise<SafeFetchResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    let currentUrl = initialUrl;

    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
      const hostCheck = await assertPublicHost(currentUrl.hostname);
      if (hostCheck) {
        return hostCheck;
      }

      let response: Response;
      try {
        response = await fetch(currentUrl.toString(), {
          method: "GET",
          headers: REQUEST_HEADERS,
          redirect: "manual",
          signal: controller.signal,
        });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return { ok: false, reason: "timeout" };
        }
        return {
          ok: false,
          reason: "network-error",
          detail: error instanceof Error ? error.message : String(error),
        };
      }

      // Redirect: validar el destino y seguir manualmente.
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) {
          // Redirect sin destino: típico de bot-walls (Akamai/PerimeterX).
          return {
            ok: false,
            reason: "blocked-by-store",
            detail: `HTTP ${response.status} sin Location`,
          };
        }
        let nextUrl: URL;
        try {
          nextUrl = new URL(location, currentUrl);
        } catch {
          return { ok: false, reason: "http-error", detail: "Redirect inválido" };
        }
        const revalidated = validateAndNormalizeUrl(nextUrl.toString());
        if (!revalidated.ok) {
          return { ok: false, reason: "ssrf-blocked", detail: nextUrl.hostname };
        }
        currentUrl = revalidated.url;
        continue;
      }

      if (response.status === 403 || response.status === 429 || response.status === 503) {
        return { ok: false, reason: "blocked-by-store", detail: `HTTP ${response.status}` };
      }

      if (!response.ok) {
        return { ok: false, reason: "http-error", detail: `HTTP ${response.status}` };
      }

      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
        return { ok: false, reason: "not-html", detail: contentType };
      }

      let html: string | null;
      try {
        html = await readBodyCapped(response);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return { ok: false, reason: "timeout" };
        }
        return { ok: false, reason: "network-error" };
      }
      if (html === null) {
        return { ok: false, reason: "too-large" };
      }

      return { ok: true, html, finalUrl: currentUrl.toString() };
    }

    return { ok: false, reason: "too-many-redirects" };
  } finally {
    clearTimeout(timer);
  }
}
