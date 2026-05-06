import { NextRequest, NextResponse } from "next/server";
import { sql, type FactRow } from "@/lib/db";
import { transcriptHash, factHash } from "@/lib/hash";
import { extractFacts, type CandidateFact } from "@/lib/agents/extractor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/extract-session
 * Body: { org_id: string, transcript: string }
 *
 * Pipeline:
 *  1. Hash the transcript → upsert session (idempotent on content).
 *  2. Find or create an extraction_run for this session.
 *  3. If run has no candidate_facts yet, call the Extractor agent ONCE
 *     and persist the candidates as JSONB on the run.
 *  4. Loop the candidates. For each index i, if a checkpoint already
 *     exists, skip. Otherwise INSERT the fact (status='pending') with
 *     ON CONFLICT (org_id, fact_hash) DO NOTHING, then write checkpoint.
 *     A crash mid-loop leaves a contiguous prefix of checkpoints; the
 *     next call resumes from the first missing index.
 *  5. Mark the run completed.
 *
 * Re-running the same input: identical fact_hashes ⇒ ON CONFLICT
 * silently skips ⇒ no duplicates. Returns the same fact set.
 */
export async function POST(req: NextRequest) {
  let body: { org_id?: string; transcript?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json_body" }, { status: 400 });
  }

  const orgId = (body.org_id || "").trim();
  const transcript = body.transcript || "";
  if (!orgId || !transcript) {
    return NextResponse.json(
      { error: "org_id and transcript are required" },
      { status: 400 }
    );
  }

  const tHash = transcriptHash(orgId, transcript);

  // 1. Upsert session (idempotent by content hash)
  const sessionRows = (await sql`
    INSERT INTO sessions (org_id, transcript_hash, transcript)
    VALUES (${orgId}, ${tHash}, ${transcript})
    ON CONFLICT (org_id, transcript_hash) DO UPDATE
      SET transcript_hash = EXCLUDED.transcript_hash
    RETURNING id
  `) as { id: string }[];
  const sessionId = sessionRows[0].id;

  // 2. Find an in-flight or completed run, else create a new one
  const existingRuns = (await sql`
    SELECT id, status, candidate_facts
    FROM extraction_runs
    WHERE session_id = ${sessionId}
    ORDER BY started_at DESC
    LIMIT 1
  `) as { id: string; status: string; candidate_facts: CandidateFact[] | null }[];

  let runId: string;
  let candidates: CandidateFact[];

  if (existingRuns.length > 0 && existingRuns[0].status === "completed") {
    // Idempotent short-circuit: the work is already done. Return current facts.
    runId = existingRuns[0].id;
    candidates = existingRuns[0].candidate_facts || [];
  } else if (existingRuns.length > 0) {
    runId = existingRuns[0].id;
    candidates = existingRuns[0].candidate_facts || [];
    if (!candidates || candidates.length === 0) {
      candidates = await extractFacts(transcript);
      await sql`
        UPDATE extraction_runs
        SET candidate_facts = ${JSON.stringify(candidates)}::jsonb
        WHERE id = ${runId}
      `;
    }
  } else {
    candidates = await extractFacts(transcript);
    const created = (await sql`
      INSERT INTO extraction_runs (session_id, status, candidate_facts)
      VALUES (${sessionId}, 'running', ${JSON.stringify(candidates)}::jsonb)
      RETURNING id
    `) as { id: string }[];
    runId = created[0].id;
  }

  // 3. Resume loop using durable checkpoints
  const existingCheckpoints = (await sql`
    SELECT fact_index FROM extraction_checkpoints WHERE run_id = ${runId}
  `) as { fact_index: number }[];
  const done = new Set(existingCheckpoints.map((r) => r.fact_index));

  // Optional crash-after-N for testing Req 2 (set CRASH_AFTER env)
  const crashAfter = process.env.CRASH_AFTER
    ? parseInt(process.env.CRASH_AFTER, 10)
    : -1;

  let processedThisCall = 0;
  for (let i = 0; i < candidates.length; i++) {
    if (done.has(i)) continue;

    const c = candidates[i];
    const fHash = factHash(orgId, c.subject_type, c.subject, c.predicate, c.object);

    const inserted = (await sql`
      INSERT INTO facts (
        org_id, session_id, run_id, fact_hash,
        subject_type, subject, predicate, object,
        confidence, source_quote, status
      )
      VALUES (
        ${orgId}, ${sessionId}, ${runId}, ${fHash},
        ${c.subject_type}, ${c.subject}, ${c.predicate}, ${c.object},
        ${c.confidence}, ${c.source_quote}, 'pending'
      )
      ON CONFLICT (org_id, fact_hash) DO NOTHING
      RETURNING id
    `) as { id: string }[];

    const factId = inserted[0]?.id ?? null;

    await sql`
      INSERT INTO extraction_checkpoints (run_id, fact_index, fact_id)
      VALUES (${runId}, ${i}, ${factId})
      ON CONFLICT (run_id, fact_index) DO NOTHING
    `;

    processedThisCall++;
    if (crashAfter >= 0 && processedThisCall >= crashAfter) {
      throw new Error(
        `intentional crash after ${crashAfter} facts (CRASH_AFTER set)`
      );
    }
  }

  await sql`
    UPDATE extraction_runs
    SET status = 'completed', completed_at = now()
    WHERE id = ${runId}
  `;

  // Return the facts associated with this run (pending or already decided)
  const facts = (await sql`
    SELECT id, subject_type, subject, predicate, object, confidence,
           source_quote, status, created_at
    FROM facts
    WHERE run_id = ${runId}
    ORDER BY created_at ASC
  `) as Pick<
    FactRow,
    | "id"
    | "subject_type"
    | "subject"
    | "predicate"
    | "object"
    | "confidence"
    | "source_quote"
    | "status"
    | "created_at"
  >[];

  return NextResponse.json({
    org_id: orgId,
    session_id: sessionId,
    run_id: runId,
    candidates_total: candidates.length,
    facts_count: facts.length,
    facts,
  });
}
