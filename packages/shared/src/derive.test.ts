import assert from "node:assert/strict";
import { test } from "node:test";
import { deriveView, sectionChangeBlocked } from "./derive";
import type { RoomEvent, RoomEventInput, Section } from "./protocol";

/** Builds a log from event inputs, numbering them the way the server does. */
function log(...inputs: RoomEventInput[]): RoomEvent[] {
  // Adding seq and at to an input gives back the event it describes.
  return inputs.map((input, i) => ({ ...input, seq: i + 1, at: i }) as RoomEvent);
}

const source = { url: "https://example.com/a", title: "A" };

test("a locked new section appears empty and locked, then fills in when written", () => {
  const events = log(
    { kind: "section_locked", sectionId: "s1", title: "Intro", actor: null },
    { kind: "section_written", sectionId: "s1", title: "Intro", body: "Hello [1]", sources: [source], actor: null },
    { kind: "section_unlocked", sectionId: "s1", actor: null },
  );

  const locked = deriveView(events, 1).sections;
  assert.deepEqual(locked.map((s) => [s.id, s.lockedBy, s.version]), [["s1", "agent", 0]]);

  const [done] = deriveView(events).sections;
  assert.equal(done?.body, "Hello [1]");
  assert.equal(done?.lockedBy, null);
  assert.equal(done?.version, 1);
  assert.equal(done?.editedBy, null);
});

test("a claimed section that was never written disappears when unlocked", () => {
  const events = log(
    { kind: "section_locked", sectionId: "s1", title: "Draft", actor: null },
    { kind: "section_unlocked", sectionId: "s1", actor: null },
  );
  assert.deepEqual(deriveView(events).sections, []);
});

test("a human edit bumps the version and records who made it", () => {
  const events = log(
    { kind: "section_locked", sectionId: "s1", title: "Intro", actor: null },
    { kind: "section_written", sectionId: "s1", title: "Intro", body: "v1", sources: [], actor: null },
    { kind: "section_unlocked", sectionId: "s1", actor: null },
    { kind: "section_edited", sectionId: "s1", body: "v2 by a person", actor: "p1" },
  );
  const [section] = deriveView(events).sections;
  assert.equal(section?.body, "v2 by a person");
  assert.equal(section?.version, 2);
  assert.equal(section?.editedBy, "p1");
});

test("replay shows each section as it was at that point", () => {
  const events = log(
    { kind: "section_locked", sectionId: "s1", title: "Intro", actor: null },
    { kind: "section_written", sectionId: "s1", title: "Intro", body: "first", sources: [], actor: null },
    { kind: "section_unlocked", sectionId: "s1", actor: null },
    { kind: "section_edited", sectionId: "s1", body: "second", actor: "p1" },
    { kind: "section_deleted", sectionId: "s1", actor: "p1" },
  );
  assert.equal(deriveView(events, 3).sections[0]?.body, "first");
  assert.equal(deriveView(events, 4).sections[0]?.body, "second");
  assert.deepEqual(deriveView(events, 5).sections, []);
});

test("moving a section reorders the document", () => {
  const write = (id: string): RoomEventInput[] => [
    { kind: "section_locked", sectionId: id, title: id, actor: null },
    { kind: "section_written", sectionId: id, title: id, body: id, sources: [], actor: null },
    { kind: "section_unlocked", sectionId: id, actor: null },
  ];
  const base = [...write("a"), ...write("b"), ...write("c")];

  const toFront = log(...base, { kind: "section_moved", sectionId: "c", position: 0, actor: "p1" });
  assert.deepEqual(deriveView(toFront).sections.map((s) => s.id), ["c", "a", "b"]);

  const pastEnd = log(...base, { kind: "section_moved", sectionId: "a", position: 99, actor: "p1" });
  assert.deepEqual(deriveView(pastEnd).sections.map((s) => s.id), ["b", "c", "a"]);
});

test("searched URLs accumulate without duplicates", () => {
  const events = log(
    { kind: "search_ran", query: "q1", urls: ["https://a.com", "https://b.com"], actor: null },
    { kind: "search_ran", query: "q2", urls: ["https://b.com", "https://c.com"], actor: null },
  );
  assert.deepEqual(deriveView(events).searchedUrls, ["https://a.com", "https://b.com", "https://c.com"]);
});

test("an earlier view is not changed by deriving a later one", () => {
  const events = log(
    { kind: "section_locked", sectionId: "s1", title: "Intro", actor: null },
    { kind: "section_written", sectionId: "s1", title: "Intro", body: "first", sources: [], actor: null },
  );
  const early = deriveView(events, 1);
  deriveView(events);
  assert.equal(early.sections[0]?.body, "");
});

test("sectionChangeBlocked refuses missing, locked and stale sections", () => {
  const section: Section = {
    id: "s1", title: "t", body: "b", sources: [], lockedBy: null, editedBy: null, version: 3,
  };
  assert.match(sectionChangeBlocked(undefined) ?? "", /no longer exists/);
  assert.match(sectionChangeBlocked({ ...section, lockedBy: "agent" }) ?? "", /agent is writing/);
  assert.match(sectionChangeBlocked(section, 2) ?? "", /changed while you were editing/);
  assert.equal(sectionChangeBlocked(section, 3), null);
  assert.equal(sectionChangeBlocked(section), null);
});
