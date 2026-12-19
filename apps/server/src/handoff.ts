import type { RoomEvent } from "@baton/shared";
import type { ModelClient } from "./agent";
import { config } from "./config";

/**
 * When the driver's seat changes hands, write a short "here's where we are"
 * for the new driver, built from the room log rather than the raw model
 * history, so it reflects what people actually saw, including their edits.
 */
export async function writeHandoff(
  ai: ModelClient,
  events: readonly RoomEvent[],
  names: Record<string, string>,
  newDriver: string,
): Promise<string> {
  const who = (id: string | null) => (id ? names[id] ?? "someone" : "agent");
  const titles = new Map<string, string>();
  const titleOf = (id: string) => titles.get(id) ?? "a section";

  const transcript = events
    .flatMap((e) => {
      switch (e.kind) {
        case "prompt":
          return [`${who(e.actor)} asked: ${e.text}`];
        case "redirect":
          return [`${who(e.actor)} redirected: ${e.text}`];
        case "agent_text":
          return [`agent: ${e.text}`];
        case "search_ran":
          return [`agent searched: ${e.query}`];
        case "section_locked":
          titles.set(e.sectionId, e.title);
          return [];
        case "section_written":
          titles.set(e.sectionId, e.title);
          return [`agent wrote the section "${e.title}"`];
        case "section_edited":
          return [`${who(e.actor)} edited the section "${titleOf(e.sectionId)}"`];
        case "section_deleted":
          return [`${who(e.actor)} deleted the section "${titleOf(e.sectionId)}"`];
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
        "You write handoff notes for a shared AI research session. Write at most 3 short bullet points: what the question is, what the document covers so far (including any sections people edited), and what is still open. Plain text, no preamble.",
      messages: [{ role: "user", content: `${names[newDriver] ?? "Someone"} is taking over. Session so far:\n\n${transcript}` }],
    });
    return res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
  } catch {
    return "Handoff summary unavailable. Scroll the timeline to catch up.";
  }
}
