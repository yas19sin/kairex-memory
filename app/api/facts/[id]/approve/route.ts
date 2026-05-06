import { NextRequest, NextResponse } from "next/server";
import { sql, type FactRow } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Approve a pending fact and commit it to the active memory store.
 *
 * Conflict pass: for high-impact predicates (role/title/position) on
 * person subjects, any prior approved fact with the same
 * (org_id, subject, predicate) is marked 'superseded' with
 * superseded_by = this fact. This implements the "Ahmed is CIO" →
 * "Fatima is CIO" supersede flow from the round-1 design.
 */
const HIGH_IMPACT_PREDICATES = new Set([
  "role",
  "title",
  "position",
  "status",
  "owner",
]);

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const updated = (await sql`
    UPDATE facts
    SET status = 'approved', decided_at = now()
    WHERE id = ${id} AND status = 'pending'
    RETURNING id, org_id, subject_type, subject, predicate, object, status
  `) as FactRow[];

  if (updated.length === 0) {
    return NextResponse.json(
      { error: "fact not found or not pending" },
      { status: 404 }
    );
  }

  const fact = updated[0];
  const supersededIds: string[] = [];

  if (HIGH_IMPACT_PREDICATES.has(fact.predicate.toLowerCase())) {
    // (a) Same (subject, predicate): a person's role/title was updated.
    const sameSubject = (await sql`
      UPDATE facts
      SET status = 'superseded', superseded_by = ${fact.id}, decided_at = now()
      WHERE org_id = ${fact.org_id}
        AND subject_type = ${fact.subject_type}
        AND lower(subject) = lower(${fact.subject})
        AND lower(predicate) = lower(${fact.predicate})
        AND id <> ${fact.id}
        AND status = 'approved'
      RETURNING id
    `) as { id: string }[];
    supersededIds.push(...sameSubject.map((r) => r.id));

    // (b) Same (predicate, object) for person roles: a unique-slot role
    //     (e.g. CIO) just changed hands. Supersede the previous holder.
    if (
      fact.subject_type === "person" &&
      ["role", "title", "position"].includes(fact.predicate.toLowerCase())
    ) {
      const sameObject = (await sql`
        UPDATE facts
        SET status = 'superseded', superseded_by = ${fact.id}, decided_at = now()
        WHERE org_id = ${fact.org_id}
          AND subject_type = 'person'
          AND lower(predicate) = lower(${fact.predicate})
          AND lower(object) = lower(${fact.object})
          AND id <> ${fact.id}
          AND status = 'approved'
        RETURNING id
      `) as { id: string }[];
      supersededIds.push(...sameObject.map((r) => r.id));
    }
  }

  return NextResponse.json({
    ok: true,
    fact_id: fact.id,
    status: "approved",
    superseded: supersededIds,
  });
}
