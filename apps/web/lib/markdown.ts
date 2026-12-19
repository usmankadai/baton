import type { Source } from "@baton/shared";

/**
 * Small, dependency-free helpers for section Markdown, shared by the on-screen
 * view and the Word export. Pure functions, so they can be tested without a browser.
 */

/** Turn each [n] citation into a Markdown link to that source, so it is clickable on screen. */
export function linkCitations(body: string, sources: readonly Source[]): string {
  return body.replace(/\[(\d+)\](?!\()/g, (match, n: string) => {
    const source = sources[Number(n) - 1];
    return source ? `[[${n}]](${source.url})` : match;
  });
}

export type Block =
  | { kind: "heading"; level: 1 | 2 | 3; text: string }
  | { kind: "bullet"; text: string }
  | { kind: "numbered"; text: string }
  | { kind: "paragraph"; text: string };

/**
 * Split Markdown into the block types a Word document needs. Deliberately
 * small: headings, bullet and numbered lists, and paragraphs. Anything else
 * becomes a paragraph of its text.
 */
export function markdownBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];

  const endParagraph = () => {
    if (paragraph.length) blocks.push({ kind: "paragraph", text: paragraph.join(" ") });
    paragraph = [];
  };

  for (const raw of markdown.split("\n")) {
    const line = raw.trim();
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const bullet = /^[-*+]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);

    if (!line) endParagraph();
    else if (heading) {
      endParagraph();
      blocks.push({ kind: "heading", level: heading[1]!.length as 1 | 2 | 3, text: heading[2]! });
    } else if (bullet) {
      endParagraph();
      blocks.push({ kind: "bullet", text: bullet[1]! });
    } else if (numbered) {
      endParagraph();
      blocks.push({ kind: "numbered", text: numbered[1]! });
    } else paragraph.push(line);
  }
  endParagraph();
  return blocks;
}

export type Run = { text: string; bold: boolean; italic: boolean };

/** Split one line of inline Markdown into plain, bold and italic runs. Links keep their text. */
export function inlineRuns(text: string): Run[] {
  const plain = text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // [label](url) -> label
    .replace(/`([^`]+)`/g, "$1"); // `code` -> code

  const runs: Run[] = [];
  const pattern = /\*\*([^*]+)\*\*|__([^_]+)__|\*([^*]+)\*|_([^_]+)_/g;
  let last = 0;
  for (const match of plain.matchAll(pattern)) {
    if (match.index > last) runs.push({ text: plain.slice(last, match.index), bold: false, italic: false });
    const bold = match[1] ?? match[2];
    runs.push(bold !== undefined ? { text: bold, bold: true, italic: false } : { text: match[3] ?? match[4] ?? "", bold: false, italic: true });
    last = match.index + match[0].length;
  }
  if (last < plain.length) runs.push({ text: plain.slice(last), bold: false, italic: false });
  return runs;
}

/**
 * The log shows the agent's chat as plain text, so drop Markdown emphasis
 * markers rather than show raw asterisks. As in Markdown, a single * only
 * counts as emphasis with no space just inside it, so "2 * 3" is left alone.
 */
export function plainText(markdown: string): string {
  return markdown.replace(/(\*\*|__)(.+?)\1/g, "$2").replace(/(^|[^*\w])\*(?!\s)([^*\n]*?[^\s*])\*(?!\w)/g, "$1$2");
}
