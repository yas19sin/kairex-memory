import { makeClient, DEFAULT_MODEL } from "../llm";

/**
 * Writer Agent.
 *
 * Input:  array of approved (non-superseded) facts. NOTHING ELSE.
 * Output: a prompt-ready context block (string) for injection at the
 *         start of the next session.
 *
 * The Writer never sees the original transcript and has no access to
 * the Extractor's reasoning. The only data flowing in is the fact store.
 */
export type WriterFact = {
  subject_type: string;
  subject: string;
  predicate: string;
  object: string;
  confidence: number;
};

const SYSTEM_PROMPT = `You are an enterprise context writer. You receive a JSON list of approved facts about a client organization. Produce a concise, well-organized context block in French that an AI assistant can use as preamble for the next session with this client.

Rules:
- Group facts by subject_type (Personnes, Systèmes, Projets, Décisions, Vocabulaire, Contraintes, Autres).
- Within each group, group by subject.
- Use ONLY the facts provided. Do NOT invent, infer, or extrapolate.
- If the fact list is empty, return: "Aucun contexte organisationnel disponible pour cette session."
- Output plain text (markdown headings allowed). No JSON. No commentary about the task.`;

export async function composeContext(facts: WriterFact[]): Promise<string> {
  if (facts.length === 0) {
    return "Aucun contexte organisationnel disponible pour cette session.";
  }

  const client = makeClient();
  const completion = await client.chat.completions.create({
    model: DEFAULT_MODEL,
    temperature: 0.2,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content:
          "Approved facts (JSON):\n" + JSON.stringify(facts, null, 2),
      },
    ],
  });

  return (completion.choices[0]?.message?.content || "").trim();
}
