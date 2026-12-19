"use client";

import { useState } from "react";

/** Copies the room link. Falls back to a hidden textarea where the Clipboard API isn't available (plain http on a LAN). */
export function InviteButton() {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const area = document.createElement("textarea");
      area.value = url;
      document.body.append(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button className="ghost small" onClick={copy}>
      {copied ? "Link copied" : "Copy invite link"}
    </button>
  );
}
