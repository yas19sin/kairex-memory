# Kairex — Org Memory Pipeline

Round 2 micro-feature for the AI Enterprise Agent: a two-endpoint organizational memory pipeline with a human approval gate, an idempotent checkpointed extractor, and two strictly independent agents.

## Endpoints

### `POST /api/extract-session`
Receives a raw transcript. Extracts typed organizational facts via the **Extractor agent** and writes them to a **pending** state. Idempotent: re-running with the same body produces no duplicate facts. Resumable: if the run crashes mid-loop, the next call continues from the last durable checkpoint.

**Body**
```json
{ "org_id": "acme", "transcript": "...meeting transcript..." }
```

**Response**
```json
{
  "org_id": "acme",
  "session_id": "uuid",
  "run_id": "uuid",
  "candidates_total": 7,
  "facts_count": 7,
  "facts": [{ "id": "uuid", "subject_type": "person", "subject": "Ahmed Benali",
              "predicate": "role", "object": "CIO", "status": "pending", ... }]
}
```

### `GET /api/inject-context?org_id=acme[&format=text]`
Reads all `approved` non-superseded facts from the store and asks the **Writer agent** to compose a prompt-ready context block. Returns JSON by default; `format=text` returns plain text suitable for direct prompt injection.

### Approval surface
- `GET  /api/pending?org_id=acme` — list pending facts.
- `POST /api/facts/:id/approve` — commit a fact. Conflict pass: for high-impact predicates (`role`, `title`, `position`, `status`, `owner`), any prior approved fact with the same `(org_id, subject_type, subject, predicate)` is marked `superseded` with `superseded_by` set to the new fact.
- `POST /api/facts/:id/reject` — discard a pending fact.
- `GET  /review?org_id=acme` — minimal HTML review page (server actions for approve/reject).

## How the three production requirements are met

### Req 1 — Human approval gate
Extracted facts are persisted with `status = 'pending'` and never auto-commit. Approval is a separate explicit call (`/api/facts/:id/approve` or the `/review` page). The pending state lives in Postgres, so server restarts do not lose pending facts.

### Req 2 — Idempotent checkpoint pipeline
- **Content-addressed sessions.** `transcript_hash = sha256(org_id || normalize(transcript))` is `UNIQUE`. The same input maps to the same session row.
- **Cached extraction.** The Extractor's JSON output is persisted to `extraction_runs.candidate_facts` so a resume does **not** re-call the LLM.
- **Per-fact durable checkpoints.** `extraction_checkpoints(run_id, fact_index)` is the primary key. Each iteration writes a checkpoint *after* the corresponding fact insert. Resume = "skip indices that are in `extraction_checkpoints`".
- **Deterministic dedupe.** `fact_hash = sha256(org_id|subject_type|subject|predicate|object)` is `UNIQUE` on `facts`. Inserts use `ON CONFLICT DO NOTHING`. Re-running yields zero duplicates.
- **Run short-circuit.** Once a run is `completed`, the endpoint returns its facts without re-entering the loop.

To demonstrate resume: set `CRASH_AFTER=2` in env and call `extract-session`; the route throws after 2 facts. Unset and re-call the same body — only the missing facts are inserted, checkpoints are contiguous, no duplicates.

### Req 3 — Two independent agents
- [`lib/agents/extractor.ts`](lib/agents/extractor.ts) — `extractFacts(transcript): CandidateFact[]`. Knows nothing about the DB, the Writer, or any downstream consumer.
- [`lib/agents/writer.ts`](lib/agents/writer.ts) — `composeContext(facts: WriterFact[]): string`. Receives **only** approved fact rows from the DB. No transcript, no extractor reasoning chain.
- The only data flowing between them is the Postgres fact store. Each agent constructs its own LLM client. Either file can be replaced wholesale without touching the other.

`grep transcript lib/agents/writer.ts` returns zero matches.

## Stack

- **Next.js 15 App Router** on Vercel (Node runtime on every API route).
- **Neon Postgres** via `@neondatabase/serverless` HTTP driver (no pool issues on serverless cold starts).
- **DeepSeek** (`deepseek-chat`) via the OpenAI-compatible SDK.

Stack chosen for fastest credible deploy in a 4-hour window. The agents are isolated behind plain TS functions, so swapping models or moving to a different provider is a one-file change.

## Local dev

```bash
cp .env.example .env.local
# fill DATABASE_URL, DEEPSEEK_API_KEY, MIGRATE_TOKEN
npm install
npm run dev
# then run the migration once:
curl -X POST "http://localhost:3000/api/migrate?token=$MIGRATE_TOKEN"
```

## Deploy (Vercel + Neon)

See [DEPLOY.md](DEPLOY.md). One-time setup is ~5 minutes.

## Sample curls

```bash
BASE=https://YOUR-DEPLOYMENT.vercel.app

# 1. Run migration (one-time)
curl -X POST "$BASE/api/migrate?token=$MIGRATE_TOKEN"

# 2. Extract facts from a transcript
curl -X POST "$BASE/api/extract-session" \
  -H 'content-type: application/json' \
  -d '{
    "org_id": "acme",
    "transcript": "Ahmed Benali is our CIO. Project Helios is a SAP migration, currently in progress. We need the new system to support 5000 concurrent users. Fatima Zahra owns the data platform."
  }'

# 3. List pending facts
curl "$BASE/api/pending?org_id=acme"

# 4. Approve a fact (use an id from step 3)
curl -X POST "$BASE/api/facts/<FACT_ID>/approve"

# 5. Reject a fact
curl -X POST "$BASE/api/facts/<FACT_ID>/reject"

# 6. Inject context for the next session
curl "$BASE/api/inject-context?org_id=acme"
curl "$BASE/api/inject-context?org_id=acme&format=text"
```

## Schema

See [db/schema.sql](db/schema.sql).

## Notes & cuts

- **No auth.** `org_id` is a plain query param. In production this would be an auth-gated tenant header; out of scope for a 4-hour build.
- **Single `facts` table.** The round-1 design specifies typed memory tables (people, systems, projects, decisions, vocabulary, constraints). For the time-boxed MVP, one table with a `subject_type` column is sufficient and keeps queries simple.
- **No vector retrieval.** The Writer reads all approved facts for the org. At demo scale this is fine; pgvector + filtered retrieval is the next step.
- **No automated tests.** Manual curl + the `CRASH_AFTER` env knob were used for verification.
