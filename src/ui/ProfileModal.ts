import { LURE_CATALOG, SKIFF_COLORWAYS, SPECIES_CATALOG } from '../data/catalog';
import { MultiplayerClient } from '../net/MultiplayerClient';
import { SupabaseService } from '../net/SupabaseService';
import { SaveState } from '../types';

const DEFAULT_PROFILE_AVATAR_SVG = `
<svg viewBox="0 0 80 80" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgAvModal" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#8ab8c9"/>
      <stop offset="100%" stop-color="#5d8fa3"/>
    </linearGradient>
  </defs>
  <rect width="80" height="80" fill="url(#bgAvModal)"/>
  <path d="M16 80 C18 62, 62 62, 64 80 Z" fill="#f2f4f6"/>
  <path d="M33 72 L38 74 L43 71 L47 73" fill="none" stroke="#64748b" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M25 65 L35 80" stroke="#9e8f77" stroke-width="5" stroke-linecap="round"/>
  <rect x="35" y="54" width="10" height="10" rx="4" fill="#eac4a0"/>
  <ellipse cx="40" cy="41" rx="16" ry="17" fill="#f3cfa9"/>
  <path d="M22 36 C21 20, 59 20, 58 36 L54 31 L48 35 L42 29 L36 35 L30 30 L24 35 Z" fill="#181c20"/>
  <path d="M22 29 C22 12, 58 12, 58 29 Z" fill="#2b1619"/>
  <rect x="31" y="22" width="18" height="6" rx="3" fill="#14171c"/>
  <rect x="33" y="24" width="14" height="3" rx="1.5" fill="#252a32"/>
  <ellipse cx="33" cy="42" rx="3.2" ry="3.5" fill="#2c1912"/>
  <circle cx="34" cy="41" r="1.1" fill="#ffffff"/>
  <ellipse cx="47" cy="42" rx="3.2" ry="3.5" fill="#2c1912"/>
  <circle cx="48" cy="41" r="1.1" fill="#ffffff"/>
  <path d="M36 50 Q40 53 44 50" fill="none" stroke="#6b422d" stroke-width="2" stroke-linecap="round"/>
</svg>`;

const USER_TITLE_ICO = `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2c-4.4 0-8 2.2-8 5v1h16v-1c0-2.8-3.6-5-8-5z"/></svg>`;
const PHOTO_ICO = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.5" cy="10" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>`;
const PENCIL_ICO = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ea580c" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`;
const COPY_ICO = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#b45309" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
const CLOUD_ICO = `<svg width="17" height="17" viewBox="0 0 24 24" fill="#f59e0b"><path d="M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 0 0 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM14 13v4h-4v-4H7l5-5 5 5h-3z"/></svg>`;

