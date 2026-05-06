import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let _sql: NeonQueryFunction<false, false> | null = null;

function getSql(): NeonQueryFunction<false, false> {
  if (_sql) return _sql;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }
  _sql = neon(url);
  return _sql;
}

/**
 * Lazy proxy that behaves like the neon tagged-template function but
 * defers `neon()` initialization until first use. Avoids `next build`
 * crashing when DATABASE_URL is absent at build time.
 */
export const sql: NeonQueryFunction<false, false> = new Proxy(
  function () {} as unknown as NeonQueryFunction<false, false>,
  {
    apply(_t, _thisArg, args: unknown[]) {
      const fn = getSql() as unknown as (...a: unknown[]) => unknown;
      return fn(...args);
    },
    get(_t, prop: string) {
      const fn = getSql() as unknown as Record<string, unknown>;
      const value = fn[prop];
      return typeof value === "function" ? (value as Function).bind(fn) : value;
    },
  }
);

export type FactRow = {
  id: string;
  org_id: string;
  session_id: string | null;
  run_id: string | null;
  fact_hash: string;
  subject_type: string;
  subject: string;
  predicate: string;
  object: string;
  confidence: number;
  source_quote: string | null;
  status: "pending" | "approved" | "rejected" | "superseded";
  superseded_by: string | null;
  created_at: string;
  decided_at: string | null;
};
