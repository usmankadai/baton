import assert from "node:assert/strict";
import { test } from "node:test";
import { RoomRegistry } from "./registry";

/** A stand-in room: empty unless someone is "in" it, and records whether it was disposed. */
function stubRoom() {
  return { people: 0, disposed: false, get isEmpty() { return this.people === 0; }, dispose() { this.disposed = true; } };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("an empty room is kept for the grace period, then deleted", async () => {
  const rooms = new RoomRegistry(() => stubRoom(), 40);
  const room = rooms.open("a");

  rooms.left("a");
  await wait(10);
  assert.equal(rooms.has("a"), true, "still there during the grace period");
  assert.equal(rooms.open("a"), room, "reopening returns the same room");

  rooms.left("a");
  await wait(80);
  assert.equal(rooms.has("a"), false);
  assert.equal(room.disposed, true);
});

test("someone opening the room in time cancels the deletion", async () => {
  const rooms = new RoomRegistry(() => stubRoom(), 30);
  const room = rooms.open("a");
  rooms.left("a");
  await wait(10);

  rooms.open("a").people = 1;
  await wait(60);
  assert.equal(rooms.has("a"), true);
  assert.equal(room.disposed, false);
});

test("a room someone is still in is never scheduled for deletion", async () => {
  const rooms = new RoomRegistry(() => stubRoom(), 10);
  rooms.open("a").people = 1;
  rooms.left("a");
  await wait(40);
  assert.equal(rooms.has("a"), true);
});

test("a grace period of 0 deletes an empty room straight away", () => {
  const rooms = new RoomRegistry(() => stubRoom(), 0);
  const room = rooms.open("a");
  rooms.left("a");
  assert.equal(rooms.has("a"), false);
  assert.equal(room.disposed, true);
});
