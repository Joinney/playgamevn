import { SKIFF_COLORWAYS } from '../data/catalog';
import { FishingController } from '../game/FishingController';
import { SkiffColorwayId } from '../types';

type VehicleTab = 'boat' | 'land';

function makeBoatSvg(hullHex: string, trimHex: string, accentHex: string): string {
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

  public onOpenChanged?: (open: boolean) => void;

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
    if (this.activeTab === 'boat') {
      const discovered = this.controller.getDiscoveredCount();
      bodyHtml = SKIFF_COLORWAYS.map((cw) => {
        const isEq = cw.id === equippedId;
        const locked = discovered < cw.unlockSpecies;
        const art = makeBoatSvg(cw.swatchTop, cw.swatchMid, cw.swatchBot);
        return `
          <button type="button" class="wd-item-card ${isEq ? 'equipped' : ''}" data-boat="${cw.id}" ${locked ? 'style="opacity:0.65;"' : ''} title="${cw.description}">
            ${isEq ? '<span class="wd-equipped-badge">Đang dùng</span>' : locked ? `<span class="wd-equipped-badge" style="background:#475569;">🔒 ${cw.unlockSpecies} loài</span>` : ''}
            <div class="wd-item-art">${art}</div>
            <div class="wd-item-name">${cw.name}</div>
          </button>`;
      }).join('');
    } else {
      bodyHtml = `
        <div style="grid-column:1 / -1;padding:28px 16px;text-align:center;color:#334155;font-weight:700;font-size:13px;background:rgba(255,255,255,0.55);border-radius:14px;border:1.5px dashed rgba(51,65,85,0.25);">
          <div style="font-size:34px;margin-bottom:8px;">🚲 🛵</div>
          Xe đạp & xe dạo làng ven hồ đang được chuẩn bị!<br/>
          <span style="font-weight:500;font-size:12px;color:#64748b;">Hiện tại bạn có thể chọn màu Thuyền ở tab bên cạnh.</span>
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
        <span class="wd-spin-tip">⛵ Phím E để lên / xuống thuyền</span>
        <button type="button" class="wd-save-btn" id="vh-action">
          ${isBoating ? '🚶 Xuống Bờ (E)' : '⛵ Lên Thuyền (E)'}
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
        const boatId = btn.dataset.boat as SkiffColorwayId;
        const found = SKIFF_COLORWAYS.find((c) => c.id === boatId);
        if (found && this.controller.getDiscoveredCount() < found.unlockSpecies) {
          this.showToast(`🔒 Cần câu đủ ${found.unlockSpecies} loài cá để mở khóa ${found.name}!`);
          return;
        }
        this.controller.equipColorway(boatId);
        this.showToast(`⛵ Đã chọn phương tiện: ${found?.name ?? boatId}`);
        this.render();
      });
    });
  }
}
