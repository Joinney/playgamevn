import { SaveState, TimeOfDay, WeatherMode } from '../types';
import { MultiplayerClient } from '../net/MultiplayerClient';
import { SupabaseService } from '../net/SupabaseService';

export interface SettingsMenuHooks {
  getState: () => {
    discovered: number;
    totalSpecies: number;
    tod: TimeOfDay;
    weather: WeatherMode;
    muted: boolean;
    cameraMode: 'first' | 'second' | 'third';
  };
  onOpenJournal: () => void;
  onCycleTimeOfDay: () => void;
  onToggleWeather: () => void;
  onToggleMute: () => void;
  onCycleCameraView: () => void;
  onOpenAccount: () => void;
}

const DEFAULT_AVATAR_SVG = `
<svg viewBox="0 0 80 80" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgAv" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#8ab8c9"/>
      <stop offset="100%" stop-color="#5d8fa3"/>
    </linearGradient>
  </defs>
  <rect width="80" height="80" fill="url(#bgAv)"/>
  <!-- Shoulders / White Long-Sleeve Crewneck Shirt -->
  <path d="M16 80 C18 62, 62 62, 64 80 Z" fill="#f2f4f6"/>
  <path d="M33 72 L38 74 L43 71 L47 73" fill="none" stroke="#64748b" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  <!-- Strap -->
  <path d="M25 65 L35 80" stroke="#9e8f77" stroke-width="5" stroke-linecap="round"/>
  <!-- Neck & Face -->
  <rect x="35" y="54" width="10" height="10" rx="4" fill="#eac4a0"/>
  <ellipse cx="40" cy="41" rx="16" ry="17" fill="#f3cfa9"/>
  <!-- Hair bangs -->
  <path d="M22 36 C21 20, 59 20, 58 36 L54 31 L48 35 L42 29 L36 35 L30 30 L24 35 Z" fill="#181c20"/>
  <!-- Backward Matte-Black Snapback Cap -->
  <path d="M22 29 C22 12, 58 12, 58 29 Z" fill="#2b1619"/>
  <rect x="31" y="22" width="18" height="6" rx="3" fill="#14171c"/>
  <rect x="33" y="24" width="14" height="3" rx="1.5" fill="#252a32"/>
  <!-- Eyes & Smile -->
  <ellipse cx="33" cy="42" rx="3.2" ry="3.5" fill="#2c1912"/>
  <circle cx="34" cy="41" r="1.1" fill="#ffffff"/>
  <ellipse cx="47" cy="42" rx="3.2" ry="3.5" fill="#2c1912"/>
  <circle cx="48" cy="41" r="1.1" fill="#ffffff"/>
  <path d="M36 50 Q40 53 44 50" fill="none" stroke="#6b422d" stroke-width="2" stroke-linecap="round"/>
</svg>`;

const WARDROBE_ICON_SVG = `
<svg viewBox="0 0 64 64" width="52" height="52" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="cabGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f7b955"/>
      <stop offset="100%" stop-color="#d9822b"/>
    </linearGradient>
  </defs>
  <rect x="11" y="13" width="42" height="44" rx="6" fill="url(#cabGrad)" stroke="#9e5415" stroke-width="2.5"/>
  <line x1="32" y1="15" x2="32" y2="55" stroke="#b3651d" stroke-width="2"/>
  <path d="M32 6 C35 6, 36 9, 32 11 L32 13" fill="none" stroke="#fff7d6" stroke-width="2.8" stroke-linecap="round"/>
  <path d="M23 19 L41 19 L49 27 L43 32 L40 29 L40 48 L24 48 L24 29 L21 32 L15 27 Z"
        fill="#fffaf0" stroke="#9e5415" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M28 19 Q32 24 36 19" fill="none" stroke="#d9822b" stroke-width="2"/>
</svg>`;

const VEHICLE_ICON_SVG = `
<svg viewBox="0 0 64 64" width="52" height="52" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="boatHullGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#e55a47"/>
      <stop offset="100%" stop-color="#b22f22"/>
    </linearGradient>
    <linearGradient id="sailGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fffdf5"/>
      <stop offset="100%" stop-color="#fde6b4"/>
    </linearGradient>
  </defs>
  <line x1="31" y1="10" x2="31" y2="39" stroke="#7a461c" stroke-width="3" stroke-linecap="round"/>
  <path d="M33 12 L50 34 L33 34 Z" fill="url(#sailGrad)" stroke="#9e5415" stroke-width="2" stroke-linejoin="round"/>
  <path d="M29 17 L17 34 L29 34 Z" fill="#fef3c7" stroke="#9e5415" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M10 38 L54 38 L48 49 Q32 54 16 49 Z" fill="url(#boatHullGrad)" stroke="#7c1d13" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M11 38 L53 38" stroke="#fff7ed" stroke-width="3" stroke-linecap="round"/>
  <path d="M9 55 Q18 51 27 55 T45 55 T56 55" fill="none" stroke="#7dd3fc" stroke-width="2.6" stroke-linecap="round"/>
</svg>`;

