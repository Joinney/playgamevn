import { DurableObject } from 'cloudflare:workers';

export interface Env {
  LAKE_ROOM: DurableObjectNamespace<LakeRoomDO>;
}

export interface PlayerMetaState {
  id: string;
  slot: number;
  name: string;
  mapId: 'outdoor-cove' | 'villa-interior';
  locomotionMode: 'boating' | 'onFoot' | 'wading' | 'swimming';
  boatX: number;
  boatZ: number;
  boatYaw: number;
  oarPhase: number;
  oarActivity: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  locoSpeed: number;
  locoPhase: number;
  isSitting: boolean;
  isJumping: boolean;
  fishingState: string;
  bobberX: number;
  bobberZ: number;
  colorway: string;
  wardrobe: {
    hairIndex: number;
    topIndex: number;
    bottomIndex: number;
    shoesIndex: number;
    hatIndex?: number;
    bagIndex?: number;
    eyeIndex?: number;
  };
  updatedAt: number;
}

interface SocketAttachment {
  playerId: string;
  slot: number;
  name: string;
}

const MAX_ROOM_PLAYERS = 24;
const BINARY_STATE_MAGIC = 0x01;
const BINARY_STATE_BYTES = 60; // 4-byte header + 14 x Float32 (56 bytes)

const LOCO_DECODE = ['boating', 'onFoot', 'wading', 'swimming'] as const;
const FISH_DECODE = ['idle', 'casting', 'waiting', 'bite', 'reeling', 'leaping', 'caught'] as const;

/**
 * High-performance Cloudflare Durable Object for Sanctuary Cove Multiplayer:
 * - 100% pure WebSocket (zero WebRTC P2P / NAT conflicts!)
 * - Zero-JSON-parse Binary ArrayBuffer relay (60 bytes/packet) for 20Hz motion updates
 * - Fast-path ping/pong without JSON.parse overhead
 * - APAC locationHint for ~15-35ms stable latency in Vietnam / SEA
 */
