import { ImageResponse } from "next/og";
import { Logo, TAGLINE } from "./brand";

export const alt = "Baton: live AI research rooms";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The card shown when a Baton link is shared. Room pages inherit it. */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", background: "#f7f6f3", display: "flex", flexDirection: "column", justifyContent: "center", padding: 96 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 32 }}>
          <Logo height={130} />
          <div style={{ fontSize: 104, fontWeight: 700, color: "#1d1d1f" }}>Baton</div>
        </div>
        <div style={{ fontSize: 46, color: "#1d1d1f", marginTop: 48, lineHeight: 1.25, maxWidth: 960 }}>{TAGLINE}</div>
        <div style={{ fontSize: 30, color: "#6e6e73", marginTop: 32 }}>Cited sources · one driver · PDF and Word export</div>
      </div>
    ),
    size,
  );
}
