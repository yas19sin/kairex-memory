export default function Home() {
  return (
    <main>
      <h1>Kairex — Org Memory Pipeline</h1>
      <p>Two endpoints + a minimal review surface.</p>
      <ul>
        <li><code>POST /api/extract-session</code> — extract facts from a transcript (pending state).</li>
        <li><code>GET /api/inject-context?org_id=…</code> — context block from approved memory.</li>
        <li><code>GET /api/pending?org_id=…</code> — list pending facts.</li>
        <li><code>POST /api/facts/:id/approve</code> — approve a fact (with conflict supersede).</li>
        <li><code>POST /api/facts/:id/reject</code> — reject a fact.</li>
        <li><a href="/review?org_id=acme">/review?org_id=acme</a> — minimal HTML review page.</li>
      </ul>
      <p>See <a href="https://github.com">README</a> for curl samples.</p>
    </main>
  );
}
