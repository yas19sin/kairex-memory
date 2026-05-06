"use server";

import { sql } from "@/lib/db";
import { revalidatePath } from "next/cache";

const HIGH_IMPACT_PREDICATES = new Set([
  "role",
  "title",
  "position",
  "status",
  "owner",
]);

export async function approveFact(formData: FormData) {
  const id = String(formData.get("id") || "");
  const orgId = String(formData.get("org_id") || "");
  if (!id) return;

  const updated = (await sql`
    UPDATE facts
    SET status = 'approved', decided_at = now()
    WHERE id = ${id} AND status = 'pending'
    RETURNING id, org_id, subject_type, subject, predicate, object
  `) as {
    id: string;
    org_id: string;
    subject_type: string;
    subject: string;
    predicate: string;
    object: string;
  }[];

  if (updated.length > 0) {
    const f = updated[0];
    if (HIGH_IMPACT_PREDICATES.has(f.predicate.toLowerCase())) {
      await sql`
        UPDATE facts
        SET status = 'superseded', superseded_by = ${f.id}, decided_at = now()
        WHERE org_id = ${f.org_id}
          AND subject_type = ${f.subject_type}
          AND lower(subject) = lower(${f.subject})
          AND lower(predicate) = lower(${f.predicate})
          AND id <> ${f.id}
          AND status = 'approved'
      `;
      if (
        f.subject_type === "person" &&
        ["role", "title", "position"].includes(f.predicate.toLowerCase())
      ) {
        await sql`
          UPDATE facts
          SET status = 'superseded', superseded_by = ${f.id}, decided_at = now()
          WHERE org_id = ${f.org_id}
            AND subject_type = 'person'
            AND lower(predicate) = lower(${f.predicate})
            AND lower(object) = lower(${f.object})
            AND id <> ${f.id}
            AND status = 'approved'
        `;
      }
    }
  }
  revalidatePath(`/review`);
  if (orgId) revalidatePath(`/review?org_id=${orgId}`);
}

export async function rejectFact(formData: FormData) {
  const id = String(formData.get("id") || "");
  const orgId = String(formData.get("org_id") || "");
  if (!id) return;
  await sql`
    UPDATE facts SET status='rejected', decided_at=now()
    WHERE id=${id} AND status='pending'
  `;
  revalidatePath(`/review`);
  if (orgId) revalidatePath(`/review?org_id=${orgId}`);
}
