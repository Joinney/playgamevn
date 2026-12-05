import { GameMapId } from '../core/MapSceneManager';
import { DEFAULT_GUEST_WARDROBE, FishingPhase, LocomotionMode, SkiffColorwayId, WardrobeSelection } from '../types';

export interface RemotePlayerState {
  id: string;
  slot?: number;
  name: string;
  mapId: GameMapId;
  locomotionMode: LocomotionMode;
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
  fishingState: FishingPhase;
  bobberX: number;
  bobberZ: number;
  colorway: SkiffColorwayId;
  wardrobe: WardrobeSelection;
  boatVisible?: boolean;
  boatSeat?: 'driver' | 'passenger';
  boatHostSlot?: number;
  seatSwapNonce?: number;
  ownHousePlot?: number;
  insideHousePlot?: number;
  updatedAt: number;
}

export interface MultiplayerChatMessage {
  playerId: string;
  name: string;
  text: string;
  ts: number;
  isSystem?: boolean;
}

export type ConnectionMode = 'cloudflare-ws' | 'local-tabs' | 'connecting';
export type MultiplayerServerId = 'cf-apac' | 'nodaroo-nl1';

export interface MultiplayerServerInfo {
  id: MultiplayerServerId;
  shortLabel: string;
  label: string;
  wsUrl: string;
}

const NODAROO_ENV_WSS = (import.meta.env.VITE_NODAROO_WSS_URL as string | undefined)?.trim();

export const MULTIPLAYER_SERVERS: MultiplayerServerInfo[] = [
  {
    id: 'cf-apac',
    shortLabel: 'SV1',
    label: 'Server 1 · Cloudflare Asia (WSS)',
    wsUrl: 'wss://fishingpro3d-multiplayer.voduyduydlk.workers.dev'
  },
  {
    id: 'nodaroo-nl1',
    shortLabel: 'SV2',
    label: 'Server 2 · Nodaroo NL1 (WSS)',
    wsUrl: NODAROO_ENV_WSS || 'wss://fishingpro3d-nodaroo-sv2.diudaily.workers.dev'
  }
];

const SERVER_PREF_KEY = 'fishingpro3d_mp_server_v1';

const NAME_STORAGE_KEY = 'sanctuary_cove_player_name_v1';
const TAB_SESSION_ID_KEY = 'sanctuary_cove_tab_session_id_v1';
const BINARY_STATE_MAGIC = 0x01;
const BINARY_STATE_BYTES = 60; // 4-byte header + 14 x Float32 (56 bytes)

const LOCO_ENCODE: Record<LocomotionMode, number> = {
  boating: 0,
  onFoot: 1,
  wading: 2,
  swimming: 3
};
const LOCO_DECODE: LocomotionMode[] = ['boating', 'onFoot', 'wading', 'swimming'];

const FISH_ENCODE: Record<FishingPhase, number> = {
  idle: 0,
  casting: 1,
  waiting: 2,
  bite: 3,
  reeling: 4,
  leaping: 5,
  caught: 6
};
const FISH_DECODE: FishingPhase[] = ['idle', 'casting', 'waiting', 'bite', 'reeling', 'leaping', 'caught'];

