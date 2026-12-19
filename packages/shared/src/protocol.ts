import { z } from "zod";

/**
 * The wire protocol shared by the room server and the web client.
 *
 * Everything that changes a room is an append-only RoomEvent. The server is
 * the only writer, so every client sees the same ordered log. Late joiners get
 * the whole log on connect, and replay is just "derive the view up to seq N".
 */

export type Participant = {
  id: string;
  name: string;
  color: string;
};

export type AgentStatus = "idle" | "running";

export type ControlReason = "claimed" | "granted" | "released" | "timeout" | "left";

type EventBase = {
  /** 1-based position in the room log. */
  seq: number;
  /** Server timestamp in ms. */
  at: number;
  /** Participant who caused the event, or null for the agent / system. */
  actor: string | null;
};

export type RoomEvent = EventBase &
  (
    | { kind: "joined"; participant: Participant }
    | { kind: "left"; participantId: string }
    | { kind: "prompt"; text: string }
    | { kind: "redirect"; text: string }
    | { kind: "stopped" }
    | { kind: "agent_text"; text: string }
    | { kind: "tool_call"; callId: string; name: string; input: unknown }
    | { kind: "tool_result"; callId: string; output: string; isError: boolean }
    | { kind: "file_written"; path: string; content: string }
    | { kind: "status"; status: AgentStatus }
    | { kind: "control_requested"; participantId: string }
    | { kind: "control_changed"; driverId: string | null; reason: ControlReason }
    | { kind: "handoff"; to: string; summary: string }
    | { kind: "error"; message: string }
  );

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** What the server passes to emit(): an event before it gets a seq and timestamp. */
export type RoomEventInput = DistributiveOmit<RoomEvent, "seq" | "at">;

export type RoomEventKind = RoomEvent["kind"];

/* ---------------- client -> server ---------------- */

const text = z.string().trim().min(1).max(4000);

export const ClientMessage = z.discriminatedUnion("t", [
  z.object({ t: z.literal("join"), name: z.string().trim().min(1).max(40) }),
  /** Driver only. Starts the agent when idle, or redirects it when running. */
  z.object({ t: z.literal("prompt"), text }),
  /** Driver only. Cancels the current step and clears queued instructions. */
  z.object({ t: z.literal("stop") }),
  /** Anyone but the driver. Joins the queue for the driver's seat. */
  z.object({ t: z.literal("request_control") }),
  /** Driver only. Hands the seat to a specific participant. */
  z.object({ t: z.literal("grant_control"), to: z.string() }),
  /** Driver only. Gives the seat to the next person in the queue (or nobody). */
  z.object({ t: z.literal("release_control") }),
]);

export type ClientMessage = z.infer<typeof ClientMessage>;

/* ---------------- server -> client ---------------- */

export type ServerMessage =
  /** Sent once after join: who you are plus the full log so far. */
  | { t: "welcome"; you: Participant; events: RoomEvent[]; participants: Participant[] }
  /** A new log entry, broadcast to everyone. */
  | { t: "event"; event: RoomEvent }
  /** Streaming agent text. Ephemeral: not stored in the log. */
  | { t: "delta"; text: string }
  /** Who is connected right now. Ephemeral. */
  | { t: "presence"; participants: Participant[] }
  /** A message for one client only, e.g. "only the driver can do that". */
  | { t: "notice"; message: string };
