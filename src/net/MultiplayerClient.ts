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
  public roomId = 'sanctuary-vn-1';
  public connectionMode: ConnectionMode = 'local-tabs';
  public pingMs: number | null = null;
  public readonly remotePlayers = new Map<string, RemotePlayerState>();

  private ws: WebSocket | null = null;
  private bc: BroadcastChannel | null = null;
  private peers = new Map<string, { pc: RTCPeerConnection; dc: RTCDataChannel | null }>();
  public p2pPingMs: number | null = null;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private reconnectAttempt = 0;
  private lastSendMs = 0;
  private lastWsSendMs = 0;
  private lastSig = '';
  private lastEventSig = '';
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
      // Also open same-browser BroadcastChannel for instant <1ms sync between local tabs!
      this.connectLocalBroadcastChannel(false);
    } else {
      this.connectLocalBroadcastChannel(true);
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
      if (this.hasOpenP2P()) {
        for (const p of this.peers.values()) {
          if (p.dc?.readyState === 'open') {
            try {
              p.dc.send(JSON.stringify({ type: 'ping', ts: performance.now() }));
              return;
            } catch {
              // fallback to ws
            }
          }
        }
      }
      if (this.ws && this.ws.readyState === WebSocket.OPEN && this.ws.bufferedAmount < 1024) {
        this.ws.send(JSON.stringify({ type: 'ping', ts: performance.now() }));
      }
    };
    sendPing();
    this.pingTimer = window.setInterval(sendPing, 3500);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private connectLocalBroadcastChannel(setMode = true): void {
    if (setMode) this.connectionMode = 'local-tabs';
    if (typeof BroadcastChannel === 'undefined') return;
    if (this.bc) return;
    this.bc = new BroadcastChannel(`sanctuary-cove-mp-${this.roomId}`);
    this.bc.addEventListener('message', (ev) => {
      if (typeof ev.data === 'string') {
        this.handleIncomingPayload(ev.data, true);
      }
    });
    if (setMode) this.onStatusChanged?.();
  }

  private hasOpenP2P(): boolean {
    for (const p of this.peers.values()) {
      if (p.dc && p.dc.readyState === 'open') return true;
    }
    return false;
  }

  private ensurePeerConnection(peerId: string): void {
    if (typeof RTCPeerConnection === 'undefined') return;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    if (this.peers.has(peerId)) return;

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    });
    const entry: { pc: RTCPeerConnection; dc: RTCDataChannel | null } = { pc, dc: null };
    this.peers.set(peerId, entry);

    const bindChannel = (dc: RTCDataChannel) => {
      entry.dc = dc;
      dc.onmessage = (ev) => {
        if (typeof ev.data === 'string') {
          this.handleIncomingPayload(ev.data, true);
        }
      };
      dc.onopen = () => {
        try {
          dc.send(JSON.stringify({ type: 'ping', ts: performance.now() }));
        } catch {
          // ignore
        }
        this.onStatusChanged?.();
      };
      dc.onclose = () => {
        if (entry.dc === dc) entry.dc = null;
      };
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate && this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({ type: 'rtc', targetId: peerId, signal: { candidate: ev.candidate } })
        );
      }
    };

    pc.ondatachannel = (ev) => bindChannel(ev.channel);

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.closePeer(peerId);
      }
    };

    // Deterministic initiator: lexicographically smaller ID creates the unreliable UDP DataChannel
    if (this.selfId < peerId) {
      const dc = pc.createDataChannel('game-udp', { ordered: false, maxRetransmits: 0 });
      bindChannel(dc);
      void pc
        .createOffer()
        .then((offer) => pc.setLocalDescription(offer).then(() => offer))
        .then((offer) => {
          if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type: 'rtc', targetId: peerId, signal: { sdp: offer } }));
          }
        })
        .catch(() => this.closePeer(peerId));
    }
  }

  private async handleRtcSignal(fromId: string, signal: any): Promise<void> {
    if (!signal || !fromId || fromId === this.selfId) return;
    if (!this.peers.has(fromId)) {
      this.ensurePeerConnection(fromId);
    }
    const entry = this.peers.get(fromId);
    if (!entry) return;
    const { pc } = entry;
    try {
      if (signal.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        if (signal.sdp.type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(
              JSON.stringify({ type: 'rtc', targetId: fromId, signal: { sdp: answer } })
            );
          }
        }
      } else if (signal.candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
      }
    } catch {
      // ignore transient ICE race errors
    }
  }

  private closePeer(peerId: string): void {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    try {
      entry.dc?.close();
      entry.pc.close();
    } catch {
      // ignore
    }
    this.peers.delete(peerId);
    if (!this.hasOpenP2P()) {
      this.p2pPingMs = null;
    }
  }

  private broadcastLocal(obj: Record<string, unknown>): void {
    if (!this.bc) return;
    try {
      this.bc.postMessage(JSON.stringify(obj));
    } catch {
      // ignore
    }
  }

  private sendRaw(obj: Record<string, unknown>, isState = false): void {
    const payload = JSON.stringify(obj);

    // 1. Same-browser instant local tab sync (<1ms)
    if (this.bc) {
      try {
        this.bc.postMessage(payload);
      } catch {
        // ignore
      }
    }

    // 2. Direct WebRTC P2P UDP DataChannel (unreliable, zero TCP head-of-line blocking, ~1-30ms!)
    let sentP2P = false;
    for (const p of this.peers.values()) {
      if (p.dc && p.dc.readyState === 'open' && p.dc.bufferedAmount < 2048) {
        try {
          p.dc.send(payload);
          sentP2P = true;
        } catch {
          // ignore
        }
      }
    }

    // 3. Cloudflare WebSocket fallback & room state sync — WITH strict anti-bufferbloat guard!
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      if (isState) {
        // Never queue state packets if TCP socket buffer is backed up (eliminates 500-1200ms ping spikes!)
        if (this.ws.bufferedAmount > 1024) return;
        const now = performance.now();
        // If P2P UDP is already delivering 50Hz directly, throttle WS backup to 4Hz (250ms) so WS stays ultra-light!
        const wsMin = sentP2P ? 250 : 40;
        if (now - this.lastWsSendMs < wsMin) return;
        this.lastWsSendMs = now;
      }
      this.ws.send(payload);
    }
  }

  public publishLocalState(state: Omit<RemotePlayerState, 'id' | 'name' | 'updatedAt'>): void {
    const now = performance.now();
    // Discrete instant-burst signature (0ms delay when jumping, casting, biting, reeling, switching map/mode/wardrobe!)
    const eventSig = `${state.mapId}_${state.locomotionMode}_${state.fishingState}_${state.isSitting ? 1 : 0}_${state.isJumping ? 1 : 0}_${state.colorway}_${state.wardrobe.hairIndex}_${state.wardrobe.topIndex}_${state.wardrobe.bottomIndex}_${state.wardrobe.shoesIndex}_${state.wardrobe.hatIndex ?? 0}_${state.wardrobe.bagIndex ?? 0}_${state.wardrobe.eyeIndex ?? 0}_${this.playerName}`;
    const isDiscreteEvent = eventSig !== this.lastEventSig;

    // Continuous motion signature: 50Hz (20ms) when moving for true 1:1 realtime sync, 2.5Hz (400ms) idle heartbeat
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const sig = `${eventSig}_${Math.round(state.boatX * 40)}_${Math.round(state.boatZ * 40)}_${Math.round(state.boatYaw * 40)}_${Math.round(state.x * 40)}_${Math.round(state.y * 40)}_${Math.round(state.z * 40)}_${Math.round(state.yaw * 40)}_${Math.round(state.locoSpeed * 10)}_${Math.round(state.oarActivity * 10)}`;
    const changed = sig !== this.lastSig;
    const minInterval = isDiscreteEvent ? 0 : changed ? 20 : 400;
    if (now - this.lastSendMs < minInterval) return;

    this.lastSendMs = now;
    this.lastSig = sig;
    this.lastEventSig = eventSig;

    const fullState: RemotePlayerState = {
      ...state,
      boatX: r2(state.boatX),
      boatZ: r2(state.boatZ),
      boatYaw: r2(state.boatYaw),
      oarPhase: r2(state.oarPhase),
      oarActivity: r2(state.oarActivity),
      x: r2(state.x),
      y: r2(state.y),
      z: r2(state.z),
      yaw: r2(state.yaw),
      locoSpeed: r2(state.locoSpeed),
      locoPhase: r2(state.locoPhase),
      bobberX: r2(state.bobberX),
      bobberZ: r2(state.bobberZ),
      id: this.selfId,
      name: this.playerName,
      updatedAt: Date.now()
    };
    this.sendRaw({ type: 'state', state: fullState }, true);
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

  private handleIncomingPayload(raw: string, fromDirectP2P = false): void {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = data.type;
    if (type === 'rtc' && typeof data.fromId === 'string') {
      void this.handleRtcSignal(data.fromId, data.signal);
      return;
    }
    if (type === 'ping' && fromDirectP2P && typeof data.ts === 'number') {
      // Echo direct P2P UDP ping immediately for live P2P RTT readout
      for (const p of this.peers.values()) {
        if (p.dc?.readyState === 'open') {
          try {
            p.dc.send(JSON.stringify({ type: 'pong', ts: data.ts, p2p: true }));
          } catch {
            // ignore
          }
        }
      }
      return;
    }
    if (type === 'welcome' && Array.isArray(data.players)) {
      for (const p of data.players as RemotePlayerState[]) {
        if (p?.id && p.id !== this.selfId) {
          this.remotePlayers.set(p.id, { ...p, updatedAt: Date.now() });
          this.ensurePeerConnection(p.id);
        }
      }
      this.onStatusChanged?.();
    } else if (type === 'state' && data.state && typeof data.state === 'object') {
      const st = data.state as RemotePlayerState;
      if (!st.id || st.id === this.selfId) return;
      const isNew = !this.remotePlayers.has(st.id);
      this.remotePlayers.set(st.id, { ...st, updatedAt: Date.now() });
      if (isNew) {
        this.ensurePeerConnection(st.id);
        this.onStatusChanged?.();
      }
    } else if (type === 'leave' && typeof data.playerId === 'string') {
      this.closePeer(data.playerId);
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
        if (data.p2p) {
          this.p2pPingMs = rtt;
          this.pingMs = rtt;
        } else if (!this.hasOpenP2P()) {
          this.pingMs = this.pingMs === null ? rtt : Math.round(this.pingMs * 0.65 + rtt * 0.35);
        }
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
