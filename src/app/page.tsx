import Link from "next/link";

export default function HomePage() {
  return (
    <section style={{ textAlign: "center", paddingTop: 48 }}>
      <h1 style={{ fontSize: 36, letterSpacing: -1, marginBottom: 12 }}>
        Comprá en USA, recibí en tu casa
      </h1>
      <p style={{ color: "var(--text-muted)", fontSize: 18, marginBottom: 32 }}>
        Pegá el link de un producto de cualquier tienda de Estados Unidos y te
        cotizamos el precio final.
      </p>
      <Link
        href="/quotes"
        style={{
          display: "inline-block",
          background: "var(--accent)",
          color: "#fff",
          textDecoration: "none",
          fontWeight: 700,
          padding: "14px 28px",
          borderRadius: "var(--radius)",
          fontSize: 16,
        }}
      >
        Pedir una cotización →
      </Link>
    </section>
  );
}
