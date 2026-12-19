"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BatonPass } from "@/components/BatonPass";
import { PromptBox } from "@/components/PromptBox";
import { savePendingQuestion } from "@/lib/pendingQuestion";
import { SUGGESTED_QUESTIONS } from "@/lib/suggestions";

/**
 * 8 hex characters. Uses getRandomValues rather than randomUUID because
 * randomUUID only exists on secure pages (https or localhost), and the dev
 * server is also opened over plain http on the local network.
 */
function newRoomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The home page is the question box: asking opens a new room with that question. */
export default function Home() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [knownName, setKnownName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setKnownName(localStorage.getItem("baton:name")), []);

  const start = (question: string) => {
    const who = knownName ?? name.trim();
    if (!who) {
      setError("Add your name first, so the room knows who's asking.");
      return;
    }
    localStorage.setItem("baton:name", who);
    const id = newRoomId();
    savePendingQuestion(id, question);
    router.push(`/room/${id}`);
  };

  return (
    <main className="home">
      <BatonPass height={110} motion="once" />
      <h1>What should we research?</h1>
      <p className="muted">
        The agent searches the web and writes a cited document while you watch. Share the link and anyone can join, take the seat or edit.
      </p>
      {knownName === null && (
        <input
          className="name-input"
          placeholder="Your name"
          maxLength={40}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
        />
      )}
      <PromptBox autoFocus placeholder="Ask a research question…" onSubmit={start} footer={error && <span className="error-text">{error}</span>} />
      <div className="suggestions">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button key={q} className="chip" onClick={() => start(q)}>
            {q}
          </button>
        ))}
      </div>
    </main>
  );
}
