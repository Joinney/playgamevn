import { SKIFF_COLORWAYS } from '../data/catalog';
import { FishingController } from '../game/FishingController';
import { VehicleCatalogRow } from '../net/SupabaseService';
import { SkiffColorwayId } from '../types';

type VehicleTab = 'boat' | 'land';

function isImgUrl(val: string | null | undefined): boolean {
  if (!val) return false;
  const s = val.trim();
  return s.startsWith('http://') || s.startsWith('https://') || s.startsWith('/') || s.startsWith('data:image/');
}

function makeLandVehicleSvg(mainHex: string, accentHex: string): string {
  return `<svg viewBox="0 0 64 64" width="54" height="54" xmlns="http://www.w3.org/2000/svg">
    <circle cx="17" cy="43" r="10" fill="none" stroke="#1e293b" stroke-width="3.2"/>
    <circle cx="47" cy="43" r="10" fill="none" stroke="#1e293b" stroke-width="3.2"/>
    <path d="M17 43 L28 26 L44 26 L47 43 M28 26 L34 43 L17 43" fill="none" stroke="${mainHex}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="23" y1="22" x2="31" y2="22" stroke="${accentHex}" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M41 20 L48 20 L44 26" fill="none" stroke="#1e293b" stroke-width="2.8" stroke-linecap="round"/>
  </svg>`;
}

function makeMotorboatSvg(hullHex: string, trimHex: string, accentHex: string): string {
  return `<svg viewBox="0 0 64 64" width="54" height="54" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 36 L55 34 L48 47 Q32 51 15 47 Z" fill="${hullHex}" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M12 36 L55 34" fill="none" stroke="${trimHex}" stroke-width="3.2" stroke-linecap="round"/>
    <rect x="27" y="29" width="11" height="6" rx="1.6" fill="${accentHex}" stroke="#1e293b" stroke-width="1.4"/>
    <rect x="27" y="28" width="11" height="2.4" rx="1" fill="#f3efe6"/>
    <rect x="7" y="23" width="9" height="10" rx="2.5" fill="${accentHex}" stroke="#1e293b" stroke-width="1.8"/>
    <rect x="8" y="31" width="7" height="3.2" rx="1" fill="#f3efe6" stroke="#1e293b" stroke-width="1.2"/>
    <rect x="10" y="34" width="3.6" height="13" rx="1" fill="#262b30" stroke="#1e293b" stroke-width="1.2"/>
    <line x1="16" y1="30" x2="23" y2="33" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M4 51 Q12 47 22 52 T42 52 T58 51" fill="none" stroke="#38bdf8" stroke-width="2.3" stroke-linecap="round" opacity="0.88"/>
    <path d="M4 46 Q9 44 13 47" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`;
}

function makeBoatSvg(hullHex: string, trimHex: string, accentHex: string, colorwayId?: string): string {
  if (colorwayId === 'outboard-motorboat') {
    return makeMotorboatSvg(hullHex, trimHex, accentHex);
  }
  return `<svg viewBox="0 0 64 64" width="54" height="54" xmlns="http://www.w3.org/2000/svg">
    <path d="M10 38 Q32 48 54 38 L49 48 Q32 54 15 48 Z" fill="${hullHex}" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M10 38 Q32 43 54 38" fill="none" stroke="${trimHex}" stroke-width="3.2" stroke-linecap="round"/>
    <rect x="24" y="34" width="16" height="4" rx="2" fill="${trimHex}" stroke="#1e293b" stroke-width="1.4"/>
    <line x1="20" y1="36" x2="12" y2="20" stroke="#7c4a26" stroke-width="2.6" stroke-linecap="round"/>
    <ellipse cx="11" cy="18" rx="3.2" ry="6" transform="rotate(-22 11 18)" fill="${accentHex}" stroke="#1e293b" stroke-width="1.4"/>
    <line x1="44" y1="36" x2="52" y2="20" stroke="#7c4a26" stroke-width="2.6" stroke-linecap="round"/>
    <ellipse cx="53" cy="18" rx="3.2" ry="6" transform="rotate(22 53 18)" fill="${accentHex}" stroke="#1e293b" stroke-width="1.4"/>
    <path d="M8 54 Q18 50 28 54 T48 54 T58 54" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round" opacity="0.8"/>
  </svg>`;
}

