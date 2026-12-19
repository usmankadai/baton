"use client";

import { useId } from "react";
import { BATON_PASS_ART } from "./batonPassArt";

type Props = {
  /** Height in pixels; the width follows the artwork's proportions. */
  height: number;
  /** "loop" while the agent works, "once" for a single pass, "still" otherwise. */
  motion?: "still" | "once" | "loop";
  className?: string;
};

/**
 * The Baton mark: a hand passing a baton into an open palm. The artwork is a
 * fixed string we ship ourselves, never user content, so setting it as HTML is
 * safe. Its ids are made unique per instance so clip paths can't collide.
 * Motion is CSS only (globals.css) and turns off for reduced-motion users.
 */
export function BatonPass({ height, motion = "still", className = "" }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <svg
      className={`baton-pass ${motion} ${className}`}
      viewBox="0 10 270 130"
      height={height}
      width={(height * 270) / 130}
      role="img"
      aria-label="Baton"
      dangerouslySetInnerHTML={{ __html: BATON_PASS_ART.replaceAll("__ID__", id) }}
    />
  );
}
