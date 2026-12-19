"use client";

import type { RoomEvent } from "@baton/shared";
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
  const following = upTo === Infinity;

  useEffect(() => {
    if (following) endRef.current?.scrollIntoView({ block: "end" });
  }, [shown.length, liveText, following]);

  return (
    <ol className="timeline">
      {shown.map((e) => {
        const row = describe(e, names);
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
          <span className="what">{liveText}</span>
        </li>
      )}
      <div ref={endRef} />
    </ol>
  );
}

type Row = { who: string; text: string; tone: string };

function describe(e: RoomEvent, names: Record<string, string>): Row | null {
  const who = (id: string | null) => (id ? names[id] ?? "someone" : "agent");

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
      return { who: "agent", text: e.text, tone: "agent" };
    case "tool_call":
      return { who: "agent", text: `⚙ ${e.name}${toolTarget(e.input)}`, tone: "tool" };
    case "tool_result":
      return e.isError ? { who: "agent", text: `✕ ${e.output}`, tone: "error" } : null;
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

function toolTarget(input: unknown) {
  if (input && typeof input === "object" && "path" in input) return ` ${String(input.path)}`;
  return "";
}
