import { ImageResponse } from "next/og";
import { SquareLogo } from "./brand";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** The home-screen icon: the full logo on Baton's light background (iOS rounds the corners). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", background: "#f7f6f3", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <SquareLogo size={168} />
      </div>
    ),
    size,
  );
}
