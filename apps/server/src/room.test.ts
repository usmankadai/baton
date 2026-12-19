import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { TurnBudget } from "./limits";
import { Room } from "./room";
import { deferred, fakeModel, fakeSocket, lastToolResult, text, toolUse, until, type Reply } from "./testing";

const rooms: Room[] = [];
afterEach(() => rooms.splice(0).forEach((r) => r.dispose()));

/** A room with a driver (Ana, first in) and a viewer (Ben), and a scripted model. */
function setup(replies: Reply[]) {
  const model = fakeModel(replies);
  const room = new Room("test", model, new TurnBudget(100, 100));
  rooms.push(room);
  const ana = fakeSocket();
  const ben = fakeSocket();
  const anaId = room.join(ana.ws, "Ana").id;
  const benId = room.join(ben.ws, "Ben").id;
  const idle = () => room.view.status === "idle" && model.requests.length > 0;
  return { room, model, ana, ben, anaId, benId, idle };
}

/** Replies that make the agent write one section called "Intro" and finish. */
const writeIntro: Reply[] = [
  [toolUse("begin_section", { title: "Intro" })],
  (params) => {
    const id = /section (s\w+)/.exec(lastToolResult(params))?.[1] ?? "missing";
    return [toolUse("write_section", { section_id: id, title: "Intro", body: "First draft.", sources: [] })];
  },
  [text("Wrote the intro.")],
];

test("the agent's section is written, unlocked and at version 1", async () => {
  const { room, anaId, idle } = setup(writeIntro);
  room.handle(anaId, { t: "prompt", text: "Write an intro" });
  await until(idle, "the agent to finish");

  const [intro] = room.view.sections;
  assert.equal(intro?.body, "First draft.");
  assert.equal(intro?.lockedBy, null);
  assert.equal(intro?.version, 1);
});

test("only the driver can edit, and only from the current version", async () => {
  const { room, ana, ben, anaId, benId, idle } = setup(writeIntro);
  room.handle(anaId, { t: "prompt", text: "Write an intro" });
  await until(idle, "the agent to finish");
  const sectionId = room.view.sections[0]!.id;

  room.handle(benId, { t: "edit_section", sectionId, body: "Ben's version", baseVersion: 1 });
  assert.match(ben.notices().at(-1) ?? "", /Only the driver/);

  room.handle(anaId, { t: "edit_section", sectionId, body: "Stale", baseVersion: 0 });
  assert.match(ana.notices().at(-1) ?? "", /changed while you were editing/);

  room.handle(anaId, { t: "edit_section", sectionId, body: "Ana's version", baseVersion: 1 });
  const [intro] = room.view.sections;
  assert.equal(intro?.body, "Ana's version");
  assert.equal(intro?.version, 2);
  assert.equal(intro?.editedBy, anaId);
});

test("a section the agent is writing can't be edited or deleted, and stopping releases it", async () => {
  const hold = deferred<never>();
  const { room, ana, anaId } = setup([[toolUse("begin_section", { title: "Draft" })], () => hold.promise]);

  room.handle(anaId, { t: "prompt", text: "Start a section" });
  await until(() => room.view.sections[0]?.lockedBy === "agent", "the section to be locked");
  const sectionId = room.view.sections[0]!.id;

  room.handle(anaId, { t: "edit_section", sectionId, body: "Mine", baseVersion: 0 });
  room.handle(anaId, { t: "delete_section", sectionId });
  assert.equal(ana.notices().filter((n) => /agent is writing/.test(n)).length, 2);

  room.handle(anaId, { t: "stop" });
  await until(() => room.view.status === "idle", "the agent to stop");
  assert.deepEqual(room.view.sections, [], "the never-written section is released and dropped");
});

test("the agent is told about a person's edit at its next turn", async () => {
  const { room, model, anaId, idle } = setup([...writeIntro, [text("I see Ana's change.")]]);
  room.handle(anaId, { t: "prompt", text: "Write an intro" });
  await until(idle, "the agent to finish");

  const sectionId = room.view.sections[0]!.id;
  room.handle(anaId, { t: "edit_section", sectionId, body: "Ana's version", baseVersion: 1 });
  room.handle(anaId, { t: "prompt", text: "Carry on" });
  await until(() => model.requests.length === 4 && room.view.status === "idle", "the second run to finish");

  assert.match(JSON.stringify(model.requests[3]), /Ana edited the section \\"Intro\\"/);
});

test("the agent may only cite pages its searches returned", async () => {
  const { room, model, anaId, idle } = setup([
    [toolUse("begin_section", { title: "Facts" })],
    (params) => {
      const id = /section (s\w+)/.exec(lastToolResult(params))?.[1] ?? "missing";
      const sources = [{ url: "https://invented.example/page", title: "Invented" }];
      return [toolUse("write_section", { section_id: id, title: "Facts", body: "A claim [1].", sources })];
    },
    [text("Giving up.")],
  ]);
  room.handle(anaId, { t: "prompt", text: "Write facts" });
  await until(idle, "the agent to finish");

  assert.match(JSON.stringify(model.requests[2]), /not returned by any web search/);
  assert.deepEqual(room.view.sections, [], "nothing was written, so the claimed section is dropped");
});

test("the agent can claim two sections in one step and write both", async () => {
  const idsFrom = (params: Parameters<Extract<Reply, Function>>[0]) =>
    JSON.stringify(params.messages).match(/section (s\w+)/g)?.map((m) => m.slice(8)) ?? [];
  const { room, anaId, idle } = setup([
    [toolUse("begin_section", { title: "One" }), toolUse("begin_section", { title: "Two" })],
    (params) => {
      const [one, two] = idsFrom(params);
      return [
        toolUse("write_section", { section_id: one, title: "One", body: "First.", sources: [] }),
        toolUse("write_section", { section_id: two, title: "Two", body: "Second.", sources: [] }),
      ];
    },
    [text("Both written.")],
  ]);
  room.handle(anaId, { t: "prompt", text: "Write two sections" });
  await until(idle, "the agent to finish");

  assert.deepEqual(
    room.view.sections.map((s) => [s.title, s.body, s.lockedBy]),
    [["One", "First.", null], ["Two", "Second.", null]],
  );
});

test("leaving and rejoining keeps the document, and the returning person gets the seat back", async () => {
  const { room, model, anaId, benId, idle } = setup(writeIntro);
  room.handle(anaId, { t: "prompt", text: "Write an intro" });
  await until(idle, "the agent to finish");

  room.leave(anaId);
  room.leave(benId);
  assert.equal(room.isEmpty, true);

  const back = fakeSocket();
  const anaAgain = room.join(back.ws, "Ana").id;
  assert.equal(room.view.driverId, anaAgain);
  assert.equal(room.view.sections[0]?.body, "First draft.");
  assert.equal(model.requests.length, 3, "rejoining doesn't start the agent again");
});

test("a section never shows citation markup copied from search results", async () => {
  const { room, anaId, idle } = setup([
    [toolUse("begin_section", { title: "Launch" })],
    (params) => {
      const id = /section (s\w+)/.exec(lastToolResult(params))?.[1] ?? "missing";
      return [toolUse("write_section", { section_id: id, title: "Launch", body: 'It launched <cite index="1-1">in 2007</cite>.', sources: [] })];
    },
    [text("Done.")],
  ]);
  room.handle(anaId, { t: "prompt", text: "Write it" });
  await until(idle, "the agent to finish");
  assert.equal(room.view.sections[0]?.body, "It launched in 2007.");
});
