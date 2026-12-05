import http from 'node:http';
import crypto from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';

/**
 * Standalone Node.js Binary WebSocket Multiplayer Server (`server/index.mjs`)
 * 100% protocol-compatible with Cloudflare Worker (`worker/src/index.ts`) and `src/net/MultiplayerClient.ts`:
 * - 60-byte binary Float32Array motion relay (`0x01` magic + slot + flags + boatFlags + 14 Float32s)
 * - Fast-path JSON ping/pong without JSON.parse overhead
 * - Multi-room support (`/room/<roomId>`) up to 48 players per room
 * - Designed for Nodaroo (`node.js generic` / Pterodactyl) reading `SERVER_PORT` or `PORT`
 */

const PORT = Number(process.env.SERVER_PORT || process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_ROOM_PLAYERS = 48;
const BINARY_STATE_MAGIC = 0x01;
const BINARY_STATE_BYTES = 60;
const GHOST_TIMEOUT_MS = 12000;

const LOCO_DECODE = ['boating', 'onFoot', 'wading', 'swimming'];
const FISH_DECODE = ['idle', 'casting', 'waiting', 'bite', 'reeling', 'leaping', 'caught'];

/** @type {Map<string, { players: Map<string, any>, sockets: Set<any> }>} */
const rooms = new Map();

function getOrCreateRoom(roomId) {
  let room = rooms.get(roomId);
  if (!room) {
    room = { players: new Map(), sockets: new Set() };
    rooms.set(roomId, room);
  }
  return room;
}

function makeDefaultPlayer(id, slot, name) {
  return {
    id,
    slot,
    name,
    mapId: 'outdoor-cove',
    locomotionMode: 'boating',
    boatX: -1.4,
    boatZ: 0.8,
    boatYaw: 0,
    oarPhase: 0,
    oarActivity: 0,
    x: -1.4,
    y: 0,
    z: 0.8,
    yaw: 0,
    locoSpeed: 0,
    locoPhase: 0,
    isSitting: false,
    isJumping: false,
    fishingState: 'idle',
    bobberX: 0,
    bobberZ: 0,
    colorway: 'classic-cedar',
    wardrobe: { hairIndex: 6, topIndex: 0, bottomIndex: 0, shoesIndex: 0, hatIndex: 0, bagIndex: 0, eyeIndex: 0 },
    updatedAt: Date.now()
  };
}

function allocateSlot(room) {
  const used = new Set();
  for (const p of room.players.values()) used.add(p.slot);
  for (let s = 1; s < 255; s++) {
    if (!used.has(s)) return s;
  }
  return 1;
}

function broadcastTextExcept(room, sender, payload) {
  for (const client of room.sockets) {
    if (client === sender || client.readyState !== WebSocket.OPEN) continue;
    try {
      client.send(payload);
    } catch {
      // handled on close
    }
  }
}

function broadcastTextAll(room, payload) {
  for (const client of room.sockets) {
    if (client.readyState !== WebSocket.OPEN) continue;
    try {
      client.send(payload);
    } catch {
      // handled on close
    }
  }
}

function broadcastBinaryExcept(room, sender, buf) {
  for (const client of room.sockets) {
    if (client === sender || client.readyState !== WebSocket.OPEN) continue;
    try {
      client.send(buf, { binary: true });
    } catch {
      // handled on close
    }
  }
}

function handleDisconnect(roomId, room, ws) {
  room.sockets.delete(ws);
  const att = ws._att;
  if (!att) return;

  // If this playerId already reconnected with a newer socket, keep their live state!
  for (const other of room.sockets) {
    if (other !== ws && other._att?.playerId === att.playerId) {
      return;
    }
  }

  if (room.players.delete(att.playerId)) {
    broadcastTextExcept(
      room,
      ws,
      JSON.stringify({
        type: 'leave',
        playerId: att.playerId,
        slot: att.slot
      })
    );
  }

  if (room.sockets.size === 0 && room.players.size === 0) {
    rooms.delete(roomId);
  }
}

// Periodic ghost cleanup every 5 seconds
setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of rooms.entries()) {
    const liveIds = new Set();
    for (const client of Array.from(room.sockets)) {
      const att = client._att;
      const p = att ? room.players.get(att.playerId) : null;
      if (!att || !p || now - p.updatedAt > GHOST_TIMEOUT_MS || client.readyState !== WebSocket.OPEN) {
        try {
          client.close(1001, 'Idle timeout');
        } catch {
          // ignore
        }
        handleDisconnect(roomId, room, client);
      } else {
        liveIds.add(att.playerId);
      }
    }
    for (const [id, p] of Array.from(room.players.entries())) {
      if (!liveIds.has(id)) {
        room.players.delete(id);
        broadcastTextAll(room, JSON.stringify({ type: 'leave', playerId: id, slot: p.slot }));
      }
    }
    if (room.sockets.size === 0 && room.players.size === 0) {
      rooms.delete(roomId);
    }
  }
}, 5000);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Upgrade'
};

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, corsHeaders);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (url.pathname === '/health') {
    let totalPlayers = 0;
    for (const r of rooms.values()) totalPlayers += r.players.size;
    res.writeHead(200, { ...corsHeaders, 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        ok: true,
        service: 'fishingpro3d-multiplayer-nodaroo',
        protocol: 'binary-ws-v2',
        rooms: rooms.size,
        playersOnline: totalPlayers,
        uptimeSec: Math.round(process.uptime())
      })
    );
    return;
  }

  const match = url.pathname.match(/^\/room\/([a-zA-Z0-9_-]{1,32})$/);
  if (match) {
    const room = rooms.get(match[1]);
    res.writeHead(200, { ...corsHeaders, 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        ok: true,
        roomId: match[1],
        playersOnline: room ? room.players.size : 0
      })
    );
    return;
  }

  res.writeHead(200, { ...corsHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Sanctuary Cove Multiplayer Node Server (Binary WS v2) · Connect via /room/<roomId>');
});

