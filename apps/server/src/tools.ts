import type Anthropic from "@anthropic-ai/sdk";
import { MAX_SECTION_CHARS, type RoomView, type Section, type Source } from "@baton/shared";
import { z } from "zod";
import { config } from "./config";

/**
 * The agent researches a question and writes a document in sections that the
 * driver can edit. Writing a section is two steps on purpose: begin_section
 * locks it (and shows everyone the agent is on it), write_section fills it in
 * and unlocks it. The lock is what stops a person and the agent editing the
 * same section at once.
 *
 * Web search is Anthropic's server tool: the API runs the searches. The basic
 * version is used so every result URL is visible to the server, which then
 * only accepts sources the agent actually found.
 */
export const tools: Anthropic.ToolUnion[] = [
  {
    type: "web_search_20250305",
    name: "web_search",
    max_uses: config.maxSearchesPerTurn,
  },
  {
    name: "read_document",
    description:
      "Read the whole document: every section's id, title, version, who last edited it, body and sources. People in the room can edit sections, so read before you change one.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "begin_section",
    description:
      "Claim a section before writing it. Locks it so nobody else can edit it until you call write_section. Omit section_id to start a new section at the end; pass one to rewrite an existing section. Returns the section's current text.",
    input_schema: {
      type: "object",
      properties: {
        section_id: { type: "string", description: "An existing section to rewrite. Omit for a new section." },
        title: { type: "string" },
      },
      required: ["title"],
    },
  },
  {
    name: "write_section",
    description:
      "Write a section you claimed with begin_section, then release it. The body is Markdown; cite with [1], [2]… numbered into `sources`, never with <cite> tags. Only URLs returned by your web searches in this session are accepted as sources.",
    input_schema: {
      type: "object",
      properties: {
        section_id: { type: "string" },
        title: { type: "string" },
        body: { type: "string" },
        sources: {
          type: "array",
          items: {
            type: "object",
            properties: { url: { type: "string" }, title: { type: "string" } },
            required: ["url", "title"],
          },
        },
      },
      required: ["section_id", "title", "body", "sources"],
    },
  },
];

export type ToolContext = {
  view: () => RoomView;
  newSectionId: () => string;
  /** Lock a section for the agent, creating it if new. */
  lock: (sectionId: string, title: string) => void;
  /** Write a locked section and release it. */
  write: (sectionId: string, title: string, body: string, sources: Source[]) => void;
};

export type ToolOutcome = { output: string; isError: boolean };

const title = z.string().trim().min(1).max(200);
const BeginInput = z.object({ section_id: z.string().min(1).max(64).optional(), title });
const WriteInput = z.object({
  section_id: z.string().min(1).max(64),
  title,
  body: z.string().max(MAX_SECTION_CHARS),
  // The model sometimes sends this list as a JSON string; accept that rather than fail the write.
  sources: z.preprocess(
    parseIfString,
    z.array(z.object({ url: z.string().max(2000), title: z.string().max(300) })).max(30),
  ),
});

function parseIfString(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

/**
 * One readable line for bad tool input, such as
 * "Invalid input. sources: expected array, received string". The model reads it
 * to fix its next call, and everyone in the room sees it in the activity log.
 */
export function describeInvalid(err: z.ZodError): string {
  const problems = err.issues.map((issue) => {
    const where = issue.path.length ? issue.path.join(".") : "input";
    return `${where}: ${issue.message.replace(/^Invalid input: /, "")}`;
  });
  return `Invalid input. ${problems.join("; ")}`;
}

export function runTool(name: string, input: unknown, ctx: ToolContext): ToolOutcome {
  try {
    switch (name) {
      case "read_document": {
        const { sections } = ctx.view();
        return ok(sections.length ? sections.map(describeSection).join("\n\n---\n\n") : "(the document is empty)");
      }

      case "begin_section": {
        const { section_id, title } = BeginInput.parse(input);
        if (section_id === undefined) {
          const id = ctx.newSectionId();
          ctx.lock(id, title);
          return ok(`Started new section ${id}. Write it with write_section.`);
        }
        const existing = ctx.view().sections.find((s) => s.id === section_id);
        if (!existing) return fail(`No section ${section_id}. Call read_document to see the current sections.`);
        ctx.lock(section_id, title);
        return ok(`Locked section ${section_id}. Its current text is below; keep what people added unless told otherwise.\n\n${describeSection(existing)}`);
      }

      case "write_section": {
        const { section_id, title, body: rawBody, sources } = WriteInput.parse(input);
        const body = stripCiteTags(rawBody);
        const section = ctx.view().sections.find((s) => s.id === section_id);
        if (section?.lockedBy !== "agent") {
          return fail(`Section ${section_id} is not claimed. Call begin_section first.`);
        }
        const problem = checkSources(body, sources, ctx.view().searchedUrls);
        if (problem) return fail(problem);
        ctx.write(section_id, title, body, sources);
        return ok(`Wrote section ${section_id} (${body.length} characters, ${sources.length} sources).`);
      }

      default:
        return fail(`Unknown tool: ${name}`);
    }
  } catch (err) {
    if (err instanceof z.ZodError) return fail(describeInvalid(err));
    return fail(err instanceof Error ? err.message : String(err));
  }
}

/**
 * Web search results carry their own citation markup (<cite index="1-1">…</cite>),
 * and the model sometimes copies it into a section. Readers should never see it,
 * so drop the tags and keep the words inside them. Citations in Baton are [n].
 */
export function stripCiteTags(body: string): string {
  return body.replace(/<\/?cite\b[^>]*>/gi, "");
}

/**
 * A section may only cite pages a search actually returned, and every [n] in
 * the body must point at one of its sources. This keeps the agent from
 * inventing links. Returns what is wrong, or null.
 */
export function checkSources(body: string, sources: Source[], searchedUrls: readonly string[]): string | null {
  const found = new Set(searchedUrls.map(normaliseUrl));
  const unknown = sources.filter((s) => !found.has(normaliseUrl(s.url))).map((s) => s.url);
  if (unknown.length) {
    return `These sources were not returned by any web search in this session, so they can't be cited: ${unknown.join(", ")}. Search for them first, or cite a page you did find.`;
  }

  const cited = [...body.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
  const outOfRange = cited.filter((n) => n < 1 || n > sources.length);
  if (outOfRange.length) {
    return `The body cites [${outOfRange.join("], [")}] but there are only ${sources.length} sources. Number citations from 1 into the sources list.`;
  }
  return null;
}

/** Treat https://Example.com/a/ and https://example.com/a#top as the same page. */
export function normaliseUrl(raw: string): string {
  try {
    const url = new URL(raw);
    url.hash = "";
    url.hostname = url.hostname.toLowerCase();
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
    return url.toString();
  } catch {
    return raw.trim();
  }
}

function describeSection(s: Section): string {
  const who = s.lockedBy ? "being written by you" : s.editedBy ? "last edited by a person" : "your latest version";
  const sources = s.sources.map((src, i) => `[${i + 1}] ${src.title} — ${src.url}`).join("\n");
  return `id: ${s.id} | v${s.version} | ${who}\n## ${s.title}\n\n${s.body || "(empty)"}${sources ? `\n\nSources:\n${sources}` : ""}`;
}

const ok = (output: string): ToolOutcome => ({ output, isError: false });
const fail = (output: string): ToolOutcome => ({ output, isError: true });
