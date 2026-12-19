import type { AgentStatus, RoomEvent, Section } from "./protocol";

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
  /** The research document, in reading order. */
  sections: Section[];
  /** Every URL a search in this room has returned. The agent may only cite these. */
  searchedUrls: string[];
  names: Record<string, string>;
  lastSeq: number;
};

export function deriveView(events: readonly RoomEvent[], upTo = Infinity): RoomView {
  const view: RoomView = {
    driverId: null,
    status: "idle",
    queue: [],
    sections: [],
    searchedUrls: [],
    names: {},
    lastSeq: 0,
  };

  // Sections change often; patch a copy so earlier views (replay) are never mutated.
  const update = (id: string, change: (s: Section) => Section) => {
    view.sections = view.sections.map((s) => (s.id === id ? change(s) : s));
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
      case "status":
        view.status = e.status;
        break;

      case "search_ran":
        view.searchedUrls = [...new Set([...view.searchedUrls, ...e.urls])];
        break;

      case "section_locked":
        if (view.sections.some((s) => s.id === e.sectionId)) {
          update(e.sectionId, (s) => ({ ...s, lockedBy: "agent" }));
        } else {
          view.sections = [
            ...view.sections,
            { id: e.sectionId, title: e.title, body: "", sources: [], lockedBy: "agent", editedBy: null, version: 0 },
          ];
        }
        break;
      case "section_unlocked":
        update(e.sectionId, (s) => ({ ...s, lockedBy: null }));
        // A section the agent claimed but never wrote (stopped or redirected) is dropped.
        view.sections = view.sections.filter((s) => s.id !== e.sectionId || s.version > 0);
        break;
      case "section_written":
        update(e.sectionId, (s) => ({
          ...s,
          title: e.title,
          body: e.body,
          sources: e.sources,
          editedBy: null,
          version: s.version + 1,
        }));
        break;
      case "section_edited":
        update(e.sectionId, (s) => ({ ...s, body: e.body, editedBy: e.actor, version: s.version + 1 }));
        break;
      case "section_deleted":
        view.sections = view.sections.filter((s) => s.id !== e.sectionId);
        break;
      case "section_moved": {
        const moving = view.sections.find((s) => s.id === e.sectionId);
        if (!moving) break;
        const rest = view.sections.filter((s) => s.id !== e.sectionId);
        const at = Math.min(e.position, rest.length);
        view.sections = [...rest.slice(0, at), moving, ...rest.slice(at)];
        break;
      }
    }
  }

  return view;
}

/**
 * Why the driver may not edit or delete this section right now, or null if they may.
 * Shared so the server enforces exactly what the client shows.
 */
export function sectionChangeBlocked(
  section: Section | undefined,
  baseVersion?: number,
): string | null {
  if (!section) return "That section no longer exists.";
  if (section.lockedBy) return "The agent is writing that section. Try again when it's done.";
  if (baseVersion !== undefined && baseVersion !== section.version) {
    return "That section changed while you were editing. Copy your text, reload the section and try again.";
  }
  return null;
}
