import assert from "node:assert/strict";
import { test } from "node:test";
import type { RoomEventInput } from "@baton/shared";
import { Agent, type AgentHooks } from "./agent";
import { deferred, fakeModel, search, text, until, type Reply } from "./testing";

/** An agent with hooks that only record what it emits; the document tools are unused here. */
function agentWith(replies: Reply[]) {
  const model = fakeModel(replies);
  const events: RoomEventInput[] = [];
  const hooks: AgentHooks = {
    emit: (e) => events.push(e),
    delta: () => {},
    refuseTurn: () => null,
    view: () => ({ driverId: null, status: "idle", queue: [], sections: [], searchedUrls: [], names: {}, lastSeq: 0 }),
    newSectionId: () => "s1",
    lock: () => {},
    write: () => {},
  };
  const agent = new Agent(model, hooks);
  const idle = () => !agent.isRunning && events.some((e) => e.kind === "status" && e.status === "idle");
  return { agent, model, events, idle };
}

test("a paused turn is sent back unchanged instead of ending the run", async () => {
  const paused: Reply = { content: [text("Searching."), ...search("solar costs", ["https://a.com"])], stop: "pause_turn" };
  const { agent, model, events, idle } = agentWith([paused, [text("Done.")]]);

  agent.send("Ana: research solar costs");
  await until(idle, "the run to finish");

  assert.equal(model.requests.length, 2);
  const second = model.requests[1]!;
  assert.equal(second.at(-1)?.role, "assistant", "the paused turn is the last message, with nothing added after it");
  assert.deepEqual(
    events.filter((e) => e.kind === "search_ran"),
    [{ kind: "search_ran", query: "solar costs", urls: ["https://a.com"], actor: null }],
  );
});

test("a redirect during a paused turn drops that turn and sends the redirect", async () => {
  const hold = deferred<never>();
  const paused: Reply = { content: search("old topic", ["https://a.com"]), stop: "pause_turn" };
  const { agent, model, idle } = agentWith([paused, () => hold.promise, [text("On it.")]]);

  agent.send("Ana: research the old topic");
  await until(() => model.requests.length === 2, "the paused turn to be resumed");
  agent.send("REDIRECT from Ana: research the new topic instead");
  await until(idle, "the run to finish");

  const third = model.requests[2]!;
  assert.equal(third.length, 1, "the paused assistant turn is gone");
  assert.equal(third[0]?.role, "user");
  assert.match(JSON.stringify(third[0]?.content), /new topic instead/);
});

test("notes reach the model at its next turn without starting a run", async () => {
  const { agent, model, idle } = agentWith([[text("Noted.")]]);

  agent.note("Ben edited the section \"Intro\".");
  assert.equal(agent.isRunning, false);
  assert.equal(model.requests.length, 0);

  agent.send("Ana: carry on");
  await until(idle, "the run to finish");
  assert.match(JSON.stringify(model.requests[0]), /Ben edited the section/);
});

test("a refused turn stops the run with the reason and drops queued instructions", async () => {
  const model = fakeModel([]);
  const events: RoomEventInput[] = [];
  const agent = new Agent(model, {
    emit: (e) => events.push(e),
    delta: () => {},
    refuseTurn: () => "Daily limit reached.",
    view: () => ({ driverId: null, status: "idle", queue: [], sections: [], searchedUrls: [], names: {}, lastSeq: 0 }),
    newSectionId: () => "s1",
    lock: () => {},
    write: () => {},
  });

  agent.send("Ana: go");
  await until(() => !agent.isRunning && events.length >= 3, "the run to stop");
  assert.equal(model.requests.length, 0);
  assert.ok(events.some((e) => e.kind === "error" && e.message === "Daily limit reached."));
});
