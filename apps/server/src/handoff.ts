import type Anthropic from "@anthropic-ai/sdk";
import type { RoomEvent } from "@baton/shared";
import { config } from "./config";

/**
 * When the driver's seat changes hands, write a short "here's where we are"
 * for the new driver, built from the room log rather than the raw model
 * history, so it reflects what people actually saw.
 */
export async function writeHandoff(
  ai: Anthropic,
  events: readonly RoomEvent[],
  names: Record<string, string>,
  newDriver: string,
): Promise<string> {
  const who = (id: string | null) => (id ? names[id] ?? "someone" : "agent");

  const transcript = events
    .flatMap((e) => {
      switch (e.kind) {
        case "prompt":
          return [`${who(e.actor)} asked: ${e.text}`];
        case "redirect":
          return [`${who(e.actor)} redirected: ${e.text}`];
        case "agent_text":
          return [`agent: ${e.text}`];
        case "file_written":
          return [`agent wrote ${e.path}`];
        case "stopped":
          return [`${who(e.actor)} stopped the agent`];
        default:
          return [];
      }
    })
    .slice(-40)
    .join("\n");

  try {
    const res = await ai.messages.create({
      model: config.model,
      max_tokens: 300,
      system:
        "You write handoff notes for a shared AI agent session. Write at most 3 short bullet points: what the goal is, what has been done, and what is still open. Plain text, no preamble.",
      messages: [{ role: "user", content: `${names[newDriver] ?? "Someone"} is taking over. Session so far:\n\n${transcript}` }],
    });
    return res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
  } catch {
    return "Handoff summary unavailable. Scroll the timeline to catch up.";
  }
}