/**
 * Right-Side Vehicles Drawer (`src/ui/VehicleDrawer.ts`) matching the sky-blue Wardrobe Drawer aesthetic.
 * Lets players pick their boat style (`SKIFF_COLORWAYS`), board/summon their skiff, and prepares a slot for land vehicles.
 */
export class VehicleDrawer {
  public readonly root: HTMLDivElement;
  private panel: HTMLDivElement;
  private open = false;
  private activeTab: VehicleTab = 'boat';
  private remoteVehicles: VehicleCatalogRow[] | null = null;

  public onOpenChanged?: (open: boolean) => void;

  public setRemoteVehicles(rows: VehicleCatalogRow[]): void {
    this.remoteVehicles = rows && rows.length > 0 ? rows : null;
    if (this.open) {
      this.render();
    }
  }

  constructor(
    private controller: FishingController,
    private showToast: (msg: string) => void
  ) {
    this.root = document.createElement('div');
    this.root.className = 'wd-drawer-wrap';

    this.panel = document.createElement('div');
    this.panel.className = 'wd-panel';
    this.root.appendChild(this.panel);

    document.body.appendChild(this.root);
  }

  public isOpen(): boolean {
    return this.open;
  }

  public toggle(force?: boolean): void {
    const next = force !== undefined ? force : !this.open;
    if (next === this.open) return;
    this.open = next;
    this.root.classList.toggle('open', this.open);
    if (this.open) {
      this.render();
    }
    this.onOpenChanged?.(this.open);
  }

