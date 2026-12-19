import assert from "node:assert/strict";
import { test } from "node:test";
import { finishNote } from "./handoff";

test("a complete note is kept as it is", () => {
  assert.equal(finishNote("- Question: X.\n- Done: Y.\n", "end_turn"), "- Question: X.\n- Done: Y.");
});

test("a note cut off mid-line ends at its last complete sentence", () => {
  assert.equal(finishNote("- Question: X.\n- Done: Y.\n- Still", "max_tokens"), "- Question: X.\n- Done: Y.");
  assert.equal(
    finishNote("- Question: X.\n- Done: Y, then Z. The draft is half", "max_tokens"),
    "- Question: X.\n- Done: Y, then Z.",
  );
});

test("a cut-off note with no complete sentence is still shown", () => {
  assert.equal(finishNote("- Question: when the first", "max_tokens"), "- Question: when the first");
});
