"use client";

import type { RoomEvent } from "@baton/shared";
import { plainText } from "@/lib/markdown";
import { useEffect, useRef } from "react";

type Props = {
  events: RoomEvent[];
  upTo: number;
  names: Record<string, string>;
  liveText: string;
};

export function Timeline({ events, upTo, names, liveText }: Props) {
  const endRef = useRef<HTMLDivElement>(null);
  const shown = events.filter((e) => e.seq <= upTo);
  const titles = sectionTitles(events);
  const following = upTo === Infinity;

  useEffect(() => {
    if (following) endRef.current?.scrollIntoView({ block: "end" });
  }, [shown.length, liveText, following]);

  return (
    <ol className="timeline">
      {shown.map((e) => {
        const row = describe(e, names, titles);
        return row ? (
          <li key={e.seq} className={`row ${row.tone}`}>
            <span className="who">{row.who}</span>
            <span className="what">{row.text}</span>
          </li>
        ) : null;
      })}
      {liveText && (
        <li className="row agent streaming">
          <span className="who">agent</span>
          <span className="what">{plainText(liveText)}</span>
        </li>
      )}
      <div ref={endRef} />
    </ol>
  );
}

type Row = { who: string; text: string; tone: string };

/** The section tools show up as section rows below, so their raw tool calls are hidden. */
const QUIET_TOOLS = new Set(["begin_section", "write_section"]);

function describe(e: RoomEvent, names: Record<string, string>, titles: Map<string, string>): Row | null {
  const who = (id: string | null) => (id ? names[id] ?? "someone" : "agent");
  const titleOf = (id: string) => `“${titles.get(id) ?? "a section"}”`;

  switch (e.kind) {
    case "joined":
      return { who: "", text: `${e.participant.name} joined`, tone: "system" };
    case "left":
      return { who: "", text: `${who(e.participantId)} left`, tone: "system" };
    case "prompt":
      return { who: who(e.actor), text: e.text, tone: "human" };
    case "redirect":
      return { who: who(e.actor), text: `↪ ${e.text}`, tone: "human redirect" };
    case "stopped":
      return { who: who(e.actor), text: "stopped the agent", tone: "system" };
    case "agent_text":
      return { who: "agent", text: plainText(e.text), tone: "agent" };
    case "tool_call":
      if (QUIET_TOOLS.has(e.name)) return null;
      return { who: "agent", text: e.name === "read_document" ? "⚙ read the document" : `⚙ ${e.name}`, tone: "tool" };
    case "tool_result":
      return e.isError ? { who: "agent", text: `✕ ${e.output}`, tone: "error" } : null;
    case "search_ran":
      return { who: "agent", text: `🔎 ${e.query || "web search"} · ${e.urls.length} results`, tone: "tool" };
    case "section_locked":
      return { who: "agent", text: `✎ writing ${titleOf(e.sectionId)}`, tone: "tool" };
    case "section_written":
      return { who: "agent", text: `✓ wrote ${titleOf(e.sectionId)} · ${e.sources.length} sources`, tone: "agent" };
    case "section_edited":
      return { who: who(e.actor), text: `edited ${titleOf(e.sectionId)}`, tone: "human" };
    case "section_deleted":
      return { who: who(e.actor), text: `deleted ${titleOf(e.sectionId)}`, tone: "human" };
    case "section_moved":
      return { who: who(e.actor), text: `moved ${titleOf(e.sectionId)}`, tone: "system" };
    case "control_requested":
      return { who: "", text: `${who(e.participantId)} asked for control`, tone: "system" };
    case "control_changed":
      return {
        who: "",
        text: e.driverId ? `${who(e.driverId)} is now driving (${e.reason})` : "Nobody is driving",
        tone: "system control",
      };
    case "handoff":
      return { who: "handoff", text: e.summary, tone: "handoff" };
    case "error":
      return { who: "", text: e.message, tone: "error" };
    default:
      return null;
  }
}


/** Latest title of every section in the log, so rows about deleted sections still read well. */
function sectionTitles(events: RoomEvent[]): Map<string, string> {
  const titles = new Map<string, string>();
  for (const e of events) {
    if (e.kind === "section_locked" || e.kind === "section_written") titles.set(e.sectionId, e.title);
  }
  return titles;
}

