import {
  BAG_CATALOG,
  BOTTOM_CATALOG,
  EYE_CATALOG,
  FACE_ACCESSORY_CATALOG,
  HAIR_CATALOG,
  HAT_CATALOG,
  HEAD_ACCESSORY_CATALOG,
  SHOES_CATALOG,
  TOP_CATALOG
} from '../data/catalog';
import { FishingController } from '../game/FishingController';
import {
  WardrobeCatalogRow,
  WardrobeCategoryRow,
  WardrobeItemCategory
} from '../net/SupabaseService';

type WardrobeCategory = WardrobeItemCategory;

function isImageUrl(val: string | null | undefined): boolean {
  if (!val) return false;
  const s = val.trim();
  return s.startsWith('http://') || s.startsWith('https://') || s.startsWith('/') || s.startsWith('data:image/');
}

interface DrawerDisplayItem {
  id: string;
  itemIndex: number;
  name: string;
  imageUrl?: string | null;
  swatchColor?: string | null;
  accentColor?: string | null;
  description?: string | null;
}

const TOP_SWATCHES = ['#f1f5f9', '#f97316', '#facc15', '#dc2626', '#1e293b', '#f8fafc', '#1e3a8a', '#e2e8f0', '#4d7c5f'];
const BOTTOM_SWATCHES = ['#2a607a', '#3b5240', '#1e293b', '#854d0e', '#475569', '#526552', '#312e81'];
const HAIR_SWATCHES = ['#1f2428', '#5c3a21', '#27272a', '#7c4a2d', '#d97706', '#334155', '#181c20', '#6b442a', '#7a4d32'];
const SHOE_SWATCHES = ['#e2e8f0', '#ef4444', '#1e293b', '#eab308', '#14171c', '#22c55e', '#8b5cf6'];
const EYE_SWATCHES = ['#3b2014', '#1d6fa5', '#1f8a5b', '#c97818', '#7c48c4', '#cc243c'];

const SHIRT_TITLE_SVG = `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M16.2 3L21 6.5l-2.3 3.4L17 8.8V21H7V8.8L5.3 9.9 3 6.5 7.8 3h2.1a2.2 2.2 0 0 0 4.2 0h2.1z"/></svg>`;
const SAVE_DISK_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M17 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7l-4-4zm-5 16a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm3-10H5V5h10v4z"/></svg>`;
const CHECK_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;

const TAB_VECTOR_ICONS: Record<WardrobeCategory, string> = {
  top: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M16 3l5 3.5-2.2 3.2L17 8.6V20H7V8.6L5.2 9.7 3 6.5 8 3h1.8a2.3 2.3 0 0 0 4.4 0H16z"/></svg>`,
  bottom: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6 3h12l1.2 18h-5.2l-2-9-2 9H4.8L6 3z"/></svg>`,
  hat: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M4 15a8 8 0 0 1 16 0h2a2 2 0 0 1 0 4H4a2 2 0 0 1 0-4z"/></svg>`,
  hair: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a8 8 0 0 0-8 8c0 3 1.4 5.5 3.5 7l.8-4.5c1.2-.8 2.4-1.5 3.7-2.2 1.3.7 2.5 1.4 3.7 2.2l.8 4.5c2.1-1.5 3.5-4 3.5-7a8 8 0 0 0-8-8z"/></svg>`,
  eye: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="7.5" cy="12" r="4"/><circle cx="16.5" cy="12" r="4"/><circle cx="7.5" cy="12" r="1.6" fill="currentColor"/><circle cx="16.5" cy="12" r="1.6" fill="currentColor"/></svg>`,
  bag: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M9 6a3 3 0 0 1 6 0h2a3 3 0 0 1 3 3v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a3 3 0 0 1 3-3h2zm2 0h2a1 1 0 0 0-2 0z"/></svg>`,
  head_accessory: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 14a8 8 0 0 1 16 0"/><rect x="3" y="13" width="4" height="7" rx="2" fill="currentColor"/><rect x="17" y="13" width="4" height="7" rx="2" fill="currentColor"/></svg>`,
  face_accessory: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="7" cy="12" r="3.6"/><circle cx="17" cy="12" r="3.6"/><path d="M10.6 12h2.8"/></svg>`,
  shoes: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M3 16v-5l4-2 4 4 8 1.5c1.5.3 2 1.5 2 2.5v2H3v-3z"/></svg>`
};

