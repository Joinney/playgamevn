import { LURE_CATALOG, SKIFF_COLORWAYS, SPECIES_CATALOG } from '../data/catalog';
import { MultiplayerClient } from '../net/MultiplayerClient';
import { SupabaseService } from '../net/SupabaseService';
import { SaveState } from '../types';

const DEFAULT_PROFILE_AVATAR_SVG = `
<svg viewBox="0 0 80 80" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgAvModal" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#8ec5d9"/>
      <stop offset="100%" stop-color="#5d94ab"/>
    </linearGradient>
  </defs>
  <rect width="80" height="80" fill="url(#bgAvModal)"/>
  <path d="M16 80 C18 62, 62 62, 64 80 Z" fill="#f2f4f6"/>
  <path d="M31 64 L40 73 L49 64" fill="none" stroke="#22b8aa" stroke-width="4" stroke-linecap="round"/>
  <path d="M25 65 L35 80" stroke="#b9a58c" stroke-width="5" stroke-linecap="round"/>
  <rect x="35" y="54" width="10" height="10" rx="4" fill="#eac4a0"/>
  <ellipse cx="40" cy="41" rx="16" ry="17" fill="#f3cfa9"/>
  <path d="M22 36 C21 20, 59 20, 58 36 L54 31 L48 35 L42 29 L36 35 L30 30 L24 35 Z" fill="#1e2226"/>
  <path d="M22 29 C22 12, 58 12, 58 29 Z" fill="#dc2c24"/>
  <rect x="31" y="22" width="18" height="6" rx="3" fill="#1c1f24"/>
  <rect x="33" y="24" width="14" height="3" rx="1.5" fill="#dc2c24"/>
  <ellipse cx="33" cy="42" rx="3.2" ry="3.5" fill="#2c1912"/>
  <circle cx="34" cy="41" r="1.1" fill="#ffffff"/>
  <ellipse cx="47" cy="42" rx="3.2" ry="3.5" fill="#2c1912"/>
  <circle cx="48" cy="41" r="1.1" fill="#ffffff"/>
  <path d="M36 50 Q40 53 44 50" fill="none" stroke="#6b422d" stroke-width="2" stroke-linecap="round"/>
</svg>`;

function getAnglerTitle(level: number, discovered: number): { title: string; unlocked: number } {
  let unlocked = 1;
  if (level >= 2) unlocked++;
  if (level >= 4) unlocked++;
  if (level >= 7) unlocked++;
  if (level >= 10) unlocked++;
  if (discovered >= 5) unlocked++;
  if (discovered >= 12) unlocked++;
  if (discovered >= 20) unlocked++;
  if (discovered >= 30) unlocked++;
  if (discovered >= 36) unlocked++;

  if (discovered >= 25 || level >= 12) return { title: 'HUYỀN THOẠI ĐẠI DƯƠNG', unlocked };
  if (discovered >= 15 || level >= 8) return { title: 'BẬC THẦY SĂN CÁ', unlocked };
  if (discovered >= 8 || level >= 5) return { title: 'CAO THỦ HỒ SANCTUARY', unlocked };
  if (discovered >= 3 || level >= 2) return { title: 'NGƯ PHỦ TÀI NĂNG', unlocked };
  return { title: 'NGƯỜI DÙNG TẬP SỰ', unlocked };
}

/**
 * Sky-Blue 3-Column "HỒ SƠ NGƯỜI DÙNG" Modal (`src/ui/ProfileModal.ts`) matching Image 1:
 * - Left: Circular Avatar + Upload Photo + Name + Title + Level/EXP bar + UID copy
 * - Center: Personal Stats (Total Caught, Biggest Fish Record, Journal %, Titles)
 * - Right: Equipped Rod, Lure, Skiff & Power/Luck Stats
 * - Bottom: Đổi Tên · Tài Khoản & BXH (Supabase) · Khoe Thành Tích (Live Chat)
 */
export class ProfileModal {
  public readonly overlay: HTMLDivElement;
  private panel: HTMLDivElement;
  private open = false;

  constructor(
    private mpClient: MultiplayerClient,
    private supabase: SupabaseService,
    private getSaveState: () => SaveState,
    private onOpenAccount: () => void,
    private onProfileUpdated: () => void,
    private showToast: (msg: string) => void
  ) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'profile-modal-overlay';

