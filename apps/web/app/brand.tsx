import { BATON_PASS_ART } from "@/components/batonPassArt";

/** The full baton-pass logo, still, as an SVG data URI that ImageResponse can draw as an image. */
function logoUri(viewBox: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${BATON_PASS_ART.replaceAll("__ID__", "img")}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** The whole logo in its own proportions (about 2:1). */
export function Logo({ height }: { height: number }) {
  const width = Math.round((height * 270) / 130);
  return <img src={logoUri("0 10 270 130")} width={width} height={height} alt="" />;
}

/** The whole logo centred in a square, for app icons. */
export function SquareLogo({ size }: { size: number }) {
  return <img src={logoUri("-6 -62 282 282")} width={size} height={size} alt="" />;
}

export const SITE_URL = "https://baton.usmankadai.dev";
export const TAGLINE = "Live AI research rooms anyone can join, steer, edit and hand off.";
export const DESCRIPTION =
  "Watch an AI agent research a question and write a cited document in real time. One person drives, anyone can take over, and the document exports to PDF or Word.";
