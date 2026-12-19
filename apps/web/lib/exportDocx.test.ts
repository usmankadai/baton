import assert from "node:assert/strict";
import { test } from "node:test";
import { Packer } from "docx";
import { strFromU8, unzipSync } from "fflate";
import { buildDocx, fileName } from "./exportDocx";

test("the Word export contains every section, its text and its sources", async () => {
  const doc = buildDocx("Raspberry Pi launch", [
    {
      id: "s1", title: "Price", version: 1, lockedBy: null, editedBy: null,
      body: "Launched at **$35** [1].\n\n- Model B first",
      sources: [{ url: "https://en.wikipedia.org/wiki/Raspberry_Pi", title: "Wikipedia" }],
    },
  ]);
  const buffer = await Packer.toBuffer(doc);
  assert.equal(buffer.subarray(0, 2).toString(), "PK", "a .docx is a zip file");

  const xml = strFromU8(unzipSync(new Uint8Array(buffer))["word/document.xml"]!);
  for (const expected of ["Raspberry Pi launch", "Price", "$35", "Model B first", "Sources", "https://en.wikipedia.org/wiki/Raspberry_Pi"]) {
    assert.ok(xml.includes(expected), `missing "${expected}"`);
  }
});

test("export file names are safe and never empty", () => {
  assert.equal(fileName("When was the Pi released? (2012)"), "When-was-the-Pi-released-2012");
  assert.equal(fileName("???"), "research");
});