    this.panel = document.createElement('div');
    this.panel.className = 'profile-modal-panel';

    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });

    this.overlay.appendChild(this.panel);
    document.body.appendChild(this.overlay);
  }

  public isOpen(): boolean {
    return this.open;
  }

  public toggle(force?: boolean): void {
    const next = force !== undefined ? force : !this.open;
    if (next) this.show();
    else this.close();
  }

  public show(): void {
    this.open = true;
    this.overlay.classList.add('open');
    this.render();
  }

  public close(): void {
    this.open = false;
    this.overlay.classList.remove('open');
  }

  private computeUid(): string {
    const raw = this.supabase.user?.id || this.mpClient.selfId;
    let hash = 10023485;
    for (let i = 0; i < raw.length; i++) {
      hash = (hash * 31 + raw.charCodeAt(i)) % 90000000;
    }
    return String(10000000 + Math.abs(hash));
  }

  private render(): void {
    const save = this.getSaveState();
    const totalSpecies = SPECIES_CATALOG.length;
    const discovered = Object.values(save.records).filter((r) => r.count > 0).length;
    const pctSpecies = Math.round((discovered / Math.max(1, totalSpecies)) * 100);

    // Best catch record
    let bestFishName = 'Chưa có kỷ lục';
    let bestCm = 0;
    for (const [id, rec] of Object.entries(save.records)) {
      if (rec.bestCm > bestCm) {
        bestCm = rec.bestCm;
        const sp = SPECIES_CATALOG.find((s) => s.id === id);
        bestFishName = sp ? sp.name : id;
      }
    }

    const totalXp = save.totalCaught * 35 + discovered * 50;
    const xpPerLevel = 150;
    const level = 1 + Math.floor(totalXp / xpPerLevel);
    const curXp = totalXp % xpPerLevel;
    const expPct = Math.max(8, Math.min(100, Math.round((curXp / xpPerLevel) * 100)));
    const { title, unlocked } = getAnglerTitle(level, discovered);

    const lure = LURE_CATALOG.find((l) => l.id === save.equippedLure) ?? LURE_CATALOG[0];
    const skiffDef = SKIFF_COLORWAYS.find((c) => c.id === save.equippedColorway) ?? SKIFF_COLORWAYS[0];
    const powerStat = 45 + level * 6 + discovered * 2;
    const luckStat = Math.min(95, 6 + Math.floor(level * 1.5) + Math.floor(discovered * 0.8));
    const uid = this.computeUid();
    const avatarUrl = this.supabase.getAvatarUrl();

    this.panel.innerHTML = `
      <div class="pm-header">
        <div class="pm-title">HỒ SƠ NGƯỜI DÙNG</div>
        <button type="button" class="pm-close-btn" id="pm-close" title="Đóng (Esc)">✕</button>
      </div>
      <div class="pm-grid">
        <!-- LEFT COLUMN -->
        <div class="pm-col pm-col-left">
          <div class="pm-avatar-wrap">
            <div class="pm-avatar-frame" id="pm-avatar-frame"></div>
            <button type="button" class="pm-change-avatar-btn" id="pm-change-avatar">🔄 Đổi ảnh</button>
            <input type="file" accept="image/*" id="pm-avatar-input" style="display:none" />
          </div>
          <div class="pm-name-row">
            <span class="pm-name">${this.escapeHtml(this.mpClient.playerName)}</span>
            <button type="button" class="pm-pencil-btn" id="pm-edit-name-icon" title="Đổi tên">✏️</button>
          </div>
          <div class="pm-rank-title">${title}</div>
          <div class="pm-level-text">CẤP ${level}</div>
          <div class="pm-exp-bar">
            <div class="pm-exp-fill" style="width:${expPct}%"></div>
            <span class="pm-exp-text">${curXp} / ${xpPerLevel} EXP</span>
          </div>
          <div class="pm-uid-pill">
            <span>UID: <strong>${uid}</strong></span>
            <button type="button" class="pm-copy-btn" id="pm-copy-uid" title="Sao chép UID">📋</button>
          </div>
        </div>

        <!-- MIDDLE COLUMN: PERSONAL STATS -->
        <div class="pm-col pm-col-mid">
          <div class="pm-col-heading">THÔNG SỐ CÁ NHÂN</div>
          <div class="pm-stat-card">
            <div class="pm-stat-icon">🐟</div>
            <div class="pm-stat-body">
              <div class="pm-stat-label">Số cá đã câu</div>
              <div class="pm-stat-val pm-gold">${save.totalCaught} con</div>
            </div>
          </div>
          <div class="pm-stat-card">
            <div class="pm-stat-icon">📏</div>
            <div class="pm-stat-body">
              <div class="pm-stat-label">Kỷ lục lớn nhất</div>
              <div class="pm-stat-val pm-gold">${
                bestCm > 0 ? `${this.escapeHtml(bestFishName)} - ${bestCm} cm` : 'Chưa có kỷ lục'
              }</div>
            </div>
          </div>
          <div class="pm-stat-card">
            <div class="pm-stat-icon">📖</div>
            <div class="pm-stat-body">
              <div class="pm-stat-label">Sổ tay cá</div>
              <div class="pm-stat-val-row">
                <span class="pm-stat-val">${discovered} / ${totalSpecies} loài</span>
                <span class="pm-stat-pct">${pctSpecies}%</span>
              </div>
            </div>
          </div>
          <div class="pm-stat-card">
            <div class="pm-stat-icon">🏅</div>
            <div class="pm-stat-body">
              <div class="pm-stat-label">Danh hiệu đạt được</div>
              <div class="pm-stat-val">${unlocked} / 10</div>
            </div>
          </div>
        </div>

        <!-- RIGHT COLUMN: EQUIPPED GEAR -->
        <div class="pm-col pm-col-right">
          <div class="pm-col-heading">TRANG BỊ HIỆN TẠI</div>
          <div class="pm-stat-card">
            <div class="pm-stat-icon">🎣</div>
            <div class="pm-stat-body">
              <div class="pm-stat-label">Cần câu</div>
              <div class="pm-stat-val pm-gold">Cần Câu Trúc Cổ Điển</div>
              <div class="pm-stat-sub">Cấp ${level}</div>
            </div>
          </div>
          <div class="pm-stat-card">
            <div class="pm-stat-icon">🪱</div>
            <div class="pm-stat-body">
              <div class="pm-stat-label">Mồi câu & Thuyền</div>
              <div class="pm-stat-val pm-gold">${this.escapeHtml(lure.name)}</div>
              <div class="pm-stat-sub">Thuyền: ${this.escapeHtml(skiffDef.name)}</div>
            </div>
          </div>
          <div class="pm-stat-card pm-attrs-card">
            <div class="pm-stat-body">
              <div class="pm-stat-label">Chỉ số</div>
              <div class="pm-attr-line">Sức mạnh: <strong class="pm-gold">${powerStat}</strong></div>
              <div class="pm-attr-line">May mắn: <strong class="pm-gold">${luckStat}%</strong></div>
            </div>
          </div>
        </div>
      </div>

      <div class="pm-footer">
        <button type="button" class="pm-action-btn" id="pm-btn-rename">ĐỔI TÊN</button>
        <button type="button" class="pm-action-btn" id="pm-btn-account">${
          this.supabase.user ? '☁️ TÀI KHOẢN & BXH' : '🔓 ĐĂNG NHẬP CLOUD'
        }</button>
        <button type="button" class="pm-action-btn" id="pm-btn-share">KHOE THÀNH TÍCH</button>
      </div>
    `;

    // Populate circular avatar image or default SVG
    const avFrame = this.panel.querySelector('#pm-avatar-frame') as HTMLDivElement;
    if (avatarUrl) {
      const img = document.createElement('img');
      img.src = avatarUrl;
      img.alt = 'Avatar';
      img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
      avFrame.appendChild(img);
    } else {
      avFrame.innerHTML = DEFAULT_PROFILE_AVATAR_SVG;
    }

    // Bind button events
    this.panel.querySelector('#pm-close')!.addEventListener('click', () => this.close());

    const avInput = this.panel.querySelector('#pm-avatar-input') as HTMLInputElement;
    this.panel.querySelector('#pm-change-avatar')!.addEventListener('click', () => avInput.click());
    avFrame.addEventListener('click', () => avInput.click());
    avInput.addEventListener('change', async () => {
      const file = avInput.files?.[0];
      if (!file) return;
      this.showToast('Đang tải ảnh đại diện...');
      const res = await this.supabase.uploadAvatar(file);
      this.showToast(res.message);
      this.onProfileUpdated();
      this.render();
    });

    const handleRename = async () => {
      const next = window.prompt('Nhập tên hiển thị mới (tối đa 20 ký tự):', this.mpClient.playerName);
      if (!next || !next.trim()) return;
      this.mpClient.setPlayerName(next);
      await this.supabase.updateDisplayName(next);
      this.onProfileUpdated();
      this.showToast(`Đã đổi tên thành ${this.mpClient.playerName}!`);
      this.render();
    };
    this.panel.querySelector('#pm-edit-name-icon')!.addEventListener('click', handleRename);
    this.panel.querySelector('#pm-btn-rename')!.addEventListener('click', handleRename);

    this.panel.querySelector('#pm-copy-uid')!.addEventListener('click', () => {
      navigator.clipboard?.writeText(uid).catch(() => {});
      this.showToast(`Đã sao chép UID: ${uid}`);
    });

    this.panel.querySelector('#pm-btn-account')!.addEventListener('click', () => {
      this.close();
      this.onOpenAccount();
    });

    this.panel.querySelector('#pm-btn-share')!.addEventListener('click', () => {
      const bestStr = bestCm > 0 ? ` · Kỷ lục: ${bestFishName} (${bestCm}cm)` : '';
      this.mpClient.sendChat(
        `🏅 Cấp ${level} (${title}) · Đã câu ${save.totalCaught} cá (${discovered}/${totalSpecies} loài)${bestStr}!`
      );
      this.showToast('Đã khoe thành tích lên khung Chat phòng chơi!');
    });
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
