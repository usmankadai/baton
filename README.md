# Baton

**Live AI research sessions that anyone can join, steer, edit and hand off.**

Most agent tools are single-player: you and the agent in a private window. Baton turns a session into a room. Share the link and teammates watch the agent research a question and write a cited document in real time. One person holds the driver's seat at a time, anyone can ask for it, and when it changes hands the agent writes a handoff note for whoever takes over.

> Demo: _add your 60-second video here (two browser windows, one start, one edit, one takeover, one mid-task redirect)._

## What it does

- **Live research:** the agent searches the web and writes a document section by section. Every step (its narration, searches, sections) streams to everyone.
- **Cited sources:** every claim cites [n] a page the agent's searches actually returned. Citations are clickable.
- **Editing:** the driver can edit, reorder or delete any section the agent isn't writing. The section the agent is writing is locked, and everyone can see it.
- **Export:** anyone can download the document as PDF or Word, sources included.
- **Presence:** see who is in the room and who is driving.
- **Driver's seat:** only the driver can instruct the agent. Others request control and join a queue. The driver hands over, releases the seat, or loses it after going idle while someone waits.
- **Mid-task redirect:** while the agent runs, the driver's next message interrupts the current step, and the agent changes course immediately.
- **Handoff notes:** when the seat changes hands, the agent summarises the goal, progress and open items for the new driver.
- **Replay:** scrub back through the session. The timeline and the document both rewind to that moment, human edits included.
- **Start from a question:** the home page is a question box. Asking opens a new room with that question already running. The activity log sits in a side panel you can hide.
- **Light and dark:** follows the system setting, with a switch in the avatar menu. The baton-pass logo plays when the page loads, loops while the agent works, and plays once whenever the driver's seat changes hands.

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
apps/server       WebSocket room server, agent loop, tools, handoff notes, limits
apps/web          Next.js client: home, document, editor, export, activity log, presence, themes
```

### Design decisions

**1. One driver at a time.** Letting everyone prompt at once produces conflicting instructions and an agent that thrashes between them. A single seat with an explicit queue keeps the agent coherent and makes "who asked for this?" always answerable. Every instruction reaches the model prefixed with the speaker's name.

**2. The server is authoritative and the log is the state.** Clients never change state; they send intents (`prompt`, `request_control`, `grant_control`, …) and the room decides. Every change is an append-only `RoomEvent` with a sequence number. Room state is computed from the log by one pure function, `deriveView()`, which both the server and the client import. There is no second copy of state to drift, a late joiner gets the full log and is instantly in sync, and replay is just `deriveView(events, upTo)`.

**3. Streaming text is ephemeral, outcomes are durable.** Token-by-token text goes out as `delta` messages that are not logged. When a text block finishes, a single `agent_text` event is logged. That keeps the log small and the replay meaningful.

**4. Interrupts never corrupt the conversation.** A redirect aborts the in-flight model stream and discards that partial turn. Tool results are always committed before the next stream starts, so the message history sent to the API is valid at every point the agent can be interrupted. Queued instructions are appended to the trailing user turn so roles keep alternating.

**5. Handoff notes come from what people saw.** The summary is built from the room log (prompts, redirects, searches, sections written, and people's edits), not the raw model history, so it matches what the room actually experienced.

**6. Agent output is rendered as Markdown, never as HTML.** Sections render through `react-markdown`, which does not render raw HTML, so nothing the agent (or a web page it read) writes can run in the app.

**7. The document lives in the log too.** Sections are not a second store: the agent's writes and people's edits are events (`section_locked`, `section_written`, `section_edited`, …) and `deriveView()` builds the document from them. That is why replay, late joiners and handoff notes work for the document with no extra code. I chose this over a rich-text editor with its own state, which would have been exactly the second copy of state that decision 2 avoids.

**8. Locks and versions: the driver's seat, at paragraph level.** The agent claims a section with `begin_section`, which locks it, and releases it with `write_section`. While it is locked, the server refuses edits and deletes. Every edit names the version it started from, and a stale one is refused instead of overwriting newer text. The rule lives in one shared function (`sectionChangeBlocked`), so the client greys out exactly what the server would refuse. When someone edits, the agent is told at its next turn and reads the document before rewriting, so it keeps their changes. Only the driver edits in this version; simultaneous co-editing would need a CRDT such as Yjs.

**9. The agent can only cite what it found.** The API attaches citations to the agent's chat text, not to a tool's input, so `write_section` takes an explicit `sources` list. The server logs every URL each web search returned and refuses a section that cites anything else, or whose [n] points past its sources. I use the basic web search tool for this, because its results are all visible to the server.

**10. Long searches pause, they don't end the run.** The API can return `stop_reason: "pause_turn"` partway through a search-heavy turn. The agent sends that turn back unchanged to continue. If the driver redirects during the pause, the paused turn is dropped and the redirect is sent instead, so the history stays valid either way.

**Why a plain WebSocket server instead of Liveblocks or PartyKit?** Those are great for shared documents, but here the room must also run the agent loop and enforce the driver rules. A small authoritative server owns both, keeps the protocol explicit, and has no vendor lock-in.

## Running it

Needs Node 22.9+ and an Anthropic API key with web search enabled (it is by default).

```bash
npm install
cp apps/server/.env.example apps/server/.env   # add your ANTHROPIC_API_KEY
cp apps/web/.env.example apps/web/.env.local
npm run dev
```

Open http://localhost:3000, create a room, then open the same link in a second browser (or a private window) as a different person.

`npm run typecheck` checks all three packages. `npm test` runs the tests: the document and replay rules in `deriveView`, the room's edit and lock rules and the agent loop against a scripted fake model, source checking, the spend guards, and the Word export.

## Deploying

The two apps deploy separately, because the room server is a long-running process that holds WebSocket connections and rooms in memory.

- **Web (`apps/web`) on Vercel:** root directory `apps/web`, and `NEXT_PUBLIC_WS_URL` set to the room server's `wss://` address.
- **Room server (`apps/server`) on Render (or any host that runs a Node process):** build `npm ci`, start `npm run start -w @baton/server`, from the repo root so the shared package is installed.

