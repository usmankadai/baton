"use client";

import { deriveView } from "@baton/shared";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Composer } from "@/components/Composer";
import { DriverBar } from "@/components/DriverBar";
import { NameGate } from "@/components/NameGate";
import { Presence } from "@/components/Presence";
import { Preview } from "@/components/Preview";
import { Scrubber } from "@/components/Scrubber";
import { Timeline } from "@/components/Timeline";
import { useRoom } from "@/lib/useRoom";

export default function RoomPage() {
  const { id } = useParams<{ id: string }>();
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    setName(localStorage.getItem("baton:name"));
  }, []);

  const room = useRoom(id, name);

  /** null = follow live; a number = replaying the room as it was at that seq. */
  const [scrubSeq, setScrubSeq] = useState<number | null>(null);
  const live = useMemo(() => deriveView(room.events), [room.events]);
  const shown = useMemo(
    () => (scrubSeq === null ? live : deriveView(room.events, scrubSeq)),
    [room.events, live, scrubSeq],
  );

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

  const isDriver = room.me?.id === live.driverId;

  return (
    <div className="room">
      <header className="room-header">
        <strong>Baton</strong>
        <span className="muted">room {id}</span>
        <Presence participants={room.participants} driverId={live.driverId} />
        {!room.connected && <span className="badge warn">reconnecting…</span>}
      </header>

      <DriverBar view={live} me={room.me} send={room.send} />

      <main className="room-body">
        <section className="panel timeline-panel">
          <Scrubber max={room.events.length} value={scrubSeq} onChange={setScrubSeq} />
          <Timeline
            events={room.events}
            upTo={scrubSeq ?? Infinity}
            names={live.names}
            liveText={scrubSeq === null ? room.liveText : ""}
          />
        </section>
        <section className="panel">
          <Preview html={shown.files["index.html"]} replaying={scrubSeq !== null} />
        </section>
      </main>

      <Composer isDriver={isDriver} running={live.status === "running"} send={room.send} />
      {room.notice && <div className="toast">{room.notice}</div>}
    </div>
  );
}
