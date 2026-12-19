import type Anthropic from "@anthropic-ai/sdk";
import type { ServerMessage } from "@baton/shared";
import type { WebSocket } from "ws";
import type { ModelClient } from "./agent";

/**
 * Test doubles: a scripted model and a socket that records what it is sent.
 * Used only by *.test.ts files.
 */

type Params = Anthropic.MessageStreamParams;

/** A reply's content; a bare block list ends with stop_reason tool_use or end_turn as fits. */
type ReplyValue = Anthropic.ContentBlock[] | { content: Anthropic.ContentBlock[]; stop: Anthropic.StopReason };

/** One scripted reply. A function can read the request, or return a promise that never settles. */
export type Reply = ReplyValue | ((params: Params) => Promise<ReplyValue> | ReplyValue);

export type FakeModel = ModelClient & {
  /** Every request's message history, copied at the moment it was sent. */
  requests: Anthropic.MessageParam[][];
};

export function fakeModel(replies: Reply[]): FakeModel {
  const requests: Anthropic.MessageParam[][] = [];
  let next = 0;

  const messages = {
    stream(params: Params, options?: { signal?: AbortSignal }) {
      requests.push(structuredClone(params.messages));
      const reply = replies[next++];
      if (!reply) throw new Error(`The fake model ran out of replies at request ${next}`);

      const final = new Promise<Anthropic.Message>((resolve, reject) => {
        options?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        Promise.resolve(typeof reply === "function" ? reply(params) : reply).then(
          (value) => resolve(toMessage(value)),
          reject,
        );
      });
      const stream = { on: () => stream, finalMessage: () => final };
      return stream;
    },
    async create() {
      return toMessage([{ type: "text", text: "handoff note", citations: null }]);
    },
  };

  // The agent only calls messages.stream and messages.create; the fake implements those two.
  return { messages, requests } as unknown as FakeModel;
}

function toMessage(value: ReplyValue): Anthropic.Message {
  const { content, stop } = Array.isArray(value)
    ? { content: value, stop: (value.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn") as Anthropic.StopReason }
    : value;
  // Only content and stop_reason matter to the agent; the rest of a Message is filler here.
  return { id: "msg", type: "message", role: "assistant", model: "fake", content, stop_reason: stop } as unknown as Anthropic.Message;
}

export const text = (t: string): Anthropic.ContentBlock => ({ type: "text", text: t, citations: null });

export const toolUse = (name: string, input: unknown, id = `tu_${name}_${Math.random().toString(36).slice(2, 7)}`): Anthropic.ContentBlock =>
  // A plain client tool call, as the API would return it.
  ({ type: "tool_use", id, name, input, caller: { type: "direct" } }) as Anthropic.ContentBlock;

export const search = (query: string, urls: string[], id = "srv_1"): Anthropic.ContentBlock[] => [
  // A server-run web search and its results, as the API would return them.
  { type: "server_tool_use", id, name: "web_search", input: { query }, caller: { type: "direct" } } as Anthropic.ContentBlock,
  {
    type: "web_search_tool_result",
    tool_use_id: id,
    caller: { type: "direct" },
    content: urls.map((url) => ({ type: "web_search_result", url, title: url, encrypted_content: "x", page_age: null })),
  } as Anthropic.ContentBlock,
];

/** The text of the most recent tool result in a request, e.g. to read a new section id. */
export function lastToolResult(params: Params): string {
  for (const message of [...params.messages].reverse()) {
    if (typeof message.content === "string") continue;
    for (const block of [...message.content].reverse()) {
      if (block.type === "tool_result") return typeof block.content === "string" ? block.content : "";
    }
  }
  return "";
}

export type FakeSocket = { ws: WebSocket; sent: ServerMessage[]; notices: () => string[] };

export function fakeSocket(): FakeSocket {
  const sent: ServerMessage[] = [];
  const ws = { readyState: 1, send: (data: string) => sent.push(JSON.parse(data) as ServerMessage) };
  return {
    // The room only reads readyState and calls send.
    ws: ws as unknown as WebSocket,
    sent,
    notices: () => sent.flatMap((m) => (m.t === "notice" ? [m.message] : [])),
  };
}

/** A promise you settle by hand, to hold the fake model mid-reply. */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

export async function until(check: () => boolean, what: string, ms = 2000) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 5));
  }
}