const WIFI_ICON_SVG = `
<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#4ade80" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
  <path d="M5 12.55a11 11 0 0 1 14.08 0"/>
  <path d="M1.42 9a16 16 0 0 1 21.16 0"/>
  <path d="M8.53 16.11a6 6 0 0 1 6.95 0"/>
  <circle cx="12" cy="19.5" r="1.2" fill="#4ade80"/>
</svg>`;

const GEAR_ICON_SVG = `
<svg viewBox="0 0 24 24" width="26" height="26" fill="#ffffff" stroke="rgba(15,23,42,0.25)" stroke-width="0.6">
  <path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.04 7.04 0 0 0-1.62-.94l-.36-2.54a.5.5 0 0 0-.49-.42h-3.84a.5.5 0 0 0-.49.42l-.36 2.54c-.59.24-1.13.56-1.62.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.4.3.6.22l2.39-.96c.49.38 1.03.7 1.62.94l.36 2.54c.05.24.25.42.49.42h3.84c.24 0 .44-.18.49-.42l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.09.47 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z"/>
</svg>`;

const TOD_VN: Record<TimeOfDay, string> = {
  midday: '☀️ Ban trưa',
  golden: '🌅 Hoàng hôn',
  starlight: '🌙 Đêm sao',
  dawn: '🌤️ Bình minh'
};

/**
 * Clean, modern glassmorphic Player Profile HUD (`src/ui/PlayerProfileHUD.ts`):
 * - Top-Left: Player Profile Card (Avatar, Display Name, Level & glowing EXP bar)
 * - Mid-Left: Quick `TỦ ĐỒ (C) / TRANG PHỤC` & `GARA (V) / PHƯƠNG TIỆN` buttons
 * - Top-Right: Ultra-clean circular Settings (`⚙️`) button consolidating Ping, Field Journal,
 *   Camera View (1st/2nd/3rd), Time of Day, Weather, Audio & Cloud Account inside one sleek popover!
 */
export class PlayerProfileHUD {
  public readonly root: HTMLDivElement;
  private avatarBox: HTMLDivElement;
  private nameEl: HTMLDivElement;
  private levelEl: HTMLDivElement;
  private expFillEl: HTMLDivElement;
  private settingsBtn: HTMLButtonElement;
  private settingsMenu: HTMLDivElement;
  private settingsOpen = false;
  private settingsHooks?: SettingsMenuHooks;

  // Dynamic value nodes inside Settings popover
  private popPingEl!: HTMLSpanElement;
  private popJournalEl!: HTMLSpanElement;
  private popCameraEl!: HTMLSpanElement;
  private popTodEl!: HTMLSpanElement;
  private popWeatherEl!: HTMLSpanElement;
  private popAudioEl!: HTMLSpanElement;
  private popAccountEl!: HTMLSpanElement;

