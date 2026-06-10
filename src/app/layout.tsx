import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "ShopX — Cotizaciones",
  description:
    "Pegá el link de un producto de una tienda de USA y pedí tu cotización.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>
        <header className="site-header">
          <a href="/" className="site-logo">
            Shop<span>X</span>
          </a>
          <nav>
            <a href="/quotes" className="site-nav-link">
              Cotizaciones
            </a>
          </nav>
        </header>
        <main className="site-main">{children}</main>
        <footer className="site-footer">
          ShopX · Cotizaciones de productos de USA
        </footer>
      </body>
    </html>
  );
}
