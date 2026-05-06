import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { SCHEMA_SQL } from "@/lib/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token");
  if (!process.env.MIGRATE_TOKEN || token !== process.env.MIGRATE_TOKEN) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const statements = SCHEMA_SQL.split(/;\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  // The neon HTTP driver exposes a `query(text, params)` method on the
  // same function it returns; the TS types omit it, hence the cast.
  const runner = sql as unknown as {
    query: (text: string, params?: unknown[]) => Promise<unknown>;
  };
  try {
    for (const stmt of statements) {
      await runner.query(stmt);
    }
  } catch (err) {
    return NextResponse.json(
      { error: "migration_failed", detail: String(err) },
      { status: 500 }
    );
  }
  return NextResponse.json({ ok: true, statements: statements.length });
}
