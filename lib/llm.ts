import OpenAI from "openai";

/**
 * DeepSeek is OpenAI-compatible. Each agent constructs its own client
 * to keep the agents independently swappable.
 */
export function makeClient(): OpenAI {
  return new OpenAI({
    apiKey: process.env.DEEPSEEK_API_KEY || "",
    baseURL: "https://api.deepseek.com",
  });
}

export const DEFAULT_MODEL = process.env.LLM_MODEL || "deepseek-v4-flash";
