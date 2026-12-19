"use client";

import type { ClientMessage } from "@baton/shared";
import { useState } from "react";

type Props = {
  isDriver: boolean;
  running: boolean;
  send: (msg: ClientMessage) => void;
};

/** Only the driver can type. While the agent runs, sending becomes a redirect. */
export function Composer({ isDriver, running, send }: Props) {
  const [text, setText] = useState("");

  if (!isDriver) {
    return <div className="composer muted">Watching. Request control to steer the agent.</div>;
  }

  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        send({ t: "prompt", text });
        setText("");
      }}
    >
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={running ? "Redirect the agent mid-task…" : "Tell the agent what to build…"}
      />
      <button type="submit">{running ? "Redirect" : "Send"}</button>
      {running && (
        <button type="button" className="ghost" onClick={() => send({ t: "stop" })}>
          Stop
        </button>
      )}
    </form>
  );
}
