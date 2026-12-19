import assert from "node:assert/strict";
import { test } from "node:test";
import { inlineRuns, linkCitations, markdownBlocks, plainText } from "./markdown";

const sources = [
  { url: "https://a.com", title: "A" },
  { url: "https://b.com", title: "B" },
];

test("citations become links to their source; unknown numbers and existing links are left alone", () => {
  assert.equal(linkCitations("Fact [1], other [2].", sources), "Fact [[1]](https://a.com), other [[2]](https://b.com).");
  assert.equal(linkCitations("No such [3].", sources), "No such [3].");
  assert.equal(linkCitations("[1](https://x.com) stays", sources), "[1](https://x.com) stays");
});

test("markdown splits into headings, lists and paragraphs", () => {
  const md = "Intro line one\nline two\n\n## Detail\n- first\n- second\n1. one\n\nLast.";
  assert.deepEqual(markdownBlocks(md), [
    { kind: "paragraph", text: "Intro line one line two" },
    { kind: "heading", level: 2, text: "Detail" },
    { kind: "bullet", text: "first" },
    { kind: "bullet", text: "second" },
    { kind: "numbered", text: "one" },
    { kind: "paragraph", text: "Last." },
  ]);
});

test("inline markdown becomes bold and italic runs, and links keep their label", () => {
  assert.deepEqual(inlineRuns("A **bold** and _italic_ [link](https://x.com) `code`."), [
    { text: "A ", bold: false, italic: false },
    { text: "bold", bold: true, italic: false },
    { text: " and ", bold: false, italic: false },
    { text: "italic", bold: false, italic: true },
    { text: " link code.", bold: false, italic: false },
  ]);
});

test("the activity log drops emphasis markers but keeps list stars and maths", () => {
  assert.equal(plainText("- **Launch date:** 23 April 1982, _later_ *cheaper*"), "- Launch date: 23 April 1982, _later_ cheaper");
  assert.equal(plainText("2 * 3 * 4 and __both__"), "2 * 3 * 4 and both");
});
