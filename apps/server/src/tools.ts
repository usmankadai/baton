import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

/**
 * The agent's task is deliberately narrow: build a small website in a virtual
 * file system. index.html renders live for everyone in the room, which makes
 * every redirect instantly visible on screen. That is the whole demo.
 */
export const tools: Anthropic.Tool[] = [
  {
    name: "list_files",
    description: "List every file in the project.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "read_file",
    description: "Read a file from the project.",
    input_schema: {
      type: "object",
      properties: { path: { type: "string" } },
      required: ["path"],
    },
  },
  {
    name: "write_file",
    description:
      "Create or overwrite a file. index.html is rendered live for everyone in the room, so keep it self-contained (inline CSS and JS).",
    input_schema: {
      type: "object",
      properties: { path: { type: "string" }, content: { type: "string" } },
      required: ["path", "content"],
    },
  },
];

export type ToolContext = {
  files: () => Record<string, string>;
  write: (path: string, content: string) => void;
};

export type ToolOutcome = { output: string; isError: boolean };

const PathInput = z.object({ path: z.string().min(1).max(200) });
const WriteInput = PathInput.extend({ content: z.string().max(200_000) });

export function runTool(name: string, input: unknown, ctx: ToolContext): ToolOutcome {
  try {
    switch (name) {
      case "list_files": {
        const paths = Object.keys(ctx.files());
        return ok(paths.length ? paths.join("\n") : "(no files yet)");
      }
      case "read_file": {
        const { path } = PathInput.parse(input);
        const content = ctx.files()[path];
        return content === undefined ? fail(`No such file: ${path}`) : ok(content);
      }
      case "write_file": {
        const { path, content } = WriteInput.parse(input);
        ctx.write(path, content);
        return ok(`Wrote ${content.length} characters to ${path}`);
      }
      default:
        return fail(`Unknown tool: ${name}`);
    }
  } catch (err) {
    return fail(err instanceof Error ? err.message : String(err));
  }
}

const ok = (output: string): ToolOutcome => ({ output, isError: false });
const fail = (output: string): ToolOutcome => ({ output, isError: true });
