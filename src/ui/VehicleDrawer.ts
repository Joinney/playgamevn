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

const SAILBOAT_TITLE_SVG = `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L5 14h6V2zm1.5 2.5V14H19l-5.5-9.5zM3 16l2.2 4h13.6L21 16H3z"/></svg>`;
const BIKE_TAB_SVG = `<svg width="24" height="24" viewBox="0 0 32 32" fill="none"><circle cx="8" cy="22" r="5" stroke="#8b5cf6" stroke-width="2.4"/><circle cx="24" cy="22" r="5" stroke="#ec4899" stroke-width="2.4"/><path d="M8 22L14 12H22L24 22M14 12L17 22H8" stroke="#d946ef" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M11 10H16M20 9H24L22 12" stroke="#f59e0b" stroke-width="2.3" stroke-linecap="round"/></svg>`;
const WAVE_ICON_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M2 16c2.5-1.5 5-1.5 7.5 0s5 1.5 7.5 0 4-1 5 0" stroke="#0ea5e9" stroke-width="2.5" stroke-linecap="round"/><path d="M3 12c2.5-3.8 6.5-5.5 10.5-3.2 2.4 1.4 3.5 3.6 7.5 3.2" stroke="#38bdf8" stroke-width="2.5" stroke-linecap="round"/><path d="M2 20c2.5-1.4 5-1.4 7.5 0s5 1.4 7.5 0 4-1 5 0" stroke="#0284c7" stroke-width="2.4" stroke-linecap="round"/></svg>`;
const LOCK_ICON_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="#fde047"><path d="M18 10h-1V7A5 5 0 0 0 7 7v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2zM9 7a3 3 0 0 1 6 0v3H9V7zm4 10.72V19h-2v-1.28a2 2 0 1 1 2 0z"/></svg>`;

function makeLandVehicleSvg(mainHex: string, accentHex: string): string {
  return `<svg viewBox="0 0 80 56" width="76" height="54" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="40" cy="49" rx="28" ry="4" fill="rgba(14,42,78,0.12)"/>
    <circle cx="22" cy="37" r="10.5" fill="none" stroke="#1e293b" stroke-width="3.4"/>
    <circle cx="58" cy="37" r="10.5" fill="none" stroke="#1e293b" stroke-width="3.4"/>
    <path d="M22 37 L35 19 L54 19 L58 37 M35 19 L41 37 L22 37" fill="none" stroke="${mainHex}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="29" y1="15" x2="38" y2="15" stroke="${accentHex}" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M50 13 L58 13 L54 19" fill="none" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}

function makeMotorboatSvg(hullHex: string, trimHex: string, accentHex: string): string {
  return `<svg viewBox="0 0 96 60" width="88" height="56" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="48" cy="51" rx="34" ry="5" fill="rgba(14,42,78,0.14)"/>
    <!-- Crisp 3/4 Fishing Motorboat -->
    <path d="M12 28 L72 24 L84 31 L74 44 Q46 49 18 42 Z" fill="${hullHex}" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M12 28 L72 24 L84 31 L20 35 Z" fill="${trimHex}" stroke="#1e293b" stroke-width="1.8" stroke-linejoin="round"/>
    <!-- Interior deck & warm wooden seats -->
    <polygon points="22,31 70,27 75,32 27,36" fill="#d97736" opacity="0.88"/>
    <rect x="34" y="25" width="9" height="8" rx="1.6" fill="#f59e0b" stroke="#1e293b" stroke-width="1.4"/>
    <rect x="52" y="24" width="9" height="8" rx="1.6" fill="#f59e0b" stroke="#1e293b" stroke-width="1.4"/>
    <!-- Orange Outboard Engine on Stern -->
    <rect x="69" y="19" width="12" height="14" rx="4" fill="${accentHex}" stroke="#1e293b" stroke-width="2"/>
    <rect x="71" y="21" width="8" height="4" rx="1.5" fill="#fed7aa"/>
    <rect x="74" y="33" width="4.5" height="12" rx="1.2" fill="#334155" stroke="#1e293b" stroke-width="1.4"/>
  </svg>`;
}

