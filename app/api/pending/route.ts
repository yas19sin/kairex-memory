import { NextRequest, NextResponse } from "next/server";
import { sql, type FactRow } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const orgId = req.nextUrl.searchParams.get("org_id");
  if (!orgId) {
    return NextResponse.json({ error: "org_id required" }, { status: 400 });
  }

  const rows = (await sql`
    SELECT id, subject_type, subject, predicate, object, confidence,
           source_quote, status, created_at
    FROM facts
    WHERE org_id = ${orgId} AND status = 'pending'
    ORDER BY created_at ASC
  `) as FactRow[];

  return NextResponse.json({ org_id: orgId, count: rows.length, facts: rows });
}