  public render(): void {
    if (!this.open) return;

    const equippedId = this.controller.saveState.equippedColorway;
    const isBoating = this.controller.getLocomotionMode() === 'boating';
    const isInWater = this.controller.isPlayerInWater();

    const tabsHtml = `
      <button type="button" class="wd-top-tab ${this.activeTab === 'boat' ? 'active' : ''}" data-tab="boat">
        <span class="wd-tab-icon">⛵</span>
        <span class="wd-tab-label">Thuyền</span>
      </button>
      <button type="button" class="wd-top-tab ${this.activeTab === 'land' ? 'active' : ''}" data-tab="land">
        <span class="wd-tab-icon">🚲</span>
        <span class="wd-tab-label">Xe trên bờ</span>
      </button>
    `;

    let bodyHtml = '';
    const discovered = this.controller.getDiscoveredCount();
    const remoteList = this.remoteVehicles
      ? this.remoteVehicles.filter((v) => v.loai === this.activeTab)
      : null;

    if (remoteList && remoteList.length > 0) {
      bodyHtml = remoteList
        .map((v) => {
          const isEq = this.activeTab === 'boat' && v.colorway_id === equippedId;
          const locked = discovered < (v.mo_khoa_so_loai || 0);
          const art = isImgUrl(v.anh_url)
            ? `<img src="${v.anh_url}" alt="${v.ten}" referrerpolicy="no-referrer" style="width:62px;height:62px;object-fit:contain;border-radius:10px;" />`
            : v.loai === 'boat'
              ? makeBoatSvg(v.mau_chinh || '#c94538', v.mau_phu || '#f3efe4', v.mau_nhan || '#1d3342', v.colorway_id)
              : makeLandVehicleSvg(v.mau_chinh || '#0ea5e9', v.mau_phu || '#f59e0b');
          const tip = v.mo_ta ? `${v.ten} — ${v.mo_ta}` : v.ten;
          return `
            <button type="button" class="wd-item-card ${isEq ? 'equipped' : ''}" data-veh-id="${v.ma_phuong_tien}" data-veh-type="${v.loai}" data-boat="${v.colorway_id}" data-unlock="${v.mo_khoa_so_loai || 0}" data-name="${v.ten}" ${locked ? 'style="opacity:0.65;"' : ''} title="${tip}">
              ${isEq ? '<span class="wd-equipped-badge">Đang dùng</span>' : locked ? `<span class="wd-equipped-badge" style="background:#475569;">🔒 ${v.mo_khoa_so_loai} loài</span>` : ''}
              <div class="wd-item-art">${art}</div>
              <div class="wd-item-name">${v.ten}</div>
            </button>`;
        })
        .join('');
    } else if (this.activeTab === 'boat') {
      bodyHtml = SKIFF_COLORWAYS.map((cw) => {
        const isEq = cw.id === equippedId;
        const locked = discovered < cw.unlockSpecies;
        const art = makeBoatSvg(cw.swatchTop, cw.swatchMid, cw.swatchBot, cw.id);
        return `
          <button type="button" class="wd-item-card ${isEq ? 'equipped' : ''}" data-veh-type="boat" data-boat="${cw.id}" data-unlock="${cw.unlockSpecies}" data-name="${cw.name}" ${locked ? 'style="opacity:0.65;"' : ''} title="${cw.description}">
            ${isEq ? '<span class="wd-equipped-badge">Đang dùng</span>' : locked ? `<span class="wd-equipped-badge" style="background:#475569;">🔒 ${cw.unlockSpecies} loài</span>` : ''}
            <div class="wd-item-art">${art}</div>
            <div class="wd-item-name">${cw.name}</div>
          </button>`;
      }).join('');
    } else {
      bodyHtml = `
        <div style="grid-column:1 / -1;padding:28px 16px;text-align:center;color:#334155;font-weight:700;font-size:13px;background:rgba(255,255,255,0.55);border-radius:14px;border:1.5px dashed rgba(51,65,85,0.25);">
          <div style="font-size:34px;margin-bottom:8px;">🚲 🛵</div>
          Chưa có xe trên bờ nào trong bảng <code>vehicles</code>.<br/>
          <span style="font-weight:500;font-size:12px;color:#64748b;">Admin có thể thêm Xe trên bờ trực tiếp tại /admin/dashboard!</span>
        </div>
      `;
    }

    this.panel.innerHTML = `
      <div class="wd-header">
        <div class="wd-title">PHƯƠNG TIỆN</div>
        <button type="button" class="pm-close-btn" id="vh-close" title="Đóng (V hoặc Esc)">✕</button>
      </div>
      <div class="wd-top-tabs" style="grid-template-columns: repeat(2, 1fr); gap: 8px;">${tabsHtml}</div>
      <div class="wd-grid-scroll">
        <div class="wd-item-grid">${bodyHtml}</div>
      </div>
      <div class="wd-footer">
        <span class="wd-spin-tip">${isBoating ? (equippedId === 'outboard-motorboat' ? '🚤 Đang đi thuyền máy · F đổi ghế lái/trước · E×2 thu hồi' : '⛵ Đang đi thuyền chèo · F đổi ghế chèo/sau · E×2 thu hồi') : isInWater ? '🌊 Đang dưới nước · Bấm để gọi thuyền!' : '🌊 Đi xuống nước để gọi thuyền (E)'}</span>
        <button type="button" class="wd-save-btn" id="vh-action" ${!isBoating && !isInWater ? 'style="opacity:0.72;"' : ''}>
          ${isBoating ? '🚶 Xuống Thuyền (E)' : isInWater ? '⛵ Gọi & Lên Thuyền (E)' : '🌊 Xuống Nước Để Gọi'}
        </button>
      </div>
    `;

    this.panel.querySelector('#vh-close')!.addEventListener('click', () => this.toggle(false));

    this.panel.querySelector('#vh-action')!.addEventListener('click', () => {
      const msg = this.controller.toggleEmbarkDisembark();
      if (msg) this.showToast(msg);
      this.toggle(false);
    });

    this.panel.querySelectorAll<HTMLButtonElement>('.wd-top-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.tab as VehicleTab;
        this.render();
      });
    });

    this.panel.querySelectorAll<HTMLButtonElement>('.wd-item-card[data-boat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vehType = btn.dataset.vehType || 'boat';
        const boatId = btn.dataset.boat as SkiffColorwayId;
        const unlockNeed = Number(btn.dataset.unlock || 0);
        const name = btn.dataset.name || boatId;
        if (this.controller.getDiscoveredCount() < unlockNeed) {
          this.showToast(`🔒 Cần câu đủ ${unlockNeed} loài cá để mở khóa ${name}!`);
          return;
        }
        if (vehType === 'boat') {
          this.controller.equipColorway(boatId);
          this.showToast(`⛵ Đã chọn phương tiện: ${name}`);
        } else {
          this.showToast(`🚲 Đã chọn: ${name}`);
        }
        this.render();
      });
    });
  }
}
