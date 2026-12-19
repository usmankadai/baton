import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSources, normaliseUrl, runTool, stripCiteTags, type ToolContext } from "./tools";

const searched = ["https://example.com/report", "https://news.example.org/a?id=1"];

test("sources must come from a search in this room", () => {
  assert.equal(checkSources("A [1].", [{ url: "https://example.com/report", title: "R" }], searched), null);

  const invented = checkSources("A [1].", [{ url: "https://made-up.example/x", title: "X" }], searched);
  assert.match(invented ?? "", /made-up\.example/);
});

test("small differences in a URL still count as the same page", () => {
  const sources = [
    { url: "https://EXAMPLE.com/report/", title: "R" },
    { url: "https://news.example.org/a?id=1#section", title: "A" },
  ];
  assert.equal(checkSources("A [1] and B [2].", sources, searched), null);
});

test("every [n] must point at a listed source", () => {
  const one = [{ url: "https://example.com/report", title: "R" }];
  assert.match(checkSources("See [2].", one, searched) ?? "", /only 1 sources/);
  assert.match(checkSources("See [0].", one, searched) ?? "", /\[0\]/);
});

test("normaliseUrl leaves query strings alone but drops fragments and trailing slashes", () => {
  assert.equal(normaliseUrl("https://A.com/x/?q=1#top"), "https://a.com/x?q=1");
  assert.equal(normaliseUrl("https://a.com/x/"), "https://a.com/x");
  assert.equal(normaliseUrl("not a url "), "not a url");
});

test("citation markup copied from search results is removed, keeping its words", () => {
  const raw = 'The first iPhone was <cite index="1-1">announced on January 9, 2007</cite> [1]. It cost <CITE index="2-3,2-4">$499</CITE> [2].';
  assert.equal(stripCiteTags(raw), "The first iPhone was announced on January 9, 2007 [1]. It cost $499 [2].");
  assert.equal(stripCiteTags("No tags, a <citation> word and a < cite."), "No tags, a <citation> word and a < cite.");
});

/** A tool context with one claimed section, s1, and one searched page. */
function claimed(): { ctx: ToolContext; written: string[] } {
  const written: string[] = [];
  const ctx = {
    view: () => ({
      sections: [{ id: "s1", title: "Launch", body: "", sources: [], version: 0, lockedBy: "agent" }],
      searchedUrls: ["https://example.com/report"],
    }),
    write: (_id: string, _title: string, body: string) => written.push(body),
  } as unknown as ToolContext; // only the parts write_section reads
  return { ctx, written };
}

test("bad tool input comes back as one readable line, not a JSON dump", () => {
  const { ctx } = claimed();
  const outcome = runTool("write_section", { section_id: "s1", title: "Launch", body: "Text.", sources: 42 }, ctx);
  assert.equal(outcome.isError, true);
  assert.equal(outcome.output, "Invalid input. sources: expected array, received number");
});

test("a sources list sent as a JSON string is accepted", () => {
  const { ctx, written } = claimed();
  const sources = JSON.stringify([{ url: "https://example.com/report", title: "Report" }]);
  const outcome = runTool("write_section", { section_id: "s1", title: "Launch", body: "It launched [1].", sources }, ctx);
  assert.equal(outcome.isError, false, outcome.output);
  assert.deepEqual(written, ["It launched [1]."]);
});
