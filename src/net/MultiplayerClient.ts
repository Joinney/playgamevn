import { GameMapId } from '../core/MapSceneManager';
import { FishingPhase, LocomotionMode, SkiffColorwayId, WardrobeSelection } from '../types';

export interface RemotePlayerState {
  id: string;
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

const NAME_STORAGE_KEY = 'sanctuary_cove_player_name_v1';

function generateDefaultName(): string {
  const saved = window.localStorage.getItem(NAME_STORAGE_KEY);
  if (saved && saved.trim()) return saved.trim().slice(0, 20);
  const num = Math.floor(100 + Math.random() * 900);
  return `Cần Thủ #${num}`;
}

function generateSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().slice(0, 12);
  }
  return `p_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Realtime Multiplayer Network Client (`src/net/MultiplayerClient.ts`).
 * - Primary transport: Cloudflare Worker + Durable Object WebSocket (`VITE_MULTIPLAYER_WS_URL`).
 * - Instant zero-config fallback: Browser `BroadcastChannel` so opening 2 tabs on localhost
 *   lets you immediately see & test live multiplayer rowing, walking, fishing & chat!
 */
export class MultiplayerClient {
  public readonly selfId = generateSessionId();
  public playerName: string;
  public roomId = 'sanctuary-1';
  public connectionMode: ConnectionMode = 'local-tabs';
  public pingMs: number | null = null;
  public readonly remotePlayers = new Map<string, RemotePlayerState>();

  private ws: WebSocket | null = null;
  private bc: BroadcastChannel | null = null;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private reconnectAttempt = 0;
  private lastSendMs = 0;
  private lastSig = '';
  private wsEndpoint: string | null = null;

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

    const defaultLiveWs = 'wss://fishingpro3d-multiplayer.voduyduydlk.workers.dev';
    const envUrl = (import.meta.env.VITE_MULTIPLAYER_WS_URL as string | undefined)?.trim();
    const queryWs = params.get('ws')?.trim();
    const baseWs = queryWs === 'local' ? '' : queryWs || envUrl || defaultLiveWs;

    if (baseWs) {
      this.wsEndpoint = baseWs.replace(/\/+$/, '');
      this.connectWebSocket();
    } else {
      this.connectLocalBroadcastChannel();
    }

    window.addEventListener('beforeunload', () => {
      this.broadcastLocal({ type: 'leave', playerId: this.selfId });
      try {
        this.ws?.close();
      } catch {
        // ignore
      }
    });
  }

  public setPlayerName(nextName: string): void {
    const clean = nextName.trim().slice(0, 20);
    if (!clean) return;
    this.playerName = clean;
    window.localStorage.setItem(NAME_STORAGE_KEY, clean);
    this.onStatusChanged?.();
  }

  public getOnlineCount(): number {
    return 1 + this.remotePlayers.size;
  }

  private connectWebSocket(): void {
    if (!this.wsEndpoint) return;
    this.connectionMode = 'connecting';
    this.onStatusChanged?.();

    const sep = this.wsEndpoint.includes('/room/') ? '' : `/room/${this.roomId}`;
    const wsUrl = `${this.wsEndpoint}${sep}?id=${encodeURIComponent(this.selfId)}&name=${encodeURIComponent(this.playerName)}`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.addEventListener('open', () => {
        this.reconnectAttempt = 0;
        this.connectionMode = 'cloudflare-ws';
        this.startPingLoop();
        this.onStatusChanged?.();
      });

      ws.addEventListener('message', (ev) => {
        if (typeof ev.data !== 'string') return;
        this.handleIncomingPayload(ev.data);
      });

      ws.addEventListener('close', () => {
        if (this.ws === ws) this.ws = null;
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
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping', ts: performance.now() }));
      }
    };
    sendPing();
    this.pingTimer = window.setInterval(sendPing, 5000);
  }

  private stopPingLoop(): void {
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
        this.handleIncomingPayload(ev.data);
      }
    });
    this.onStatusChanged?.();
  }

  private broadcastLocal(obj: Record<string, unknown>): void {
    if (!this.bc) return;
    try {
      this.bc.postMessage(JSON.stringify(obj));
    } catch {
      // ignore
    }
  }

  private sendRaw(obj: Record<string, unknown>): void {
    const payload = JSON.stringify(obj);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(payload);
    } else if (this.bc) {
      this.bc.postMessage(payload);
    }
  }

  public publishLocalState(state: Omit<RemotePlayerState, 'id' | 'name' | 'updatedAt'>): void {
    const now = performance.now();
    // Adaptive sync rate: 20Hz (50ms) when moving/acting for ultra-smooth realtime motion,
    // dropping to 2Hz (500ms) heartbeat when idle to save bandwidth & CPU!
    const sig = `${state.mapId}_${state.locomotionMode}_${Math.round(state.boatX * 25)}_${Math.round(state.boatZ * 25)}_${Math.round(state.boatYaw * 25)}_${Math.round(state.x * 25)}_${Math.round(state.y * 25)}_${Math.round(state.z * 25)}_${Math.round(state.yaw * 25)}_${state.fishingState}_${state.isSitting ? 1 : 0}_${state.isJumping ? 1 : 0}_${state.colorway}_${state.wardrobe.hairIndex}_${state.wardrobe.topIndex}_${state.wardrobe.bottomIndex}_${state.wardrobe.shoesIndex}_${this.playerName}`;
    const changed = sig !== this.lastSig;
    const minInterval = changed ? 50 : 500;
    if (now - this.lastSendMs < minInterval) return;
    this.lastSendMs = now;
    this.lastSig = sig;

    const fullState: RemotePlayerState = {
      ...state,
      id: this.selfId,
      name: this.playerName,
      updatedAt: Date.now()
    };
    this.sendRaw({ type: 'state', state: fullState });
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
    } else {
      // Local fallback echoes to self + other tabs
      this.onChatMessage?.(msg);
      this.broadcastLocal({ type: 'chat', ...msg });
    }
  }

  public publishCatch(fishName: string, lengthCm: number): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'catch', fishName, lengthCm }));
    } else {
      const msg: MultiplayerChatMessage = {
        playerId: this.selfId,
        name: this.playerName,
        text: `🎣 Vừa câu được ${fishName} (${lengthCm} cm)!`,
        ts: Date.now(),
        isSystem: true
      };
      this.onChatMessage?.(msg);
      this.broadcastLocal({
        type: 'catch',
        playerId: this.selfId,
        name: this.playerName,
        fishName,
        lengthCm,
        ts: msg.ts
      });
    }
  }

  /**
   * Prunes disconnected/stale remote players whose tabs were force-closed.
   */
  public pruneStalePlayers(): void {
    const now = Date.now();
    let changed = false;
    for (const [id, p] of this.remotePlayers.entries()) {
      if (now - p.updatedAt > 9000) {
        this.remotePlayers.delete(id);
        this.onPlayerLeave?.(id);
        changed = true;
      }
    }
    if (changed) {
      this.onStatusChanged?.();
    }
  }

  private handleIncomingPayload(raw: string): void {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = data.type;
    if (type === 'welcome' && Array.isArray(data.players)) {
      for (const p of data.players as RemotePlayerState[]) {
        if (p?.id && p.id !== this.selfId) {
          this.remotePlayers.set(p.id, { ...p, updatedAt: Date.now() });
        }
      }
      this.onStatusChanged?.();
    } else if (type === 'state' && data.state && typeof data.state === 'object') {
      const st = data.state as RemotePlayerState;
      if (!st.id || st.id === this.selfId) return;
      const isNew = !this.remotePlayers.has(st.id);
      this.remotePlayers.set(st.id, { ...st, updatedAt: Date.now() });
      if (isNew) {
        this.onStatusChanged?.();
      }
    } else if (type === 'leave' && typeof data.playerId === 'string') {
      if (this.remotePlayers.delete(data.playerId)) {
        this.onPlayerLeave?.(data.playerId);
        this.onStatusChanged?.();
      }
    } else if (type === 'chat' && typeof data.text === 'string') {
      this.onChatMessage?.({
        playerId: String(data.playerId || ''),
        name: String(data.name || 'Cần Thủ'),
        text: data.text,
        ts: Number(data.ts) || Date.now()
      });
    } else if (type === 'pong' && typeof data.ts === 'number') {
      const rtt = Math.max(1, Math.round(performance.now() - data.ts));
      if (rtt < 5000) {
        this.pingMs = this.pingMs === null ? rtt : Math.round(this.pingMs * 0.65 + rtt * 0.35);
        this.onStatusChanged?.();
      }
    } else if (type === 'catch' && typeof data.fishName === 'string') {
      const lengthCm = Math.round(Number(data.lengthCm) || 20);
      this.onChatMessage?.({
        playerId: String(data.playerId || ''),
        name: String(data.name || 'Cần Thủ'),
        text: `🎣 Vừa câu được ${data.fishName} (${lengthCm} cm)!`,
        ts: Number(data.ts) || Date.now(),
        isSystem: true
      });
    }
  }
}
