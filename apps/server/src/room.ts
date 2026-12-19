import { randomUUID } from "node:crypto";
import {
  deriveView,
  sectionChangeBlocked,
  type ClientMessage,
  type ControlReason,
  type Participant,
  type RoomEvent,
  type RoomEventInput,
  type ServerMessage,
  type Source,
} from "@baton/shared";
import { WebSocket } from "ws";
import { Agent, type ModelClient } from "./agent";
import { COLORS, config } from "./config";
import { writeHandoff } from "./handoff";
import type { TurnBudget } from "./limits";

type Connection = { ws: WebSocket; participant: Participant };

/**
 * One room = one agent + one append-only event log + the people connected.
 *
 * The server is authoritative: clients never mutate state, they send intents
 * (ClientMessage) and the room decides what happens. Room state is derived
 * from the log with the same deriveView() the client uses.
 */
export class Room {
  private readonly events: RoomEvent[] = [];
  private readonly connections = new Map<string, Connection>();
  private readonly agent: Agent;
  private lastDriverActivity = Date.now();
  private readonly idleTimer: NodeJS.Timeout;

  constructor(
    readonly id: string,
    private readonly ai: ModelClient,
    private readonly budget: TurnBudget,
  ) {
    this.agent = new Agent(ai, {
      emit: (e) => {
        this.emit(e);
        // However a run ends (done, stopped, failed), the agent lets go of what it held.
        if (e.kind === "status" && e.status === "idle") this.releaseAgentLocks();
      },
      delta: (text) => this.broadcast({ t: "delta", text }),
      view: () => this.view,
      newSectionId: () => `s${randomUUID().slice(0, 8)}`,
      // The agent may hold several sections at once (it often claims them in parallel);
      // every lock it still holds is released when its run ends.
      lock: (sectionId, title) => this.emit({ kind: "section_locked", sectionId, title, actor: null }),
      write: (sectionId: string, title: string, body: string, sources: Source[]) => {
        this.emit({ kind: "section_written", sectionId, title, body, sources, actor: null });
        this.emit({ kind: "section_unlocked", sectionId, actor: null });
      },
      refuseTurn: () => {
        const decision = this.budget.take(this.id);
        return decision.ok ? null : decision.reason;
      },
    });
    this.idleTimer = setInterval(() => this.passSeatIfDriverIdle(), 5_000);
  }

  get view() {
    return deriveView(this.events);
  }

  get isEmpty() {
    return this.connections.size === 0;
  }

  dispose() {
    clearInterval(this.idleTimer);
    this.agent.stop();
    this.budget.forget(this.id);
  }

  /* ---------------- connections ---------------- */

  join(ws: WebSocket, name: string): Participant {
    const participant: Participant = {
      id: randomUUID(),
      name,
      color: COLORS[this.connections.size % COLORS.length]!,
    };
    this.connections.set(participant.id, { ws, participant });
    this.emit({ kind: "joined", participant, actor: participant.id });

    this.send(participant.id, {
      t: "welcome",
      you: participant,
      events: this.events,
      participants: this.participants(),
    });
    this.broadcastPresence();

    // First person in gets the seat.
    if (this.view.driverId === null) void this.setDriver(participant.id, "claimed");
    return participant;
  }

  leave(participantId: string) {
    if (!this.connections.delete(participantId)) return;
    this.emit({ kind: "left", participantId, actor: participantId });
    this.broadcastPresence();

    if (this.view.driverId === participantId) {
      const next = this.view.queue[0] ?? this.participants()[0]?.id ?? null;
      void this.setDriver(next, "left");
    }
  }

  /* ---------------- intents ---------------- */

