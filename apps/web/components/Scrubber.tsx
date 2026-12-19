type Props = {
  max: number;
  /** null = following live. */
  value: number | null;
  onChange: (seq: number | null) => void;
};

/** Drag back through the room log. Both the timeline and the preview follow. */
export function Scrubber({ max, value, onChange }: Props) {
  if (max < 2) return null;
  const live = value === null;

  return (
    <div className="scrubber">
      <input
        type="range"
        min={1}
        max={max}
        value={value ?? max}
        onChange={(e) => {
          const seq = Number(e.target.value);
          onChange(seq >= max ? null : seq);
        }}
        aria-label="Replay the session"
      />
      {live ? (
        <span className="badge live">LIVE</span>
      ) : (
        <button className="ghost" onClick={() => onChange(null)}>
          Back to live
        </button>
      )}
    </div>
  );
}
