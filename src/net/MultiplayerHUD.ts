import { MULTIPLAYER_SERVERS, MultiplayerChatMessage, MultiplayerClient } from './MultiplayerClient';

/**
 * Compact, unobtrusive Multiplayer HUD (`src/net/MultiplayerHUD.ts`):
 * - Live online player badge (Cloudflare Edge WS or Local Multi-Tab mode)
 * - One-click player nickname editor
 * - Collapsible mini chat feed + quick-emote buttons (blocks game keys while typing)
 */
export class MultiplayerHUD {
  public readonly root: HTMLDivElement;
  private statusEl: HTMLSpanElement;
  private serverBtn: HTMLButtonElement;
  private nameBtn: HTMLButtonElement;
  private avatarThumb: HTMLSpanElement;
  private nameText: HTMLSpanElement;
  private chatBox: HTMLDivElement;
  private chatFeed: HTMLDivElement;
  private chatInput: HTMLInputElement;
  private chatOpen = false;
  private messages: MultiplayerChatMessage[] = [];

  public onOpenAccount?: () => void;
  public getAvatarUrl?: () => string | null;
  public isSignedIn?: () => boolean;

  constructor(private client: MultiplayerClient) {
    this.root = document.createElement('div');
    this.root.style.cssText =
      'position:fixed;left:14px;bottom:14px;z-index:840;display:flex;flex-direction:column;gap:6px;max-width:300px;font-family:system-ui,-apple-system,Segoe UI,sans-serif;pointer-events:auto;';

    // Compact chat box (collapsed by default)
    this.chatBox = document.createElement('div');
    this.chatBox.style.cssText =
      'display:none;flex-direction:column;gap:6px;padding:8px 10px;border-radius:14px;background:rgba(15,23,42,0.82);border:1px solid rgba(255,255,255,0.18);backdrop-filter:blur(10px);box-shadow:0 8px 24px rgba(0,0,0,0.32);color:#f8fafc;';

    this.chatFeed = document.createElement('div');
    this.chatFeed.style.cssText =
      'display:flex;flex-direction:column;gap:4px;max-height:140px;overflow-y:auto;font-size:12px;line-height:1.35;';

    const quickRow = document.createElement('div');
    quickRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;';
    for (const q of ['👋 Chào bạn!', '🎣 Cá cắn!', '🔥 Quá đỉnh!', '⛵ Đua thuyền!']) {
      const qb = document.createElement('button');
      qb.type = 'button';
      qb.textContent = q;
      qb.style.cssText =
        'padding:3px 7px;border-radius:999px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.1);color:#e2e8f0;font-size:11px;cursor:pointer;';
      qb.addEventListener('click', () => {
        this.client.sendChat(q);
        qb.blur();
      });
      quickRow.appendChild(qb);
    }

    const inputRow = document.createElement('form');
    inputRow.style.cssText = 'display:flex;gap:5px;';
    this.chatInput = document.createElement('input');
    this.chatInput.type = 'text';
    this.chatInput.maxLength = 90;
    this.chatInput.placeholder = 'Nhập tin nhắn... (Enter gửi)';
    this.chatInput.style.cssText =
      'flex:1;min-width:0;padding:5px 9px;border-radius:8px;border:1px solid rgba(255,255,255,0.25);background:rgba(15,23,42,0.75);color:#fff;font-size:12px;outline:none;';

    const sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.textContent = 'Gửi';
    sendBtn.style.cssText =
      'padding:5px 10px;border-radius:8px;border:none;background:#0ea5e9;color:#fff;font-size:12px;font-weight:600;cursor:pointer;';

    inputRow.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = this.chatInput.value.trim();
      if (val) {
        this.client.sendChat(val);
        this.chatInput.value = '';
      }
      this.chatInput.blur();
    });
    inputRow.appendChild(this.chatInput);
    inputRow.appendChild(sendBtn);

    this.chatBox.appendChild(this.chatFeed);
    this.chatBox.appendChild(quickRow);
    this.chatBox.appendChild(inputRow);

    // Bottom status bar pill
    const bar = document.createElement('div');
    bar.style.cssText =
      'display:flex;align-items:center;gap:6px;padding:6px 10px;border-radius:999px;background:rgba(15,23,42,0.78);border:1px solid rgba(255,255,255,0.22);backdrop-filter:blur(8px);box-shadow:0 4px 14px rgba(0,0,0,0.26);color:#f8fafc;font-size:12px;';

    this.statusEl = document.createElement('span');
    this.statusEl.style.cssText = 'font-weight:600;white-space:nowrap;';

    this.serverBtn = document.createElement('button');
    this.serverBtn.type = 'button';
    this.serverBtn.style.cssText =
      'padding:2px 7px;border-radius:999px;border:1px solid rgba(167,243,208,0.4);background:rgba(16,185,129,0.22);color:#d1fae5;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;';
    this.serverBtn.addEventListener('click', () => {
      this.serverBtn.blur();
      const idx = MULTIPLAYER_SERVERS.findIndex((s) => s.id === this.client.activeServerId);
      const next = MULTIPLAYER_SERVERS[(idx + 1) % MULTIPLAYER_SERVERS.length];
      const res = this.client.switchServer(next.id);
      if (!res.ok) {
        window.alert(res.message);
      } else {
        this.pushChatMessage({
          playerId: 'system',
          name: '🌐 Server',
          text: res.message,
          ts: Date.now(),
          isSystem: true
        });
      }
      this.syncStatus();
    });

    this.nameBtn = document.createElement('button');
    this.nameBtn.type = 'button';
    this.nameBtn.title = 'Mở Hồ Sơ, Ảnh Đại Diện & Tài Khoản Supabase';
    this.nameBtn.style.cssText =
      'display:inline-flex;align-items:center;gap:5px;padding:2px 8px 2px 3px;border-radius:999px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.1);color:#bae6fd;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;';

    this.avatarThumb = document.createElement('span');
    this.avatarThumb.style.cssText =
      'width:18px;height:18px;border-radius:999px;overflow:hidden;display:inline-flex;align-items:center;justify-content:center;background:#1e293b;font-size:11px;flex-shrink:0;';

    this.nameText = document.createElement('span');
    this.nameBtn.append(this.avatarThumb, this.nameText);

    this.nameBtn.addEventListener('click', () => {
      this.nameBtn.blur();
      if (this.onOpenAccount) {
        this.onOpenAccount();
      } else {
        const next = window.prompt('Nhập tên hiển thị của bạn (tối đa 20 ký tự):', this.client.playerName);
        if (next && next.trim()) {
          this.client.setPlayerName(next);
        }
      }
    });

    const chatToggleBtn = document.createElement('button');
    chatToggleBtn.type = 'button';
    chatToggleBtn.textContent = '💬 Chat';
    chatToggleBtn.style.cssText =
      'padding:2px 9px;border-radius:999px;border:1px solid rgba(56,189,248,0.45);background:rgba(14,165,233,0.24);color:#e0f2fe;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;';
    chatToggleBtn.addEventListener('click', () => {
      chatToggleBtn.blur();
      this.toggleChat();
    });

    bar.appendChild(this.statusEl);
    bar.appendChild(this.serverBtn);
    bar.appendChild(this.nameBtn);
    bar.appendChild(chatToggleBtn);

    this.root.appendChild(this.chatBox);
    this.root.appendChild(bar);
    document.body.appendChild(this.root);

    this.syncStatus();
  }

  public isTyping(): boolean {
    return document.activeElement === this.chatInput;
  }

  public toggleChat(force?: boolean): void {
    this.chatOpen = force !== undefined ? force : !this.chatOpen;
    this.chatBox.style.display = this.chatOpen ? 'flex' : 'none';
    if (this.chatOpen) {
      this.chatInput.focus();
    } else {
      this.chatInput.blur();
    }
  }

  public syncStatus(): void {
    const count = this.client.getOnlineCount();
    const dot =
      this.client.connectionMode === 'cloudflare-ws'
        ? '🟢'
        : this.client.connectionMode === 'connecting'
          ? '🟡'
          : '🔵';
    const modeLabel =
      this.client.connectionMode === 'cloudflare-ws'
        ? this.client.pingMs !== null
          ? `${this.client.pingMs}ms`
          : 'Live'
        : this.client.connectionMode === 'connecting'
          ? 'Đang kết nối...'
          : 'Local';
    this.statusEl.textContent = `${dot} ${count} online · ${modeLabel}`;
    const sv = this.client.getActiveServer();
    this.serverBtn.textContent = `🌐 ${sv.shortLabel}`;
    this.serverBtn.title = `${sv.label} · Click để chuyển Server`;
    const av = this.getAvatarUrl?.() ?? null;
    this.avatarThumb.innerHTML = '';
    if (av) {
      const img = document.createElement('img');
      img.src = av;
      img.style.cssText = 'width:100%;height:100%;object-fit:cover;';
      this.avatarThumb.appendChild(img);
    } else {
      this.avatarThumb.textContent = this.isSignedIn?.() ? '☁️' : '👤';
    }
    this.nameText.textContent = this.client.playerName;
  }

  public pushChatMessage(msg: MultiplayerChatMessage): void {
    this.messages.push(msg);
    if (this.messages.length > 18) this.messages.shift();
    this.renderFeed();
    // Auto-reveal chat box briefly on incoming messages so players see live chat
    if (!this.chatOpen) {
      this.chatBox.style.display = 'flex';
    }
  }

  private renderFeed(): void {
    this.chatFeed.innerHTML = '';
    for (const m of this.messages.slice(-8)) {
      const row = document.createElement('div');
      row.style.cssText = m.isSystem ? 'color:#fde68a;' : 'color:#f1f5f9;';
      const strong = document.createElement('strong');
      strong.style.color = m.playerId === this.client.selfId ? '#7dd3fc' : '#86efac';
      strong.textContent = `${m.name}: `;
      row.appendChild(strong);
      row.appendChild(document.createTextNode(m.text));
      this.chatFeed.appendChild(row);
    }
    this.chatFeed.scrollTop = this.chatFeed.scrollHeight;
  }
}
