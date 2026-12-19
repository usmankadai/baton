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

/** A web page the agent cites. Only URLs returned by a search in this room are accepted. */
export type Source = { url: string; title: string };

/** One section of the research document, as derived from the log. */
export type Section = {
  id: string;
  title: string;
  /** Markdown. Inline citations are [n], numbered from 1 into `sources`. */
  body: string;
  sources: Source[];
  /** "agent" while the agent is writing it; nobody else can change it then. */
  lockedBy: "agent" | null;
  /** Participant who made the latest change, or null if the latest version is the agent's. */
  editedBy: string | null;
  /** Bumped on every write or edit. Edits name the version they started from. */
  version: number;
};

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
    | { kind: "search_ran"; query: string; urls: string[] }
    /** The agent claims a section (creating it if new). Human edits to it are refused until it is unlocked. */
    | { kind: "section_locked"; sectionId: string; title: string }
    | { kind: "section_unlocked"; sectionId: string }
    | { kind: "section_written"; sectionId: string; title: string; body: string; sources: Source[] }
    | { kind: "section_edited"; sectionId: string; body: string }
    | { kind: "section_deleted"; sectionId: string }
    | { kind: "section_moved"; sectionId: string; position: number }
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
const sectionId = z.string().min(1).max(64);

/** Longest section body a person or the agent may write. */
export const MAX_SECTION_CHARS = 20_000;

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
  /** Driver only. Replaces a section's body. Refused if it is locked or `baseVersion` is stale. */
  z.object({
    t: z.literal("edit_section"),
    sectionId,
    body: z.string().max(MAX_SECTION_CHARS),
    baseVersion: z.number().int().min(0),
  }),
  /** Driver only. Refused while the agent is writing the section. */
  z.object({ t: z.literal("delete_section"), sectionId }),
  /** Driver only. Moves a section to a 0-based position in the document. */
  z.object({ t: z.literal("move_section"), sectionId, position: z.number().int().min(0) }),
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
