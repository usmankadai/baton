"use client";

import type { ClientMessage, Participant, RoomEvent, ServerMessage } from "@baton/shared";
import { useCallback, useEffect, useRef, useState } from "react";

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8787";

/** Events that end a streaming text block, so the live buffer should reset. */
const CLEARS_LIVE_TEXT = new Set<RoomEvent["kind"]>(["agent_text", "redirect", "stopped", "status", "tool_call"]);

export function useRoom(roomId: string, name: string | null) {
  const [events, setEvents] = useState<RoomEvent[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [me, setMe] = useState<Participant | null>(null);
  const [liveText, setLiveText] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!name) return;
    const ws = new WebSocket(`${WS_URL}?room=${encodeURIComponent(roomId)}`);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      ws.send(JSON.stringify({ t: "join", name } satisfies ClientMessage));
    };
    ws.onclose = () => setConnected(false);

    ws.onmessage = (m) => {
      const msg = JSON.parse(String(m.data)) as ServerMessage;
      switch (msg.t) {
        case "welcome":
          setMe(msg.you);
          setEvents(msg.events);
          setParticipants(msg.participants);
          break;
        case "event":
          setEvents((prev) => [...prev, msg.event]);
          if (CLEARS_LIVE_TEXT.has(msg.event.kind)) setLiveText("");
          break;
        case "delta":
          setLiveText((prev) => prev + msg.text);
          break;
        case "presence":
          setParticipants(msg.participants);
          break;
        case "notice":
          setNotice(msg.message);
          setTimeout(() => setNotice(null), 3000);
          break;
      }
    };

    return () => ws.close();
  }, [roomId, name]);

  const send = useCallback((msg: ClientMessage) => {
    wsRef.current?.send(JSON.stringify(msg));
  }, []);

  return { events, participants, me, liveText, notice, connected, send };
}
