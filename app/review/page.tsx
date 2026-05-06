import { sql, type FactRow } from "@/lib/db";
import { approveFact, rejectFact } from "./actions";

export const dynamic = "force-dynamic";

export default async function ReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ org_id?: string }>;
}) {
  const { org_id } = await searchParams;
  const orgId = org_id || "";

  if (!orgId) {
    return (
      <main>
        <h1>Review</h1>
        <p>Specify an org via <code>?org_id=acme</code>.</p>
      </main>
    );
  }

  const pending = (await sql`
    SELECT id, subject_type, subject, predicate, object, confidence,
           source_quote, status, created_at
    FROM facts
    WHERE org_id = ${orgId} AND status = 'pending'
    ORDER BY created_at ASC
  `) as FactRow[];

  const approved = (await sql`
    SELECT id, subject_type, subject, predicate, object, status
    FROM facts
    WHERE org_id = ${orgId} AND status IN ('approved','superseded','rejected')
    ORDER BY decided_at DESC NULLS LAST
    LIMIT 50
  `) as FactRow[];

  return (
    <main>
      <h1>Review — {orgId}</h1>
      <p>
        <a href={`/api/inject-context?org_id=${encodeURIComponent(orgId)}&format=text`}>
          View injected context (text)
        </a>
      </p>

      <h2>Pending ({pending.length})</h2>
      {pending.length === 0 ? (
        <p><em>Nothing pending.</em></p>
      ) : (
        <table cellPadding={6} style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr style={{ background: "#f3f3f3", textAlign: "left" }}>
              <th>Type</th><th>Subject</th><th>Predicate</th><th>Object</th>
              <th>Conf.</th><th>Quote</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {pending.map((f) => (
              <tr key={f.id} style={{ borderTop: "1px solid #ddd" }}>
                <td>{f.subject_type}</td>
                <td><strong>{f.subject}</strong></td>
                <td>{f.predicate}</td>
                <td>{f.object}</td>
                <td>{f.confidence.toFixed(2)}</td>
                <td style={{ color: "#666", fontStyle: "italic", maxWidth: 300 }}>
                  {f.source_quote}
                </td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <form action={approveFact} style={{ display: "inline" }}>
                    <input type="hidden" name="id" value={f.id} />
                    <input type="hidden" name="org_id" value={orgId} />
                    <button type="submit">Approve</button>
                  </form>{" "}
                  <form action={rejectFact} style={{ display: "inline" }}>
                    <input type="hidden" name="id" value={f.id} />
                    <input type="hidden" name="org_id" value={orgId} />
                    <button type="submit">Reject</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Recently decided ({approved.length})</h2>
      <ul>
        {approved.map((f) => (
          <li key={f.id}>
            <code>[{f.status}]</code> {f.subject_type} · <strong>{f.subject}</strong>{" "}
            {f.predicate} → {f.object}
          </li>
        ))}
      </ul>
    </main>
  );
}
