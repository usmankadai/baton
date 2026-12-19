const list = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

export const config = {
  port: Number(process.env.PORT ?? 8787),
  model: process.env.BATON_MODEL ?? "claude-sonnet-5-5",
  driverIdleMs: Number(process.env.DRIVER_IDLE_SECONDS ?? 60) * 1000,
  /** Browser origins allowed to open a room socket. Empty means any (local dev). */
  allowedOrigins: list(process.env.ALLOWED_ORIGINS),
  /** Model calls one room may make before the agent stops answering. */
  maxTurnsPerRoom: Number(process.env.MAX_TURNS_PER_ROOM ?? 40),
  /** Model calls all rooms together may make per UTC day. */
  maxTurnsPerDay: Number(process.env.MAX_TURNS_PER_DAY ?? 300),
  /** Web searches the agent may run in one turn. Each costs money on top of tokens. */
  maxSearchesPerTurn: Number(process.env.MAX_SEARCHES_PER_TURN ?? 5),
  /** How long a room is kept after its last person leaves, so a refresh doesn't lose it. */
  emptyRoomTtlMs: Number(process.env.EMPTY_ROOM_TTL_MINUTES ?? 10) * 60_000,
};

export const COLORS = ["#e4572e", "#29335c", "#f3a712", "#669bbc", "#7b2cbf", "#2a9d8f", "#d62828"];
