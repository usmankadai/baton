import type { Participant } from "@baton/shared";

export function Presence({ participants, driverId }: { participants: Participant[]; driverId: string | null }) {
  return (
    <ul className="presence" aria-label="People in this room">
      {participants.map((p) => (
        <li
          key={p.id}
          className={p.id === driverId ? "avatar driving" : "avatar"}
          style={{ background: p.color }}
          title={p.id === driverId ? `${p.name} (driving)` : p.name}
        >
          {p.name.slice(0, 1).toUpperCase()}
        </li>
      ))}
    </ul>
  );
}
