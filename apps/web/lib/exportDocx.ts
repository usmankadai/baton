import type { Section } from "@baton/shared";
import { Document, ExternalHyperlink, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { inlineRuns, markdownBlocks, type Block } from "./markdown";

/**
 * Build the research document as a Word file in the browser and download it.
 * Each section keeps its own numbered sources, the same as on screen.
 * Document.tsx imports this module lazily, so the docx library only loads on export.
 */
export async function downloadDocx(title: string, sections: readonly Section[]) {
  const blob = await Packer.toBlob(buildDocx(title, sections));
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileName(title)}.docx`;
  link.click();
  URL.revokeObjectURL(url);
}

/** The Word document itself, without touching the browser, so it can be tested. */
export function buildDocx(title: string, sections: readonly Section[]): Document {
  const children: Paragraph[] = [new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(title)] })];

  for (const section of sections) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(section.title)] }));
    children.push(...markdownBlocks(section.body).map(toParagraph));

    if (section.sources.length) {
      children.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun("Sources")] }));
      section.sources.forEach((source, i) => {
        children.push(
          new Paragraph({
            children: [
              new TextRun(`[${i + 1}] ${source.title} — `),
              new ExternalHyperlink({ link: source.url, children: [new TextRun({ text: source.url, style: "Hyperlink" })] }),
            ],
          }),
        );
      });
    }
  }

  return new Document({ title, sections: [{ children }] });
}

function toParagraph(block: Block): Paragraph {
  const runs = inlineRuns(block.text).map((r) => new TextRun({ text: r.text, bold: r.bold, italics: r.italic }));
  switch (block.kind) {
    case "heading":
      return new Paragraph({ heading: block.level === 1 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3, children: runs });
    case "bullet":
      return new Paragraph({ bullet: { level: 0 }, children: runs });
    case "numbered":
      // Word numbering needs a numbering definition; a bullet keeps the export simple.
      return new Paragraph({ bullet: { level: 0 }, children: runs });
    case "paragraph":
      return new Paragraph({ children: runs });
  }
}

export function fileName(title: string): string {
  return title.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "research";
}
