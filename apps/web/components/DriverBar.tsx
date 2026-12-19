import type { ClientMessage, Participant, RoomView } from "@baton/shared";

type Props = {
  view: RoomView;
  me: Participant | null;
  send: (msg: ClientMessage) => void;
};

/** Who is driving, who is waiting, and the controls to move the seat. */
export function DriverBar({ view, me, send }: Props) {
  if (!me) return null;
  const isDriver = view.driverId === me.id;
  const waiting = view.queue.includes(me.id);
  const driverName = view.driverId ? view.names[view.driverId] : null;

  return (
    <div className="driver-bar">
      <span>
        {isDriver ? "You're driving" : driverName ? `${driverName} is driving` : "Nobody is driving"}
      </span>

      {isDriver && view.queue.length > 0 && (
        <span className="queue">
          Waiting:
          {view.queue.map((id) => (
            <button key={id} onClick={() => send({ t: "grant_control", to: id })}>
              Hand to {view.names[id]}
            </button>
          ))}
        </span>
      )}

      {isDriver && (
        <button className="ghost" onClick={() => send({ t: "release_control" })}>
          Release seat
        </button>
      )}

      {!isDriver &&
        (waiting ? (
          <span className="muted">You&apos;re in the queue</span>
        ) : (
          <button onClick={() => send({ t: "request_control" })}>Request control</button>
        ))}
    </div>
  );
}
