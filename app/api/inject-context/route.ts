import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { composeContext, type WriterFact } from "@/lib/agents/writer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/inject-context?org_id=...&format=json|text
 *
 * Pulls all approved, non-superseded facts for the org and asks the
 * Writer agent to compose a prompt-ready context block.
 *
 * The Writer receives ONLY these fact rows. It has no access to the
 * transcript, the extractor's reasoning, or any session state.
 */
export async function GET(req: NextRequest) {
  const orgId = req.nextUrl.searchParams.get("org_id");
  const format = req.nextUrl.searchParams.get("format") || "json";
  if (!orgId) {
    return NextResponse.json({ error: "org_id required" }, { status: 400 });
  }

  const rows = (await sql`
    SELECT subject_type, subject, predicate, object, confidence
    FROM facts
    WHERE org_id = ${orgId}
      AND status = 'approved'
      AND superseded_by IS NULL
    ORDER BY subject_type, subject, predicate
  `) as WriterFact[];

  const context = await composeContext(rows);

  if (format === "text") {
    return new NextResponse(context, {
      status: 200,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  return NextResponse.json({
    org_id: orgId,
    facts_used: rows.length,
    context,
  });
}
