import { SaveState } from '../types';
import { MultiplayerClient } from '../net/MultiplayerClient';
import { SupabaseService } from '../net/SupabaseService';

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
  <!-- Golden Wooden Wardrobe Cabinet -->
  <rect x="11" y="13" width="42" height="44" rx="6" fill="url(#cabGrad)" stroke="#9e5415" stroke-width="2.5"/>
  <line x1="32" y1="15" x2="32" y2="55" stroke="#b3651d" stroke-width="2"/>
  <!-- Hanger hook at top -->
  <path d="M32 6 C35 6, 36 9, 32 11 L32 13" fill="none" stroke="#fff7d6" stroke-width="2.8" stroke-linecap="round"/>
  <!-- Crisp White T-Shirt overlaid -->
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
  <!-- Mast & Sail -->
  <line x1="31" y1="10" x2="31" y2="39" stroke="#7a461c" stroke-width="3" stroke-linecap="round"/>
  <path d="M33 12 L50 34 L33 34 Z" fill="url(#sailGrad)" stroke="#9e5415" stroke-width="2" stroke-linejoin="round"/>
  <path d="M29 17 L17 34 L29 34 Z" fill="#fef3c7" stroke="#9e5415" stroke-width="1.8" stroke-linejoin="round"/>
  <!-- Wooden Boat Hull -->
  <path d="M10 38 L54 38 L48 49 Q32 54 16 49 Z" fill="url(#boatHullGrad)" stroke="#7c1d13" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M11 38 L53 38" stroke="#fff7ed" stroke-width="3" stroke-linecap="round"/>
  <!-- Water Ripples -->
  <path d="M9 55 Q18 51 27 55 T45 55 T56 55" fill="none" stroke="#7dd3fc" stroke-width="2.6" stroke-linecap="round"/>
</svg>`;

const WIFI_ICON_SVG = `
<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#4ade80" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
  <path d="M5 12.55a11 11 0 0 1 14.08 0"/>
  <path d="M1.42 9a16 16 0 0 1 21.16 0"/>
  <path d="M8.53 16.11a6 6 0 0 1 6.95 0"/>
  <circle cx="12" cy="19.5" r="1.2" fill="#4ade80"/>
</svg>`;

const GEAR_ICON_SVG = `
<svg viewBox="0 0 24 24" width="26" height="26" fill="#ffffff" stroke="rgba(15,23,42,0.25)" stroke-width="0.6">
  <path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.04 7.04 0 0 0-1.62-.94l-.36-2.54a.5.5 0 0 0-.49-.42h-3.84a.5.5 0 0 0-.49.42l-.36 2.54c-.59.24-1.13.56-1.62.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.4.3.6.22l2.39-.96c.49.38 1.03.7 1.62.94l.36 2.54c.05.24.25.42.49.42h3.84c.24 0 .44-.18.49-.42l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.09.47 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z"/>
</svg>`;

/**
 * Clean, modern glassmorphic Player Profile HUD (`src/ui/PlayerProfileHUD.ts`):
 * - Top-Left: Player Profile Card (Avatar, Display Name, Level & glowing EXP bar)
 * - Mid-Left: Quick `TỦ ĐỒ (C) / TRANG PHỤC` frosted glass icon button
 * - Top-Right (below toolbar): Live Wi-Fi Ping badge + circular Settings (`⚙️`) button
 */
export class PlayerProfileHUD {
  public readonly root: HTMLDivElement;
  private avatarBox: HTMLDivElement;
  private nameEl: HTMLDivElement;
  private levelEl: HTMLDivElement;
  private expFillEl: HTMLDivElement;
  private pingTextEl: HTMLSpanElement;
  private cameraModeBtn: HTMLButtonElement;

  constructor(
    private mpClient: MultiplayerClient,
    private supabase: SupabaseService,
    private getSaveState: () => SaveState,
    private onOpenAccount: () => void,
    private onToggleWardrobe: () => void,
    private onToggleVehicles?: () => void,
    private onCycleCameraView?: () => void
  ) {
    this.root = document.createElement('div');
    this.root.className = 'player-hud-layer';

    // 1. Top-Left Frosted-Glass Player Profile Card
    const profileCard = document.createElement('button');
    profileCard.type = 'button';
    profileCard.className = 'player-profile-card';
    profileCard.title = 'Mở Hồ Sơ, Đổi Tên, Ảnh Đại Diện & Bảng Xếp Hạng';
    profileCard.addEventListener('click', () => {
      profileCard.blur();
      this.onOpenAccount();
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

    // 3. Top-Right (below toolbar): Camera View Switcher + Live Wi-Fi Ping + Circular Settings Gear
    const rightRow = document.createElement('div');
    rightRow.className = 'right-status-row';

    this.cameraModeBtn = document.createElement('button');
    this.cameraModeBtn.type = 'button';
    this.cameraModeBtn.className = 'ping-badge';
    this.cameraModeBtn.style.cssText =
      'cursor:pointer;border:1px solid rgba(255,255,255,0.28);color:#f8fafc;font-weight:700;padding:5px 11px;gap:5px;transition:transform 0.12s ease,background 0.15s ease;';
    this.cameraModeBtn.textContent = '🎥 Góc 3 (G)';
    this.cameraModeBtn.title = 'Đổi góc nhìn Thứ 3 / Thứ 1 / Thứ 2 (Phím G)';
    this.cameraModeBtn.addEventListener('click', () => {
      this.cameraModeBtn.blur();
      this.onCycleCameraView?.();
    });

    const pingBadge = document.createElement('div');
    pingBadge.className = 'ping-badge';
    pingBadge.innerHTML = WIFI_ICON_SVG;
    this.pingTextEl = document.createElement('span');
    this.pingTextEl.textContent = 'Live';
    pingBadge.appendChild(this.pingTextEl);

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'settings-gear-btn';
    settingsBtn.title = 'Tài khoản, Lưu trữ Supabase & Cài đặt';
    settingsBtn.innerHTML = GEAR_ICON_SVG;
    settingsBtn.addEventListener('click', () => {
      settingsBtn.blur();
      this.onOpenAccount();
    });

    rightRow.append(this.cameraModeBtn, pingBadge, settingsBtn);

    this.root.append(profileCard, leftQuickStack, rightRow);
    document.body.appendChild(this.root);

    this.sync();
  }

  public setCameraModeLabel(mode: 'first' | 'second' | 'third'): void {
    if (mode === 'first') {
      this.cameraModeBtn.textContent = '👁️ Góc 1 (G)';
      this.cameraModeBtn.style.background = 'rgba(14, 165, 233, 0.78)';
    } else if (mode === 'second') {
      this.cameraModeBtn.textContent = '🤳 Góc 2 (G)';
      this.cameraModeBtn.style.background = 'rgba(168, 85, 247, 0.78)';
    } else {
      this.cameraModeBtn.textContent = '🎥 Góc 3 (G)';
      this.cameraModeBtn.style.background = '';
    }
  }

  public sync(): void {
    const save = this.getSaveState();
    const discovered = Object.values(save.records).filter((r) => r.count > 0).length;
    // Level & EXP smoothly grow with total catches + discovered species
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
      this.pingTextEl.textContent =
        this.mpClient.pingMs !== null ? `${this.mpClient.pingMs}ms` : 'Live';
    } else if (this.mpClient.connectionMode === 'connecting') {
      this.pingTextEl.textContent = '...';
    } else {
      this.pingTextEl.textContent = 'Local';
    }
  }
}