function makeItemSvg(
  cat: WardrobeCategory,
  idx: number,
  swatchColor?: string | null,
  accentColor?: string | null
): string {
  if (cat === 'top') {
    const c = swatchColor || TOP_SWATCHES[idx % TOP_SWATCHES.length];
    const accent = accentColor || (idx === 0 ? '#14b8a6' : 'rgba(15,23,42,0.22)');
    return `<svg viewBox="0 0 64 64" width="54" height="54">
      <path d="M20 12 L44 12 L56 24 L48 33 L43 28 L43 54 L21 54 L21 28 L16 33 L8 24 Z" fill="${c}" stroke="#253549" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M26 12 Q32 20 38 12" fill="none" stroke="${accent}" stroke-width="3.2" stroke-linecap="round"/>
      <line x1="32" y1="20" x2="32" y2="54" stroke="${accent}" stroke-width="2" opacity="0.65"/>
    </svg>`;
  }
  if (cat === 'bag') {
    if (idx === 1) {
      return `<svg viewBox="0 0 64 64" width="54" height="54">
        <circle cx="32" cy="32" r="20" fill="none" stroke="#94a3b8" stroke-width="3" stroke-dasharray="5 4"/>
        <line x1="20" y1="20" x2="44" y2="44" stroke="#ef4444" stroke-width="3.5" stroke-linecap="round"/>
      </svg>`;
    }
    const colors = [
      ['#dc2626', '#b8a286', '#f8fafc'],
      ['#94a3b8', '#64748b', '#fff'],
      ['#1f252b', '#11161a', '#e2e8f0'],
      ['#d63636', '#9e1c1c', '#f8fafc'],
      ['#78716c', '#57534e', '#e7e5e4'],
      ['#f1f5f9', '#cbd5e1', '#64748b'],
      ['#4b616b', '#33464f', '#cbd5e1'],
      ['#3d6e4c', '#8a5a36', '#e8c266'],
      ['#232830', '#3a414d', '#f5c542'],
      ['#266da8', '#1b4e7a', '#f8fafc']
    ];
    const [defBody, defFlap, buckle] = colors[idx % colors.length];
    const body = swatchColor || defBody;
    const flap = accentColor || defFlap;
    return `<svg viewBox="0 0 64 64" width="54" height="54">
      <path d="M22 18 C22 10, 42 10, 42 18" fill="none" stroke="${flap}" stroke-width="4" stroke-linecap="round"/>
      <rect x="15" y="18" width="34" height="36" rx="8" fill="${body}" stroke="#1e293b" stroke-width="2.2"/>
      <rect x="15" y="18" width="34" height="12" rx="6" fill="${flap}" stroke="#1e293b" stroke-width="1.8"/>
      <rect x="20" y="34" width="24" height="14" rx="4" fill="${flap}" opacity="0.85"/>
      <rect x="28" y="27" width="8" height="5" rx="2" fill="${buckle}"/>
    </svg>`;
  }
  if (cat === 'hat') {
    if (idx === 1) {
      return `<svg viewBox="0 0 64 64" width="54" height="54">
        <circle cx="32" cy="32" r="20" fill="none" stroke="#94a3b8" stroke-width="3" stroke-dasharray="5 4"/>
        <line x1="20" y1="20" x2="44" y2="44" stroke="#ef4444" stroke-width="3.5" stroke-linecap="round"/>
      </svg>`;
    }
    if (idx === 4) {
      const brim = swatchColor || '#d8c39e';
      const band = accentColor || '#3b6e52';
      return `<svg viewBox="0 0 64 64" width="54" height="54">
        <path d="M18 36 L22 18 L42 18 L46 36 Z" fill="${brim}" stroke="#6b5437" stroke-width="2.2" stroke-linejoin="round"/>
        <rect x="18" y="30" width="28" height="6" fill="${band}"/>
        <ellipse cx="32" cy="39" rx="24" ry="7" fill="${brim}" stroke="#6b5437" stroke-width="2.2"/>
      </svg>`;
    }
    const c = swatchColor || (idx === 2 ? '#252a32' : idx === 3 ? '#244785' : '#dc2626');
    const d = accentColor || (idx === 2 ? '#111318' : idx === 3 ? '#152b54' : '#991b1b');
    return `<svg viewBox="0 0 64 64" width="54" height="54">
      <path d="M14 40 C14 18, 50 18, 50 40 Z" fill="${c}" stroke="${d}" stroke-width="2.2"/>
      <path d="M46 35 L58 38 C59 42, 54 44, 46 42 Z" fill="${d}" stroke="${d}" stroke-width="2"/>
      <rect x="24" y="32" width="16" height="7" rx="3.5" fill="#18181b"/>
      <rect x="26" y="34.5" width="12" height="3" rx="1.5" fill="${c}"/>
      <circle cx="32" cy="19" r="3" fill="${d}"/>
    </svg>`;
  }
  if (cat === 'hair') {
    const c = swatchColor || HAIR_SWATCHES[idx % HAIR_SWATCHES.length];
    return `<svg viewBox="0 0 64 64" width="54" height="54">
      <ellipse cx="32" cy="39" rx="14" ry="15" fill="#f3cfa9" stroke="#7c5a3e" stroke-width="1.8"/>
      <path d="M15 36 C14 14, 50 14, 49 36 L44 29 L38 34 L32 27 L26 34 L20 29 Z" fill="${c}" stroke="#18181b" stroke-width="2" stroke-linejoin="round"/>
    </svg>`;
  }
  if (cat === 'eye') {
    const iris = swatchColor || EYE_SWATCHES[idx % EYE_SWATCHES.length];
    return `<svg viewBox="0 0 64 64" width="54" height="54">
      <ellipse cx="32" cy="34" rx="22" ry="15" fill="#ffffff" stroke="#1e293b" stroke-width="2.4"/>
      <circle cx="32" cy="34" r="11" fill="${iris}"/>
      <circle cx="32" cy="34" r="5" fill="#0f172a"/>
      <circle cx="36" cy="30" r="3.4" fill="#ffffff"/>
      <circle cx="28" cy="38" r="1.8" fill="#ffffff" opacity="0.85"/>
      <path d="M10 30 Q32 16 54 30" fill="none" stroke="#1e293b" stroke-width="3.8" stroke-linecap="round"/>
    </svg>`;
  }
  if (cat === 'head_accessory') {
    const c = swatchColor || '#f8fafc';
    if (idx === 0) {
      return `<svg viewBox="0 0 64 64" width="54" height="54">
        <circle cx="32" cy="32" r="20" fill="#e2e8f0" stroke="#64748b" stroke-width="2.4"/>
        <line x1="18" y1="18" x2="46" y2="46" stroke="#ef4444" stroke-width="3.4" stroke-linecap="round"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 64 64" width="54" height="54">
      <path d="M14 34 A18 18 0 0 1 50 34" fill="none" stroke="${c}" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M14 34 A18 18 0 0 1 50 34" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round"/>
      <rect x="8" y="30" width="11" height="19" rx="5" fill="${c}" stroke="#1e293b" stroke-width="2"/>
      <rect x="45" y="30" width="11" height="19" rx="5" fill="${c}" stroke="#1e293b" stroke-width="2"/>
    </svg>`;
  }
  if (cat === 'face_accessory') {
    const c = swatchColor || '#f8fafc';
    const accent = accentColor || '#94a3b8';
    if (idx === 0) {
      return `<svg viewBox="0 0 64 64" width="54" height="54">
        <circle cx="32" cy="32" r="20" fill="#e2e8f0" stroke="#64748b" stroke-width="2.4"/>
        <line x1="18" y1="18" x2="46" y2="46" stroke="#ef4444" stroke-width="3.4" stroke-linecap="round"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 64 64" width="54" height="54">
      <path d="M14 26 Q32 22 50 26 L46 44 Q32 50 18 44 Z" fill="${c}" stroke="#1e293b" stroke-width="2" stroke-linejoin="round"/>
      <path d="M14 29 Q6 31 12 40" fill="none" stroke="${accent}" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M50 29 Q58 31 52 40" fill="none" stroke="${accent}" stroke-width="2.4" stroke-linecap="round"/>
      <line x1="22" y1="33" x2="42" y2="33" stroke="${accent}" stroke-width="1.6" opacity="0.6"/>
      <line x1="23" y1="38" x2="41" y2="38" stroke="${accent}" stroke-width="1.6" opacity="0.6"/>
    </svg>`;
  }
  if (cat === 'bottom') {
    const c = swatchColor || BOTTOM_SWATCHES[idx % BOTTOM_SWATCHES.length];
    return `<svg viewBox="0 0 64 64" width="54" height="54">
      <path d="M18 12 L46 12 L50 52 L35 52 L32 30 L29 52 L14 52 Z" fill="${c}" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
      <line x1="18" y1="19" x2="46" y2="19" stroke="rgba(255,255,255,0.35)" stroke-width="2"/>
    </svg>`;
  }
  const c = swatchColor || SHOE_SWATCHES[idx % SHOE_SWATCHES.length];
  const lace = accentColor || '#ef4444';
  return `<svg viewBox="0 0 64 64" width="54" height="54">
    <path d="M14 26 L28 26 L36 38 L52 40 C55 41, 56 46, 54 48 L12 48 L12 30 Z" fill="${c}" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
    <rect x="12" y="45" width="43" height="5" rx="2.5" fill="#ffffff" stroke="#1e293b" stroke-width="1.8"/>
    <line x1="29" y1="32" x2="36" y2="33" stroke="${lace}" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`;
}

const CAT_TABS: { id: WardrobeCategory; label: string; icon: string }[] = [
  { id: 'top', label: 'Áo', icon: '👕' },
  { id: 'bottom', label: 'Quần', icon: '👖' },
  { id: 'hat', label: 'Mũ', icon: '🧢' },
  { id: 'hair', label: 'Tóc', icon: '💇' },
  { id: 'eye', label: 'Mắt', icon: '👀' },
  { id: 'bag', label: 'Túi', icon: '🎒' },
  { id: 'head_accessory', label: 'PK Đầu', icon: '🎧' },
  { id: 'face_accessory', label: 'PK Mặt', icon: '🕶️' },
  { id: 'shoes', label: 'Giày', icon: '👟' }
];

/**
 * Glossy Navy-Bezel & Ice-Blue 4-Column "TỦ ĐỒ" Drawer (`src/ui/WardrobeDrawer.ts`) matching Reference Image 2.
 */
export class WardrobeDrawer {
  public readonly root: HTMLDivElement;
  private panel: HTMLDivElement;
  private open = false;
  private activeCat: WardrobeCategory = 'top';
  private remoteCategories: { id: WardrobeCategory; label: string; icon: string }[] | null = null;
  private remoteCatalog: Partial<Record<WardrobeCategory, DrawerDisplayItem[]>> = {};

  public onOpenChanged?: (open: boolean) => void;
  public onSaveRequested?: () => void;

  constructor(
    private controller: FishingController,
    private showToast: (msg: string) => void
  ) {
    this.root = document.createElement('div');
    this.root.className = 'wd-drawer-wrap';

    this.panel = document.createElement('div');
    this.panel.className = 'gmodal-frame wd-frame';
    this.root.appendChild(this.panel);

    document.body.appendChild(this.root);
  }

  public setRemoteCategories(rows: WardrobeCategoryRow[]): void {
    if (!rows || rows.length === 0) return;
    this.remoteCategories = rows
      .filter((r) => (r.ma_danh_muc as string) !== 'accessory')
      .map((r) => ({
        id: r.ma_danh_muc,
        label: r.ten_danh_muc,
        icon: r.icon || '👕'
      }));
    if (!this.remoteCategories.some((c) => c.id === 'head_accessory')) {
      this.remoteCategories.push({ id: 'head_accessory', label: 'PK Đầu', icon: '🎧' });
    }
    if (!this.remoteCategories.some((c) => c.id === 'face_accessory')) {
      this.remoteCategories.push({ id: 'face_accessory', label: 'PK Mặt', icon: '🕶️' });
    }
    if (!this.remoteCategories.some((c) => c.id === this.activeCat)) {
      this.activeCat = this.remoteCategories[0].id;
    }
    if (this.open) {
      this.render();
    }
  }

  public setRemoteCatalog(rows: WardrobeCatalogRow[]): void {
    if (!rows || rows.length === 0) return;
    const grouped: Partial<Record<WardrobeCategory, DrawerDisplayItem[]>> = {};
    for (const row of rows) {
      const list = grouped[row.ma_danh_muc] ?? [];
      list.push({
        id: row.ma_do,
        itemIndex: Number(row.item_index),
        name: row.ten,
        imageUrl: row.anh_url,
        swatchColor: row.mau_chinh,
        accentColor: row.mau_phu,
        description: row.mo_ta
      });
      grouped[row.ma_danh_muc] = list;
    }
    this.remoteCatalog = grouped;
    if (this.open) {
      this.render();
    }
  }

  private getItemsForCategory(cat: WardrobeCategory): DrawerDisplayItem[] {
    const remote = this.remoteCatalog[cat];
    if (remote && remote.length > 0) return remote;
    const fallback =
      cat === 'top'
        ? TOP_CATALOG
        : cat === 'bag'
          ? BAG_CATALOG
          : cat === 'hat'
            ? HAT_CATALOG
            : cat === 'hair'
              ? HAIR_CATALOG
              : cat === 'eye'
                ? EYE_CATALOG
                : cat === 'head_accessory'
                  ? HEAD_ACCESSORY_CATALOG
                  : cat === 'face_accessory'
                    ? FACE_ACCESSORY_CATALOG
                    : cat === 'bottom'
                      ? BOTTOM_CATALOG
                      : SHOES_CATALOG;
    return fallback.map((it, idx) => ({
      id: it.id,
      itemIndex: idx,
      name: it.name
    }));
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
    const items = this.getItemsForCategory(this.activeCat);

    const equippedIdx =
      this.activeCat === 'top'
        ? w.topIndex
        : this.activeCat === 'bag'
          ? (w.bagIndex ?? 0)
          : this.activeCat === 'hat'
            ? (w.hatIndex ?? 0)
            : this.activeCat === 'hair'
              ? w.hairIndex
              : this.activeCat === 'eye'
                ? (w.eyeIndex ?? 0)
                : this.activeCat === 'head_accessory'
                  ? (w.headAccessoryIndex ?? 0)
                  : this.activeCat === 'face_accessory'
                    ? (w.faceAccessoryIndex ?? 0)
                    : this.activeCat === 'bottom'
                      ? w.bottomIndex
                      : w.shoesIndex;

    const tabs = this.remoteCategories ?? CAT_TABS;
    const topTabsHtml = tabs
      .map((t) => {
        const iconHtml = isImageUrl(t.icon)
          ? `<img src="${t.icon}" alt="${t.label}" referrerpolicy="no-referrer" style="width:18px;height:18px;object-fit:contain;border-radius:4px;" />`
          : TAB_VECTOR_ICONS[t.id] ?? t.icon;
        return `
      <button type="button" class="wd-pill-tab ${this.activeCat === t.id ? 'active' : ''}" data-cat="${t.id}">
        <span class="wd-pill-ico">${iconHtml}</span>
        <span class="wd-pill-lbl">${t.label}</span>
      </button>`;
      })
      .join('');

    const cardsHtml = items
      .map((item) => {
        const isEq = item.itemIndex === equippedIdx;
        const artHtml = item.imageUrl
          ? `<img src="${item.imageUrl}" alt="${item.name}" referrerpolicy="no-referrer" class="wd-card-img" />`
          : makeItemSvg(this.activeCat, item.itemIndex, item.swatchColor, item.accentColor);
        const tip = item.description ? `${item.name} — ${item.description}` : item.name;
        return `
        <button type="button" class="wd-card ${isEq ? 'equipped' : ''}" data-idx="${item.itemIndex}" title="${tip}">
          ${isEq ? `<span class="wd-check-dot">${CHECK_SVG}</span>` : ''}
          <div class="wd-card-art">${artHtml}</div>
          <div class="wd-card-name">${item.name}</div>
          ${isEq ? '<span class="wd-wearing-pill">Đang mặc</span>' : ''}
        </button>`;
      })
      .join('');

    this.panel.innerHTML = `
      <div class="gmodal-title-pill gmodal-title-cobalt">
        ${SHIRT_TITLE_SVG}
        <span>TỦ ĐỒ</span>
      </div>
      <button type="button" class="gmodal-close-btn" id="wd-close" title="Đóng (C hoặc Esc)">✕</button>

      <div class="gmodal-inner wd-inner">
        <div class="wd-pill-strip">${topTabsHtml}</div>
        <div class="wd-well">
          <div class="wd-grid-4">${cardsHtml}</div>
        </div>
        <div class="wd-footer-row">
          <div class="wd-info-strip">
            <span class="wd-info-dot">i</span>
            <span>Kéo chuột phải để xoay nhân vật</span>
          </div>
          <button type="button" class="gmodal-primary-btn wd-save-pill" id="wd-save">
            ${SAVE_DISK_SVG}
            <span>Lưu Trang Phục</span>
          </button>
        </div>
      </div>
    `;

    this.panel.querySelector('#wd-close')!.addEventListener('click', () => this.toggle(false));

    this.panel.querySelector('#wd-save')!.addEventListener('click', () => {
      this.onSaveRequested?.();
      this.showToast('✨ Đã lưu trang phục của bạn!');
      this.toggle(false);
    });

    this.panel.querySelectorAll<HTMLButtonElement>('.wd-pill-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCat = btn.dataset.cat as WardrobeCategory;
        this.render();
      });
    });

    this.panel.querySelectorAll<HTMLButtonElement>('.wd-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        const nextW = { ...this.controller.saveState.wardrobe };
        if (this.activeCat === 'top') nextW.topIndex = idx;
        else if (this.activeCat === 'bag') nextW.bagIndex = idx;
        else if (this.activeCat === 'hat') nextW.hatIndex = idx;
        else if (this.activeCat === 'hair') nextW.hairIndex = idx;
        else if (this.activeCat === 'eye') nextW.eyeIndex = idx;
        else if (this.activeCat === 'head_accessory') nextW.headAccessoryIndex = idx;
        else if (this.activeCat === 'face_accessory') nextW.faceAccessoryIndex = idx;
        else if (this.activeCat === 'bottom') nextW.bottomIndex = idx;
        else nextW.shoesIndex = idx;
        this.controller.setWardrobe(nextW);
        this.render();
      });
    });
  }
}