function makeBoatSvg(hullHex: string, trimHex: string, accentHex: string, colorwayId?: string): string {
  if (colorwayId === 'outboard-motorboat') {
    return makeMotorboatSvg(hullHex, trimHex, accentHex);
  }
  return `<svg viewBox="0 0 96 60" width="88" height="56" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="48" cy="51" rx="34" ry="5" fill="rgba(14,42,78,0.14)"/>
    <!-- Crisp 3/4 Isometric Wooden Rowboat matching Image 1 -->
    <path d="M12 31 Q46 18 82 26 L75 43 Q45 50 18 42 Z" fill="${hullHex}" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M14 31 Q46 21 80 27 L73 36 Q45 41 21 36 Z" fill="${trimHex}" stroke="#1e293b" stroke-width="1.8" stroke-linejoin="round"/>
    <!-- Warm interior seats -->
    <path d="M22 33 Q46 25 73 29 L69 35 Q45 38 25 35 Z" fill="${hullHex}" opacity="0.82"/>
    <rect x="37" y="25" width="7" height="11" rx="1.5" transform="rotate(-8 40 30)" fill="#b4713c" stroke="#1e293b" stroke-width="1.3"/>
    <rect x="54" y="24" width="7" height="11" rx="1.5" transform="rotate(-6 57 29)" fill="#d69e5c" stroke="#1e293b" stroke-width="1.3"/>
    <!-- Crossed Wooden Oars -->
    <line x1="25" y1="30" x2="77" y2="14" stroke="#d9a05b" stroke-width="3.2" stroke-linecap="round"/>
    <line x1="25" y1="30" x2="77" y2="14" stroke="#5c3518" stroke-width="1" stroke-linecap="round"/>
    <ellipse cx="78" cy="14" rx="6" ry="2.6" transform="rotate(-17 78 14)" fill="${accentHex}" stroke="#1e293b" stroke-width="1.4"/>
    <line x1="28" y1="36" x2="80" y2="43" stroke="#d9a05b" stroke-width="3.2" stroke-linecap="round"/>
    <ellipse cx="81" cy="43" rx="6" ry="2.6" transform="rotate(8 81 43)" fill="${accentHex}" stroke="#1e293b" stroke-width="1.4"/>
    <!-- Bow Lantern -->
    <rect x="16" y="23" width="5" height="7" rx="1.5" fill="#1e293b"/>
    <rect x="17" y="25" width="3" height="3.5" rx="0.8" fill="#fde047"/>
  </svg>`;
}