export class LakeRoomDO extends DurableObject<Env> {
  private players = new Map<string, PlayerMetaState>();
  private socketSlotMap = new WeakMap<WebSocket, number>();
  private socketIdMap = new WeakMap<WebSocket, string>();
  private lastPruneAt = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (att?.playerId) {
        this.socketSlotMap.set(ws, att.slot);
        this.socketIdMap.set(ws, att.playerId);
        if (!this.players.has(att.playerId)) {
          this.players.set(att.playerId, this.makeDefaultPlayer(att.playerId, att.slot, att.name));
        }
      }
    }
  }

  private makeDefaultPlayer(id: string, slot: number, name: string): PlayerMetaState {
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

  private allocateSlot(): number {
    const used = new Set<number>();
    for (const p of this.players.values()) {
      used.add(p.slot);
    }
    for (let s = 1; s < 255; s++) {
      if (!used.has(s)) return s;
    }
    return 1;
  }

  async fetch(request: Request): Promise<Response> {
    this.pruneGhostPlayers(true);

    const upgradeHeader = request.headers.get('Upgrade');
    if (upgradeHeader !== 'websocket') {
      return Response.json({
        ok: true,
        playersOnline: this.players.size
      });
    }

    if (this.players.size >= MAX_ROOM_PLAYERS) {
      return new Response('Room is full', { status: 429 });
    }

    const url = new URL(request.url);
    const playerId =
      url.searchParams.get('id')?.slice(0, 32) || crypto.randomUUID().slice(0, 12);
    const name = (url.searchParams.get('name') || 'Người Dùng').trim().slice(0, 20) || 'Người Dùng';

    // Immediately kick any older/half-open socket with the same playerId (e.g. user hit F5!)
    for (const existingWs of this.ctx.getWebSockets()) {
      const att = existingWs.deserializeAttachment() as SocketAttachment | null;
      if (att?.playerId === playerId) {
        try {
          existingWs.close(1000, 'Replaced by newer connection');
        } catch {
          // ignore
        }
      }
    }

    const slot = this.players.get(playerId)?.slot ?? this.allocateSlot();

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId, slot, name } satisfies SocketAttachment);
    this.socketSlotMap.set(server, slot);
    this.socketIdMap.set(server, playerId);

    const joinedPlayer =
      this.players.get(playerId) ?? this.makeDefaultPlayer(playerId, slot, name);
    joinedPlayer.slot = slot;
    joinedPlayer.name = name;
    joinedPlayer.updatedAt = Date.now();
    this.players.set(playerId, joinedPlayer);

    const snapshot = Array.from(this.players.values()).filter((p) => p.id !== playerId);
    server.send(
      JSON.stringify({
        type: 'welcome',
        selfId: playerId,
        selfSlot: slot,
        players: snapshot
      })
    );

    // Notify existing players in the room immediately that this player joined!
    this.broadcastTextExcept(
      server,
      JSON.stringify({
        type: 'meta',
        player: joinedPlayer
      })
    );

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    // 1. ULTRA-FAST BINARY MOTION PATH (60 bytes, ZERO JSON.parse / JSON.stringify!)
    if (message instanceof ArrayBuffer || ArrayBuffer.isView(message)) {
      const srcBytes =
        message instanceof ArrayBuffer
          ? new Uint8Array(message)
          : new Uint8Array(message.buffer, message.byteOffset, message.byteLength);
      if (srcBytes.byteLength !== BINARY_STATE_BYTES) return;
      if (srcBytes[0] !== BINARY_STATE_MAGIC) return;

      let slot = this.socketSlotMap.get(ws);
      let playerId = this.socketIdMap.get(ws);
      if (slot === undefined || !playerId) {
        const att = ws.deserializeAttachment() as SocketAttachment | null;
        if (!att) return;
        slot = att.slot;
        playerId = att.playerId;
        this.socketSlotMap.set(ws, slot);
        this.socketIdMap.set(ws, playerId);
      }

      // Copy into a fresh writable 60-byte ArrayBuffer before stamping sender slot (safe on all workerd runtimes!)
      const outBuf = new ArrayBuffer(BINARY_STATE_BYTES);
      const outBytes = new Uint8Array(outBuf);
      outBytes.set(srcBytes);
      outBytes[1] = slot & 0xff;
      this.broadcastBinaryExcept(ws, outBuf);

      // Update in-memory room snapshot for future late-joiners (pure Float32Array read, ~0.002ms)
      const p = this.players.get(playerId);
      if (p) {
        const flags = outBytes[2];
        const f = new Float32Array(outBuf, 4, 14);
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

    if (typeof message !== 'string') return;

    // 2. ULTRA-FAST PING/PONG PATH (zero JSON.parse!)
    if (message.startsWith('{"type":"ping"')) {
      const pid =
        this.socketIdMap.get(ws) ??
        (ws.deserializeAttachment() as SocketAttachment | null)?.playerId;
      if (pid) {
        const p = this.players.get(pid);
        if (p) p.updatedAt = Date.now();
      }
      this.pruneGhostPlayers(false);
      try {
        ws.send(message.replace('"ping"', '"pong"'));
      } catch {
        this.handleDisconnect(ws);
      }
      return;
    }

    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (!att) return;

    let data: Record<string, unknown>;
    try {
      data = JSON.parse(message) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = data.type;
    // 3. Low-frequency metadata sync (join, name change, wardrobe/boat color change)
    if (type === 'meta' && data.meta && typeof data.meta === 'object') {
      const m = data.meta as Partial<PlayerMetaState>;
      const cleanName =
        typeof m.name === 'string' && m.name.trim().length > 0
          ? m.name.trim().slice(0, 20)
          : att.name;

      if (cleanName !== att.name) {
        att.name = cleanName;
        ws.serializeAttachment(att);
      }

      const existing =
        this.players.get(att.playerId) ??
        this.makeDefaultPlayer(att.playerId, att.slot, cleanName);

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
      this.players.set(att.playerId, existing);

      this.broadcastTextExcept(
        ws,
        JSON.stringify({
          type: 'meta',
          player: existing
        })
      );
      return;
    }

    if (type === 'chat' && typeof data.text === 'string') {
      const text = data.text.trim().slice(0, 90);
      if (!text) return;
      this.broadcastTextAll(
        JSON.stringify({
          type: 'chat',
          playerId: att.playerId,
          name: att.name,
          text,
          ts: Date.now()
        })
      );
      return;
    }

    if (type === 'catch' && typeof data.fishName === 'string') {
      const fishName = data.fishName.trim().slice(0, 40);
      const lengthCm = Math.max(1, Math.min(999, Math.round(Number(data.lengthCm) || 20)));
      this.broadcastTextAll(
        JSON.stringify({
          type: 'catch',
          playerId: att.playerId,
          name: att.name,
          fishName,
          lengthCm,
          ts: Date.now()
        })
      );
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    this.handleDisconnect(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    this.handleDisconnect(ws);
  }

  private pruneGhostPlayers(force: boolean): void {
    const now = Date.now();
    if (!force && now - this.lastPruneAt < 5000) return;
    this.lastPruneAt = now;

    const liveSocketIds = new Set<string>();
    const staleSockets: WebSocket[] = [];
    const GHOST_TIMEOUT_MS = 10000;

    for (const client of this.ctx.getWebSockets()) {
      const att = client.deserializeAttachment() as SocketAttachment | null;
      if (!att?.playerId) {
        staleSockets.push(client);
        continue;
      }
      const p = this.players.get(att.playerId);
      if (!p || now - p.updatedAt > GHOST_TIMEOUT_MS) {
        staleSockets.push(client);
      } else {
        liveSocketIds.add(att.playerId);
      }
    }

    for (const dead of staleSockets) {
      try {
        dead.close(1001, 'Idle timeout');
      } catch {
        // ignore
      }
      this.handleDisconnect(dead);
    }

    // Remove any orphaned player state that has no live WebSocket
    for (const [id, p] of this.players.entries()) {
      if (!liveSocketIds.has(id)) {
        this.players.delete(id);
        this.broadcastTextAll(
          JSON.stringify({
            type: 'leave',
            playerId: id,
            slot: p.slot
          })
        );
      }
    }
  }

  private handleDisconnect(ws: WebSocket): void {
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (!att) return;
    // If the player already reconnected with a newer socket (same playerId), do NOT delete their active state!
    for (const other of this.ctx.getWebSockets()) {
      if (other === ws) continue;
      const otherAtt = other.deserializeAttachment() as SocketAttachment | null;
      if (otherAtt?.playerId === att.playerId) {
        return;
      }
    }
    const existed = this.players.delete(att.playerId);
    if (!existed) return;
    this.broadcastTextExcept(
      ws,
      JSON.stringify({
        type: 'leave',
        playerId: att.playerId,
        slot: att.slot
      })
    );
  }

  private broadcastBinaryExcept(sender: WebSocket, payload: ArrayBuffer): void {
    const dead: WebSocket[] = [];
    for (const client of this.ctx.getWebSockets()) {
      if (client === sender) continue;
      try {
        client.send(payload);
      } catch {
        dead.push(client);
      }
    }
    for (const d of dead) this.handleDisconnect(d);
  }

  private broadcastTextExcept(sender: WebSocket, payload: string): void {
    const dead: WebSocket[] = [];
    for (const client of this.ctx.getWebSockets()) {
      if (client === sender) continue;
      try {
        client.send(payload);
      } catch {
        dead.push(client);
      }
    }
    for (const d of dead) this.handleDisconnect(d);
  }

  private broadcastTextAll(payload: string): void {
    const dead: WebSocket[] = [];
    for (const client of this.ctx.getWebSockets()) {
      try {
        client.send(payload);
      } catch {
        dead.push(client);
      }
    }
    for (const d of dead) this.handleDisconnect(d);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Upgrade'
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    if (url.pathname === '/health') {
      return Response.json(
        { ok: true, service: 'fishingpro3d-multiplayer', protocol: 'binary-ws-v2' },
        { headers: corsHeaders }
      );
    }

    const match = url.pathname.match(/^\/room\/([a-zA-Z0-9_-]{1,32})$/);
    if (match) {
      const roomId = match[1];
      const doId = env.LAKE_ROOM.idFromName(roomId);
      const stub = env.LAKE_ROOM.get(doId, { locationHint: 'apac' });
      return stub.fetch(request);
    }

    return new Response('Sanctuary Cove Multiplayer Worker (Binary WS v2) · Connect via /room/<roomId>', {
      status: 200,
      headers: corsHeaders
    });
  }
};