Every room spends the host's Anthropic API key, so a public deployment sets two guards on the server:

- `ALLOWED_ORIGINS`: the web app's origin(s). Other origins get a 403 before they reach a room. A `*` matches within one host label, which covers preview URLs. This stops other sites from using the server, but not scripts that fake the header, which is why the second guard exists.
- `MAX_TURNS_PER_ROOM` (default 40) and `MAX_TURNS_PER_DAY` (default 300): caps on model calls. When a cap is hit, the agent stops and the room sees why. The daily cap is the real bound on spend, because anyone can open a new room.
- `MAX_SEARCHES_PER_TURN` (default 5): web searches cost money on top of tokens, and their results stay in the conversation as input tokens.
- `EMPTY_ROOM_TTL_MINUTES` (default 10): how long a room is kept after its last person leaves. A refresh, a dropped connection or closing the tab by mistake comes back to the same room, and a running agent finishes its work. Set it to 0 to delete empty rooms straight away.

I also set a monthly spend limit on the API key itself.

## Limits (on purpose, for now)

- Rooms live in memory. An empty room is kept for 10 minutes, then deleted, and a server restart or redeploy loses every room.
- No auth: names are self-declared.
- Only the driver edits the document. Two people typing in the same section at once would need a CRDT.
- Citations are checked against the pages the searches returned, not against what those pages say. The agent is told to cite only what a source supports, and the sources are there to check.
- The PDF comes from the browser's print dialog ("Save as PDF"), so its look depends a little on the browser.

## Credits

The hands in the logo animation are from [Noto Emoji](https://github.com/googlefonts/noto-emoji) by Google, under the Apache License 2.0. I mirrored one, added the baton and animated them. Details are in `apps/web/third-party/noto-emoji.md`.

## Roadmap

- Persist the event log (Postgres or Supabase) so rooms survive restarts and can be shared as recordings
- Auth, room owners and invite-only rooms
- Reconnect with resume from last seen `seq` instead of a full resync
- Comment on a timeline step ("why did it do this?") and ask the agent about it
- Live co-editing of sections (Yjs), so viewers can edit too
- Fetch a cited page and check the claim against it before a section is accepted
