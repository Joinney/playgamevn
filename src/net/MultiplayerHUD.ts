import { MULTIPLAYER_SERVERS, MultiplayerChatMessage, MultiplayerClient } from './MultiplayerClient';

/**
 * Clean, responsive glassmorphic Multiplayer HUD (`src/net/MultiplayerHUD.ts`):
 * - Properly sized fit-content status dock (never clips/overflows children at any name length!)
 * - Live glowing connection status dot + online player count & ping
 * - One-click Server switcher (SV1 / SV2)
 * - Compact avatar + ellipsized display name pill -> opens Account/Profile
 * - Collapsible glassmorphic live chat panel with unread indicator & quick emotes
 */
export class MultiplayerHUD {
  public readonly root: HTMLDivElement;
  private statusDot: HTMLSpanElement;
  private statusText: HTMLSpanElement;
  private serverBtn: HTMLButtonElement;
  private nameBtn: HTMLButtonElement;
  private avatarThumb: HTMLSpanElement;
  private nameText: HTMLSpanElement;
  private chatToggleBtn: HTMLButtonElement;
  private chatUnreadDot: HTMLSpanElement;
  private chatBox: HTMLDivElement;
  private chatFeed: HTMLDivElement;
  private chatInput: HTMLInputElement;
  private chatOpen = false;
  private unreadCount = 0;
  private messages: MultiplayerChatMessage[] = [];

  public onOpenAccount?: () => void;
  public getAvatarUrl?: () => string | null;
  public isSignedIn?: () => boolean;

