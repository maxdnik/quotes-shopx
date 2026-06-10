import { NextResponse } from "next/server";

import { extractProduct } from "@/lib/quotes/extract-product";

// Necesario: usamos node:dns y node:net para las protecciones anti-SSRF.
export const runtime = "nodejs";

/**
 * POST /api/quotes/extract
 * Body: { "url": "https://..." }
 *
 * 200 → { ok: true, product: {...} }
 * 200 → { ok: false, error, needsManualInput: true }  (no se pudo extraer)
 * 400 → { ok: false, error, needsManualInput: true }  (input inválido o URL bloqueada)
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: "El body debe ser JSON válido con el campo \"url\".",
        needsManualInput: true,
      },
      { status: 400 },
    );
  }

  const url =
    typeof body === "object" && body !== null && "url" in body
      ? (body as { url: unknown }).url
      : null;

  if (typeof url !== "string" || url.trim().length === 0) {
    return NextResponse.json(
      {
        ok: false,
        error: "El campo \"url\" es requerido.",
        needsManualInput: true,
      },
      { status: 400 },
    );
  }

  const outcome = await extractProduct(url);

  if (outcome.kind === "invalid-url") {
    return NextResponse.json(
      { ok: false, error: outcome.reason, needsManualInput: true },
      { status: 400 },
    );
  }

  return NextResponse.json(outcome.result, { status: 200 });
}
