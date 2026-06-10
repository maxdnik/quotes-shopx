import { NextResponse } from "next/server";

import { getQuoteRepository } from "@/lib/quotes/quote-store";
import type { QuoteRequestInput } from "@/lib/quotes/types";

export const runtime = "nodejs";

const MAX_FIELD_LENGTH = 500;
const MAX_NOTES_LENGTH = 2000;

type ValidationResult =
  | { ok: true; input: QuoteRequestInput }
  | { ok: false; error: string };

function optionalString(
  value: unknown,
  field: string,
  maxLength: number,
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (value === undefined || value === null || value === "") {
    return { ok: true, value: null };
  }
  if (typeof value !== "string") {
    return { ok: false, error: `El campo "${field}" debe ser un texto.` };
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    return {
      ok: false,
      error: `El campo "${field}" no puede superar ${maxLength} caracteres.`,
    };
  }
  return { ok: true, value: trimmed || null };
}

function validateQuoteInput(body: unknown): ValidationResult {
  if (typeof body !== "object" || body === null) {
    return { ok: false, error: "El body debe ser un objeto JSON." };
  }
  const data = body as Record<string, unknown>;

  // sourceUrl: requerida, http/https.
  if (typeof data.sourceUrl !== "string" || data.sourceUrl.trim().length === 0) {
    return { ok: false, error: "El campo \"sourceUrl\" es requerido." };
  }
  let sourceUrl: URL;
  try {
    sourceUrl = new URL(data.sourceUrl.trim());
  } catch {
    return { ok: false, error: "El campo \"sourceUrl\" no es una URL válida." };
  }
  if (sourceUrl.protocol !== "http:" && sourceUrl.protocol !== "https:") {
    return { ok: false, error: "La URL del producto debe ser http:// o https://." };
  }

  // title: requerido.
  if (typeof data.title !== "string" || data.title.trim().length === 0) {
    return { ok: false, error: "El nombre del producto es requerido." };
  }
  const title = data.title.trim().slice(0, MAX_FIELD_LENGTH);

  // price: opcional, número positivo.
  let price: number | null = null;
  if (data.price !== undefined && data.price !== null && data.price !== "") {
    const parsed =
      typeof data.price === "number" ? data.price : Number.parseFloat(String(data.price));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return { ok: false, error: "El precio debe ser un número mayor a 0." };
    }
    price = Math.round(parsed * 100) / 100;
  }

  // currency: opcional, código de 3 letras.
  let currency: string | null = null;
  if (data.currency !== undefined && data.currency !== null && data.currency !== "") {
    if (typeof data.currency !== "string" || !/^[A-Za-z]{3}$/.test(data.currency.trim())) {
      return { ok: false, error: "La moneda debe ser un código de 3 letras (ej. USD)." };
    }
    currency = data.currency.trim().toUpperCase();
  }

  // image: opcional, URL http/https.
  let image: string | null = null;
  if (data.image !== undefined && data.image !== null && data.image !== "") {
    if (typeof data.image !== "string") {
      return { ok: false, error: "La imagen debe ser una URL." };
    }
    try {
      const imageUrl = new URL(data.image.trim());
      if (imageUrl.protocol !== "http:" && imageUrl.protocol !== "https:") {
        return { ok: false, error: "La imagen debe ser una URL http:// o https://." };
      }
      image = imageUrl.toString();
    } catch {
      return { ok: false, error: "La imagen debe ser una URL válida." };
    }
  }

  const size = optionalString(data.size, "size", MAX_FIELD_LENGTH);
  if (!size.ok) return size;
  const color = optionalString(data.color, "color", MAX_FIELD_LENGTH);
  if (!color.ok) return color;
  const notes = optionalString(data.notes, "notes", MAX_NOTES_LENGTH);
  if (!notes.ok) return notes;

  return {
    ok: true,
    input: {
      sourceUrl: sourceUrl.toString(),
      title,
      price,
      currency,
      image,
      size: size.value,
      color: color.value,
      notes: notes.value,
    },
  };
}

/**
 * POST /api/quotes — guarda una solicitud de cotización.
 * 201 → { ok: true, quote }
 * 400 → { ok: false, error }
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "El body debe ser JSON válido." },
      { status: 400 },
    );
  }

  const validation = validateQuoteInput(body);
  if (!validation.ok) {
    return NextResponse.json({ ok: false, error: validation.error }, { status: 400 });
  }

  try {
    const quote = await getQuoteRepository().save(validation.input);
    return NextResponse.json({ ok: true, quote }, { status: 201 });
  } catch (error) {
    console.error("[quotes] error guardando solicitud:", error);
    return NextResponse.json(
      { ok: false, error: "No pudimos guardar la solicitud. Probá de nuevo." },
      { status: 500 },
    );
  }
}

/** GET /api/quotes — lista las solicitudes guardadas (verificación en v1). */
export async function GET() {
  const quotes = await getQuoteRepository().list();
  return NextResponse.json({ ok: true, quotes });
}
