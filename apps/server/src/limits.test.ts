import assert from "node:assert/strict";
import { test } from "node:test";
import { isOriginAllowed, TurnBudget } from "./limits";

test("an empty allowlist allows any origin", () => {
  assert.equal(isOriginAllowed("https://anything.example", []), true);
  assert.equal(isOriginAllowed(undefined, []), true);
});

test("exact origins match, others and missing origins do not", () => {
  const list = ["https://baton.example.com"];
  assert.equal(isOriginAllowed("https://baton.example.com", list), true);
  assert.equal(isOriginAllowed("https://evil.example.com", list), false);
  assert.equal(isOriginAllowed("http://baton.example.com", list), false);
  assert.equal(isOriginAllowed(undefined, list), false);
});

test("a trailing slash in the allowlist is ignored", () => {
  assert.equal(isOriginAllowed("https://baton.example.com", ["https://baton.example.com/"]), true);
});

test("* matches within one host label but not across dots", () => {
  const list = ["https://baton-*-team.vercel.app"];
  assert.equal(isOriginAllowed("https://baton-git-feature-x-team.vercel.app", list), true);
  assert.equal(isOriginAllowed("https://baton-a.evil.com-team.vercel.app", list), false);
  assert.equal(isOriginAllowed("https://baton-x-team.vercel.app.evil.com", list), false);
});

test("the per-room cap stops one room without affecting others", () => {
  const budget = new TurnBudget(2, 100);
  assert.equal(budget.take("a").ok, true);
  assert.equal(budget.take("a").ok, true);
  assert.equal(budget.take("a").ok, false);
  assert.equal(budget.take("b").ok, true);
});

test("the daily cap applies across rooms and resets the next UTC day", () => {
  let now = Date.parse("2026-12-19T10:00:00Z");
  const budget = new TurnBudget(100, 2, () => now);
  assert.equal(budget.take("a").ok, true);
  assert.equal(budget.take("b").ok, true);
  assert.equal(budget.take("c").ok, false);

  now = Date.parse("2026-12-20T00:00:01Z");
  assert.equal(budget.take("c").ok, true);
});

test("forgetting a room resets its count but not the daily total", () => {
  const budget = new TurnBudget(1, 2);
  assert.equal(budget.take("a").ok, true);
  budget.forget("a");
  assert.equal(budget.take("a").ok, true);
  assert.equal(budget.take("b").ok, false);
});
