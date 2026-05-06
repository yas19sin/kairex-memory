# 200-word note

**Shipped.** Two endpoints — `POST /api/extract-session` and `GET /api/inject-context` — plus a minimal approval surface (`/api/pending`, `/api/facts/:id/approve|reject`) and a server-component `/review` page. Two strictly independent agents: the Extractor produces typed facts from a transcript and knows nothing about the DB; the Writer composes a French context block from approved fact rows and never sees the transcript. The only channel between them is Postgres.

Idempotency is content-addressed end-to-end: `transcript_hash` makes sessions unique, `fact_hash` makes facts unique, and `extraction_checkpoints(run_id, fact_index)` makes resume durable. `CRASH_AFTER=N` env knob proves the resume path. Approval lives in the DB so it survives restarts. Conflict supersede fires on high-impact predicates (`role`, `title`, `position`, `status`, `owner`).

Stack: Next.js 15 + Vercel + Neon Postgres + DeepSeek (OpenAI-compatible). Boring on purpose.

**Cut.** Auth (org_id is a query param), the typed memory taxonomy from round 1 (one `facts` table with `subject_type` is enough), pgvector retrieval (Writer reads all approved rows at demo scale), automated tests, observability. Each cut keeps the three production requirements intact and trades 30+ minutes I needed elsewhere.