  constructor(
    private mpClient: MultiplayerClient,
    private supabase: SupabaseService,
    private getSaveState: () => SaveState,
    private onOpenProfile: () => void,
    private onToggleWardrobe: () => void,
    private onToggleVehicles?: () => void,
    settingsHooks?: SettingsMenuHooks
  ) {
    this.settingsHooks = settingsHooks;
    this.root = document.createElement('div');
    this.root.className = 'player-hud-layer';

    // 1. Top-Left Frosted-Glass Player Profile Card
    const profileCard = document.createElement('button');
    profileCard.type = 'button';
    profileCard.className = 'player-profile-card';
    profileCard.title = 'Mở Hồ Sơ, Đổi Tên, Ảnh Đại Diện & Bảng Xếp Hạng';
    profileCard.addEventListener('click', () => {
      profileCard.blur();
      this.closeSettings();
      this.onOpenProfile();
    });

    this.avatarBox = document.createElement('div');
    this.avatarBox.className = 'player-profile-avatar';

    const infoCol = document.createElement('div');
    infoCol.className = 'player-profile-info';

    this.nameEl = document.createElement('div');
    this.nameEl.className = 'player-profile-name';

    this.levelEl = document.createElement('div');
    this.levelEl.className = 'player-profile-level';

    const expTrack = document.createElement('div');
    expTrack.className = 'player-exp-track';

    this.expFillEl = document.createElement('div');
    this.expFillEl.className = 'player-exp-fill';

    const expLabel = document.createElement('span');
    expLabel.className = 'player-exp-label';
    expLabel.textContent = 'EXP';

    expTrack.append(this.expFillEl, expLabel);
    infoCol.append(this.nameEl, this.levelEl, expTrack);
    profileCard.append(this.avatarBox, infoCol);

    // 2. Mid-Left Quick Buttons Stack (`TRANG PHỤC` + `PHƯƠNG TIỆN`)
    const leftQuickStack = document.createElement('div');
    leftQuickStack.className = 'left-quick-stack';

    const wardrobeWrap = document.createElement('button');
    wardrobeWrap.type = 'button';
    wardrobeWrap.className = 'wardrobe-quick-btn';
    wardrobeWrap.title = 'Mở Tủ Đồ Trang Phục (Phím C)';
    wardrobeWrap.addEventListener('click', () => {
      wardrobeWrap.blur();
      this.closeSettings();
      this.onToggleWardrobe();
    });

    const wardrobeTile = document.createElement('div');
    wardrobeTile.className = 'wardrobe-quick-tile';
    wardrobeTile.innerHTML = `${WARDROBE_ICON_SVG}<span class="wardrobe-quick-inner">TỦ ĐỒ (C)</span>`;

    const wardrobeCaption = document.createElement('div');
    wardrobeCaption.className = 'wardrobe-quick-caption';
    wardrobeCaption.textContent = 'TRANG PHỤC';

    wardrobeWrap.append(wardrobeTile, wardrobeCaption);

    const vehicleWrap = document.createElement('button');
    vehicleWrap.type = 'button';
    vehicleWrap.className = 'wardrobe-quick-btn';
    vehicleWrap.title = 'Mở Phương Tiện / Thuyền (Phím V)';
    vehicleWrap.addEventListener('click', () => {
      vehicleWrap.blur();
      this.closeSettings();
      this.onToggleVehicles?.();
    });

    const vehicleTile = document.createElement('div');
    vehicleTile.className = 'wardrobe-quick-tile';
    vehicleTile.innerHTML = `${VEHICLE_ICON_SVG}<span class="wardrobe-quick-inner">GARA (V)</span>`;

    const vehicleCaption = document.createElement('div');
    vehicleCaption.className = 'wardrobe-quick-caption';
    vehicleCaption.textContent = 'PHƯƠNG TIỆN';

    vehicleWrap.append(vehicleTile, vehicleCaption);
    leftQuickStack.append(wardrobeWrap, vehicleWrap);

    // 3. Top-Right Minimal Corner: Single Circular Settings Gear + Consolidated Settings Popover!
    const rightRow = document.createElement('div');
    rightRow.className = 'right-status-row';

    this.settingsBtn = document.createElement('button');
    this.settingsBtn.type = 'button';
    this.settingsBtn.className = 'settings-gear-btn';
    this.settingsBtn.title = 'Cài đặt, Góc nhìn, Thời tiết, Sổ tay & Tài khoản';
    this.settingsBtn.innerHTML = GEAR_ICON_SVG;
    this.settingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.settingsBtn.blur();
      this.toggleSettings();
    });

    this.settingsMenu = this.buildSettingsPopover();
    rightRow.append(this.settingsBtn, this.settingsMenu);

    // Clicking anywhere outside closes the Settings popover cleanly
    window.addEventListener('pointerdown', (e) => {
      if (!this.settingsOpen) return;
      const target = e.target as Node | null;
      if (target && !rightRow.contains(target)) {
        this.closeSettings();
      }
    });

    this.root.append(profileCard, leftQuickStack, rightRow);
    document.body.appendChild(this.root);

    this.sync();
  }

  private buildSettingsPopover(): HTMLDivElement {
    const pop = document.createElement('div');
    pop.className = 'settings-popover';

    // Header + Live Connection Ping
    const head = document.createElement('div');
    head.className = 'settings-pop-head';
    const title = document.createElement('span');
    title.textContent = '⚙️ Cài Đặt';
    const pingPill = document.createElement('span');
    pingPill.className = 'settings-pop-ping';
    pingPill.innerHTML = WIFI_ICON_SVG;
    this.popPingEl = document.createElement('span');
    this.popPingEl.textContent = 'Live';
    pingPill.appendChild(this.popPingEl);
    head.append(title, pingPill);
    pop.appendChild(head);

    const makeRow = (
      icon: string,
      label: string,
      shortcut: string,
      onClick: () => void
    ): HTMLSpanElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'settings-pop-item';
      const left = document.createElement('span');
      left.className = 'settings-pop-left';
      left.innerHTML = `<span class="settings-pop-ico">${icon}</span><span>${label}${
        shortcut ? ` <kbd>${shortcut}</kbd>` : ''
      }</span>`;
      const badge = document.createElement('span');
      badge.className = 'settings-pop-val';
      btn.append(left, badge);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        onClick();
        this.sync();
      });
      pop.appendChild(btn);
      return badge;
    };

    this.popJournalEl = makeRow('📖', 'Sổ Tay Loài Cá', 'J', () => {
      this.closeSettings();
      this.settingsHooks?.onOpenJournal();
    });

    this.popCameraEl = makeRow('🎥', 'Góc Nhìn Camera', 'G', () => {
      this.settingsHooks?.onCycleCameraView();
    });

    this.popTodEl = makeRow('☀️', 'Thời Gian', 'T', () => {
      this.settingsHooks?.onCycleTimeOfDay();
    });

    this.popWeatherEl = makeRow('☁️', 'Thời Tiết', 'V', () => {
      this.settingsHooks?.onToggleWeather();
    });

    this.popAudioEl = makeRow('🔊', 'Âm Thanh', 'M', () => {
      this.settingsHooks?.onToggleMute();
    });

    const div = document.createElement('div');
    div.className = 'settings-pop-divider';
    pop.appendChild(div);

    this.popAccountEl = makeRow('👤', 'Tài Khoản & Xếp Hạng', '', () => {
      this.closeSettings();
      this.settingsHooks?.onOpenAccount();
    });

    return pop;
  }

  public isSettingsOpen(): boolean {
    return this.settingsOpen;
  }

  public toggleSettings(force?: boolean): void {
    const next = force !== undefined ? force : !this.settingsOpen;
    this.settingsOpen = next;
    this.settingsMenu.classList.toggle('open', next);
    this.settingsBtn.classList.toggle('active', next);
    if (next) this.sync();
  }

  public closeSettings(): void {
    if (!this.settingsOpen) return;
    this.toggleSettings(false);
  }

  public setCameraModeLabel(_mode: 'first' | 'second' | 'third'): void {
    this.sync();
  }

  public sync(): void {
    const save = this.getSaveState();
    const discovered = Object.values(save.records).filter((r) => r.count > 0).length;
    const totalXp = save.totalCaught * 35 + discovered * 50;
    const xpPerLevel = 150;
    const level = 1 + Math.floor(totalXp / xpPerLevel);
    const pct = Math.max(8, Math.min(100, Math.round(((totalXp % xpPerLevel) / xpPerLevel) * 100)));

    this.nameEl.textContent = this.mpClient.playerName;
    this.levelEl.textContent = `Lv. ${level}`;
    this.expFillEl.style.width = `${pct}%`;

    const av = this.supabase.getAvatarUrl();
    if (av) {
      if (this.avatarBox.dataset.av !== av) {
        this.avatarBox.dataset.av = av;
        this.avatarBox.innerHTML = '';
        const img = document.createElement('img');
        img.src = av;
        img.alt = 'Avatar';
        img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
        this.avatarBox.appendChild(img);
      }
    } else if (this.avatarBox.dataset.av !== 'default') {
      this.avatarBox.dataset.av = 'default';
      this.avatarBox.innerHTML = DEFAULT_AVATAR_SVG;
    }

    if (this.mpClient.connectionMode === 'cloudflare-ws') {
      this.popPingEl.textContent =
        this.mpClient.pingMs !== null ? `${this.mpClient.pingMs}ms` : 'Live';
    } else if (this.mpClient.connectionMode === 'connecting') {
      this.popPingEl.textContent = '...';
    } else {
      this.popPingEl.textContent = 'Local';
    }

    if (this.settingsHooks) {
      const st = this.settingsHooks.getState();
      this.popJournalEl.textContent = `${st.discovered}/${st.totalSpecies}`;
      this.popCameraEl.textContent =
        st.cameraMode === 'first'
          ? '👁️ Góc 1'
          : st.cameraMode === 'second'
            ? '🤳 Góc 2'
            : '🎥 Góc 3';
      this.popTodEl.textContent = TOD_VN[st.tod];
      this.popWeatherEl.textContent = st.weather === 'rain' ? '🌧️ Mưa nhẹ' : '🌤️ Quang đãng';
      this.popAudioEl.textContent = st.muted ? '🔇 Tắt' : '🔊 Đang bật';
      this.popAudioEl.classList.toggle('is-muted', st.muted);
    }

    this.popAccountEl.textContent = this.supabase.user ? 'Cloud ✓' : 'Đăng nhập';
  }
}
