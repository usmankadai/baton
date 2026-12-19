/** The Baton mark (a passed baton) as JSX, for the generated icon and share images. */
export function Mark({ size }: { size: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: size * 0.22, background: "#e4572e", display: "flex", position: "relative" }}>
      <div
        style={{
          position: "absolute",
          left: size * 0.42,
          top: size * 0.125,
          width: size * 0.16,
          height: size * 0.75,
          borderRadius: size * 0.08,
          background: "#ffffff",
          transform: "rotate(40deg)",
        }}
      />
      <div style={{ position: "absolute", left: size * 0.625, top: size * 0.19, width: size * 0.19, height: size * 0.19, borderRadius: size, background: "#29335c" }} />
    </div>
  );
}

export const SITE_URL = "https://baton.usmankadai.dev";
export const TAGLINE = "Live AI research rooms anyone can join, steer, edit and hand off.";
export const DESCRIPTION =
  "Watch an AI agent research a question and write a cited document in real time. One person drives, anyone can take over, and the document exports to PDF or Word.";