function generateSessionId(): string {
  // Stable per-tab ID via sessionStorage: refreshing (F5) reuses the exact same ID
  // so the server immediately replaces the old socket instead of creating ghost duplicates,
  // while opening a second tab still gets its own unique ID.
  try {
    const existing = window.sessionStorage.getItem(TAB_SESSION_ID_KEY)?.trim();
    if (existing && /^[a-zA-Z0-9_-]{4,32}$/.test(existing)) {
      return existing;
    }
    const created = `p_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(TAB_SESSION_ID_KEY, created);
    return created;
  } catch {
    return `p_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function generateDefaultName(): string {
  const num = Math.floor(100 + Math.random() * 900);
  return `Người Dùng #${num}`;
}

/**
 * Pure 100% Binary WebSocket Realtime Client (`src/net/MultiplayerClient.ts`).
 * - ZERO WebRTC P2P / Symmetric NAT conflicts (100% stable Cloudflare Durable Objects APAC WebSocket)
 * - 60-byte Float32Array Binary motion packets (9x smaller than JSON, zero JSON.parse on server/client!)
 * - Strict 20Hz (50ms) motion throttle + 0ms instant discrete event burst + anti-bufferbloat guard
 * - Separate low-frequency JSON `meta` packet sent ONLY when name/wardrobe/boat colorway changes
 */
export class MultiplayerClient {
  public readonly selfId = generateSessionId();
  public selfSlot = 0;
  public playerName: string;
  public roomId = 'sanctuary-vn-1';
  public activeServerId: MultiplayerServerId = 'cf-apac';
  public connectionMode: ConnectionMode = 'connecting';
  public pingMs: number | null = null;
  public readonly remotePlayers = new Map<string, RemotePlayerState>();

  private slotToId = new Map<number, string>();
  private knownMetaBySlot = new Map<
    number,
    { id: string; name: string; colorway: SkiffColorwayId; wardrobe: WardrobeSelection }
  >();
  private ws: WebSocket | null = null;
  private bc: BroadcastChannel | null = null;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private initialPingTimer: number | null = null;
  private recentRtts: number[] = [];
  private reconnectAttempt = 0;
  private lastSendMs = 0;
  private lastMetaSentMs = 0;
  private lastMotionSig = '';
  private lastEventSig = '';
  private lastMetaSig = '';
  private lastPublishedState: Omit<RemotePlayerState, 'id' | 'name' | 'updatedAt'> | null = null;
  private wsEndpoint: string | null = null;

  // Reusable 60-byte binary buffer (zero GC allocations per packet!)
  private txBuf = new ArrayBuffer(BINARY_STATE_BYTES);
  private txBytes = new Uint8Array(this.txBuf);
  private txFloats = new Float32Array(this.txBuf, 4, 14);

  public onStatusChanged?: () => void;
  public onChatMessage?: (msg: MultiplayerChatMessage) => void;
  public onPlayerLeave?: (playerId: string) => void;

  constructor() {
    this.playerName = generateDefaultName();
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam && /^[a-zA-Z0-9_-]{1,32}$/.test(roomParam)) {
      this.roomId = roomParam;
    }

    const envUrl = (import.meta.env.VITE_MULTIPLAYER_WS_URL as string | undefined)?.trim();
    const queryWs = params.get('ws')?.trim();
    const queryServer = params.get('server')?.trim();

    let savedServer: MultiplayerServerId = 'cf-apac';
    try {
      const raw = window.localStorage.getItem(SERVER_PREF_KEY);
      if (raw === 'nodaroo-nl1' || raw === 'cf-apac') savedServer = raw;
    } catch {
      // ignore
    }
    if (queryServer === 'sv2' || queryServer === 'nodaroo-nl1') {
      savedServer = 'nodaroo-nl1';
    } else if (queryServer === 'sv1' || queryServer === 'cf-apac') {
      savedServer = 'cf-apac';
    }

    // On HTTPS pages, browsers block insecure ws:// sockets (mixed content), so safely default to WSS SV1 unless SV2 has a wss:// proxy URL
    const selectedServer = MULTIPLAYER_SERVERS.find((s) => s.id === savedServer) ?? MULTIPLAYER_SERVERS[0];
    const blockedMixedContent =
      window.location.protocol === 'https:' && selectedServer.wsUrl.startsWith('ws://');
    this.activeServerId = blockedMixedContent ? 'cf-apac' : selectedServer.id;

    const chosenServer = this.getActiveServer();
    const baseWs = queryWs === 'local' ? '' : queryWs || envUrl || chosenServer.wsUrl;

    if (baseWs) {
      this.wsEndpoint = baseWs.replace(/\/+$/, '');
      this.connectWebSocket();
    } else {
      this.connectLocalBroadcastChannel();
    }

    window.addEventListener('beforeunload', () => {
      if (this.bc) {
        try {
          this.bc.postMessage(JSON.stringify({ type: 'leave', playerId: this.selfId }));
        } catch {
          // ignore
        }
      }
      try {
        this.ws?.close();
      } catch {
        // ignore
      }
    });

    // When returning to a previously backgrounded/paused tab, immediately force-resync real name, outfit & state!
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.lastPublishedState) {
        this.lastMetaSig = '';
        this.lastSendMs = 0;
        this.publishLocalState(this.lastPublishedState);
      }
    });
  }

  public setPlayerName(nextName: string): void {
    const clean = nextName.trim().slice(0, 20);
    if (!clean) return;
    this.playerName = clean;
    this.lastMetaSig = ''; // Force immediate metadata sync
    this.onStatusChanged?.();
  }

  public getOnlineCount(): number {
    return 1 + this.remotePlayers.size;
  }

  public getActiveServer(): MultiplayerServerInfo {
    return MULTIPLAYER_SERVERS.find((s) => s.id === this.activeServerId) ?? MULTIPLAYER_SERVERS[0];
  }

  public switchServer(targetId: MultiplayerServerId): { ok: boolean; message: string } {
    const server = MULTIPLAYER_SERVERS.find((s) => s.id === targetId);
    if (!server) return { ok: false, message: 'Server không tồn tại.' };

    if (window.location.protocol === 'https:' && server.wsUrl.startsWith('ws://')) {
      return {
        ok: false,
        message:
          'Trình duyệt chặn kết nối ws:// không mã hóa từ trang HTTPS. Hãy mở qua http://localhost:5174 hoặc gắn SSL/Cloudflare Tunnel (wss://) cho Nodaroo SV2!'
      };
    }

    this.activeServerId = server.id;
    try {
      window.localStorage.setItem(SERVER_PREF_KEY, server.id);
    } catch {
      // ignore
    }

    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopPingLoop();
    this.reconnectAttempt = 0;
    this.pingMs = null;
    this.recentRtts = [];

    if (this.ws) {
      const oldWs = this.ws;
      this.ws = null;
      try {
        oldWs.close(1000, 'Switching server');
      } catch {
        // ignore
      }
    }

    this.clearAllRemotePlayers();
    this.wsEndpoint = server.wsUrl.replace(/\/+$/, '');
    this.connectWebSocket();
    return { ok: true, message: `Đã chuyển sang ${server.label}` };
  }

  private connectWebSocket(): void {
    if (!this.wsEndpoint) return;
    this.connectionMode = 'connecting';
    this.onStatusChanged?.();

    const sep = this.wsEndpoint.includes('/room/') ? '' : `/room/${this.roomId}`;
    const wsUrl = `${this.wsEndpoint}${sep}?id=${encodeURIComponent(this.selfId)}&name=${encodeURIComponent(this.playerName)}`;

    try {
      const ws = new WebSocket(wsUrl);
      ws.binaryType = 'arraybuffer';
      this.ws = ws;

      ws.addEventListener('open', () => {
        this.reconnectAttempt = 0;
        this.connectionMode = 'cloudflare-ws';
        this.lastMetaSig = ''; // Immediately publish wardrobe & name on connect
        this.lastSendMs = 0; // Immediately publish initial binary position packet
        this.lastMotionSig = '';
        this.startPingLoop();
        this.onStatusChanged?.();
      });

      ws.addEventListener('message', (ev) => {
        if (ev.data instanceof ArrayBuffer) {
          this.handleBinaryMotion(ev.data);
        } else if (typeof ev.data === 'string') {
          this.handleTextPayload(ev.data);
        }
      });

      ws.addEventListener('close', () => {
        if (this.ws !== ws) return;
        this.ws = null;
        this.clearAllRemotePlayers();
        this.scheduleReconnect();
      });

      ws.addEventListener('error', () => {
        try {
          ws.close();
        } catch {
          // ignore
        }
      });
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    this.stopPingLoop();
    this.pingMs = null;
    this.connectionMode = 'connecting';
    this.onStatusChanged?.();
    if (this.reconnectTimer !== null) return;
    const delay = Math.min(10000, 1200 * Math.pow(1.6, this.reconnectAttempt));
    this.reconnectAttempt++;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connectWebSocket();
    }, delay);
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    const sendPing = () => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN && this.ws.bufferedAmount < 512) {
        this.ws.send(JSON.stringify({ type: 'ping', ts: performance.now() }));
        // Keep backgrounded tabs alive (Chrome pauses requestAnimationFrame when tab is hidden!)
        if (this.lastPublishedState && performance.now() - this.lastSendMs >= 2600) {
          this.publishLocalState(this.lastPublishedState);
        }
      }
    };
    // Wait 1200ms after open so initial 3D shader/texture loading never inflates initial ping!
    this.initialPingTimer = window.setTimeout(() => {
      this.initialPingTimer = null;
      sendPing();
    }, 1200);
    this.pingTimer = window.setInterval(sendPing, 3000);
  }

  private stopPingLoop(): void {
    if (this.initialPingTimer !== null) {
      window.clearTimeout(this.initialPingTimer);
      this.initialPingTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private connectLocalBroadcastChannel(): void {
    this.connectionMode = 'local-tabs';
    if (typeof BroadcastChannel === 'undefined') return;
    this.bc = new BroadcastChannel(`sanctuary-cove-mp-${this.roomId}`);
    this.bc.addEventListener('message', (ev) => {
      if (typeof ev.data === 'string') {
        this.handleTextPayload(ev.data);
      }
    });
    this.onStatusChanged?.();
  }

  /**
   * Publishes local player state:
   * - Metadata (name, boat colorway, wardrobe) sent via lightweight JSON ONLY when changed!
   * - Motion (position, yaw, limb/oar phase, flags) packed into a 60-byte Binary Float32Array
   *   throttled cleanly to 20Hz (50ms) when moving, 0ms instant on discrete actions, and 0.5Hz (2s) idle heartbeat!
   */
  public publishLocalState(state: Omit<RemotePlayerState, 'id' | 'name' | 'updatedAt'>): void {
    const now = performance.now();
    this.lastPublishedState = state;

    // 1. Metadata sync (on change OR every 12s keepalive so returning/late clients never see default "Người Dùng"!)
    const metaSig = `${this.playerName}_${state.colorway}_${state.wardrobe.hairIndex}_${state.wardrobe.topIndex}_${state.wardrobe.bottomIndex}_${state.wardrobe.shoesIndex}_${state.wardrobe.hatIndex ?? 0}_${state.wardrobe.bagIndex ?? 0}_${state.wardrobe.eyeIndex ?? 0}_${state.wardrobe.headAccessoryIndex ?? 0}_${state.wardrobe.faceAccessoryIndex ?? 0}`;
    if (
      (metaSig !== this.lastMetaSig || now - this.lastMetaSentMs >= 12000) &&
      this.ws &&
      this.ws.readyState === WebSocket.OPEN
    ) {
      this.lastMetaSig = metaSig;
      this.lastMetaSentMs = now;
      this.ws.send(
        JSON.stringify({
          type: 'meta',
          meta: {
            name: this.playerName,
            colorway: state.colorway,
            wardrobe: state.wardrobe
          }
        })
      );
    }

    // 2. Binary motion throttle: 20Hz (50ms) active, 0ms discrete jump/cast/mode, 2000ms idle keepalive
    const boatSeatBit = state.boatSeat === 'passenger' ? 1 : 0;
    const boatVisBit = state.boatVisible ? 1 : 0;
    const boatHostSlot = Math.max(0, Math.min(255, Math.round(state.boatHostSlot ?? 0)));
    const swapNonce = (state.seatSwapNonce ?? 0) & 7;
    const ownPlot = Math.max(0, Math.min(15, Math.round(state.ownHousePlot ?? 0)));
    // Sentinels inside `insideHousePlot`: `13` = farm-interior, `14` = city-world (/thanhpho), `15` = farm-world (/nongtrai)!
    const insidePlot =
      state.mapId === 'farm-world'
        ? 15
        : state.mapId === 'city-world'
          ? 14
          : state.mapId === 'farm-interior'
            ? 13
            : Math.max(0, Math.min(12, Math.round(state.insideHousePlot ?? 0)));
    const eventSig = `${state.mapId}_${state.locomotionMode}_${state.fishingState}_${state.isSitting ? 1 : 0}_${state.isJumping ? 1 : 0}_${boatVisBit}_${boatSeatBit}_${boatHostSlot}_${swapNonce}_${ownPlot}_${insidePlot}`;
    const isDiscreteEvent = eventSig !== this.lastEventSig;

    const motionSig = `${eventSig}_${Math.round(state.boatX * 25)}_${Math.round(state.boatZ * 25)}_${Math.round(state.boatYaw * 25)}_${Math.round(state.x * 25)}_${Math.round(state.y * 25)}_${Math.round(state.z * 25)}_${Math.round(state.yaw * 25)}_${Math.round(state.locoSpeed * 10)}_${Math.round(state.oarActivity * 10)}`;
    const moved = motionSig !== this.lastMotionSig;
    const minInterval = isDiscreteEvent ? 0 : moved ? 50 : 2000;
    if (now - this.lastSendMs < minInterval) return;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      // Strict backpressure guard: never pile up stale frames in TCP buffer!
      if (!isDiscreteEvent && this.ws.bufferedAmount > 512) return;

      this.lastSendMs = now;
      this.lastMotionSig = motionSig;
      this.lastEventSig = eventSig;

      const flags =
        (state.mapId === 'villa-interior' ? 1 : 0) |
        ((LOCO_ENCODE[state.locomotionMode] & 3) << 1) |
        ((state.isSitting ? 1 : 0) << 3) |
        ((state.isJumping ? 1 : 0) << 4) |
        ((FISH_ENCODE[state.fishingState] & 7) << 5);

      const boatFlags = (boatVisBit & 1) | ((boatSeatBit & 1) << 1) | ((swapNonce & 7) << 2);

      this.txBytes[0] = BINARY_STATE_MAGIC;
      this.txBytes[1] = this.selfSlot & 0xff;
      this.txBytes[2] = flags;
      this.txBytes[3] = boatFlags;

      const f = this.txFloats;
      f[0] = state.boatX;
      f[1] = state.boatZ;
      f[2] = state.boatYaw;
      f[3] = state.oarPhase;
      f[4] = state.oarActivity;
      f[5] = state.x;
      f[6] = state.y;
      f[7] = state.z;
      f[8] = state.yaw;
      f[9] = state.locoSpeed;
      f[10] = state.locoPhase;
      f[11] = state.bobberX;
      f[12] = state.bobberZ;
      f[13] = (boatHostSlot & 0xff) | ((ownPlot & 0x0f) << 8) | ((insidePlot & 0x0f) << 12);

      this.ws.send(this.txBuf);
    } else if (this.bc) {
      this.lastSendMs = now;
      this.lastMotionSig = motionSig;
      this.lastEventSig = eventSig;
      try {
        this.bc.postMessage(
          JSON.stringify({
            type: 'meta',
            player: {
              ...state,
              id: this.selfId,
              name: this.playerName,
              updatedAt: Date.now()
            }
          })
        );
      } catch {
        // ignore
      }
    }
  }

  public sendChat(text: string): void {
    const clean = text.trim().slice(0, 90);
    if (!clean) return;
    const msg: MultiplayerChatMessage = {
      playerId: this.selfId,
      name: this.playerName,
      text: clean,
      ts: Date.now()
    };
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'chat', text: clean }));
    } else if (this.bc) {
      this.onChatMessage?.(msg);
      try {
        this.bc.postMessage(JSON.stringify({ type: 'chat', ...msg }));
      } catch {
        // ignore
      }
    }
  }

  public publishCatch(fishName: string, lengthCm: number): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'catch', fishName, lengthCm }));
    } else if (this.bc) {
      const msg: MultiplayerChatMessage = {
        playerId: this.selfId,
        name: this.playerName,
        text: `🎣 Vừa câu được ${fishName} (${lengthCm} cm)!`,
        ts: Date.now(),
        isSystem: true
      };
      this.onChatMessage?.(msg);
      try {
        this.bc.postMessage(
          JSON.stringify({
            type: 'catch',
            playerId: this.selfId,
            name: this.playerName,
            fishName,
            lengthCm,
            ts: msg.ts
          })
        );
      } catch {
        // ignore
      }
    }
  }

  private clearAllRemotePlayers(): void {
    if (this.remotePlayers.size === 0 && this.slotToId.size === 0) return;
    const ids = Array.from(this.remotePlayers.keys());
    this.remotePlayers.clear();
    this.slotToId.clear();
    for (const id of ids) {
      this.onPlayerLeave?.(id);
    }
    this.onStatusChanged?.();
  }

  public pruneStalePlayers(): void {
    // WebSocket already sends instant 'leave' when a tab closes; use generous 75s timeout for backgrounded tabs!
    const timeoutMs = this.connectionMode === 'cloudflare-ws' ? 75000 : 25000;
    const now = Date.now();
    let changed = false;
    for (const [id, p] of this.remotePlayers.entries()) {
      if (now - p.updatedAt > timeoutMs) {
        if (p.slot !== undefined) this.slotToId.delete(p.slot);
        this.remotePlayers.delete(id);
        this.onPlayerLeave?.(id);
        changed = true;
      }
    }
    if (changed) {
      this.onStatusChanged?.();
    }
  }

  private handleBinaryMotion(buf: ArrayBuffer): void {
    if (buf.byteLength !== BINARY_STATE_BYTES) return;
    const bytes = new Uint8Array(buf);
    if (bytes[0] !== BINARY_STATE_MAGIC) return;

    const slot = bytes[1];
    if (slot === this.selfSlot) return;

    const cachedMeta = this.knownMetaBySlot.get(slot);
    let playerId = this.slotToId.get(slot) ?? cachedMeta?.id;
    if (!playerId) {
      // Fallback placeholder until `meta` arrives
      playerId = `slot_${slot}`;
      this.slotToId.set(slot, playerId);
    } else if (!this.slotToId.has(slot)) {
      this.slotToId.set(slot, playerId);
    }

    const flags = bytes[2];
    const boatFlags = bytes[3];
    const f = new Float32Array(buf, 4, 14);
    const existing = this.remotePlayers.get(playerId);
    const isNew = !existing;

    const target: RemotePlayerState = existing ?? {
      id: playerId,
      slot,
      name: cachedMeta?.name ?? 'Người Dùng',
      mapId: 'outdoor-cove',
      locomotionMode: 'boating',
      boatX: f[0],
      boatZ: f[1],
      boatYaw: f[2],
      oarPhase: f[3],
      oarActivity: f[4],
      x: f[5],
      y: f[6],
      z: f[7],
      yaw: f[8],
      locoSpeed: f[9],
      locoPhase: f[10],
      isSitting: false,
      isJumping: false,
      fishingState: 'idle',
      bobberX: f[11],
      bobberZ: f[12],
      colorway: cachedMeta?.colorway ?? 'classic-cedar',
      wardrobe: cachedMeta?.wardrobe ?? { ...DEFAULT_GUEST_WARDROBE },
      updatedAt: Date.now()
    };

    target.mapId = (flags & 1) === 1 ? 'villa-interior' : 'outdoor-cove';
    target.locomotionMode = LOCO_DECODE[(flags >> 1) & 3] ?? 'boating';
    target.isSitting = ((flags >> 3) & 1) === 1;
    target.isJumping = ((flags >> 4) & 1) === 1;
    target.fishingState = FISH_DECODE[(flags >> 5) & 7] ?? 'idle';
    target.boatX = f[0];
    target.boatZ = f[1];
    target.boatYaw = f[2];
    target.oarPhase = f[3];
    target.oarActivity = f[4];
    target.x = f[5];
    target.y = f[6];
    target.z = f[7];
    target.yaw = f[8];
    target.locoSpeed = f[9];
    target.locoPhase = f[10];
    target.bobberX = f[11];
    target.bobberZ = f[12];
    target.boatVisible = (boatFlags & 1) === 1;
    target.boatSeat = ((boatFlags >> 1) & 1) === 1 ? 'passenger' : 'driver';
    target.seatSwapNonce = (boatFlags >> 2) & 7;
    const packed13 = Math.max(0, Math.round(f[13] || 0));
    target.boatHostSlot = packed13 & 0xff;
    target.ownHousePlot = (packed13 >> 8) & 0x0f;
    const rawInside = (packed13 >> 12) & 0x0f;
    if (rawInside === 15) {
      target.mapId = 'farm-world';
      target.insideHousePlot = 0;
    } else if (rawInside === 14) {
      target.mapId = 'city-world';
      target.insideHousePlot = 0;
    } else if (rawInside === 13) {
      target.mapId = 'farm-interior';
      target.insideHousePlot = 0;
    } else {
      target.insideHousePlot = rawInside;
    }
    target.updatedAt = Date.now();

    if (isNew) {
      this.remotePlayers.set(playerId, target);
      this.onStatusChanged?.();
    }
  }

  private handleTextPayload(raw: string): void {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = data.type;
    if (type === 'welcome' && Array.isArray(data.players)) {
      if (typeof data.selfSlot === 'number') {
        this.selfSlot = data.selfSlot;
      }
      const nextIds = new Set<string>();
      for (const p of data.players as RemotePlayerState[]) {
        if (p?.id && p.id !== this.selfId) {
          nextIds.add(p.id);
          if (typeof p.slot === 'number') {
            this.slotToId.set(p.slot, p.id);
            this.knownMetaBySlot.set(p.slot, {
              id: p.id,
              name: p.name,
              colorway: p.colorway,
              wardrobe: p.wardrobe
            });
          }
          this.remotePlayers.set(p.id, { ...p, updatedAt: Date.now() });
        }
      }
      for (const existingId of Array.from(this.remotePlayers.keys())) {
        if (!nextIds.has(existingId)) {
          const old = this.remotePlayers.get(existingId);
          if (old?.slot !== undefined) this.slotToId.delete(old.slot);
          this.remotePlayers.delete(existingId);
          this.onPlayerLeave?.(existingId);
        }
      }
      this.onStatusChanged?.();
    } else if (type === 'meta' && data.player && typeof data.player === 'object') {
      const incoming = data.player as RemotePlayerState;
      if (!incoming.id || incoming.id === this.selfId) return;
      if (typeof incoming.slot === 'number') {
        const oldTempId = `slot_${incoming.slot}`;
        if (this.remotePlayers.has(oldTempId) && oldTempId !== incoming.id) {
          this.remotePlayers.delete(oldTempId);
          this.onPlayerLeave?.(oldTempId);
        }
        this.slotToId.set(incoming.slot, incoming.id);
        this.knownMetaBySlot.set(incoming.slot, {
          id: incoming.id,
          name: incoming.name,
          colorway: incoming.colorway,
          wardrobe: incoming.wardrobe
        });
      }
      const existing = this.remotePlayers.get(incoming.id);
      if (existing) {
        existing.name = incoming.name;
        existing.colorway = incoming.colorway;
        existing.wardrobe = incoming.wardrobe;
        existing.slot = incoming.slot;
        existing.updatedAt = Date.now();
      } else {
        this.remotePlayers.set(incoming.id, { ...incoming, updatedAt: Date.now() });
        this.onStatusChanged?.();
      }
    } else if (type === 'leave' && typeof data.playerId === 'string') {
      if (typeof data.slot === 'number') {
        this.slotToId.delete(data.slot);
      }
      if (this.remotePlayers.delete(data.playerId)) {
        this.onPlayerLeave?.(data.playerId);
        this.onStatusChanged?.();
      }
    } else if (type === 'chat' && typeof data.text === 'string') {
      this.onChatMessage?.({
        playerId: String(data.playerId || ''),
        name: String(data.name || 'Người Dùng'),
        text: data.text,
        ts: Number(data.ts) || Date.now()
      });
    } else if (type === 'pong' && typeof data.ts === 'number') {
      if (document.hidden) return;
      const rtt = Math.max(1, Math.round(performance.now() - data.ts));
      // Ignore single-frame main-thread stall spikes (e.g. tab wake / shader compile) when we already have normal RTT
      if (rtt < 3000 && !(this.pingMs !== null && this.pingMs < 280 && rtt > 650)) {
        this.recentRtts.push(rtt);
        if (this.recentRtts.length > 3) this.recentRtts.shift();
        const sorted = [...this.recentRtts].sort((a, b) => a - b);
        this.pingMs = sorted[Math.floor(sorted.length / 2)];
        this.onStatusChanged?.();
      }
    } else if (type === 'catch' && typeof data.fishName === 'string') {
      const lengthCm = Math.round(Number(data.lengthCm) || 20);
      this.onChatMessage?.({
        playerId: String(data.playerId || ''),
        name: String(data.name || 'Người Dùng'),
        text: `🎣 Vừa câu được ${data.fishName} (${lengthCm} cm)!`,
        ts: Number(data.ts) || Date.now(),
        isSystem: true
      });
    }
  }
}
