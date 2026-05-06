import { createHash } from "crypto";

export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

export function normalizeTranscript(s: string): string {
  return s.replace(/\s+/g, " ").trim().toLowerCase();
}

export function transcriptHash(orgId: string, transcript: string): string {
  return sha256(`${orgId}\n${normalizeTranscript(transcript)}`);
}

/** Deterministic fact identity for dedupe across reruns. */
export function factHash(
  orgId: string,
  subjectType: string,
  subject: string,
  predicate: string,
  object: string
): string {
  const norm = (x: string) => x.trim().toLowerCase();
  return sha256(
    [orgId, norm(subjectType), norm(subject), norm(predicate), norm(object)].join("|")
  );
}
