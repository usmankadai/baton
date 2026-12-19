"use client";

import type { ClientMessage, Section } from "@baton/shared";
import { useState } from "react";
import { SectionView } from "./SectionView";

type Props = {
  title: string;
  sections: Section[];
  replaying: boolean;
  isDriver: boolean;
  meId: string | null;
  names: Record<string, string>;
  send: (msg: ClientMessage) => void;
};

/**
 * The research document the agent writes and the driver edits. Everyone sees
 * the same sections, derived from the room log, so replay rewinds it too.
 * Export works from whatever is shown, so a replayed version can be exported.
 */
export function Document({ title, sections, replaying, isDriver, meId, names, send }: Props) {
  const [exporting, setExporting] = useState(false);
  const canEdit = isDriver && !replaying;

  const exportWord = async () => {
    setExporting(true);
    try {
      const { downloadDocx } = await import("@/lib/exportDocx");
      await downloadDocx(title, sections);
    } finally {
      setExporting(false);
    }
  };

  const exportPdf = () => {
    // The print stylesheet shows only the document; the title becomes the PDF's file name.
    const previous = document.title;
    document.title = title;
    window.print();
    document.title = previous;
  };

  return (
    <div className="document">
      <div className="doc-toolbar">
        <span className="doc-label">Research document</span>
        {replaying && <span className="badge warn">replay</span>}
        <span className="spacer" />
        <button className="ghost small" disabled={!sections.length} onClick={exportPdf}>
          Download PDF
        </button>
        <button className="ghost small" disabled={!sections.length || exporting} onClick={exportWord}>
          {exporting ? "Preparing…" : "Download Word"}
        </button>
      </div>

      <div className="doc-scroll">
        {sections.length ? (
          <div className="doc-page">
            <h1 className="doc-title">{title}</h1>
            {sections.map((section, i) => (
              <SectionView
                key={section.id}
                section={section}
                index={i}
                count={sections.length}
                canEdit={canEdit}
                meId={meId}
                names={names}
                send={send}
              />
            ))}
          </div>
        ) : (
          <div className="empty muted">No document yet. The driver asks a research question to start one.</div>
        )}
      </div>
    </div>
  );
}
