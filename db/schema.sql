-- Kairex Org Memory Pipeline schema
-- Idempotent: safe to run multiple times.

CREATE TABLE IF NOT EXISTS sessions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          TEXT NOT NULL,
  transcript_hash TEXT NOT NULL,
  transcript      TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, transcript_hash)
);

CREATE TABLE IF NOT EXISTS extraction_runs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id      UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  status          TEXT NOT NULL DEFAULT 'running', -- running | completed | failed
  candidate_facts JSONB,                            -- cached extractor output
  started_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at    TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS extraction_runs_session_idx ON extraction_runs(session_id);

CREATE TABLE IF NOT EXISTS extraction_checkpoints (
  run_id     UUID NOT NULL REFERENCES extraction_runs(id) ON DELETE CASCADE,
  fact_index INT  NOT NULL,
  fact_id    UUID,                                  -- null if duplicate (already existed)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, fact_index)
);

CREATE TABLE IF NOT EXISTS facts (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        TEXT NOT NULL,
  session_id    UUID REFERENCES sessions(id) ON DELETE SET NULL,
  run_id        UUID REFERENCES extraction_runs(id) ON DELETE SET NULL,
  fact_hash     TEXT NOT NULL,
  subject_type  TEXT NOT NULL,    -- person | system | project | decision | vocabulary | constraint | other
  subject       TEXT NOT NULL,
  predicate     TEXT NOT NULL,
  object        TEXT NOT NULL,
  confidence    REAL NOT NULL DEFAULT 0.7,
  source_quote  TEXT,
  status        TEXT NOT NULL DEFAULT 'pending',  -- pending | approved | rejected | superseded
  superseded_by UUID REFERENCES facts(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at    TIMESTAMPTZ,
  UNIQUE (org_id, fact_hash)
);

CREATE INDEX IF NOT EXISTS facts_org_status_idx ON facts(org_id, status);
CREATE INDEX IF NOT EXISTS facts_org_subject_idx ON facts(org_id, subject_type, subject, predicate)
  WHERE status = 'approved';
