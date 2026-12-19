"use client";

import { deriveView } from "@baton/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BatonPass } from "@/components/BatonPass";
import { Document } from "@/components/Document";
import { InviteButton } from "@/components/InviteButton";
import { NameGate } from "@/components/NameGate";
import { Presence } from "@/components/Presence";
import { PromptBox } from "@/components/PromptBox";
import { Scrubber } from "@/components/Scrubber";
import { SeatControl } from "@/components/SeatControl";
import { Timeline } from "@/components/Timeline";
import { UserMenu } from "@/components/UserMenu";
import { takePendingQuestion } from "@/lib/pendingQuestion";
import { SUGGESTED_QUESTIONS } from "@/lib/suggestions";
import { useRoom } from "@/lib/useRoom";

export default function RoomPage() {
  const { id } = useParams<{ id: string }>();
  const [name, setName] = useState<string | null>(null);
  const [nameChecked, setNameChecked] = useState(false);
  const [activityOpen, setActivityOpen] = useState(true);

  useEffect(() => {
    setName(localStorage.getItem("baton:name"));
    setNameChecked(true);
  }, []);

  const room = useRoom(id, name);

  /** null = follow live; a number = replaying the room as it was at that seq. */
  const [scrubSeq, setScrubSeq] = useState<number | null>(null);
  const live = useMemo(() => deriveView(room.events), [room.events]);
  const shown = useMemo(
    () => (scrubSeq === null ? live : deriveView(room.events, scrubSeq)),
    [room.events, live, scrubSeq],
  );

  const isDriver = !!room.me && room.me.id === live.driverId;
  const firstPrompt = room.events.find((e) => e.kind === "prompt");
  const started = firstPrompt !== undefined;
  const running = live.status === "running";

  // A question asked on the home page is sent once this tab holds the seat.
  useEffect(() => {
    if (!isDriver || started) return;
    const question = takePendingQuestion(id);
    if (question) room.send({ t: "prompt", text: question });
  }, [isDriver, started, id, room.send]);

  // The tab shows the research question once there is one (the server-rendered title is the invite).
  const tabTitle = firstPrompt?.kind === "prompt" ? `${firstPrompt.text.slice(0, 60)} · Baton` : null;
  useEffect(() => {
    if (tabTitle) document.title = tabTitle;
  }, [tabTitle]);

  if (!nameChecked) return null;
  if (!name) {
    return (
      <NameGate
        onSubmit={(n) => {
          localStorage.setItem("baton:name", n);
          setName(n);
        }}
      />
    );
  }

  const title = firstPrompt?.kind === "prompt" ? firstPrompt.text.slice(0, 120) : "New research";
  const others = room.participants.filter((p) => p.id !== room.me?.id);
  const driverName = live.driverId ? live.names[live.driverId] : null;
  const ask = (text: string) => room.send({ t: "prompt", text });

  return (
    <div className={started ? "room started" : "room"}>
      <header className="room-header">
        <Link href="/" className="brand" aria-label="Baton home">
          {/* Re-keyed on every seat change so the mark plays one pass when the seat moves. */}
          <BatonPass key={live.driverId ?? "nobody"} height={24} motion={running ? "loop" : "once"} />
        </Link>
        <span className="room-title" title={title}>
          {title}
        </span>
        {!room.connected && <span className="badge warn">reconnecting…</span>}
        <span className="spacer" />
        <SeatControl view={live} me={room.me} send={room.send} />
        <Presence participants={others} driverId={live.driverId} />
        <InviteButton />
        {started && (
          <button className={activityOpen ? "ghost small on" : "ghost small"} aria-pressed={activityOpen} onClick={() => setActivityOpen((o) => !o)}>
            Activity
          </button>
        )}
        {room.me && (
          <UserMenu
            name={room.me.name}
            color={room.me.color}
            onChangeName={() => {
              localStorage.removeItem("baton:name");
              setName(null);
            }}
          />
        )}
      </header>

      {started ? (
        <main className={activityOpen ? "room-main with-activity" : "room-main"}>
          <section className="doc-column">
            <Document
              title={title}
              sections={shown.sections}
              replaying={scrubSeq !== null}
              isDriver={isDriver}
              meId={room.me?.id ?? null}
              names={live.names}
              send={room.send}
            />
            <div className="dock">
              {running && (
                <div className="agent-status">
                  <BatonPass height={18} motion="loop" />
                  <span>Researching…</span>
                  {isDriver && (
                    <button className="ghost small" onClick={() => room.send({ t: "stop" })}>
                      Stop
                    </button>
                  )}
                </div>
              )}
              {isDriver ? (
                <PromptBox
                  placeholder={running ? "Redirect the agent…" : "Ask a follow-up…"}
                  submitLabel={running ? "Redirect" : "Send"}
                  onSubmit={ask}
                />
              ) : (
                <p className="dock-note muted">
                  {driverName ? `${driverName} is driving. Ask for the seat to steer the agent.` : "Take the seat to steer the agent."}
                </p>
              )}
            </div>
          </section>

          {activityOpen && (
            <aside className="activity" aria-label="Activity">
              <div className="activity-head">Activity</div>
              <Timeline
                events={room.events}
                upTo={scrubSeq ?? Infinity}
                names={live.names}
                liveText={scrubSeq === null ? room.liveText : ""}
              />
              <Scrubber max={room.events.length} value={scrubSeq} onChange={setScrubSeq} />
            </aside>
          )}
        </main>
      ) : (
        <main className="empty-room">
          <BatonPass height={110} motion="once" />
          {isDriver ? (
            <>
              <h1>What should we research?</h1>
              <PromptBox autoFocus placeholder="Ask a research question…" onSubmit={ask} />
              <div className="suggestions">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button key={q} className="chip" onClick={() => ask(q)}>
                    {q}
                  </button>
                ))}
              </div>
              <p className="muted small-print">You're driving. Copy the invite link and others can watch, then ask for the seat.</p>
            </>
          ) : (
            <>
              <h1>{driverName ? `Waiting for ${driverName} to ask a question` : "Nobody is driving yet"}</h1>
              <p className="muted">
                {driverName ? "The research appears here as soon as it starts." : "Take the seat in the top bar to ask the first question."}
              </p>
            </>
          )}
        </main>
      )}

      {room.notice && <div className="toast">{room.notice}</div>}
    </div>
  );
}
