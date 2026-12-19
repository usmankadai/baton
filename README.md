# Baton

**Live AI agent sessions that anyone can join, steer and hand off.**

Most agent tools are single-player: you and the agent in a private window. Baton turns a session into a room. Share the link and teammates watch the agent work in real time. One person holds the driver's seat at a time, anyone can ask for it, and when it changes hands the agent writes a handoff note for whoever takes over.

> Demo: _add your 60-second video here (two browser windows, one start, one takeover, one mid-task redirect)._

## What it does

- **Live run:** the agent builds a small website. Every step (its narration, tool calls, file writes) streams to everyone, and `index.html` renders live.
- **Presence:** see who is in the room and who is driving.
- **Driver's seat:** only the driver can instruct the agent. Others request control and join a queue. The driver hands over, releases the seat, or loses it after going idle while someone waits.
- **Mid-task redirect:** while the agent runs, the driver's next message interrupts the current step, and the agent changes course immediately.
- **Handoff notes:** when the seat changes hands, the agent summarises the goal, progress and open items for the new driver.
- **Replay:** scrub back through the session. The timeline and the live preview both rewind to that moment.

## Architecture

```
┌────────────┐   intents (zod-validated)   ┌──────────────────────────────┐
│  Browser   │ ──────────────────────────▶ │  Room server (Node + ws)     │
│  Next.js   │                             │                              │
│            │ ◀────────────────────────── │  Room                        │
│ deriveView │   events (log) + deltas     │   ├─ append-only event log   │
└────────────┘                             │   ├─ driver seat + queue     │
      ×N                                   │   └─ Agent ──▶ Anthropic API │
                                           └──────────────────────────────┘
```

```
packages/shared   protocol types, zod schemas, deriveView()
apps/server       WebSocket room server, agent loop, tools, handoff notes
apps/web          Next.js client: timeline, preview, presence, scrubber
```

### Design decisions

**1. One driver at a time.** Letting everyone prompt at once produces conflicting instructions and an agent that thrashes between them. A single seat with an explicit queue keeps the agent coherent and makes "who asked for this?" always answerable. Every instruction reaches the model prefixed with the speaker's name.

**2. The server is authoritative and the log is the state.** Clients never change state; they send intents (`prompt`, `request_control`, `grant_control`, …) and the room decides. Every change is an append-only `RoomEvent` with a sequence number. Room state is computed from the log by one pure function, `deriveView()`, which both the server and the client import. There is no second copy of state to drift, a late joiner gets the full log and is instantly in sync, and replay is just `deriveView(events, upTo)`.

**3. Streaming text is ephemeral, outcomes are durable.** Token-by-token text goes out as `delta` messages that are not logged. When a text block finishes, a single `agent_text` event is logged. That keeps the log small and the replay meaningful.

**4. Interrupts never corrupt the conversation.** A redirect aborts the in-flight model stream and discards that partial turn. Tool results are always committed before the next stream starts, so the message history sent to the API is valid at every point the agent can be interrupted. Queued instructions are appended to the trailing user turn so roles keep alternating.

**5. Handoff notes come from what people saw.** The summary is built from the room log (prompts, redirects, narration, files written), not the raw model history, so it matches what the room actually experienced.

**6. Agent output is sandboxed.** The preview is an `<iframe sandbox="allow-scripts">` with no `allow-same-origin`, so agent-written code can't reach the app or its storage.

**Why a plain WebSocket server instead of Liveblocks or PartyKit?** Those are great for shared documents, but here the room must also run the agent loop and enforce the driver rules. A small authoritative server owns both, keeps the protocol explicit, and has no vendor lock-in.

## Running it

Needs Node 20+ and an Anthropic API key.

```bash
npm install
cp apps/server/.env.example apps/server/.env   # add your ANTHROPIC_API_KEY
cp apps/web/.env.example apps/web/.env.local
npm run dev
```

Open http://localhost:3000, create a room, then open the same link in a second browser (or a private window) as a different person.

`npm run typecheck` checks all three packages.

## Limits (on purpose, for now)

- Rooms live in memory and disappear when everyone leaves.
- No auth: names are self-declared.
- The agent's task is narrow (build a single page) so redirects are visible on screen.

## Roadmap

- Persist the event log (Postgres or Supabase) so rooms survive restarts and can be shared as recordings
- Auth, room owners and invite-only rooms
- Reconnect with resume from last seen `seq` instead of a full resync
- Comment on a timeline step ("why did it do this?") and ask the agent about it
- Tests for the seat rules and the interrupt path (the agent accepts an injected client, so the model can be faked)
