import type { ClientMessage, Participant, RoomView } from "@baton/shared";

type Props = {
  view: RoomView;
  me: Participant | null;
  send: (msg: ClientMessage) => void;
};

/**
 * Who has the driver's seat, in the header. Quiet most of the time; it stands
 * out only when someone is waiting for the seat.
 */
export function SeatControl({ view, me, send }: Props) {
  if (!me) return null;
  const isDriver = view.driverId === me.id;
  const waiting = view.queue.includes(me.id);
  const driverName = view.driverId ? view.names[view.driverId] : null;

  if (isDriver && view.queue.length > 0) {
    const next = view.queue[0]!;
    return (
      <div className="seat seat-asked">
        <span>{view.names[next]} wants the seat</span>
        <button className="small" onClick={() => send({ t: "grant_control", to: next })}>
          Hand over
        </button>
      </div>
    );
  }

  if (isDriver) {
    return (
      <div className="seat">
        <span className="seat-dot" aria-hidden="true" />
        <span>You're driving</span>
        <button className="ghost small" onClick={() => send({ t: "release_control" })}>
          Release
        </button>
      </div>
    );
  }

  return (
    <div className="seat">
      <span className="muted">{driverName ? `${driverName} is driving` : "Nobody is driving"}</span>
      {waiting ? (
        <span className="muted">· you're next</span>
      ) : (
        <button className="small" onClick={() => send({ t: "request_control" })}>
          {driverName ? "Ask for the seat" : "Take the seat"}
        </button>
      )}
    </div>
  );
}
