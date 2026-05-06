import { makeClient, DEFAULT_MODEL } from "../llm";

/**
 * Extractor Agent.
 *
 * Input:  raw transcript (string).
 * Output: typed candidate facts.
 *
 * The Extractor knows nothing about the database, the Writer, or any
 * downstream consumer. Its only contract is the JSON shape below.
 * Swap this file out and the rest of the pipeline keeps working.
 */
export type CandidateFact = {
  subject_type:
    | "person"
    | "system"
    | "project"
    | "decision"
    | "vocabulary"
    | "constraint"
    | "other";
  subject: string;
  predicate: string;
  object: string;
  confidence: number; // 0..1
  source_quote: string;
};

const SYSTEM_PROMPT = `You extract structured organizational facts from a meeting/call transcript.

Return ONLY a JSON object of the exact shape:
{ "facts": [ { "subject_type": "...", "subject": "...", "predicate": "...", "object": "...", "confidence": 0.0, "source_quote": "..." } ] }

Rules:
- subject_type ∈ {person, system, project, decision, vocabulary, constraint, other}.
- One fact per row. Atomic. No compound objects.
- subject = the entity the fact is about (e.g. "Ahmed Benali", "SAP", "Project Helios").
- predicate = a short relation (e.g. "role", "owns", "status", "constraint", "decision_about", "definition").
- object = the value (e.g. "CIO", "in_progress", "must support 10k concurrent users").
- confidence reflects how unambiguous the statement is in the transcript (0.0–1.0).
- source_quote is a short verbatim excerpt that supports the fact (<= 200 chars).
- If nothing factual is present, return { "facts": [] }.
- Do NOT invent facts. Only extract what is explicitly stated or directly implied.
- Output JSON only. No prose, no markdown fences.`;

export async function extractFacts(transcript: string): Promise<CandidateFact[]> {
  const client = makeClient();

  const completion = await client.chat.completions.create({
    model: DEFAULT_MODEL,
    temperature: 0.1,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: `TRANSCRIPT:\n\n${transcript}` },
    ],
  });

  const raw = completion.choices[0]?.message?.content || "{}";
  let parsed: { facts?: CandidateFact[] };
  try {
    parsed = JSON.parse(raw);
  } catch {
    // one stricter retry
    const retry = await client.chat.completions.create({
      model: DEFAULT_MODEL,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `TRANSCRIPT:\n\n${transcript}` },
        {
          role: "user",
          content:
            "Your previous reply was not valid JSON. Return ONLY the JSON object specified.",
        },
      ],
    });
    parsed = JSON.parse(retry.choices[0]?.message?.content || "{}");
  }

  const facts = Array.isArray(parsed.facts) ? parsed.facts : [];
  return facts
    .filter(
      (f) =>
        f &&
        typeof f.subject === "string" &&
        typeof f.predicate === "string" &&
        typeof f.object === "string" &&
        typeof f.subject_type === "string"
    )
    .map((f) => ({
      subject_type: f.subject_type,
      subject: f.subject.trim(),
      predicate: f.predicate.trim(),
      object: f.object.trim(),
      confidence: typeof f.confidence === "number" ? f.confidence : 0.7,
      source_quote: (f.source_quote || "").slice(0, 500),
    }));
}
