"use client";

import { useRouter } from "next/navigation";

/**
 * 8 hex characters. Uses getRandomValues rather than randomUUID because
 * randomUUID only exists on secure pages (https or localhost), and the dev
 * server is also opened over plain http on the local network.
 */
function newRoomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export default function Home() {
  const router = useRouter();

  return (
    <main className="landing">
      <h1>Baton</h1>
      <p>Start a live agent session, share the link, and pass the driver&apos;s seat around.</p>
      <button onClick={() => router.push(`/room/${newRoomId()}`)}>New room</button>
    </main>
  );
}
