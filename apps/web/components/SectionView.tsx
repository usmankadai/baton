"use client";

import type { ClientMessage, Section } from "@baton/shared";
import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { linkCitations } from "@/lib/markdown";

type Props = {
  section: Section;
  index: number;
  count: number;
  /** The driver, following live. Everyone else, and replay, is read-only. */
  canEdit: boolean;
  meId: string | null;
  names: Record<string, string>;
  send: (msg: ClientMessage) => void;
};

/**
 * One section: rendered Markdown with clickable citations, plus the driver's
 * edit, move and delete controls. An edit names the version it started from;
 * the server refuses it if the section changed or the agent locked it meanwhile.
 */
export function SectionView({ section, index, count, canEdit, meId, names, send }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const [baseVersion, setBaseVersion] = useState(section.version);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const locked = section.lockedBy === "agent";

  // Close the editor once our edit is in the log. If it was refused, the toast
  // says why and the draft stays open so nothing typed is lost.
  useEffect(() => {
    if (saving && section.editedBy === meId && section.body === draft) {
      setDraft(null);
      setSaving(false);
    }
  }, [saving, section, meId, draft]);

  useEffect(() => {
    if (!saving) return;
    const timer = setTimeout(() => setSaving(false), 3000);
    return () => clearTimeout(timer);
  }, [saving]);

  const startEditing = () => {
    setDraft(section.body);
    setBaseVersion(section.version);
  };

  return (
    <article className={locked ? "doc-section locked" : "doc-section"}>
      <header className="section-head">
        <h2>{section.title}</h2>
        {locked && <span className="badge writing">agent writing…</span>}
        {!locked && section.editedBy && <span className="badge">edited by {names[section.editedBy] ?? "someone"}</span>}

        {canEdit && draft === null && (
          <div className="section-actions">
            <button className="ghost small" disabled={locked} onClick={startEditing}>
              Edit
            </button>
            <button className="ghost small" disabled={index === 0} aria-label="Move up"
              onClick={() => send({ t: "move_section", sectionId: section.id, position: index - 1 })}>
              ↑
            </button>
            <button className="ghost small" disabled={index === count - 1} aria-label="Move down"
              onClick={() => send({ t: "move_section", sectionId: section.id, position: index + 1 })}>
              ↓
            </button>
            {confirmDelete ? (
              <>
                <button className="danger small" disabled={locked}
                  onClick={() => send({ t: "delete_section", sectionId: section.id })}>
                  Delete section
                </button>
                <button className="ghost small" onClick={() => setConfirmDelete(false)}>
                  Keep
                </button>
              </>
            ) : (
              <button className="ghost small" disabled={locked} onClick={() => setConfirmDelete(true)}>
                Delete
              </button>
            )}
          </div>
        )}
      </header>

      {draft !== null ? (
        <form
          className="section-editor"
          onSubmit={(e) => {
            e.preventDefault();
            setSaving(true);
            send({ t: "edit_section", sectionId: section.id, body: draft, baseVersion });
          }}
        >
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={Math.min(20, draft.split("\n").length + 3)} />
          <div className="editor-actions">
            <span className="muted">Markdown. Keep the [n] citations to keep their sources.</span>
            <button type="button" className="ghost" onClick={() => setDraft(null)}>
              Cancel
            </button>
            <button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      ) : section.body ? (
        <div className="section-body">
          <ReactMarkdown components={{ a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> }}>
            {linkCitations(section.body, section.sources)}
          </ReactMarkdown>
        </div>
      ) : (
        <p className="muted">The agent is researching this section…</p>
      )}

      {section.sources.length > 0 && (
        <ol className="sources">
          {section.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a>
              <span className="source-url"> {s.url}</span>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
