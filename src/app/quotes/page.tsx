"use client";

import { useState, type FormEvent } from "react";

import type { ProductQuoteExtract, QuoteRequest } from "@/lib/quotes/types";

import styles from "./quotes.module.css";

type Phase =
  | { name: "idle" }
  | { name: "loading" }
  | { name: "extracted"; product: ProductQuoteExtract }
  | { name: "manual"; message: string }
  | { name: "submitted"; quote: QuoteRequest };

interface QuoteFormState {
  title: string;
  price: string;
  image: string;
  size: string;
  color: string;
  notes: string;
}

const EMPTY_FORM: QuoteFormState = {
  title: "",
  price: "",
  image: "",
  size: "",
  color: "",
  notes: "",
};

function formatPrice(price: number, currency: string | null): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency ?? "USD",
    }).format(price);
  } catch {
    return `${currency ?? ""} ${price.toFixed(2)}`.trim();
  }
}

export default function QuotesPage() {
  const [url, setUrl] = useState("");
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const [form, setForm] = useState<QuoteFormState>(EMPTY_FORM);
  const [imageBroken, setImageBroken] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const setField = (field: keyof QuoteFormState) => (value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  async function handleSearch(event: FormEvent) {
    event.preventDefault();
    if (!url.trim() || phase.name === "loading") return;

    setPhase({ name: "loading" });
    setForm(EMPTY_FORM);
    setImageBroken(false);
    setSubmitError(null);

    try {
      const response = await fetch("/api/quotes/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      const data = await response.json();

      if (data.ok) {
        const product = data.product as ProductQuoteExtract;
        setForm({
          ...EMPTY_FORM,
          title: product.title ?? "",
          price: product.price != null ? String(product.price) : "",
          image: product.image ?? "",
        });
        setPhase({ name: "extracted", product });
      } else {
        setPhase({
          name: "manual",
          message:
            typeof data.error === "string"
              ? data.error
              : "No pudimos obtener los datos del producto.",
        });
      }
    } catch {
      setPhase({
        name: "manual",
        message: "Hubo un problema de conexión. Podés cargar los datos a mano.",
      });
    }
  }

  async function handleSubmitQuote(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setSubmitError(null);

    const product = phase.name === "extracted" ? phase.product : null;

    try {
      const response = await fetch("/api/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceUrl: product?.sourceUrl ?? url.trim(),
          title: form.title.trim(),
          price: form.price.trim() ? Number.parseFloat(form.price) : null,
          currency: product?.currency ?? (form.price.trim() ? "USD" : null),
          image: form.image.trim() || null,
          size: form.size.trim() || null,
          color: form.color.trim() || null,
          notes: form.notes.trim() || null,
        }),
      });
      const data = await response.json();

      if (data.ok) {
        setPhase({ name: "submitted", quote: data.quote as QuoteRequest });
      } else {
        setSubmitError(
          typeof data.error === "string"
            ? data.error
            : "No pudimos guardar la solicitud. Probá de nuevo.",
        );
      }
    } catch {
      setSubmitError("Hubo un problema de conexión. Probá de nuevo.");
    } finally {
      setSubmitting(false);
    }
  }

  function reset() {
    setUrl("");
    setPhase({ name: "idle" });
    setForm(EMPTY_FORM);
    setImageBroken(false);
    setSubmitError(null);
  }

  return (
    <div className={styles.container}>
      <div>
        <h1 className={styles.heading}>Cotizá un producto de USA</h1>
        <p className={styles.subheading}>
          Pegá el link del producto (Amazon, Nike, Adidas, eBay, Ralph Lauren y
          más) y lo buscamos por vos.
        </p>
      </div>

      {phase.name !== "submitted" && (
        <section className={styles.card}>
          <form className={styles.searchForm} onSubmit={handleSearch}>
            <input
              className={styles.urlInput}
              type="url"
              placeholder="https://www.amazon.com/dp/..."
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={phase.name === "loading"}
              required
            />
            <button
              className={styles.primaryButton}
              type="submit"
              disabled={phase.name === "loading" || !url.trim()}
            >
              {phase.name === "loading" ? "Buscando…" : "Buscar producto"}
            </button>
          </form>

          {phase.name === "loading" && (
            <div className={styles.loading} style={{ marginTop: 18 }}>
              <span className={styles.spinner} aria-hidden />
              Buscando producto… esto puede tardar unos segundos.
            </div>
          )}
        </section>
      )}

      {phase.name === "extracted" && (
        <section className={styles.card}>
          <div className={styles.product}>
            <div className={styles.productImageWrap}>
              {phase.product.image && !imageBroken ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className={styles.productImage}
                  src={phase.product.image}
                  alt={phase.product.title ?? "Producto"}
                  onError={() => setImageBroken(true)}
                />
              ) : (
                <div className={styles.productImageFallback}>
                  Imagen no disponible
                </div>
              )}
            </div>
            <div className={styles.productInfo}>
              <h2 className={styles.productTitle}>{phase.product.title}</h2>
              {phase.product.price != null ? (
                <p className={styles.productPrice}>
                  {formatPrice(phase.product.price, phase.product.currency)}
                </p>
              ) : (
                <p className={styles.productMeta}>
                  No detectamos el precio. Podés indicarlo abajo.
                </p>
              )}
              {phase.product.brand && (
                <p className={styles.productMeta}>Marca: {phase.product.brand}</p>
              )}
              {phase.product.availability && (
                <p className={styles.productMeta}>
                  Disponibilidad: {phase.product.availability}
                </p>
              )}
              <a
                className={styles.productLink}
                href={phase.product.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {phase.product.sourceUrl}
              </a>
            </div>
          </div>

          <h3 className={styles.sectionTitle}>Datos adicionales (opcional)</h3>
          <form onSubmit={handleSubmitQuote}>
            <div className={styles.formGrid}>
              {phase.product.price == null && (
                <div className={`${styles.field} ${styles.fieldFull}`}>
                  <label className={styles.fieldLabel} htmlFor="price">
                    Precio estimado (USD)
                  </label>
                  <input
                    id="price"
                    className={styles.fieldInput}
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="99.99"
                    value={form.price}
                    onChange={(e) => setField("price")(e.target.value)}
                  />
                </div>
              )}
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="size">
                  Talle
                </label>
                <input
                  id="size"
                  className={styles.fieldInput}
                  type="text"
                  placeholder="Ej: M, 42, 10.5 US"
                  value={form.size}
                  onChange={(e) => setField("size")(e.target.value)}
                />
              </div>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="color">
                  Color
                </label>
                <input
                  id="color"
                  className={styles.fieldInput}
                  type="text"
                  placeholder="Ej: Negro"
                  value={form.color}
                  onChange={(e) => setField("color")(e.target.value)}
                />
              </div>
              <div className={`${styles.field} ${styles.fieldFull}`}>
                <label className={styles.fieldLabel} htmlFor="notes">
                  Notas
                </label>
                <textarea
                  id="notes"
                  className={styles.fieldTextarea}
                  placeholder="Cualquier aclaración para tu cotización…"
                  value={form.notes}
                  onChange={(e) => setField("notes")(e.target.value)}
                />
              </div>
            </div>

            {submitError && (
              <div className={styles.errorBox} style={{ marginTop: 14 }}>
                {submitError}
              </div>
            )}

            <div className={styles.actions}>
              <button
                className={styles.primaryButton}
                type="submit"
                disabled={submitting}
              >
                {submitting ? "Enviando…" : "Solicitar cotización"}
              </button>
              <button
                className={styles.secondaryButton}
                type="button"
                onClick={reset}
              >
                Buscar otro producto
              </button>
            </div>
          </form>
        </section>
      )}

      {phase.name === "manual" && (
        <section className={styles.card}>
          <div className={styles.errorBox}>
            {phase.message} Completá los datos a mano y te cotizamos igual.
          </div>

          <form onSubmit={handleSubmitQuote}>
            <div className={styles.formGrid} style={{ marginTop: 18 }}>
              <div className={`${styles.field} ${styles.fieldFull}`}>
                <label className={styles.fieldLabel} htmlFor="m-url">
                  URL del producto
                </label>
                <input
                  id="m-url"
                  className={styles.fieldInput}
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  required
                />
              </div>
              <div className={`${styles.field} ${styles.fieldFull}`}>
                <label className={styles.fieldLabel} htmlFor="m-title">
                  Nombre del producto *
                </label>
                <input
                  id="m-title"
                  className={styles.fieldInput}
                  type="text"
                  placeholder="Ej: Nike Air Max 90"
                  value={form.title}
                  onChange={(e) => setField("title")(e.target.value)}
                  required
                />
              </div>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="m-price">
                  Precio estimado (USD)
                </label>
                <input
                  id="m-price"
                  className={styles.fieldInput}
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="99.99"
                  value={form.price}
                  onChange={(e) => setField("price")(e.target.value)}
                />
              </div>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="m-image">
                  Imagen (URL, opcional)
                </label>
                <input
                  id="m-image"
                  className={styles.fieldInput}
                  type="url"
                  placeholder="https://…/foto.jpg"
                  value={form.image}
                  onChange={(e) => setField("image")(e.target.value)}
                />
              </div>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="m-size">
                  Talle
                </label>
                <input
                  id="m-size"
                  className={styles.fieldInput}
                  type="text"
                  placeholder="Ej: M, 42, 10.5 US"
                  value={form.size}
                  onChange={(e) => setField("size")(e.target.value)}
                />
              </div>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="m-color">
                  Color
                </label>
                <input
                  id="m-color"
                  className={styles.fieldInput}
                  type="text"
                  placeholder="Ej: Negro"
                  value={form.color}
                  onChange={(e) => setField("color")(e.target.value)}
                />
              </div>
              <div className={`${styles.field} ${styles.fieldFull}`}>
                <label className={styles.fieldLabel} htmlFor="m-notes">
                  Notas
                </label>
                <textarea
                  id="m-notes"
                  className={styles.fieldTextarea}
                  placeholder="Cualquier aclaración para tu cotización…"
                  value={form.notes}
                  onChange={(e) => setField("notes")(e.target.value)}
                />
              </div>
            </div>

            {submitError && (
              <div className={styles.errorBox} style={{ marginTop: 14 }}>
                {submitError}
              </div>
            )}

            <div className={styles.actions}>
              <button
                className={styles.primaryButton}
                type="submit"
                disabled={submitting || !form.title.trim()}
              >
                {submitting ? "Enviando…" : "Solicitar cotización"}
              </button>
              <button
                className={styles.secondaryButton}
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  handleSearch(e as unknown as FormEvent);
                }}
              >
                Reintentar búsqueda
              </button>
            </div>
          </form>
        </section>
      )}

      {phase.name === "submitted" && (
        <section className={styles.card}>
          <div className={styles.confirmation}>
            <div className={styles.successBox}>
              ¡Listo! Recibimos tu solicitud de cotización para{" "}
              <strong>{phase.quote.title}</strong>. Te vamos a contactar con el
              precio final.
            </div>
            <p className={styles.confirmationId}>ID: {phase.quote.id}</p>
            <div>
              <button className={styles.primaryButton} onClick={reset}>
                Cotizar otro producto
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
