import * as THREE from 'three';
import {
  buildAiPromptForOutfit,
  buildDetailedExportJson,
  CUSTOM_PATTERN_OPTIONS,
  CustomOutfitCategory,
  CustomOutfitPattern,
  CustomOutfitSpec,
  customOutfitRegistry,
  encodeCustomOutfitSpec,
  parseCustomOutfitSpec
} from '../player/CustomOutfitSystem';
import { MessengerSkinnedPlayer } from '../world/MessengerSkinnedPlayer';
import {
  AdminService,
  AdminWardrobeItemRow,
  AdminWardrobeTable,
  WARDROBE_TABLE_META
} from './AdminService';

const BASE_SHAPES: Record<Exclude<CustomOutfitCategory, 'eye'>, { idx: number; label: string }[]> = {
  top: [
    { idx: 0, label: 'Phom 0 — Áo Khoác Dáng Rộng (VDT)' },
    { idx: 1, label: 'Phom 1 — Áo Khoác Cổ Bẻ' },
    { idx: 2, label: 'Phom 2 — Áo Hoodie Có Mũ Sau Gáy' },
    { idx: 3, label: 'Phom 3 — Áo Sơ Mi Dã Ngoại' },
    { idx: 4, label: 'Phom 4 — Áo Thun Trẻ Trung' },
    { idx: 5, label: 'Phom 5 — Áo Gió Thể Thao' }
  ],
  bottom: [
    { idx: 0, label: 'Phom 0 — Quần Short Ngang Gối' },
    { idx: 1, label: 'Phom 1 — Quần Jean Ống Rộng' },
    { idx: 2, label: 'Phom 2 — Quần Jogger Thể Thao' },
    { idx: 3, label: 'Phom 3 — Quần Short Rộng' },
    { idx: 4, label: 'Phom 4 — Quần Kaki Xắn Gấu' },
    { idx: 5, label: 'Phom 5 — Quần Ống Rộng' }
  ],
  shoes: [
    { idx: 0, label: 'Phom 0 — Sneaker Đế Dày' },
    { idx: 1, label: 'Phom 1 — Giày Cổ Cao Retro' },
    { idx: 2, label: 'Phom 2 — Giày Cổ Thấp Tối Giản' },
    { idx: 3, label: 'Phom 3 — Giày Thể Thao Cổ Cao' },
    { idx: 4, label: 'Phom 4 — Ủng Dã Ngoại' },
    { idx: 5, label: 'Phom 5 — Giày Chạy Bộ' }
  ],
  bag: [
    { idx: 0, label: 'Phom 0 — Túi Đeo Chéo Canvas' },
    { idx: 2, label: 'Phom 2 — Túi Đeo Chéo Hộp' },
    { idx: 3, label: 'Phom 3 — Balo Thể Thao Lớn' },
    { idx: 4, label: 'Phom 4 — Túi Đeo Chéo Nhỏ' },
    { idx: 5, label: 'Phom 5 — Balo Dây Rút' },
    { idx: 6, label: 'Phom 6 — Túi Vải Mềm' },
    { idx: 7, label: 'Phom 7 — Balo Dã Ngoại 3D' }
  ],
  hat: [
    { idx: 0, label: 'Phom 0 — Mũ Lưỡi Trai Đội Ngược' },
    { idx: 4, label: 'Phom 4 — Nón Tai Bèo Câu Cá' }
  ],
  hair: [
    { idx: 0, label: 'Phom 0 — Tóc Búi Đôi' },
    { idx: 1, label: 'Phom 1 — Tóc Ngắn Xoăn Nhẹ' },
    { idx: 2, label: 'Phom 2 — Tóc Streetwear' },
    { idx: 3, label: 'Phom 3 — Tóc Mùa Đông' },
    { idx: 4, label: 'Phom 4 — Tóc Bob Ngang Vai' },
    { idx: 5, label: 'Phom 5 — Tóc Ngắn Cá Tính' },
    { idx: 6, label: 'Phom 6 — Tóc Đen Cần Thủ' },
    { idx: 7, label: 'Phom 7 — Tóc Dài Uốn Sóng Nâu' },
    { idx: 8, label: 'Phom 8 — Tóc Đuôi Ngựa Cao Sóng Nâu' }
  ],
  accessory: [
    { idx: 1, label: 'Phom 1 — Tai Nghe Chụp Tai' },
    { idx: 2, label: 'Phom 2 — Khẩu Trang Ôm Mặt' },
    { idx: 3, label: 'Phom 3 — Tai Nghe + Khẩu Trang' }
  ]
};

