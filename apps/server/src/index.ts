import { createServer } from "node:http";
import Anthropic from "@anthropic-ai/sdk";
import { ClientMessage, type ServerMessage } from "@baton/shared";
import { WebSocketServer } from "ws";
import { config } from "./config";
import { isOriginAllowed, TurnBudget } from "./limits";
import { Room } from "./room";

const ai = new Anthropic(); // reads ANTHROPIC_API_KEY
const rooms = new Map<string, Room>();
const budget = new TurnBudget(config.maxTurnsPerRoom, config.maxTurnsPerDay);

// Plain HTTP answers health checks; WebSocket upgrades are checked before they reach a room.
const server = createServer((_req, res) => {
  res.writeHead(200, { "content-type": "text/plain" });
  res.end("Baton room server\n");
});
const wss = new WebSocketServer({ noServer: true });

server.on("upgrade", (req, socket, head) => {
  if (!isOriginAllowed(req.headers.origin, config.allowedOrigins)) {
    socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});

wss.on("connection", (ws, req) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const roomId = (url.searchParams.get("room") ?? "lobby").slice(0, 64);

  let room = rooms.get(roomId);
  if (!room) {
    room = new Room(roomId, ai, budget);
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

server.listen(config.port, () => {
  console.log(`Baton room server listening on ws://localhost:${config.port}`);
  console.log(
    config.allowedOrigins.length
      ? `Accepting rooms from: ${config.allowedOrigins.join(", ")}`
      : "ALLOWED_ORIGINS is not set: accepting rooms from any origin",
  );
  console.log(`Agent turns: ${config.maxTurnsPerRoom} per room, ${config.maxTurnsPerDay} per day`);
});