  handle(from: string, msg: ClientMessage) {
    const { driverId, queue } = this.view;
    const isDriver = driverId === from;
    const name = this.connections.get(from)?.participant.name ?? "Someone";

    if (msg.t !== "join" && msg.t !== "request_control" && !isDriver) {
      return this.send(from, { t: "notice", message: "Only the driver can do that. Request control first." });
    }
    if (isDriver) this.lastDriverActivity = Date.now();

    switch (msg.t) {
      case "prompt": {
        if (this.agent.isRunning) {
          this.emit({ kind: "redirect", text: msg.text, actor: from });
          this.agent.send(`REDIRECT from ${name}: ${msg.text}`);
        } else {
          this.emit({ kind: "prompt", text: msg.text, actor: from });
          this.agent.send(`${name}: ${msg.text}`);
        }
        return;
      }
      case "stop":
        if (!this.agent.isRunning) return;
        this.emit({ kind: "stopped", actor: from });
        this.agent.stop();
        return;
      case "request_control":
        if (isDriver || queue.includes(from)) return;
        this.emit({ kind: "control_requested", participantId: from, actor: from });
        return;
      case "grant_control":
        if (!this.connections.has(msg.to) || msg.to === from) return;
        void this.setDriver(msg.to, "granted");
        return;
      case "release_control":
        void this.setDriver(queue[0] ?? null, "released");
        return;
      case "edit_section":
      case "delete_section":
      case "move_section":
        return this.changeSection(from, name, msg);
    }
  }

  /* ---------------- the document ---------------- */

  /**
   * The driver's changes to a section. The lock and version checks are the
   * paragraph-level version of the driver's seat: one writer per section at a
   * time, and no edit lands on top of a version its author never saw.
   */
  private changeSection(
    from: string,
    name: string,
    msg: Extract<ClientMessage, { t: "edit_section" | "delete_section" | "move_section" }>,
  ) {
    const section = this.view.sections.find((s) => s.id === msg.sectionId);
    const blocked =
      msg.t === "move_section"
        ? section
          ? null
          : "That section no longer exists."
        : sectionChangeBlocked(section, msg.t === "edit_section" ? msg.baseVersion : undefined);
    if (blocked || !section) return this.send(from, { t: "notice", message: blocked ?? "That section no longer exists." });

    switch (msg.t) {
      case "edit_section":
        this.emit({ kind: "section_edited", sectionId: section.id, body: msg.body, actor: from });
        this.agent.note(
          `${name} edited the section "${section.title}" (${section.id}, now v${section.version + 1}). Call read_document before you change it.`,
        );
        return;
      case "delete_section":
        this.emit({ kind: "section_deleted", sectionId: section.id, actor: from });
        this.agent.note(`${name} deleted the section "${section.title}" (${section.id}).`);
        return;
      case "move_section":
        this.emit({ kind: "section_moved", sectionId: section.id, position: msg.position, actor: from });
        return;
    }
  }

  /** Unlock every section the agent still holds. */
  private releaseAgentLocks() {
    for (const s of this.view.sections) {
      if (s.lockedBy === "agent") this.emit({ kind: "section_unlocked", sectionId: s.id, actor: null });
    }
  }

  /* ---------------- the driver's seat ---------------- */

  private async setDriver(to: string | null, reason: ControlReason) {
    const from = this.view.driverId;
    if (from === to) return;

    this.emit({ kind: "control_changed", driverId: to, reason, actor: from });
    this.lastDriverActivity = Date.now();

    // Only worth summarising if there is work to hand over.
    const hasWork = this.events.some((e) => e.kind === "prompt");
    if (to && from && hasWork) {
      const summary = await writeHandoff(this.ai, this.events, this.view.names, to);
      this.emit({ kind: "handoff", to, summary, actor: null });
    }
  }

  /** If someone is waiting and the driver has gone quiet, pass the seat on. */
  private passSeatIfDriverIdle() {
    const { driverId, queue } = this.view;
    if (!driverId || !queue[0] || this.agent.isRunning) return;
    if (Date.now() - this.lastDriverActivity < config.driverIdleMs) return;
    void this.setDriver(queue[0], "timeout");
  }

  /* ---------------- log + transport ---------------- */

  private emit(input: RoomEventInput): RoomEvent {
    const event = { ...input, seq: this.events.length + 1, at: Date.now() } as RoomEvent;
    this.events.push(event);
    this.broadcast({ t: "event", event });
    return event;
  }

  private participants() {
    return [...this.connections.values()].map((c) => c.participant);
  }

  private broadcastPresence() {
    this.broadcast({ t: "presence", participants: this.participants() });
  }

  private broadcast(msg: ServerMessage) {
    const data = JSON.stringify(msg);
    for (const { ws } of this.connections.values()) {
      if (ws.readyState === WebSocket.OPEN) ws.send(data);
    }
  }

  private send(to: string, msg: ServerMessage) {
    const conn = this.connections.get(to);
    if (conn?.ws.readyState === WebSocket.OPEN) conn.ws.send(JSON.stringify(msg));
  }
}
