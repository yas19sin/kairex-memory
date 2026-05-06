import { NextRequest, NextResponse } from "next/server";
import { Pool } from "@neondatabase/serverless";
import { SCHEMA_SQL } from "@/lib/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token");
  if (!process.env.MIGRATE_TOKEN || token !== process.env.MIGRATE_TOKEN) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "DATABASE_URL not set" }, { status: 500 });
  }

  // Use the WS-based Pool so we can execute raw multi-statement DDL.
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await pool.query(SCHEMA_SQL);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: "migration_failed", detail: String(err) },
      { status: 500 }
    );
  } finally {
    await pool.end();
  }
}
