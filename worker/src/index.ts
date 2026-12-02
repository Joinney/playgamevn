import { DurableObject } from 'cloudflare:workers';

export interface Env {
  LAKE_ROOM: DurableObjectNamespace<LakeRoomDO>;
}

export interface PlayerNetState {
  id: string;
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
  name: string;
}

const MAX_ROOM_PLAYERS = 24;

/**
 * Cloudflare Durable Object managing a single realtime Sanctuary Cove room.
 * Uses WebSocket Hibernation API so idle rooms incur zero compute cost while
 * active players receive sub-30ms state broadcasts across Vietnam/SEA edge POPs.
 */
export class LakeRoomDO extends DurableObject<Env> {
  private players = new Map<string, PlayerNetState>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Restore player list metadata if waking from WebSocket hibernation
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (att?.playerId && !this.players.has(att.playerId)) {
        this.players.set(att.playerId, {
          id: att.playerId,
          name: att.name,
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
          colorway: 'classic',
          wardrobe: { hairIndex: 6, topIndex: 0, bottomIndex: 0, shoesIndex: 0 },
          updatedAt: Date.now()
        });
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const upgradeHeader = request.headers.get('Upgrade');
    if (upgradeHeader !== 'websocket') {
      return Response.json({
        ok: true,
        playersOnline: this.ctx.getWebSockets().length
      });
    }

    if (this.ctx.getWebSockets().length >= MAX_ROOM_PLAYERS) {
      return new Response('Room is full', { status: 429 });
    }

    const url = new URL(request.url);
    const playerId =
      url.searchParams.get('id')?.slice(0, 32) || crypto.randomUUID().slice(0, 12);
    const name = (url.searchParams.get('name') || 'Cần Thủ').trim().slice(0, 20) || 'Cần Thủ';

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId, name } satisfies SocketAttachment);

    // Send current room snapshot to the newly connected player
    const snapshot = Array.from(this.players.values()).filter((p) => p.id !== playerId);
    server.send(
      JSON.stringify({
        type: 'welcome',
        selfId: playerId,
        players: snapshot
      })
    );

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') return;
    // Ultra-fast path for ping packets (zero JSON.parse / attachment overhead!)
    if (message.startsWith('{"type":"ping"')) {
      try {
        ws.send(message.replace('"ping"', '"pong"'));
      } catch {
        // ignore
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
    // Direct WebRTC P2P signaling relay (offer / answer / ice) between two peers in the room
    if (type === 'rtc' && typeof data.targetId === 'string') {
      const targetId = data.targetId;
      const forward = JSON.stringify({
        type: 'rtc',
        fromId: att.playerId,
        signal: data.signal
      });
      for (const client of this.ctx.getWebSockets()) {
        const cAtt = client.deserializeAttachment() as SocketAttachment | null;
        if (cAtt?.playerId === targetId) {
          try {
            client.send(forward);
          } catch {
            // ignore
          }
          break;
        }
      }
      return;
    }
    if (type === 'state' && data.state && typeof data.state === 'object') {
      const incoming = data.state as Partial<PlayerNetState>;
      const cleanName =
        typeof incoming.name === 'string' && incoming.name.trim().length > 0
          ? incoming.name.trim().slice(0, 20)
          : att.name;

      if (cleanName !== att.name) {
        att.name = cleanName;
        ws.serializeAttachment(att);
      }

      const nextState: PlayerNetState = {
        id: att.playerId,
        name: cleanName,
        mapId: incoming.mapId === 'villa-interior' ? 'villa-interior' : 'outdoor-cove',
        locomotionMode:
          incoming.locomotionMode === 'onFoot' ||
          incoming.locomotionMode === 'wading' ||
          incoming.locomotionMode === 'swimming'
            ? incoming.locomotionMode
            : 'boating',
        boatX: Number(incoming.boatX) || 0,
        boatZ: Number(incoming.boatZ) || 0,
        boatYaw: Number(incoming.boatYaw) || 0,
        oarPhase: Number(incoming.oarPhase) || 0,
        oarActivity: Number(incoming.oarActivity) || 0,
        x: Number(incoming.x) || 0,
        y: Number(incoming.y) || 0,
        z: Number(incoming.z) || 0,
        yaw: Number(incoming.yaw) || 0,
        locoSpeed: Number(incoming.locoSpeed) || 0,
        locoPhase: Number(incoming.locoPhase) || 0,
        isSitting: Boolean(incoming.isSitting),
        isJumping: Boolean(incoming.isJumping),
        fishingState: typeof incoming.fishingState === 'string' ? incoming.fishingState : 'idle',
        bobberX: Number(incoming.bobberX) || 0,
        bobberZ: Number(incoming.bobberZ) || 0,
        colorway: typeof incoming.colorway === 'string' ? incoming.colorway : 'classic',
        wardrobe: {
          hairIndex: Number(incoming.wardrobe?.hairIndex ?? 6),
          topIndex: Number(incoming.wardrobe?.topIndex ?? 0),
          bottomIndex: Number(incoming.wardrobe?.bottomIndex ?? 0),
          shoesIndex: Number(incoming.wardrobe?.shoesIndex ?? 0),
          hatIndex: Number(incoming.wardrobe?.hatIndex ?? 0),
          bagIndex: Number(incoming.wardrobe?.bagIndex ?? 0),
          eyeIndex: Number(incoming.wardrobe?.eyeIndex ?? 0)
        },
        updatedAt: Date.now()
      };

      this.players.set(att.playerId, nextState);
      this.broadcastExcept(
        ws,
        JSON.stringify({
          type: 'state',
          state: nextState
        })
      );
    } else if (type === 'chat' && typeof data.text === 'string') {
      const text = data.text.trim().slice(0, 90);
      if (!text) return;
      this.broadcastAll(
        JSON.stringify({
          type: 'chat',
          playerId: att.playerId,
          name: att.name,
          text,
          ts: Date.now()
        })
      );
    } else if (type === 'catch' && typeof data.fishName === 'string') {
      const fishName = data.fishName.trim().slice(0, 40);
      const lengthCm = Math.max(1, Math.min(999, Math.round(Number(data.lengthCm) || 20)));
      this.broadcastAll(
        JSON.stringify({
          type: 'catch',
          playerId: att.playerId,
          name: att.name,
          fishName,
          lengthCm,
          ts: Date.now()
        })
      );
    } else if (type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', ts: data.ts ?? Date.now() }));
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    this.handleDisconnect(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    this.handleDisconnect(ws);
  }

  private handleDisconnect(ws: WebSocket): void {
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (!att) return;
    this.players.delete(att.playerId);
    this.broadcastExcept(
      ws,
      JSON.stringify({
        type: 'leave',
        playerId: att.playerId
      })
    );
  }

  private broadcastExcept(sender: WebSocket, payload: string): void {
    for (const client of this.ctx.getWebSockets()) {
      if (client === sender) continue;
      try {
        client.send(payload);
      } catch {
        // Ignore broken sockets; webSocketError/Close will clean them up
      }
    }
  }

  private broadcastAll(payload: string): void {
    for (const client of this.ctx.getWebSockets()) {
      try {
        client.send(payload);
      } catch {
        // Ignore broken sockets
      }
    }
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
      return Response.json({ ok: true, service: 'fishingpro3d-multiplayer' }, { headers: corsHeaders });
    }

    // Route /room/:roomId directly to its dedicated APAC Durable Object instance (Singapore/SEA edge for ~35-60ms ping from Vietnam!)
    const match = url.pathname.match(/^\/room\/([a-zA-Z0-9_-]{1,32})$/);
    if (match) {
      const roomId = match[1];
      const doId = env.LAKE_ROOM.idFromName(roomId);
      const stub = env.LAKE_ROOM.get(doId, { locationHint: 'apac' });
      return stub.fetch(request);
    }

    return new Response('Sanctuary Cove Multiplayer Worker · Connect via /room/<roomId>', {
      status: 200,
      headers: corsHeaders
    });
  }
};
