/**
 * A question asked on the home page, waiting for its new room to connect.
 * Kept in sessionStorage (this tab only) rather than the URL, so it never
 * ends up in a shared link or a server log.
 */
const key = (roomId: string) => `baton:ask:${roomId}`;

export function savePendingQuestion(roomId: string, question: string) {
  sessionStorage.setItem(key(roomId), question);
}

/** Returns the question once and forgets it, so a reload can't send it twice. */
export function takePendingQuestion(roomId: string): string | null {
  const question = sessionStorage.getItem(key(roomId));
  sessionStorage.removeItem(key(roomId));
  return question;
}
