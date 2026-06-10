import net from "node:net";

export type UrlValidationResult =
  | { ok: true; url: URL }
  | { ok: false; reason: string };

/** Parámetros de tracking que se eliminan al normalizar. */
const TRACKING_PARAM_PREFIXES = ["utm_"];
const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "msclkid",
  "ttclid",
  "twclid",
  "igshid",
  "mc_cid",
  "mc_eid",
  "ref",
  "ref_",
  "tag",
  "ascsubtag",
  "afsrc",
  "cmpid",
  "cid",
  "sid",
  "spm",
]);

/** Hostnames / sufijos que nunca se permiten (anti-SSRF). */
const BLOCKED_HOSTNAMES = new Set(["localhost", "broadcasthost"]);
const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa"];

/**
 * ¿La IP (v4 o v6) pertenece a un rango privado/reservado?
 * Se usa tanto para IPs literales en la URL como para el resultado del
 * lookup de DNS previo al fetch (mitiga DNS rebinding básico).
 */
export function isPrivateAddress(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    return isPrivateIPv4(ip);
  }
  if (version === 6) {
    return isPrivateIPv6(ip);
  }
  // No es una IP válida: que lo decida la validación de hostname.
  return false;
}

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return true; // malformada → tratar como bloqueada
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8 "this network"
  if (a === 10) return true; // 10.0.0.0/8 privada
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local (metadata cloud)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 privada
  if (a === 192 && b === 0) return true; // 192.0.0.0/24 + 192.0.2.0/24 reservadas
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 privada
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a >= 224) return true; // multicast 224/4 + reservado 240/4 + broadcast
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  // IPv4 embebida en IPv6 (::ffff:127.0.0.1, ::ffff:10.0.0.1, etc.)
  const v4Match = lower.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (v4Match) {
    return isPrivateIPv4(v4Match[1]);
  }
  if (lower === "::" || lower === "::1") return true; // unspecified / loopback
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // fc00::/7 ULA
  if (
    lower.startsWith("fe8") ||
    lower.startsWith("fe9") ||
    lower.startsWith("fea") ||
    lower.startsWith("feb")
  ) {
    return true; // fe80::/10 link-local
  }
  return false;
}

/** ¿El hostname está explícitamente bloqueado por nombre? */
export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) return true;
  // Hostnames sin punto ("intranet", "router") no son dominios públicos.
  if (!host.includes(".")) return true;
  return false;
}

/**
 * Valida y normaliza la URL ingresada por el usuario.
 * - Solo http/https.
 * - Bloquea localhost, dominios internos e IPs privadas/reservadas (anti-SSRF).
 * - Elimina parámetros de tracking y el hash.
 */
export function validateAndNormalizeUrl(raw: string): UrlValidationResult {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return { ok: false, reason: "La URL es requerida." };
  }

  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { ok: false, reason: "La URL no es válida." };
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, reason: "Solo se permiten URLs http:// o https://." };
  }

  if (url.username || url.password) {
    return { ok: false, reason: "No se permiten credenciales en la URL." };
  }

  // hostname de una URL con IPv6 viene como "[::1]" → limpiar corchetes.
  const hostname = url.hostname.replace(/^\[|\]$/g, "");

  if (isBlockedHostname(hostname)) {
    return { ok: false, reason: "Esa dirección no está permitida." };
  }

  if (net.isIP(hostname) !== 0 && isPrivateAddress(hostname)) {
    return { ok: false, reason: "Esa dirección no está permitida." };
  }

  // Normalización: sin hash y sin parámetros de tracking.
  url.hash = "";
  const toDelete: string[] = [];
  url.searchParams.forEach((_value, key) => {
    const lower = key.toLowerCase();
    if (
      TRACKING_PARAMS.has(lower) ||
      TRACKING_PARAM_PREFIXES.some((prefix) => lower.startsWith(prefix))
    ) {
      toDelete.push(key);
    }
  });
  for (const key of toDelete) {
    url.searchParams.delete(key);
  }

  return { ok: true, url };
}