const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const match = url.pathname.match(/^\/room\/([a-zA-Z0-9_-]{1,32})$/);
  if (!match) {
    socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
    socket.destroy();
    return;
  }

  const roomId = match[1];
  const room = getOrCreateRoom(roomId);
  if (room.players.size >= MAX_ROOM_PLAYERS) {
    socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n');
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    const playerId = url.searchParams.get('id')?.slice(0, 32) || crypto.randomUUID().slice(0, 12);
    const name = (url.searchParams.get('name') || 'Người Dùng').trim().slice(0, 20) || 'Người Dùng';

    // Replace any older/half-open socket with the same playerId immediately
    for (const existing of Array.from(room.sockets)) {
      if (existing._att?.playerId === playerId) {
        try {
          existing.close(1000, 'Replaced by newer connection');
        } catch {
          // ignore
        }
        room.sockets.delete(existing);
      }
    }

    const slot = room.players.get(playerId)?.slot ?? allocateSlot(room);
    ws._att = { playerId, slot, name };
    room.sockets.add(ws);

    const joinedPlayer = room.players.get(playerId) ?? makeDefaultPlayer(playerId, slot, name);
    joinedPlayer.slot = slot;
    joinedPlayer.name = name;
    joinedPlayer.updatedAt = Date.now();
    room.players.set(playerId, joinedPlayer);

    const snapshot = Array.from(room.players.values()).filter((p) => p.id !== playerId);
    ws.send(
      JSON.stringify({
        type: 'welcome',
        selfId: playerId,
        selfSlot: slot,
        players: snapshot
      })
    );

    broadcastTextExcept(
      room,
      ws,
      JSON.stringify({
        type: 'meta',
        player: joinedPlayer
      })
    );

    ws.on('message', (data, isBinary) => {
      // 1. ULTRA-FAST BINARY MOTION PATH (60 bytes)
      if (isBinary) {
        const src = Buffer.isBuffer(data) ? data : Buffer.from(data);
        if (src.byteLength !== BINARY_STATE_BYTES || src[0] !== BINARY_STATE_MAGIC) return;

        const out = Buffer.allocUnsafe(BINARY_STATE_BYTES);
        src.copy(out);
        out[1] = ws._att.slot & 0xff;
        broadcastBinaryExcept(room, ws, out);

        const p = room.players.get(ws._att.playerId);
        if (p) {
          const flags = out[2];
          const f = new Float32Array(out.buffer, out.byteOffset + 4, 14);
          p.mapId = (flags & 1) === 1 ? 'villa-interior' : 'outdoor-cove';
          p.locomotionMode = LOCO_DECODE[(flags >> 1) & 3] ?? 'boating';
          p.isSitting = ((flags >> 3) & 1) === 1;
          p.isJumping = ((flags >> 4) & 1) === 1;
          p.fishingState = FISH_DECODE[(flags >> 5) & 7] ?? 'idle';
          p.boatX = f[0];
          p.boatZ = f[1];
          p.boatYaw = f[2];
          p.oarPhase = f[3];
          p.oarActivity = f[4];
          p.x = f[5];
          p.y = f[6];
          p.z = f[7];
          p.yaw = f[8];
          p.locoSpeed = f[9];
          p.locoPhase = f[10];
          p.bobberX = f[11];
          p.bobberZ = f[12];
          p.updatedAt = Date.now();
        }
        return;
      }

      const text = typeof data === 'string' ? data : data.toString('utf8');

      // 2. FAST PING/PONG
      if (text.startsWith('{"type":"ping"')) {
        const p = room.players.get(ws._att.playerId);
        if (p) p.updatedAt = Date.now();
        try {
          ws.send(text.replace('"ping"', '"pong"'));
        } catch {
          handleDisconnect(roomId, room, ws);
        }
        return;
      }

      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        return;
      }

      const type = parsed?.type;
      if (type === 'meta' && parsed.meta && typeof parsed.meta === 'object') {
        const m = parsed.meta;
        const cleanName =
          typeof m.name === 'string' && m.name.trim().length > 0
            ? m.name.trim().slice(0, 20)
            : ws._att.name;
        ws._att.name = cleanName;

        const existing =
          room.players.get(ws._att.playerId) ?? makeDefaultPlayer(ws._att.playerId, ws._att.slot, cleanName);
        existing.name = cleanName;
        if (typeof m.colorway === 'string') existing.colorway = m.colorway;
        if (m.wardrobe && typeof m.wardrobe === 'object') {
          existing.wardrobe = {
            hairIndex: Number(m.wardrobe.hairIndex) || 0,
            topIndex: Number(m.wardrobe.topIndex) || 0,
            bottomIndex: Number(m.wardrobe.bottomIndex) || 0,
            shoesIndex: Number(m.wardrobe.shoesIndex) || 0,
            hatIndex: Number(m.wardrobe.hatIndex) || 0,
            bagIndex: Number(m.wardrobe.bagIndex) || 0,
            eyeIndex: Number(m.wardrobe.eyeIndex) || 0
          };
        }
        existing.updatedAt = Date.now();
        room.players.set(ws._att.playerId, existing);
        broadcastTextExcept(room, ws, JSON.stringify({ type: 'meta', player: existing }));
        return;
      }

      if (type === 'chat' && typeof parsed.text === 'string') {
        const chatText = parsed.text.trim().slice(0, 90);
        if (!chatText) return;
        broadcastTextAll(
          room,
          JSON.stringify({
            type: 'chat',
            playerId: ws._att.playerId,
            name: ws._att.name,
            text: chatText,
            ts: Date.now()
          })
        );
        return;
      }

      if (type === 'catch' && typeof parsed.fishName === 'string') {
        const fishName = parsed.fishName.trim().slice(0, 40);
        const lengthCm = Math.max(1, Math.min(999, Math.round(Number(parsed.lengthCm) || 20)));
        broadcastTextAll(
          room,
          JSON.stringify({
            type: 'catch',
            playerId: ws._att.playerId,
            name: ws._att.name,
            fishName,
            lengthCm,
            ts: Date.now()
          })
        );
      }
    });

    ws.on('close', () => handleDisconnect(roomId, room, ws));
    ws.on('error', () => handleDisconnect(roomId, room, ws));
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[Sanctuary Cove MP] Node.js Binary WS v2 server listening on http://${HOST}:${PORT}`);
});