  constructor(private client: MultiplayerClient) {
    this.root = document.createElement('div');
    this.root.className = 'mp-hud-root';

    // 1. Collapsible Glassmorphic Chat Panel
    this.chatBox = document.createElement('div');
    this.chatBox.className = 'mp-chat-panel';

    const chatHead = document.createElement('div');
    chatHead.className = 'mp-chat-head';
    const chatTitle = document.createElement('span');
    chatTitle.textContent = '💬 Trò chuyện trực tuyến';
    const chatCloseBtn = document.createElement('button');
    chatCloseBtn.type = 'button';
    chatCloseBtn.className = 'mp-chat-close';
    chatCloseBtn.textContent = '✕';
    chatCloseBtn.title = 'Thu gọn khung chat';
    chatCloseBtn.addEventListener('click', () => {
      chatCloseBtn.blur();
      this.toggleChat(false);
    });
    chatHead.append(chatTitle, chatCloseBtn);

    this.chatFeed = document.createElement('div');
    this.chatFeed.className = 'mp-chat-feed';

    const quickRow = document.createElement('div');
    quickRow.className = 'mp-quick-row';
    for (const q of ['👋 Chào bạn!', '🎣 Cá cắn!', '🌾 Vào nông trại!', '⛵ Đua thuyền!']) {
      const qb = document.createElement('button');
      qb.type = 'button';
      qb.className = 'mp-quick-chip';
      qb.textContent = q;
      qb.addEventListener('click', () => {
        this.client.sendChat(q);
        qb.blur();
      });
      quickRow.appendChild(qb);
    }

    const inputRow = document.createElement('form');
    inputRow.className = 'mp-input-row';
    this.chatInput = document.createElement('input');
    this.chatInput.type = 'text';
    this.chatInput.className = 'mp-chat-input';
    this.chatInput.maxLength = 90;
    this.chatInput.placeholder = 'Nhập tin nhắn... (Enter gửi)';

    const sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.className = 'mp-chat-send';
    sendBtn.textContent = 'Gửi';

    inputRow.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = this.chatInput.value.trim();
      if (val) {
        this.client.sendChat(val);
        this.chatInput.value = '';
      }
      this.chatInput.blur();
    });
    inputRow.append(this.chatInput, sendBtn);
    this.chatBox.append(chatHead, this.chatFeed, quickRow, inputRow);

    // 2. Unified Bottom-Left Multiplayer Status Bar Pill (fit-content, zero overflow!)
    const bar = document.createElement('div');
    bar.className = 'mp-bar';

    const statusWrap = document.createElement('span');
    statusWrap.className = 'mp-status-wrap';
    this.statusDot = document.createElement('span');
    this.statusDot.className = 'mp-status-dot online';
    this.statusText = document.createElement('span');
    this.statusText.className = 'mp-status-text';
    statusWrap.append(this.statusDot, this.statusText);

    const sep1 = document.createElement('span');
    sep1.className = 'mp-bar-sep';

    this.serverBtn = document.createElement('button');
    this.serverBtn.type = 'button';
    this.serverBtn.className = 'mp-server-pill';
    this.serverBtn.addEventListener('click', () => {
      this.serverBtn.blur();
      const idx = MULTIPLAYER_SERVERS.findIndex((s) => s.id === this.client.activeServerId);
      const next = MULTIPLAYER_SERVERS[(idx + 1) % MULTIPLAYER_SERVERS.length];
      const res = this.client.switchServer(next.id);
      this.pushChatMessage({
        playerId: 'system',
        name: '🌐 Server',
        text: res.message,
        ts: Date.now(),
        isSystem: true
      });
      this.syncStatus();
    });

    this.nameBtn = document.createElement('button');
    this.nameBtn.type = 'button';
    this.nameBtn.className = 'mp-user-pill';
    this.nameBtn.title = 'Mở Hồ Sơ, Ảnh Đại Diện & Tài Khoản Supabase';

    this.avatarThumb = document.createElement('span');
    this.avatarThumb.className = 'mp-user-avatar';

    this.nameText = document.createElement('span');
    this.nameText.className = 'mp-user-name';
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

    this.chatToggleBtn = document.createElement('button');
    this.chatToggleBtn.type = 'button';
    this.chatToggleBtn.className = 'mp-chat-btn';
    const chatLabel = document.createElement('span');
    chatLabel.textContent = '💬 Chat';
    this.chatUnreadDot = document.createElement('span');
    this.chatUnreadDot.className = 'mp-unread-badge';
    this.chatUnreadDot.style.display = 'none';
    this.chatToggleBtn.append(chatLabel, this.chatUnreadDot);
    this.chatToggleBtn.addEventListener('click', () => {
      this.chatToggleBtn.blur();
      this.toggleChat();
    });

    bar.append(statusWrap, sep1, this.serverBtn, this.nameBtn, this.chatToggleBtn);

    this.root.append(this.chatBox, bar);
    document.body.appendChild(this.root);

    this.syncStatus();
  }

  public isTyping(): boolean {
    return document.activeElement === this.chatInput;
  }

  public toggleChat(force?: boolean): void {
    this.chatOpen = force !== undefined ? force : !this.chatOpen;
    this.chatBox.classList.toggle('open', this.chatOpen);
    this.chatToggleBtn.classList.toggle('active', this.chatOpen);
    if (this.chatOpen) {
      this.unreadCount = 0;
      this.syncUnreadBadge();
      this.chatInput.focus();
    } else {
      this.chatInput.blur();
    }
  }

  private syncUnreadBadge(): void {
    if (this.unreadCount > 0 && !this.chatOpen) {
      this.chatUnreadDot.textContent = this.unreadCount > 9 ? '9+' : String(this.unreadCount);
      this.chatUnreadDot.style.display = 'inline-flex';
    } else {
      this.chatUnreadDot.style.display = 'none';
    }
  }

  public syncStatus(): void {
    const count = this.client.getOnlineCount();
    const mode = this.client.connectionMode;
    this.statusDot.className =
      mode === 'cloudflare-ws'
        ? 'mp-status-dot online'
        : mode === 'connecting'
          ? 'mp-status-dot connecting'
          : 'mp-status-dot local';

    const modeLabel =
      mode === 'cloudflare-ws'
        ? this.client.pingMs !== null
          ? `${this.client.pingMs}ms`
          : 'Live'
        : mode === 'connecting'
          ? '...'
          : 'Local';
    this.statusText.textContent = `${count} online · ${modeLabel}`;

    const sv = this.client.getActiveServer();
    this.serverBtn.textContent = `🌐 ${sv.shortLabel}`;
    this.serverBtn.title = `${sv.label} · Click để chuyển Server`;

    const av = this.getAvatarUrl?.() ?? null;
    if (av) {
      if (this.avatarThumb.dataset.av !== av) {
        this.avatarThumb.dataset.av = av;
        this.avatarThumb.innerHTML = '';
        const img = document.createElement('img');
        img.src = av;
        img.alt = '';
        this.avatarThumb.appendChild(img);
      }
    } else {
      const tag = this.isSignedIn?.() ? 'cloud' : 'guest';
      if (this.avatarThumb.dataset.av !== tag) {
        this.avatarThumb.dataset.av = tag;
        this.avatarThumb.textContent = tag === 'cloud' ? '☁️' : '👤';
      }
    }
    this.nameText.textContent = this.client.playerName;
  }

  public pushChatMessage(msg: MultiplayerChatMessage): void {
    this.messages.push(msg);
    if (this.messages.length > 24) this.messages.shift();
    this.renderFeed();
    if (!this.chatOpen) {
      this.unreadCount += 1;
      this.syncUnreadBadge();
    }
  }

  private renderFeed(): void {
    this.chatFeed.innerHTML = '';
    if (this.messages.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mp-chat-empty';
      empty.textContent = 'Chưa có tin nhắn — gửi lời chào đến mọi người nhé!';
      this.chatFeed.appendChild(empty);
      return;
    }
    for (const m of this.messages.slice(-10)) {
      const row = document.createElement('div');
      row.className = m.isSystem ? 'mp-chat-row system' : 'mp-chat-row';
      const strong = document.createElement('strong');
      strong.className = m.playerId === this.client.selfId ? 'self' : 'other';
      strong.textContent = `${m.name}: `;
      row.append(strong, document.createTextNode(m.text));
      this.chatFeed.appendChild(row);
    }
    this.chatFeed.scrollTop = this.chatFeed.scrollHeight;
  }
}
