// KELVIN OUTPOST co-op relay.
// One Durable Object per room code. It only forwards text messages between the
// host's browser and the other players; all game logic stays in the browsers.
//
//   wss://<worker>/room/<CODE>?role=host   open a room (first one in becomes host)
//   wss://<worker>/room/<CODE>?role=join   join an existing room
//
// Wire format
//   server -> anyone : {"t":"_id","id":n,"host":bool} | {"t":"_err","m":reason} | {"t":"_end"}
//   server -> host   : {"t":"_join","id":n} | {"t":"_leave","id":n}
//   player -> server : <text>              forwarded to the host as "<id>|<text>"
//   host   -> server : "<to>|<text>"       <text> is sent to player <to>, or to every player when <to> is 0
import { DurableObject } from "cloudflare:workers";

const MAX_PLAYERS = 4;        // sockets per room, host included
const MAX_MESSAGE = 262144;   // characters; the one-off world transfer is roughly 50 KB

const info = (ws) => ws.deserializeAttachment() || {};

export class Room extends DurableObject {
  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("expected a websocket upgrade", { status: 426 });
    }
    const role = new URL(request.url).searchParams.get("role");
    const sockets = this.ctx.getWebSockets().filter((w) => !info(w).gone);
    const host = sockets.find((w) => info(w).host);

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);

    let refuse = null;
    if (role === "host") {
      if (host) refuse = "room-taken";
    } else if (!host) refuse = "no-room";
    else if (sockets.length >= MAX_PLAYERS) refuse = "room-full";

    if (refuse) {
      server.serializeAttachment({ id: 0, host: false, gone: true });
      server.send(JSON.stringify({ t: "_err", m: refuse }));
      server.close(4001, refuse);
      return new Response(null, { status: 101, webSocket: client });
    }

    let id = 1;
    for (const w of sockets) if (info(w).id >= id) id = info(w).id + 1;
    const isHost = role === "host";
    server.serializeAttachment({ id, host: isHost });
    server.send(JSON.stringify({ t: "_id", id, host: isHost }));
    if (!isHost) host.send(JSON.stringify({ t: "_join", id }));
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, message) {
    if (typeof message !== "string" || message.length > MAX_MESSAGE) return;
    const me = info(ws);
    if (!me.id || me.gone) return;
    const sockets = this.ctx.getWebSockets();
    if (me.host) {
      const bar = message.indexOf("|");
      if (bar < 1) return;
      const to = Number(message.slice(0, bar));
      const body = message.slice(bar + 1);
      for (const w of sockets) {
        const a = info(w);
        if (w === ws || !a.id || a.gone || a.host) continue;
        if (to === 0 || a.id === to) this.safeSend(w, body);
      }
    } else {
      const host = sockets.find((w) => info(w).host && !info(w).gone);
      if (host) this.safeSend(host, me.id + "|" + message);
    }
  }

  webSocketClose(ws, code, reason) {
    this.left(ws);
    try {
      if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) ws.close(code, reason);
      else ws.close();
    } catch (e) { /* already closed */ }
  }

  webSocketError(ws) {
    this.left(ws);
  }

  left(ws) {
    const me = info(ws);
    if (!me.id || me.gone) return;
    ws.serializeAttachment({ ...me, gone: true });
    for (const w of this.ctx.getWebSockets()) {
      const a = info(w);
      if (w === ws || !a.id || a.gone) continue;
      if (me.host) {
        this.safeSend(w, '{"t":"_end"}');
        try { w.close(4002, "host-left"); } catch (e) { /* ignore */ }
      } else if (a.host) {
        this.safeSend(w, JSON.stringify({ t: "_leave", id: me.id }));
      }
    }
  }

  safeSend(ws, text) {
    try { ws.send(text); } catch (e) { /* socket is closing */ }
  }
}

export default {
  async fetch(request, env) {
    const match = new URL(request.url).pathname.match(/^\/room\/([A-Z0-9]{4,8})$/);
    if (!match) {
      return new Response("KELVIN OUTPOST relay is running.", { headers: { "content-type": "text/plain" } });
    }
    return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(request);
  },
};
