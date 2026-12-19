"use client";

import { useState } from "react";

export function NameGate({ onSubmit }: { onSubmit: (name: string) => void }) {
  const [value, setValue] = useState("");

  return (
    <main className="landing">
      <h1>Join room</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) onSubmit(value.trim());
        }}
      >
        <input autoFocus placeholder="Your name" value={value} onChange={(e) => setValue(e.target.value)} maxLength={40} />
        <button type="submit">Join</button>
      </form>
    </main>
  );
}
