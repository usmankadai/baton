# Research mode

Baton used to have the agent build a single web page. I changed the task to research: the agent searches the web and writes a cited document, section by section, while the room watches, steers and edits it. This note is the spec I built against and the decisions I made on the way.

## What a room can do

- The driver asks a research question. The agent searches, then writes the document one section at a time. Each section has a title, a Markdown body and a numbered list of sources, cited inline as [1], [2], …
- Everyone sees each search (its query and how many results it got) and each section the agent is writing, marked "agent writing…".
- The driver can edit, reorder and delete sections. They can't touch the section the agent is writing.
- When someone edits a section, the agent is told at its next turn, reads the document again and keeps their changes.
- Anyone can download the document as PDF (through the print dialog) or as a Word file. Both include every section's sources. Export works on whatever is on screen, so a replayed earlier version can be exported too.
- Replay rewinds the document along with the timeline, people's edits included.

## How it fits the existing design

The room log stays the only state. The document is built by `deriveView()` from these events:

| Event | Meaning |
| --- | --- |
| `search_ran` | a web search ran; records its query and every URL it returned |
| `section_locked` | the agent claimed a section (new or existing) |
| `section_written` | the agent wrote a section's title, body and sources; bumps its version |
| `section_unlocked` | the agent let go; a section it claimed but never wrote disappears |
| `section_edited` | the driver changed a section's body; bumps its version |
| `section_deleted`, `section_moved` | the driver deleted or reordered a section |

The agent has four tools: the server-side web search, `read_document`, `begin_section` (claim and lock) and `write_section` (write and unlock). Splitting claiming from writing means the lock covers the whole time the agent is working on a section, not just the moment it saves.

## Rules the server enforces

- **Only the driver edits.** Edits, moves and deletes from anyone else are refused.
- **No edits to a locked section.** While the agent holds a section, edits and deletes are refused with "The agent is writing that section".
- **No lost updates.** Every edit carries the version it started from. If the section changed since, the edit is refused and the editor keeps their draft.
- **Sources must be real.** `write_section` is refused if a source URL was not returned by a search in this room, or if a citation number has no source. URLs are compared loosely (host case, trailing slash and fragment are ignored).
- **Locks don't outlive a run.** When the agent stops, finishes or is interrupted, every lock it holds is released.
- **Spend is capped.** On top of the turn caps, each model turn can run at most `MAX_SEARCHES_PER_TURN` searches (default 5).

The lock and version check is one function, `sectionChangeBlocked`, shared by the server (which enforces it) and the client (which greys out the controls).

## Decisions and trade-offs

- **Markdown sections instead of a rich-text editor.** A Tiptap or ProseMirror editor would hold its own document state next to the log, which is the drift the log exists to prevent. Plain Markdown sections are easy for the agent to write, easy to diff, and render safely with `react-markdown`, which never renders raw HTML.
- **Driver-only editing for now.** Simultaneous editing by several people needs a CRDT such as Yjs. Locks and versions are enough when one person edits at a time, and they match the room's one-driver model.
- **Basic web search.** The newer search tool version can filter results inside a sandbox the server can't see, which would break source checking. The basic version returns every result to the server.
- **`pause_turn` is a normal case.** Search-heavy turns can pause. The agent sends the paused turn back unchanged to continue. If a redirect comes in during the pause, the paused turn is dropped and the redirect is sent instead.
- **The agent may claim several sections at once.** In the first live test I limited it to one lock at a time. The model claimed two sections in parallel, the second claim released the first, and the write failed. Several locks per run is what the model naturally does, and they are all released when the run ends.
- **Exports run in the browser.** PDF uses `window.print()` with a print stylesheet that shows only the document. Word uses the `docx` library, loaded only when someone exports, with a small Markdown-to-Word converter (headings, lists, bold, italic, links as text).

## Tested

- `deriveView` document rules and `sectionChangeBlocked` (shared).
- Source checking and URL normalising, the agent loop against a scripted fake model (`pause_turn`, a redirect during a pause, notes, refused turns), and the room's edit, lock, release and parallel-claim rules (server).
- Markdown conversion and the Word export, checked by unzipping the generated file (web).
- One live run on my own key: a two-section answer with real sources, a driver edit, a reorder, then a follow-up the agent completed while keeping the edit.
