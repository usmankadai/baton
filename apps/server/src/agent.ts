import Anthropic from "@anthropic-ai/sdk";
import type { RoomEventInput } from "@baton/shared";
import { config } from "./config";
import { runTool, tools, type ToolContext } from "./tools";

const SYSTEM = `You are an AI agent working inside a shared, live room. Several people can watch you and one of them (the driver) can instruct you at a time.

- Every instruction is prefixed with the speaker's name.
- An instruction marked REDIRECT arrived while you were mid-task. It overrides your earlier plan, so adjust straight away rather than finishing the old approach.
- Your job is to build a small website. index.html is rendered live for the whole room; keep it self-contained.
- Before each tool call, say in one short sentence what you are about to do, so watchers can follow along.`;

export type AgentHooks = ToolContext & {
  emit: (event: RoomEventInput) => void;
  delta: (text: string) => void;
  /** Asked before every model call. Returns a reason to refuse, or null to go ahead. */
  refuseTurn: () => string | null;
};

/**
 * One long-lived conversation per room.
 *
 * The interesting part is interruption. When a new instruction arrives
 * mid-run we abort the in-flight model stream, throw away that partial turn,
 * and let the loop start a fresh turn with the instruction appended. Tool
 * results are always committed before the next stream starts, so the message
 * history stays valid for the API at every point we can be interrupted.
 */
export class Agent {
  private messages: Anthropic.MessageParam[] = [];
  private pending: string[] = [];
  private abort: AbortController | null = null;
  private stopped = false;
  private running = false;

  constructor(
    private readonly ai: Anthropic,
    private readonly hooks: AgentHooks,
  ) {}

  get isRunning() {
    return this.running;
  }

  /** Queue an instruction. Starts the loop if idle, interrupts the current step if not. */
  send(instruction: string) {
    this.pending.push(instruction);
    this.stopped = false; // a new instruction cancels a stop that has not finished yet
    if (this.running) this.abort?.abort();
    else void this.loop();
  }

  /** Cancel the current step and drop anything queued. */
  stop() {
    this.stopped = true;
    this.pending = [];
    this.abort?.abort();
  }

  private async loop() {
    this.running = true;
    this.stopped = false;
    this.hooks.emit({ kind: "status", status: "running", actor: null });

    try {
      while (!this.stopped) {
        this.flushPending();

        const refusal = this.hooks.refuseTurn();
        if (refusal) {
          this.pending = [];
          this.hooks.emit({ kind: "error", message: refusal, actor: null });
          break;
        }

        const abort = new AbortController();
        this.abort = abort;

        let message: Anthropic.Message;
        try {
          const stream = this.ai.messages.stream(
            { model: config.model, max_tokens: 8000, system: SYSTEM, tools, messages: this.messages },
            { signal: abort.signal },
          );
          stream.on("text", (text) => this.hooks.delta(text));
          message = await stream.finalMessage();
        } catch (err) {
          if (abort.signal.aborted) {
            // Redirected or stopped. Drop the partial turn and go round again.
            continue;
          }
          throw err;
        }

        this.messages.push({ role: "assistant", content: message.content });

        const results: Anthropic.ToolResultBlockParam[] = [];
        for (const block of message.content) {
          if (block.type === "text" && block.text.trim()) {
            this.hooks.emit({ kind: "agent_text", text: block.text, actor: null });
          }
          if (block.type === "tool_use") {
            this.hooks.emit({ kind: "tool_call", callId: block.id, name: block.name, input: block.input, actor: null });
            const outcome = runTool(block.name, block.input, this.hooks);
            this.hooks.emit({ kind: "tool_result", callId: block.id, ...outcome, actor: null });
            results.push({
              type: "tool_result",
              tool_use_id: block.id,
              content: outcome.output,
              is_error: outcome.isError,
            });
          }
        }

        if (results.length) {
          this.messages.push({ role: "user", content: results });
          continue;
        }

        // The model finished its turn. Keep going only if someone queued more.
        if (!this.pending.length) break;
      }
    } catch (err) {
      this.hooks.emit({ kind: "error", message: err instanceof Error ? err.message : String(err), actor: null });
    } finally {
      this.running = false;
      this.abort = null;
      this.hooks.emit({ kind: "status", status: "idle", actor: null });
    }
  }

  /**
   * Move queued instructions into the history. If the last message is already
   * a user turn (tool results, or a prompt whose reply was interrupted), we
   * append to it so roles keep alternating.
   */
  private flushPending() {
    if (!this.pending.length) return;
    const text = this.pending.splice(0).join("\n\n");
    const last = this.messages.at(-1);

    if (last?.role === "user") {
      const blocks = typeof last.content === "string" ? [{ type: "text" as const, text: last.content }] : last.content;
      last.content = [...blocks, { type: "text", text }];
    } else {
      this.messages.push({ role: "user", content: text });
    }
  }
}
