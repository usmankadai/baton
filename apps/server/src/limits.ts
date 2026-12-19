/**
 * Guards for a public deployment, where every room spends the host's API key.
 *
 * Both are plain functions/classes with no I/O so they can be tested on their own.
 */

/**
 * Is a browser on `origin` allowed to open a room socket?
 *
 * An empty allowlist means "allow everyone", which keeps local dev zero-config.
 * Entries are full origins (https://baton.example.com). A `*` matches any run of
 * characters except a dot, so https://baton-*-team.vercel.app covers preview URLs.
 *
 * This stops other websites from embedding the room server. It does not stop
 * scripts, which can send any Origin header; the turn budget covers those.
 */
export function isOriginAllowed(origin: string | undefined, allowlist: readonly string[]): boolean {
  if (allowlist.length === 0) return true;
  if (!origin) return false;
  return allowlist.some((pattern) => originPattern(pattern).test(origin));
}

function originPattern(pattern: string): RegExp {
  const escaped = pattern
    .replace(/\/+$/, "")
    .split("*")
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("[^.]*");
  return new RegExp(`^${escaped}$`);
}

export type TurnDecision = { ok: true } | { ok: false; reason: string };

/**
 * Counts model calls ("turns") per room and per UTC day across all rooms.
 *
 * The per-room cap stops one runaway session; the daily cap bounds total spend,
 * since anyone can open a fresh room. Counts live in memory, like the rooms.
 */
export class TurnBudget {
  private readonly perRoom = new Map<string, number>();
  private day = "";
  private usedToday = 0;

  constructor(
    private readonly maxPerRoom: number,
    private readonly maxPerDay: number,
    private readonly now: () => number = Date.now,
  ) {}

  take(roomId: string): TurnDecision {
    const today = new Date(this.now()).toISOString().slice(0, 10);
    if (today !== this.day) {
      this.day = today;
      this.usedToday = 0;
    }

    const usedInRoom = this.perRoom.get(roomId) ?? 0;
    if (usedInRoom >= this.maxPerRoom) {
      return { ok: false, reason: `This room has used its ${this.maxPerRoom} agent turns. Start a new room to keep going.` };
    }
    if (this.usedToday >= this.maxPerDay) {
      return { ok: false, reason: "The demo has hit its daily agent limit. Try again tomorrow." };
    }

    this.perRoom.set(roomId, usedInRoom + 1);
    this.usedToday += 1;
    return { ok: true };
  }

  /** Forget a room's count once the room is gone. The daily count is kept. */
  forget(roomId: string) {
    this.perRoom.delete(roomId);
  }
}
