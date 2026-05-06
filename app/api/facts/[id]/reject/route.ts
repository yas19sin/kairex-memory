import { NextRequest, NextResponse } from "next/server";
import { sql, type FactRow } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const updated = (await sql`
    UPDATE facts
    SET status = 'rejected', decided_at = now()
    WHERE id = ${id} AND status = 'pending'
    RETURNING id
  `) as Pick<FactRow, "id">[];

  if (updated.length === 0) {
    return NextResponse.json(
      { error: "fact not found or not pending" },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, fact_id: id, status: "rejected" });
}
