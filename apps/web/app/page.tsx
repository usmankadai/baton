"use client";

import { useRouter } from "next/navigation";

export default function Home() {
  const router = useRouter();

  return (
    <main className="landing">
      <h1>Baton</h1>
      <p>Start a live agent session, share the link, and pass the driver&apos;s seat around.</p>
      <button onClick={() => router.push(`/room/${crypto.randomUUID().slice(0, 8)}`)}>New room</button>
    </main>
  );
}
