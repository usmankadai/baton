/** What the registry needs from a room; Room satisfies it, and tests can use a stub. */
export type Closable = { readonly isEmpty: boolean; dispose(): void };

/**
 * The open rooms, by id. A room whose last person leaves is kept for a grace
 * period, so a refresh or a dropped connection comes back to the same room
 * (and a running agent can finish). Anyone joining in that time cancels the
 * deletion. Rooms still live only in memory: a server restart loses them.
 */
export class RoomRegistry<R extends Closable> {
  private readonly rooms = new Map<string, R>();
  private readonly expiries = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly create: (id: string) => R,
    /** How long an empty room is kept. 0 deletes it straight away. */
    private readonly emptyTtlMs: number,
  ) {}

  /** The room for this id, created if needed. Cancels a pending deletion. */
  open(id: string): R {
    this.cancelExpiry(id);
    let room = this.rooms.get(id);
    if (!room) {
      room = this.create(id);
      this.rooms.set(id, room);
    }
    return room;
  }

  /** Call after a connection to the room closes. Starts the grace period if it is now empty. */
  left(id: string) {
    const room = this.rooms.get(id);
    if (!room?.isEmpty) return;
    this.cancelExpiry(id);
    if (this.emptyTtlMs <= 0) return this.close(id);

    const timer = setTimeout(() => {
      this.expiries.delete(id);
      if (this.rooms.get(id)?.isEmpty) this.close(id);
    }, this.emptyTtlMs);
    timer.unref(); // a waiting deletion should never keep the process alive
    this.expiries.set(id, timer);
  }

  has(id: string) {
    return this.rooms.has(id);
  }

  private cancelExpiry(id: string) {
    clearTimeout(this.expiries.get(id));
    this.expiries.delete(id);
  }

  private close(id: string) {
    this.rooms.get(id)?.dispose();
    this.rooms.delete(id);
  }
}
