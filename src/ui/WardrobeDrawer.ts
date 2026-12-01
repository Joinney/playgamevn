import { BOTTOM_CATALOG, HAIR_CATALOG, SHOES_CATALOG, TOP_CATALOG } from '../data/catalog';
import { FishingController } from '../game/FishingController';

type WardrobeCategory = 'top' | 'bottom' | 'hair' | 'shoes';

const TOP_SWATCHES = ['#f1f5f9', '#6e472b', '#22c55e', '#7c3aed', '#0ea5e9', '#f97316', '#ec4899', '#eab308', '#334155'];
const BOTTOM_SWATCHES = ['#2a607a', '#3b5240', '#1e293b', '#854d0e', '#475569', '#991b1b', '#312e81'];
const HAIR_SWATCHES = ['#1f2428', '#5c3a21', '#27272a', '#7c4a2d', '#d97706', '#334155', '#dc2626'];
const SHOE_SWATCHES = ['#e2e8f0', '#ef4444', '#1e293b', '#3b82f6', '#eab308', '#22c55e', '#8b5cf6'];

function makeItemSvg(cat: WardrobeCategory, idx: number): string {
  if (cat === 'top') {
    const c = TOP_SWATCHES[idx % TOP_SWATCHES.length];
    const accent = idx === 0 ? '#22b8aa' : 'rgba(15,23,42,0.28)';
    return `<svg viewBox="0 0 64 64" width="54" height="54">
      <path d="M20 12 L44 12 L56 24 L48 33 L43 28 L43 54 L21 54 L21 28 L16 33 L8 24 Z" fill="${c}" stroke="#263544" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M26 12 Q32 20 38 12" fill="none" stroke="${accent}" stroke-width="3.2" stroke-linecap="round"/>
      <line x1="32" y1="20" x2="32" y2="54" stroke="${accent}" stroke-width="2.2" opacity="0.75"/>
    </svg>`;
  }
  if (cat === 'bottom') {
    const c = BOTTOM_SWATCHES[idx % BOTTOM_SWATCHES.length];
    return `<svg viewBox="0 0 64 64" width="54" height="54">
      <path d="M18 12 L46 12 L50 52 L35 52 L32 30 L29 52 L14 52 Z" fill="${c}" stroke="#1e293b" stroke-width="2.4" stroke-linejoin="round"/>
      <line x1="18" y1="19" x2="46" y2="19" stroke="rgba(255,255,255,0.35)" stroke-width="2"/>
    </svg>`;
  }
  if (cat === 'hair') {
    if (idx === HAIR_CATALOG.length - 1) {
      // Iconic Backward Red Snapback Cap!
      return `<svg viewBox="0 0 64 64" width="54" height="54">
        <path d="M14 40 C14 18, 50 18, 50 40 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="2.4"/>
        <path d="M46 35 L58 38 C59 42, 54 44, 46 42 Z" fill="#b91c1c" stroke="#7f1d1d" stroke-width="2"/>
        <rect x="24" y="32" width="16" height="7" rx="3.5" fill="#18181b"/>
        <rect x="26" y="34.5" width="12" height="3" rx="1.5" fill="#ef4444"/>
        <circle cx="32" cy="19" r="3" fill="#991b1b"/>
      </svg>`;
    }
    const c = HAIR_SWATCHES[idx % HAIR_SWATCHES.length];
    return `<svg viewBox="0 0 64 64" width="54" height="54">
      <ellipse cx="32" cy="39" rx="14" ry="15" fill="#f3cfa9" stroke="#7c5a3e" stroke-width="1.8"/>
      <path d="M15 36 C14 14, 50 14, 49 36 L44 29 L38 34 L32 27 L26 34 L20 29 Z" fill="${c}" stroke="#18181b" stroke-width="2" stroke-linejoin="round"/>
    </svg>`;
  }
  const c = SHOE_SWATCHES[idx % SHOE_SWATCHES.length];
  return `<svg viewBox="0 0 64 64" width="54" height="54">
    <path d="M14 26 L28 26 L36 38 L52 40 C55 41, 56 46, 54 48 L12 48 L12 30 Z" fill="${c}" stroke="#1e293b" stroke-width="2.4" stroke-linejoin="round"/>
    <rect x="12" y="45" width="43" height="5" rx="2.5" fill="#ffffff" stroke="#1e293b" stroke-width="1.8"/>
    <line x1="29" y1="32" x2="36" y2="33" stroke="#ef4444" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`;
}

