import Anthropic from "@anthropic-ai/sdk";
import { ClientMessage, type ServerMessage } from "@baton/shared";
import { WebSocketServer } from "ws";
import { config } from "./config";
import { Room } from "./room";

const ai = new Anthropic(); // reads ANTHROPIC_API_KEY
const rooms = new Map<string, Room>();

const wss = new WebSocketServer({ port: config.port });

wss.on("connection", (ws, req) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const roomId = (url.searchParams.get("room") ?? "lobby").slice(0, 64);

  let room = rooms.get(roomId);
  if (!room) {
    room = new Room(roomId, ai);
    rooms.set(roomId, room);
  }

  let participantId: string | null = null;

  ws.on("message", (raw) => {
    let msg: ClientMessage;
    try {
      msg = ClientMessage.parse(JSON.parse(String(raw)));
    } catch {
      const notice: ServerMessage = { t: "notice", message: "Invalid message" };
      ws.send(JSON.stringify(notice));
      return;
    }

    // The first message on a socket must be a join.
    if (!participantId) {
      if (msg.t === "join") participantId = room.join(ws, msg.name).id;
      return;
    }
    room.handle(participantId, msg);
  });

  ws.on("close", () => {
    if (participantId) room.leave(participantId);
    if (room.isEmpty) {
      // Demo behaviour: rooms live in memory and vanish when everyone leaves.
      room.dispose();
      rooms.delete(roomId);
    }
  });
});

console.log(`Baton room server listening on ws://localhost:${config.port}`);