/**
 * Glossy Navy-Bezel & Ice-Blue "PHƯƠNG TIỆN" Modal (`src/ui/VehicleDrawer.ts`) matching Reference Image 1.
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
    this.root.className = 'vh-modal-overlay';
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.toggle(false);
    });

    this.panel = document.createElement('div');
    this.panel.className = 'gmodal-frame vh-frame';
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
      <button type="button" class="vh-seg-tab ${this.activeTab === 'boat' ? 'active' : ''}" data-tab="boat">
        <span class="vh-seg-ico">${SAILBOAT_TITLE_SVG}</span>
        <span>Thuyền</span>
      </button>
      <button type="button" class="vh-seg-tab ${this.activeTab === 'land' ? 'active' : ''}" data-tab="land">
        <span class="vh-seg-ico">${BIKE_TAB_SVG}</span>
        <span>Xe trên bờ</span>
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
            ? `<img src="${v.anh_url}" alt="${v.ten}" referrerpolicy="no-referrer" class="vh-card-img" />`
            : v.loai === 'boat'
              ? makeBoatSvg(v.mau_chinh || '#c94538', v.mau_phu || '#f3efe4', v.mau_nhan || '#ea580c', v.colorway_id)
              : makeLandVehicleSvg(v.mau_chinh || '#0ea5e9', v.mau_phu || '#f59e0b');
          const tip = v.mo_ta ? `${v.ten} — ${v.mo_ta}` : v.ten;
          return `
            <button type="button" class="vh-card ${isEq ? 'equipped' : ''} ${locked ? 'locked' : ''}" data-veh-id="${v.ma_phuong_tien}" data-veh-type="${v.loai}" data-boat="${v.colorway_id}" data-unlock="${v.mo_khoa_so_loai || 0}" data-name="${v.ten}" title="${tip}">
              ${
                isEq
                  ? '<span class="vh-top-badge badge-used">Đang dùng</span>'
                  : locked
                    ? `<span class="vh-top-badge badge-locked">${LOCK_ICON_SVG}<span>${v.mo_khoa_so_loai} loài</span></span>`
                    : ''
              }
              <div class="vh-card-art">${art}</div>
              <div class="vh-card-name">${v.ten}</div>
            </button>`;
        })
        .join('');
    } else if (this.activeTab === 'boat') {
      bodyHtml = SKIFF_COLORWAYS.map((cw) => {
        const isEq = cw.id === equippedId;
        const locked = discovered < cw.unlockSpecies;
        const art = makeBoatSvg(cw.swatchTop, cw.swatchMid, cw.swatchBot, cw.id);
        return `
          <button type="button" class="vh-card ${isEq ? 'equipped' : ''} ${locked ? 'locked' : ''}" data-veh-type="boat" data-boat="${cw.id}" data-unlock="${cw.unlockSpecies}" data-name="${cw.name}" title="${cw.description}">
            ${
              isEq
                ? '<span class="vh-top-badge badge-used">Đang dùng</span>'
                : locked
                  ? `<span class="vh-top-badge badge-locked">${LOCK_ICON_SVG}<span>${cw.unlockSpecies} loài</span></span>`
                  : ''
            }
            <div class="vh-card-art">${art}</div>
            <div class="vh-card-name">${cw.name}</div>
          </button>`;
      }).join('');
    } else {
      bodyHtml = `
        <div class="vh-empty-land">
          <div style="font-size:36px;margin-bottom:8px;">🚲 🛵</div>
          <div>Chưa có xe trên bờ nào trong bảng <code>vehicles</code>.</div>
          <small>Admin có thể thêm Xe trên bờ trực tiếp tại /admin/dashboard!</small>
        </div>
      `;
    }

    const hintText = isBoating
      ? equippedId === 'outboard-motorboat'
        ? 'Đang đi thuyền máy · F đổi ghế · E×2 thu hồi'
        : 'Đang đi thuyền chèo · F đổi ghế · E×2 thu hồi'
      : isInWater
        ? 'Đang dưới nước · Bấm nút bên phải để gọi thuyền!'
        : 'Đi xuống nước để gọi thuyền (E)';

    const btnText = isBoating
      ? 'Xuống Thuyền (E)'
      : isInWater
        ? 'Gọi & Lên Thuyền'
        : 'Xuống Nước Để Gọi';

    this.panel.innerHTML = `
      <div class="gmodal-title-pill gmodal-title-cobalt">
        ${SAILBOAT_TITLE_SVG}
        <span>PHƯƠNG TIỆN</span>
      </div>
      <button type="button" class="gmodal-close-btn" id="vh-close" title="Đóng (V hoặc Esc)">✕</button>

      <div class="gmodal-inner vh-inner">
        <div class="vh-seg-row">${tabsHtml}</div>
        <div class="vh-well">
          <div class="vh-grid">${bodyHtml}</div>
        </div>
        <div class="vh-footer">
          <div class="vh-hint-pill">
            ${WAVE_ICON_SVG}
            <span>${hintText}</span>
          </div>
          <button type="button" class="gmodal-primary-btn vh-action-btn" id="vh-action">
            ${WAVE_ICON_SVG}
            <span>${btnText}</span>
          </button>
        </div>
      </div>
    `;

    this.panel.querySelector('#vh-close')!.addEventListener('click', () => this.toggle(false));

    this.panel.querySelector('#vh-action')!.addEventListener('click', () => {
      const msg = this.controller.toggleEmbarkDisembark();
      if (msg) this.showToast(msg);
      this.toggle(false);
    });

    this.panel.querySelectorAll<HTMLButtonElement>('.vh-seg-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.tab as VehicleTab;
        this.render();
      });
    });

    this.panel.querySelectorAll<HTMLButtonElement>('.vh-card[data-boat]').forEach((btn) => {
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