const CAT_TABS: { id: WardrobeCategory; label: string; icon: string }[] = [
  { id: 'top', label: 'Áo', icon: '👕' },
  { id: 'bottom', label: 'Quần', icon: '👖' },
  { id: 'hair', label: 'Tóc & Mũ', icon: '🧢' },
  { id: 'shoes', label: 'Giày', icon: '👟' }
];

/**
 * Right-Side Sky-Blue "TỦ ĐỒ" Dressing Room Panel (`src/ui/WardrobeDrawer.ts`) matching Image 2.
 * Pairs with the smooth Wardrobe Camera in `main.ts` that zooms into the 3D character on the left!
 */
export class WardrobeDrawer {
  public readonly root: HTMLDivElement;
  private panel: HTMLDivElement;
  private open = false;
  private activeCat: WardrobeCategory = 'top';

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

    const w = this.controller.saveState.wardrobe;
    const items =
      this.activeCat === 'top'
        ? TOP_CATALOG
        : this.activeCat === 'bottom'
          ? BOTTOM_CATALOG
          : this.activeCat === 'hair'
            ? HAIR_CATALOG
            : SHOES_CATALOG;
    const equippedIdx =
      this.activeCat === 'top'
        ? w.topIndex
        : this.activeCat === 'bottom'
          ? w.bottomIndex
          : this.activeCat === 'hair'
            ? w.hairIndex
            : w.shoesIndex;

    const topTabsHtml = CAT_TABS.map(
      (t) => `
      <button type="button" class="wd-top-tab ${this.activeCat === t.id ? 'active' : ''}" data-cat="${t.id}">
        <span class="wd-tab-icon">${t.icon}</span>
        <span class="wd-tab-label">${t.label}</span>
      </button>`
    ).join('');

    const cardsHtml = items
      .map((item, idx) => {
        const isEq = idx === equippedIdx;
        return `
        <button type="button" class="wd-item-card ${isEq ? 'equipped' : ''}" data-idx="${idx}" title="${item.name}">
          ${isEq ? '<span class="wd-equipped-badge">Đang mặc</span>' : ''}
          <div class="wd-item-art">${makeItemSvg(this.activeCat, idx)}</div>
          <div class="wd-item-name">${item.name}</div>
        </button>`;
      })
      .join('');

    this.panel.innerHTML = `
      <div class="wd-header">
        <div class="wd-title">TỦ ĐỒ</div>
        <button type="button" class="pm-close-btn" id="wd-close" title="Đóng (C hoặc Esc)">✕</button>
      </div>
      <div class="wd-top-tabs">${topTabsHtml}</div>
      <div class="wd-grid-scroll">
        <div class="wd-item-grid">${cardsHtml}</div>
      </div>
      <div class="wd-footer">
        <span class="wd-spin-tip">⟳ Kéo chuột phải để xoay nhân vật</span>
        <button type="button" class="wd-save-btn" id="wd-save">Lưu Trang Phục</button>
      </div>
    `;

    this.panel.querySelector('#wd-close')!.addEventListener('click', () => this.toggle(false));

    this.panel.querySelector('#wd-save')!.addEventListener('click', () => {
      this.showToast('✨ Đã lưu trang phục của bạn!');
      this.toggle(false);
    });

    this.panel.querySelectorAll<HTMLButtonElement>('.wd-top-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCat = btn.dataset.cat as WardrobeCategory;
        this.render();
      });
    });

    this.panel.querySelectorAll<HTMLButtonElement>('.wd-item-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        const nextW = { ...this.controller.saveState.wardrobe };
        if (this.activeCat === 'top') nextW.topIndex = idx;
        else if (this.activeCat === 'bottom') nextW.bottomIndex = idx;
        else if (this.activeCat === 'hair') nextW.hairIndex = idx;
        else nextW.shoesIndex = idx;
        this.controller.setWardrobe(nextW);
        this.render();
      });
    });
  }
}