const PREVIEW_INDEX = 999;

/**
 * Interactive 3D Outfit Designer Studio inside `/admin/dashboard`.
 * Lets the admin design custom Shirts, Pants, Shoes, Hats, Bags, and Hair right on the live 3D character,
 * export/import `.json` outfit design files, capture a 3D snapshot thumbnail, and publish directly to Supabase!
 */
export class OutfitDesignerStudio {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private turntableGroup: THREE.Group | null = null;
  private player: MessengerSkinnedPlayer | null = null;
  private rafId: number | null = null;
  private rotY = 0.25;
  private targetRotY = 0.25;
  private zoomDist = 3.8;
  private dragging = false;
  private lastX = 0;

  private editingMaDo: string | null = null;
  private editingItemIndex: number | null = null;

  private spec: CustomOutfitSpec = {
    type: 'custom-outfit-v1',
    category: 'top',
    baseIndex: 4,
    primaryColor: '#1d4ed8',
    secondaryColor: '#0f172a',
    accentColor: '#facc15',
    pattern: 'solid',
    patternScale: 4,
    collar: { style: 'none', color: '#facc15', thickness: 0.012 },
    sleeves: { stripes: 0, stripeColor: '#facc15', raglanPiping: false },
    elements: []
  };

  private itemName = 'Trang Phục Tự Thiết Kế';
  private itemPrice = 0;
  private itemDesc = 'Thiết kế tùy chỉnh theo JSON';
  private customThumbUrl = '';
  private statusMsg = '';
  private statusErr = false;

  constructor(
    private service: AdminService,
    private getTableRows: (table: AdminWardrobeTable) => AdminWardrobeItemRow[],
    private onPublished: (msg: string) => Promise<void>
  ) {}

  /**
   * Loads ANY existing item from the database into the 3D Designer Studio
   * so you can inspect, edit, or export its exact JSON!
   */
  public loadFromExistingItem(row: AdminWardrobeItemRow): void {
    const parsed = parseCustomOutfitSpec(row.model_url);
    const cat = row.ma_danh_muc === 'eye' ? 'top' : row.ma_danh_muc;
    this.editingMaDo = row.ma_do;
    this.editingItemIndex = row.item_index;
    this.itemName = row.ten;
    this.itemPrice = row.gia ?? 0;
    this.itemDesc = row.mo_ta || '';
    this.customThumbUrl = row.anh_url || '';
    this.spec = parsed ?? {
      type: 'custom-outfit-v1',
      category: cat,
      baseIndex: row.item_index % 6,
      primaryColor: row.mau_chinh || '#38bdf8',
      secondaryColor: row.mau_phu || '#1e293b',
      accentColor: '#facc15',
      pattern: 'solid',
      patternScale: 4,
      collar: { style: 'none', color: '#facc15', thickness: 0.012 },
      sleeves: { stripes: 0, stripeColor: '#facc15', raglanPiping: false },
      elements: []
    };
    this.statusMsg = `✅ Đã nạp "${row.ten}" (${row.ma_do}) vào Studio 3D để tùy chỉnh & xuất JSON.`;
    this.statusErr = false;
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    customOutfitRegistry.clear(this.spec.category, PREVIEW_INDEX);
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
    this.turntableGroup = null;
    this.player = null;
  }

  private getTargetMeta() {
    return WARDROBE_TABLE_META.find((m) => m.code === this.spec.category) ?? WARDROBE_TABLE_META[0];
  }

  private computeNextCodes(): { maDo: string; itemIndex: number } {
    if (this.editingMaDo !== null && this.editingItemIndex !== null) {
      return { maDo: this.editingMaDo, itemIndex: this.editingItemIndex };
    }
    const meta = this.getTargetMeta();
    const rows = this.getTableRows(meta.table);
    const nextIdx = rows.length > 0 ? Math.max(...rows.map((r) => r.item_index)) + 1 : 6;
    return {
      maDo: `${meta.prefix}_${String(nextIdx).padStart(2, '0')}`,
      itemIndex: nextIdx
    };
  }

