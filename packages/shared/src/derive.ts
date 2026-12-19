import type { AgentStatus, RoomEvent } from "./protocol";

/**
 * Everything about a room that can be rebuilt from its log.
 *
 * The server and the client both use this one pure function, so there is no
 * second copy of room state that can drift. The replay scrubber calls it with
 * `upTo` to show the room exactly as it was at any earlier point.
 */
export type RoomView = {
  driverId: string | null;
  status: AgentStatus;
  /** Participant ids waiting for the driver's seat, oldest first. */
  queue: string[];
  files: Record<string, string>;
  names: Record<string, string>;
  lastSeq: number;
};

export function deriveView(events: readonly RoomEvent[], upTo = Infinity): RoomView {
  const view: RoomView = {
    driverId: null,
    status: "idle",
    queue: [],
    files: {},
    names: {},
    lastSeq: 0,
  };

  for (const e of events) {
    if (e.seq > upTo) break;
    view.lastSeq = e.seq;

    switch (e.kind) {
      case "joined":
        view.names[e.participant.id] = e.participant.name;
        break;
      case "left":
        view.queue = view.queue.filter((id) => id !== e.participantId);
        break;
      case "control_requested":
        if (!view.queue.includes(e.participantId)) view.queue.push(e.participantId);
        break;
      case "control_changed":
        view.driverId = e.driverId;
        view.queue = view.queue.filter((id) => id !== e.driverId);
        break;
      case "file_written":
        view.files = { ...view.files, [e.path]: e.content };
        break;
      case "status":
        view.status = e.status;
        break;
    }
  }

  return view;
}
