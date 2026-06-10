import { describe, expect, it } from "vitest";

import {
  isPrivateAddress,
  validateAndNormalizeUrl,
} from "@/lib/quotes/normalize-url";

describe("validateAndNormalizeUrl", () => {
  it("acepta URLs https de tiendas", () => {
    const result = validateAndNormalizeUrl("https://www.amazon.com/dp/B08N5WRWNW");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.url.hostname).toBe("www.amazon.com");
    }
  });

  it("acepta http", () => {
    expect(validateAndNormalizeUrl("http://example.com/product").ok).toBe(true);
  });

  it("rechaza strings que no son URL", () => {
    expect(validateAndNormalizeUrl("no es una url").ok).toBe(false);
    expect(validateAndNormalizeUrl("").ok).toBe(false);
  });

  it("rechaza protocolos no http/https", () => {
    expect(validateAndNormalizeUrl("ftp://example.com/file").ok).toBe(false);
    expect(validateAndNormalizeUrl("javascript:alert(1)").ok).toBe(false);
    expect(validateAndNormalizeUrl("file:///etc/passwd").ok).toBe(false);
  });

  it("rechaza localhost y dominios internos (anti-SSRF)", () => {
    expect(validateAndNormalizeUrl("http://localhost:3000/admin").ok).toBe(false);
    expect(validateAndNormalizeUrl("http://app.localhost/x").ok).toBe(false);
    expect(validateAndNormalizeUrl("http://server.local/x").ok).toBe(false);
    expect(validateAndNormalizeUrl("http://api.internal/x").ok).toBe(false);
    expect(validateAndNormalizeUrl("http://intranet/x").ok).toBe(false);
  });

  it("rechaza IPs privadas/reservadas (anti-SSRF)", () => {
    expect(validateAndNormalizeUrl("http://127.0.0.1/x").ok).toBe(false);
    expect(validateAndNormalizeUrl("http://10.0.0.5/x").ok).toBe(false);
    expect(validateAndNormalizeUrl("http://172.16.0.1/x").ok).toBe(false);
    expect(validateAndNormalizeUrl("http://192.168.1.1/x").ok).toBe(false);
    expect(validateAndNormalizeUrl("http://169.254.169.254/meta").ok).toBe(false);
    expect(validateAndNormalizeUrl("http://0.0.0.0/x").ok).toBe(false);
    expect(validateAndNormalizeUrl("http://[::1]/x").ok).toBe(false);
    expect(validateAndNormalizeUrl("http://[fd00::1]/x").ok).toBe(false);
  });

  it("rechaza URLs con credenciales", () => {
    expect(validateAndNormalizeUrl("https://user:pass@example.com/x").ok).toBe(false);
  });

  it("elimina parámetros de tracking y hash", () => {
    const result = validateAndNormalizeUrl(
      "https://store.com/p/1?utm_source=fb&utm_campaign=x&fbclid=abc&color=red#reviews",
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.url.toString()).toBe("https://store.com/p/1?color=red");
    }
  });
});

describe("isPrivateAddress", () => {
  it("detecta rangos IPv4 privados", () => {
    expect(isPrivateAddress("127.0.0.1")).toBe(true);
    expect(isPrivateAddress("10.1.2.3")).toBe(true);
    expect(isPrivateAddress("172.31.255.255")).toBe(true);
    expect(isPrivateAddress("192.168.0.1")).toBe(true);
    expect(isPrivateAddress("169.254.169.254")).toBe(true);
    expect(isPrivateAddress("100.64.0.1")).toBe(true);
  });

  it("acepta IPv4 públicas", () => {
    expect(isPrivateAddress("8.8.8.8")).toBe(false);
    expect(isPrivateAddress("151.101.1.140")).toBe(false);
    expect(isPrivateAddress("172.15.0.1")).toBe(false);
    expect(isPrivateAddress("172.32.0.1")).toBe(false);
  });

  it("detecta rangos IPv6 privados", () => {
    expect(isPrivateAddress("::1")).toBe(true);
    expect(isPrivateAddress("fd12:3456::1")).toBe(true);
    expect(isPrivateAddress("fe80::1")).toBe(true);
    expect(isPrivateAddress("::ffff:192.168.0.1")).toBe(true);
  });

  it("acepta IPv6 públicas", () => {
    expect(isPrivateAddress("2607:f8b0:4004:c07::65")).toBe(false);
  });
});
