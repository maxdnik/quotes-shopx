import { randomUUID } from "node:crypto";

import type { QuoteRequest, QuoteRequestInput } from "@/lib/quotes/types";

/**
 * Contrato de persistencia de solicitudes de cotización.
 *
 * Para migrar a MongoDB: implementar esta interfaz (ej. MongoQuoteRepository
 * con el driver oficial) y devolverla desde getQuoteRepository().
 * Ningún route handler conoce la implementación concreta.
 */
export interface QuoteRepository {
  save(input: QuoteRequestInput): Promise<QuoteRequest>;
  list(): Promise<QuoteRequest[]>;
}

class InMemoryQuoteRepository implements QuoteRepository {
  private readonly quotes = new Map<string, QuoteRequest>();

  async save(input: QuoteRequestInput): Promise<QuoteRequest> {
    const quote: QuoteRequest = {
      ...input,
      id: randomUUID(),
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    this.quotes.set(quote.id, quote);
    return quote;
  }

  async list(): Promise<QuoteRequest[]> {
    return [...this.quotes.values()].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  }
}

/**
 * Singleton guardado en globalThis para sobrevivir al hot-reload de
 * `next dev` (cada recompilación re-evalúa el módulo, pero globalThis persiste).
 */
const globalStore = globalThis as typeof globalThis & {
  __shopxQuoteRepository?: QuoteRepository;
};

export function getQuoteRepository(): QuoteRepository {
  if (!globalStore.__shopxQuoteRepository) {
    globalStore.__shopxQuoteRepository = new InMemoryQuoteRepository();
  }
  return globalStore.__shopxQuoteRepository;
}