  public mountInto(container: HTMLElement): void {
    this.dispose();
    const { maDo, itemIndex } = this.computeNextCodes();
    const cat = this.spec.category as Exclude<CustomOutfitCategory, 'eye'>;
    const shapes = BASE_SHAPES[cat] ?? BASE_SHAPES.top;

    container.innerHTML = `
      <div class="admin-panel">
        <div class="admin-toolbar">
          <div>
            <strong style="font-size:15.5px;">🎨 Studio Thiết Kế Trang Phục 3D (Định dạng JSON tự nhận diện)</strong>
            <div style="font-size:12px;color:#94a3b8;margin-top:3px;">
              Dựa trên khung nhân vật 3D có sẵn — chỉnh màu, họa tiết, phom dáng, xuất/nhập file <code>.json</code> hoặc xuất bản thẳng vào Tủ Đồ game!
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="des-new-blank">✨ Tạo mẫu mới</button>
            <button type="button" class="admin-btn admin-btn-primary admin-btn-sm" id="des-copy-ai-prompt">🤖 Copy Prompt + JSON cho AI</button>
            <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="des-paste-json">📋 Dán JSON từ AI</button>
            <label class="admin-btn admin-btn-ghost admin-btn-sm" style="cursor:pointer;">
              📂 Nhập file .JSON
              <input type="file" id="des-import-json" accept=".json,application/json" style="display:none;" />
            </label>
            <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="des-export-json">⬇️ Tải file .JSON áo này</button>
          </div>
        </div>

        <div id="des-paste-box" style="display:none;margin-bottom:14px;padding:12px;border-radius:12px;background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.4);">
          <div style="font-size:12.5px;font-weight:700;margin-bottom:6px;color:#7dd3fc;">
            📋 Dán đoạn JSON do ChatGPT / Gemini tạo vào đây rồi bấm Áp dụng:
          </div>
          <textarea id="des-paste-textarea" class="admin-textarea" rows="5" placeholder='Dán đoạn JSON từ ChatGPT / Gemini vào đây...'></textarea>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
            <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="des-paste-cancel">Đóng</button>
            <button type="button" class="admin-btn admin-btn-primary admin-btn-sm" id="des-paste-apply">✅ Áp dụng lên nhân vật 3D</button>
          </div>
        </div>

        ${
          this.statusMsg
            ? `<div class="admin-alert ${this.statusErr ? 'error' : 'success'}">${this.statusMsg}</div>`
            : ''
        }

        <div style="display:grid;grid-template-columns:minmax(320px, 420px) 1fr;gap:20px;align-items:start;">
          <!-- Left: Live 3D Character Turntable -->
          <div class="admin-preview-card" style="padding:14px;">
            <div style="width:100%;height:420px;border-radius:14px;overflow:hidden;position:relative;background:radial-gradient(circle at 50% 35%, #1e3a5f 0%, #0f172a 75%);border:1px solid rgba(56,189,248,0.35);">
              <canvas id="designer-3d-canvas" style="width:100%;height:100%;display:block;cursor:grab;"></canvas>
              <div style="position:absolute;bottom:10px;left:10px;right:10px;display:flex;justify-content:space-between;align-items:center;pointer-events:none;font-size:11.5px;color:#cbd5e1;background:rgba(15,23,42,0.72);padding:6px 10px;border-radius:9px;">
                <span>⟳ Kéo chuột trái để xoay 360°</span>
                <span>Lăn chuột để Zoom</span>
              </div>
            </div>
            <div style="display:flex;gap:8px;width:100%;">
              <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="des-rot-front" style="flex:1;">Mặt trước</button>
              <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="des-rot-back" style="flex:1;">Mặt sau</button>
              <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="des-snapshot" style="flex:1;">📸 Chụp ảnh</button>
            </div>
            <details style="width:100%;font-size:11.5px;color:#94a3b8;">
              <summary style="cursor:pointer;font-weight:700;color:#7dd3fc;">Xem mã JSON sẽ lưu vào game</summary>
              <pre id="des-json-preview" style="margin:8px 0 0;padding:10px;border-radius:8px;background:#070c17;border:1px solid var(--border);overflow-x:auto;color:#bae6fd;font-size:11px;line-height:1.45;"></pre>
            </details>
          </div>

          <!-- Right: Outfit Controls + Publish Form -->
          <form id="des-publish-form" class="admin-form-grid">
            <div class="admin-field">
              <label>Loại trang phục</label>
              <select class="admin-select" id="des-cat">
                <option value="top" ${this.spec.category === 'top' ? 'selected' : ''}>👕 Áo (wardrobe_tops)</option>
                <option value="bottom" ${this.spec.category === 'bottom' ? 'selected' : ''}>👖 Quần (wardrobe_bottoms)</option>
                <option value="shoes" ${this.spec.category === 'shoes' ? 'selected' : ''}>👟 Giày (wardrobe_shoes)</option>
                <option value="bag" ${this.spec.category === 'bag' ? 'selected' : ''}>🎒 Túi xách & Balo (wardrobe_bags)</option>
                <option value="hat" ${this.spec.category === 'hat' ? 'selected' : ''}>🧢 Mũ (wardrobe_hats)</option>
                <option value="hair" ${this.spec.category === 'hair' ? 'selected' : ''}>💇 Tóc (wardrobe_hairs)</option>
              </select>
            </div>
            <div class="admin-field">
              <label>Phom dáng 3D gốc (baseIndex)</label>
              <select class="admin-select" id="des-base">
                ${shapes
                  .map(
                    (s) =>
                      `<option value="${s.idx}" ${this.spec.baseIndex === s.idx ? 'selected' : ''}>${s.label}</option>`
                  )
                  .join('')}
              </select>
            </div>

            <div class="admin-field">
              <label>Kiểu họa tiết (pattern)</label>
              <select class="admin-select" id="des-pattern">
                ${CUSTOM_PATTERN_OPTIONS.map(
                  (o) =>
                    `<option value="${o.id}" ${this.spec.pattern === o.id ? 'selected' : ''}>${o.label}</option>`
                ).join('')}
              </select>
            </div>
            <div class="admin-field">
              <label>Mật độ họa tiết (<span id="des-scale-val">${this.spec.patternScale ?? 4}</span>)</label>
              <input type="range" id="des-scale" min="1" max="12" step="1" value="${this.spec.patternScale ?? 4}" style="width:100%;margin-top:8px;" />
            </div>

            <div class="admin-field full" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;">
              <div>
                <label style="display:block;margin-bottom:5px;">Màu chính</label>
                <input type="color" class="admin-input" id="des-c1" value="${this.spec.primaryColor}" style="height:42px;padding:4px;" />
              </div>
              <div>
                <label style="display:block;margin-bottom:5px;">Màu phụ</label>
                <input type="color" class="admin-input" id="des-c2" value="${this.spec.secondaryColor}" style="height:42px;padding:4px;" />
              </div>
              <div>
                <label style="display:block;margin-bottom:5px;">Màu viền / nhấn</label>
                <input type="color" class="admin-input" id="des-c3" value="${this.spec.accentColor}" style="height:42px;padding:4px;" />
              </div>
            </div>

            ${
              this.spec.category === 'top'
                ? `
            <div class="admin-field full" style="padding:12px;border-radius:12px;background:rgba(9,15,28,0.65);border:1px solid var(--border);display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div style="grid-column:1/-1;font-size:12px;font-weight:700;color:#7dd3fc;">
                🏈 Chi Tiết Nâng Cao Cho Áo (Cổ áo, Sọc vai, Sao tay, Chữ/Số mặt trước & mặt sau)
              </div>
              <div>
                <label style="display:block;font-size:11.5px;margin-bottom:4px;">Màu cổ áo</label>
                <input type="color" class="admin-input" id="des-collar" value="${this.spec.collarColor || this.spec.accentColor}" style="height:36px;padding:3px;" />
              </div>
              <div style="display:flex;flex-direction:column;justify-content:center;gap:6px;font-size:12px;">
                <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                  <input type="checkbox" id="des-stripes" ${this.spec.shoulderStripes ? 'checked' : ''} />
                  <span>Kẻ sọc thể thao trên 2 vai</span>
                </label>
                <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                  <input type="checkbox" id="des-star" ${this.spec.sleeveStar ? 'checked' : ''} />
                  <span>Ngôi sao trên 2 tay áo</span>
                </label>
              </div>
              <div>
                <label style="display:block;font-size:11.5px;margin-bottom:4px;">Số áo mặt trước (VD: 80)</label>
                <input class="admin-input" id="des-front-num" value="${this.spec.front?.centerNumber || ''}" placeholder="80" />
              </div>
              <div>
                <label style="display:block;font-size:11.5px;margin-bottom:4px;">Logo chữ ngực trái / Huy hiệu phải</label>
                <div style="display:flex;gap:6px;">
                  <input class="admin-input" id="des-front-left" value="${this.spec.front?.topLeftText || ''}" placeholder="RICXIE STUDIO" />
                  <input class="admin-input" id="des-front-badge" value="${this.spec.front?.topRightBadge || ''}" placeholder="RX" style="width:70px;" />
                </div>
              </div>
              <div>
                <label style="display:block;font-size:11.5px;margin-bottom:4px;">Chữ lớn sau lưng (VD: RICXIE)</label>
                <input class="admin-input" id="des-back-title" value="${this.spec.back?.title || ''}" placeholder="RICXIE" />
              </div>
              <div>
                <label style="display:block;font-size:11.5px;margin-bottom:4px;">Chữ phụ sau lưng (VD: ATHLETICS)</label>
                <input class="admin-input" id="des-back-sub" value="${this.spec.back?.subtitle || ''}" placeholder="ATHLETICS" />
              </div>
            </div>`
                : ''
            }

            <div class="admin-field">
              <label>Mã đồ mới (PK)</label>
              <input class="admin-input" id="des-mado" required value="${maDo}" />
            </div>
            <div class="admin-field">
              <label>Index 3D mới (tự tăng)</label>
              <input type="number" class="admin-input" id="des-idx" required value="${itemIndex}" />
            </div>

            <div class="admin-field full">
              <label>Tên món đồ hiển thị trong Tủ Đồ</label>
              <input class="admin-input" id="des-name" required value="${this.itemName}" placeholder="VD: Áo Hoodie Xanh Biển Tự Thiết Kế" />
            </div>

            <div class="admin-field full">
              <label>Link ảnh đại diện (để trống = tự chụp ảnh 3D và upload lên Supabase!)</label>
              <input class="admin-input" id="des-thumb" value="${this.customThumbUrl}" placeholder="Để trống để tự chụp ảnh 3D, hoặc dán link https://lh3.googleusercontent.com/..." />
            </div>

            <div class="admin-field">
              <label>Giá bán (xu)</label>
              <input type="number" class="admin-input" id="des-price" min="0" value="${this.itemPrice}" />
            </div>
            <div class="admin-field">
              <label>Mô tả ngắn</label>
              <input class="admin-input" id="des-desc" value="${this.itemDesc}" />
            </div>

            <div class="full" style="display:flex;justify-content:flex-end;gap:10px;margin-top:8px;">
              <button type="submit" class="admin-btn admin-btn-primary" id="des-submit-btn">
                ✨ Xuất bản vào Tủ Đồ Supabase (Tự nhận diện JSON)
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    this.init3D(container.querySelector<HTMLCanvasElement>('#designer-3d-canvas')!);
    this.bindUI(container);
    this.syncLivePreview();
  }

  private init3D(canvas: HTMLCanvasElement): void {
    const w = canvas.clientWidth || 380;
    const h = canvas.clientHeight || 420;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(28, w / h, 0.1, 50);
    camera.position.set(0, 1.05, this.zoomDist);
    camera.lookAt(0, 0.92, 0);

    // Bright studio 3-point lighting
    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x334155, 1.35);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 1.25);
    key.position.set(2.5, 4.2, 3.2);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.75);
    rim.position.set(-2.8, 2.2, -2.5);
    scene.add(rim);

    // Turntable group (isolated from player.update()'s internal root.rotation reset!)
    const turntableGroup = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.74, 0.06, 36),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.2 })
    );
    disc.position.y = -0.03;
    turntableGroup.add(disc);

    const player = new MessengerSkinnedPlayer();
    turntableGroup.add(player.root);
    scene.add(turntableGroup);

    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.turntableGroup = turntableGroup;
    this.player = player;

    void player.load().then(() => {
      if (this.player === player) {
        this.syncLivePreview();
      }
    });

    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.dragging = true;
      this.lastX = e.clientX;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      this.lastX = e.clientX;
      this.targetRotY += dx * 0.014;
      this.rotY = this.targetRotY;
    });
    const endDrag = (e: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
      canvas.style.cursor = 'grab';
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoomDist = THREE.MathUtils.clamp(this.zoomDist + e.deltaY * 0.0025, 2.0, 5.2);
      },
      { passive: false }
    );

    let lastTime = performance.now();
    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (this.player) {
        this.player.update(dt, 'onFoot', 0, false, 0, 0);
      }
      if (this.turntableGroup) {
        this.rotY += (this.targetRotY - this.rotY) * Math.min(1, dt * 12);
        this.turntableGroup.rotation.y = this.rotY;
      }
      if (this.camera) {
        this.camera.position.set(0, 1.02, this.zoomDist);
        this.camera.lookAt(0, 0.92, 0);
      }
      if (this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }
    };
    tick();
  }

  private syncLivePreview(): void {
    // Clear all preview slots first, then register current category preview
    (['top', 'bottom', 'shoes', 'bag', 'hat', 'hair'] as CustomOutfitCategory[]).forEach((c) => {
      if (c !== this.spec.category) customOutfitRegistry.clear(c, PREVIEW_INDEX);
    });
    customOutfitRegistry.register(this.spec.category, PREVIEW_INDEX, { ...this.spec });

    if (this.player) {
      this.player.setWardrobe({
        topIndex: this.spec.category === 'top' ? PREVIEW_INDEX : 0,
        bottomIndex: this.spec.category === 'bottom' ? PREVIEW_INDEX : 0,
        shoesIndex: this.spec.category === 'shoes' ? PREVIEW_INDEX : 0,
        bagIndex: this.spec.category === 'bag' ? PREVIEW_INDEX : 1,
        hatIndex: this.spec.category === 'hat' ? PREVIEW_INDEX : 1,
        hairIndex: this.spec.category === 'hair' ? PREVIEW_INDEX : 6,
        eyeIndex: 0
      });
    }

    const pre = document.getElementById('des-json-preview');
    if (pre) {
      pre.textContent = JSON.stringify(this.spec, null, 2);
    }
  }

  private async captureSnapshotFile(maDo: string): Promise<File | null> {
    if (!this.renderer || !this.scene || !this.camera) return null;
    this.renderer.render(this.scene, this.camera);
    const src = this.renderer.domElement;
    const out = document.createElement('canvas');
    out.width = 256;
    out.height = 256;
    const ctx = out.getContext('2d')!;
    const side = Math.min(src.width, src.height);
    const sx = (src.width - side) * 0.5;
    const sy = (src.height - side) * 0.42;
    ctx.drawImage(src, sx, sy, side, side, 0, 0, 256, 256);

    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
    if (!blob) return null;
    return new File([blob], `${maDo}.png`, { type: 'image/png' });
  }

  private bindUI(container: HTMLElement): void {
    const catEl = container.querySelector<HTMLSelectElement>('#des-cat')!;
    const baseEl = container.querySelector<HTMLSelectElement>('#des-base')!;
    const patEl = container.querySelector<HTMLSelectElement>('#des-pattern')!;
    const scaleEl = container.querySelector<HTMLInputElement>('#des-scale')!;
    const scaleVal = container.querySelector<HTMLElement>('#des-scale-val')!;
    const c1 = container.querySelector<HTMLInputElement>('#des-c1')!;
    const c2 = container.querySelector<HTMLInputElement>('#des-c2')!;
    const c3 = container.querySelector<HTMLInputElement>('#des-c3')!;

    catEl.addEventListener('change', () => {
      const nextCat = catEl.value as Exclude<CustomOutfitCategory, 'eye'>;
      this.spec.category = nextCat;
      this.spec.baseIndex = BASE_SHAPES[nextCat][0].idx;
      this.itemName = `${WARDROBE_TABLE_META.find((m) => m.code === nextCat)?.label || 'Đồ'} Tự Thiết Kế`;
      this.mountInto(container);
    });

    baseEl.addEventListener('change', () => {
      this.spec.baseIndex = Number(baseEl.value);
      this.syncLivePreview();
    });
    patEl.addEventListener('change', () => {
      this.spec.pattern = patEl.value as CustomOutfitPattern;
      this.syncLivePreview();
    });
    scaleEl.addEventListener('input', () => {
      this.spec.patternScale = Number(scaleEl.value);
      scaleVal.textContent = scaleEl.value;
      this.syncLivePreview();
    });
    c1.addEventListener('input', () => {
      this.spec.primaryColor = c1.value;
      this.syncLivePreview();
    });
    c2.addEventListener('input', () => {
      this.spec.secondaryColor = c2.value;
      this.syncLivePreview();
    });
    c3.addEventListener('input', () => {
      this.spec.accentColor = c3.value;
      this.syncLivePreview();
    });

    container.querySelector('#des-rot-front')?.addEventListener('click', () => {
      this.targetRotY = 0;
    });
    container.querySelector('#des-rot-back')?.addEventListener('click', () => {
      this.targetRotY = Math.PI;
    });

    // Export detailed .json report file (with full AI schema guide)
    container.querySelector('#des-export-json')?.addEventListener('click', () => {
      const maDo = container.querySelector<HTMLInputElement>('#des-mado')?.value.trim() || 'custom_outfit';
      const ten = container.querySelector<HTMLInputElement>('#des-name')?.value.trim() || this.itemName;
      const report = buildDetailedExportJson(this.spec, { ma_do: maDo, ten });
      const blob = new Blob([report], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${maDo}_report.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    // Copy AI Prompt + JSON schema for the CURRENT outfit to clipboard
    container.querySelector('#des-copy-ai-prompt')?.addEventListener('click', async () => {
      const maDo = container.querySelector<HTMLInputElement>('#des-mado')?.value.trim() || 'AO_CUSTOM';
      const ten = container.querySelector<HTMLInputElement>('#des-name')?.value.trim() || this.itemName;
      const promptText = buildAiPromptForOutfit(this.spec, { ma_do: maDo, ten });
      try {
        await navigator.clipboard.writeText(promptText);
        this.statusMsg =
          '✅ Đã copy Prompt + Schema JSON tùy chỉnh! Dán vào ChatGPT/Gemini kèm ảnh bất kỳ mẫu đồ nào rồi bấm "📋 Dán JSON từ AI".';
        this.statusErr = false;
        this.mountInto(container);
      } catch {
        window.prompt('Copy đoạn Prompt + JSON bên dưới:', promptText);
      }
    });

    // Reset to a clean blank outfit
    container.querySelector('#des-new-blank')?.addEventListener('click', () => {
      this.editingMaDo = null;
      this.editingItemIndex = null;
      this.itemName = 'Trang Phục Tự Thiết Kế';
      this.itemDesc = 'Thiết kế tùy chỉnh theo JSON';
      this.customThumbUrl = '';
      this.spec = {
        type: 'custom-outfit-v1',
        category: this.spec.category,
        baseIndex: this.spec.baseIndex,
        primaryColor: '#1d4ed8',
        secondaryColor: '#0f172a',
        accentColor: '#facc15',
        pattern: 'solid',
        patternScale: 4,
        collar: { style: 'none', color: '#facc15', thickness: 0.012 },
        sleeves: { stripes: 0, stripeColor: '#facc15', raglanPiping: false },
        elements: []
      };
      this.statusMsg = '✨ Đã tạo bản thiết kế trống mới.';
      this.statusErr = false;
      this.mountInto(container);
    });

    // Quick Paste JSON from AI box
    const pasteBox = container.querySelector<HTMLElement>('#des-paste-box');
    const pasteArea = container.querySelector<HTMLTextAreaElement>('#des-paste-textarea');
    container.querySelector('#des-paste-json')?.addEventListener('click', () => {
      if (pasteBox) pasteBox.style.display = pasteBox.style.display === 'none' ? 'block' : 'none';
      pasteArea?.focus();
    });
    container.querySelector('#des-paste-cancel')?.addEventListener('click', () => {
      if (pasteBox) pasteBox.style.display = 'none';
    });
    container.querySelector('#des-paste-apply')?.addEventListener('click', () => {
      const parsed = parseCustomOutfitSpec(pasteArea?.value || '');
      if (!parsed) {
        this.statusMsg = '⚠️ Đoạn JSON dán vào chưa đúng định dạng "custom-outfit-v1"!';
        this.statusErr = true;
        this.mountInto(container);
        return;
      }
      this.spec = parsed;
      this.statusMsg = '✅ Đã áp dụng thiết kế JSON từ AI lên nhân vật 3D!';
      this.statusErr = false;
      this.mountInto(container);
    });

    // Advanced Top zone inputs (collar, shoulder stripes, sleeve star, front & back lettering)
    const syncTopDetails = () => {
      if (this.spec.category !== 'top') return;
      const collarInp = container.querySelector<HTMLInputElement>('#des-collar');
      const stripesInp = container.querySelector<HTMLInputElement>('#des-stripes');
      const starInp = container.querySelector<HTMLInputElement>('#des-star');
      const fNum = container.querySelector<HTMLInputElement>('#des-front-num')?.value.trim() || '';
      const fLeft = container.querySelector<HTMLInputElement>('#des-front-left')?.value.trim() || '';
      const fBadge = container.querySelector<HTMLInputElement>('#des-front-badge')?.value.trim() || '';
      const bTitle = container.querySelector<HTMLInputElement>('#des-back-title')?.value.trim() || '';
      const bSub = container.querySelector<HTMLInputElement>('#des-back-sub')?.value.trim() || '';

      this.spec.collarColor = collarInp?.value || this.spec.accentColor;
      this.spec.stripeColor = this.spec.accentColor;
      this.spec.shoulderStripes = Boolean(stripesInp?.checked);
      this.spec.sleeveStar = Boolean(starInp?.checked);
      this.spec.front = {
        topLeftText: fLeft,
        topRightBadge: fBadge,
        centerNumber: fNum,
        textColor: this.spec.accentColor,
        outlineColor: this.spec.secondaryColor
      };
      this.spec.back = {
        title: bTitle,
        subtitle: bSub,
        textColor: this.spec.accentColor,
        outlineColor: this.spec.secondaryColor
      };
      this.syncLivePreview();
    };
    ['#des-collar', '#des-stripes', '#des-star', '#des-front-num', '#des-front-left', '#des-front-badge', '#des-back-title', '#des-back-sub'].forEach(
      (sel) => {
        container.querySelector(sel)?.addEventListener('input', syncTopDetails);
        container.querySelector(sel)?.addEventListener('change', syncTopDetails);
      }
    );

    // Import .json file
    const importInp = container.querySelector<HTMLInputElement>('#des-import-json');
    importInp?.addEventListener('change', async () => {
      const file = importInp.files?.[0];
      if (!file) return;
      const text = await file.text();
      const parsed = parseCustomOutfitSpec(text);
      if (!parsed) {
        this.statusMsg = '⚠️ File JSON không đúng định dạng "custom-outfit-v1"!';
        this.statusErr = true;
        this.mountInto(container);
        return;
      }
      this.spec = parsed;
      this.statusMsg = `✅ Đã nạp thiết kế từ file "${file.name}" lên nhân vật 3D!`;
      this.statusErr = false;
      this.mountInto(container);
    });

    // Snapshot button (uploads & fills thumb URL)
    container.querySelector('#des-snapshot')?.addEventListener('click', async () => {
      const maDo = container.querySelector<HTMLInputElement>('#des-mado')?.value.trim() || 'preview';
      const thumbInp = container.querySelector<HTMLInputElement>('#des-thumb');
      try {
        const file = await this.captureSnapshotFile(maDo);
        if (!file) return;
        const url = await this.service.uploadWardrobeImage(this.spec.category, maDo, file);
        this.customThumbUrl = url;
        if (thumbInp) thumbInp.value = url;
        window.alert('✅ Đã chụp ảnh 3D & tải lên Supabase thành công!');
      } catch (err) {
        window.alert(err instanceof Error ? err.message : 'Lỗi chụp/upload ảnh.');
      }
    });

    // Publish directly to Supabase wardrobe table!
    const form = container.querySelector<HTMLFormElement>('#des-publish-form')!;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = container.querySelector<HTMLButtonElement>('#des-submit-btn')!;
      btn.disabled = true;
      btn.textContent = '⏳ Đang chụp ảnh 3D & xuất bản lên Supabase...';

      try {
        const meta = this.getTargetMeta();
        const maDo = container.querySelector<HTMLInputElement>('#des-mado')!.value.trim();
        const itemIndex = Number(container.querySelector<HTMLInputElement>('#des-idx')!.value);
        const ten = container.querySelector<HTMLInputElement>('#des-name')!.value.trim();
        let anhUrl = container.querySelector<HTMLInputElement>('#des-thumb')!.value.trim() || null;
        const gia = Math.max(0, Number(container.querySelector<HTMLInputElement>('#des-price')!.value || 0));
        const moTa = container.querySelector<HTMLInputElement>('#des-desc')!.value.trim() || null;

        if (!anhUrl) {
          const snapFile = await this.captureSnapshotFile(maDo);
          if (snapFile) {
            anhUrl = await this.service.uploadWardrobeImage(this.spec.category, maDo, snapFile);
          }
        }

        await this.service.upsertWardrobeItem(meta.table, {
          ma_do: maDo,
          ma_danh_muc: this.spec.category,
          item_index: itemIndex,
          ten,
          anh_url: anhUrl,
          model_url: encodeCustomOutfitSpec(this.spec),
          mau_chinh: this.spec.primaryColor,
          mau_phu: this.spec.secondaryColor,
          gia,
          mo_ta: moTa,
          dang_mo: true,
          thu_tu: itemIndex
        });

        await this.onPublished(
          `🎉 Đã xuất bản "${ten}" (${maDo}) kèm mã JSON vào bảng ${meta.table}! Người chơi mở Tủ Đồ ra mặc được ngay!`
        );
      } catch (err) {
        btn.disabled = false;
        btn.textContent = '✨ Xuất bản vào Tủ Đồ Supabase (Tự nhận diện JSON)';
        window.alert(err instanceof Error ? err.message : 'Lỗi lưu thiết kế.');
      }
    });
  }
}
