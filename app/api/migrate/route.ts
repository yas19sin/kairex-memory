import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { readFileSync } from "fs";
import path from "path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token");
  if (!process.env.MIGRATE_TOKEN || token !== process.env.MIGRATE_TOKEN) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const schemaPath = path.join(process.cwd(), "db", "schema.sql");
  const ddl = readFileSync(schemaPath, "utf8");

  // Split on semicolons at end of line; run each statement.
  const statements = ddl
    .split(/;\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  // The neon HTTP driver exposes a `query(text, params)` method on the
  // same function it returns; the TS types omit it, hence the cast.
  const runner = sql as unknown as {
    query: (text: string, params?: unknown[]) => Promise<unknown>;
  };
  for (const stmt of statements) {
    await runner.query(stmt);
  }
  return NextResponse.json({ ok: true, statements: statements.length });
}