const FISH_STAT_ICO = `<svg width="24" height="24" viewBox="0 0 24 24" fill="#38bdf8"><path d="M12 5C7.5 5 4 8.5 2 12c2 3.5 5.5 7 10 7 3.8 0 6.8-2.2 8.5-4.8L23 16V8l-2.5 1.8C18.8 7.2 15.8 5 12 5zm-3.5 6.2a1.4 1.4 0 1 1 0-2.8 1.4 1.4 0 0 1 0 2.8z"/></svg>`;
const RULER_STAT_ICO = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round"><path d="M21 7l-4-4L3 17l4 4L21 7z"/><path d="M14 6l2 2M11 9l2 2M8 12l2 2"/></svg>`;
const BOOK_STAT_ICO = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H2V5z" fill="#dbeafe"/><path d="M22 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8V5z" fill="#eff6ff"/></svg>`;
const MEDAL_STAT_ICO = `<svg width="24" height="24" viewBox="0 0 24 24"><path d="M8 2h3l1 6H9L8 2z" fill="#ef4444"/><path d="M16 2h-3l-1 6h3l1-6z" fill="#dc2626"/><circle cx="12" cy="15" r="6" fill="#facc15" stroke="#d97706" stroke-width="1.6"/><path d="M12 11.8l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3 1-2z" fill="#fff7ed"/></svg>`;
const ROD_STAT_ICO = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke-linecap="round"><path d="M5 19C6 10 11 4 17 5c2 .4 3 2.5 2.5 5.5" stroke="#475569" stroke-width="2.2"/><path d="M19.5 10.5v6.5" stroke="#38bdf8" stroke-width="1.6"/><circle cx="19.5" cy="17.5" r="2.1" fill="#f97316"/><path d="M4 20l2-2" stroke="#b45309" stroke-width="3.2"/></svg>`;
const LURE_STAT_ICO = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke-linecap="round"><path d="M7 16c-1.5-4 1-9 5-9s3.5 5 5.5 6.5c1.5 1.1 2.8.5 3-1.5" stroke="#ec4899" stroke-width="2.8"/><circle cx="8" cy="17" r="2.2" fill="#f43f5e"/></svg>`;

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
 * Glossy Navy-Bezel & Ice-Blue 3-Column "HỒ SƠ NGƯỜI DÙNG" Modal (`src/ui/ProfileModal.ts`)
 * matching Reference Image 3!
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
    this.panel.className = 'gmodal-frame pm-frame';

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
    const expPct = Math.max(curXp > 0 ? 10 : 0, Math.min(100, Math.round((curXp / xpPerLevel) * 100)));
    const { title, unlocked } = getAnglerTitle(level, discovered);

    const lure = LURE_CATALOG.find((l) => l.id === save.equippedLure) ?? LURE_CATALOG[0];
    const skiffDef = SKIFF_COLORWAYS.find((c) => c.id === save.equippedColorway) ?? SKIFF_COLORWAYS[0];
    const powerStat = 45 + level * 6 + discovered * 2;
    const luckStat = Math.min(95, 6 + Math.floor(level * 1.5) + Math.floor(discovered * 0.8));
    const uid = this.computeUid();
    const avatarUrl = this.supabase.getAvatarUrl();

    this.panel.innerHTML = `
      <div class="gmodal-title-pill gmodal-title-steel">
        ${USER_TITLE_ICO}
        <span>HỒ SƠ NGƯỜI DÙNG</span>
      </div>
      <button type="button" class="gmodal-close-btn" id="pm-close" title="Đóng (Esc)">✕</button>

      <div class="gmodal-inner pm-inner">
        <div class="pm-grid">
          <!-- LEFT COLUMN -->
          <div class="pm-col pm-col-left">
            <div class="pm-avatar-wrap">
              <div class="pm-avatar-frame" id="pm-avatar-frame"></div>
              <button type="button" class="pm-change-avatar-btn" id="pm-change-avatar">
                ${PHOTO_ICO}
                <span>Đổi ảnh</span>
              </button>
              <input type="file" accept="image/*" id="pm-avatar-input" style="display:none" />
            </div>

            <div class="pm-name-row">
              <span class="pm-name">${this.escapeHtml(this.mpClient.playerName)}</span>
              <button type="button" class="pm-pencil-btn" id="pm-edit-name-icon" title="Đổi tên">${PENCIL_ICO}</button>
            </div>

            <div class="pm-rank-pill">${title}</div>

            <div class="pm-exp-block">
              <div class="pm-level-text">CẤP ${level}</div>
              <div class="pm-exp-bar">
                <span class="pm-exp-orb"></span>
                <div class="pm-exp-fill" style="width:${expPct}%"></div>
                <span class="pm-exp-text">${curXp} / ${xpPerLevel} EXP</span>
              </div>
            </div>

            <div class="pm-uid-pill">
              <span>UID: <strong>${uid}</strong></span>
              <button type="button" class="pm-copy-btn" id="pm-copy-uid" title="Sao chép UID">${COPY_ICO}</button>
            </div>
          </div>

          <!-- MIDDLE COLUMN: PERSONAL STATS -->
          <div class="pm-col pm-col-mid">
            <div class="pm-col-heading">THÔNG SỐ CÁ NHÂN</div>

            <div class="pm-stat-card">
              <div class="pm-stat-icon">${FISH_STAT_ICO}</div>
              <div class="pm-stat-body">
                <div class="pm-stat-label">Số cá đã câu</div>
                <div class="pm-stat-val pm-val-blue">${save.totalCaught} con</div>
              </div>
            </div>

            <div class="pm-stat-card">
              <div class="pm-stat-icon">${RULER_STAT_ICO}</div>
              <div class="pm-stat-body">
                <div class="pm-stat-label">Kỷ lục lớn nhất</div>
                <div class="pm-stat-val pm-val-blue">${
                  bestCm > 0 ? `${this.escapeHtml(bestFishName)} - ${bestCm} cm` : 'Chưa có kỷ lục'
                }</div>
              </div>
            </div>

            <div class="pm-stat-card">
              <div class="pm-stat-icon">${BOOK_STAT_ICO}</div>
              <div class="pm-stat-body">
                <div class="pm-stat-label">Sổ tay cá</div>
                <div class="pm-stat-val-row">
                  <span class="pm-stat-val">${discovered} / ${totalSpecies} loài</span>
                  <span class="pm-stat-pct">${pctSpecies}%</span>
                </div>
              </div>
            </div>

            <div class="pm-stat-card">
              <div class="pm-stat-icon">${MEDAL_STAT_ICO}</div>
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
              <div class="pm-stat-icon">${ROD_STAT_ICO}</div>
              <div class="pm-stat-body">
                <div class="pm-stat-label">Cần câu</div>
                <div class="pm-stat-val pm-val-blue">Cần Câu Trúc Cổ Điển</div>
                <div class="pm-stat-sub">Cấp ${level}</div>
              </div>
            </div>

            <div class="pm-stat-card">
              <div class="pm-stat-icon">${LURE_STAT_ICO}</div>
              <div class="pm-stat-body">
                <div class="pm-stat-label">Mồi câu &amp; Thuyền</div>
                <div class="pm-stat-val pm-val-blue">${this.escapeHtml(lure.name)}</div>
                <div class="pm-stat-sub">Thuyền: ${this.escapeHtml(skiffDef.name)}</div>
              </div>
            </div>

            <div class="pm-stat-card pm-attrs-card">
              <div class="pm-stat-body">
                <div class="pm-attrs-heading">Chỉ số</div>
                <div class="pm-attr-line">Sức mạnh: <strong class="pm-val-blue">${powerStat}</strong></div>
                <div class="pm-attr-line">May mắn: <strong class="pm-val-blue">${luckStat}%</strong></div>
              </div>
            </div>
          </div>
        </div>

        <div class="pm-footer">
          <button type="button" class="pm-steel-btn" id="pm-btn-rename">ĐỔI TÊN</button>
          <button type="button" class="pm-steel-btn" id="pm-btn-account">
            ${CLOUD_ICO}
            <span>${this.supabase.user ? 'TÀI KHOẢN & BXH' : 'ĐĂNG NHẬP CLOUD'}</span>
          </button>
          <button type="button" class="pm-steel-btn" id="pm-btn-share">KHOE THÀNH TÍCH</button>
        </div>
      </div>
    `;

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
