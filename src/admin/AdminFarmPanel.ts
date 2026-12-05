import {
  computeCropGrowth,
  FarmCatalogItem,
  FarmCropStage,
  FarmPlacementRecord,
  formatCardinalDirection,
  getCropMeta,
  getPenMeta,
  normalizeAngleDeg
} from '../farm/FarmData';
import { AdminService } from './AdminService';

type FarmAdminTab = 'pens' | 'crops' | 'catalog';

function esc(val: string | number | null | undefined): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function degToRad(deg: number): number {
  const n = ((deg % 360) + 360) % 360;
  if (n === 90) return Math.PI * 0.5;
  if (n === 180) return Math.PI;
  if (n === 270) return Math.PI * 1.5;
  return 0;
}

function stageBadgeHtml(rec: FarmPlacementRecord, catalog: FarmCatalogItem[]): string {
  const g = computeCropGrowth(rec, catalog);
  if (g.stage === 'mature') {
    return `<span class="admin-status-pill on">✨ Đã chín (100%)</span>`;
  }
  if (g.stage === 'growing') {
    return `<span class="admin-status-pill" style="background:rgba(56,189,248,0.18);color:#7dd3fc;">🪴 Đang lớn (${Math.round(g.progress * 100)}%)</span>`;
  }
  if (g.stage === 'sprout') {
    return `<span class="admin-status-pill" style="background:rgba(134,239,172,0.18);color:#86efac;">🌿 Nảy mầm (${Math.round(g.progress * 100)}%)</span>`;
  }
  if (g.stage === 'seed') {
    return `<span class="admin-status-pill" style="background:rgba(250,204,21,0.18);color:#fde047;">🌱 Mới gieo (${Math.round(g.progress * 100)}%)</span>`;
  }
  return `<span class="admin-status-pill off">🪵 Đất trống</span>`;
}

export class AdminFarmPanel {
  private activeTab: FarmAdminTab = 'pens';
  private editingPlacement: { isNew: boolean; record: FarmPlacementRecord } | null = null;
  private editingCatalog: { isNew: boolean; item: FarmCatalogItem } | null = null;

  constructor(
    private readonly service: AdminService,
    private readonly onNotify: (msg: string, isError?: boolean) => void,
    private readonly onReload: () => Promise<void>,
    private readonly onRequestRender: () => void
  ) {}

  public resetModals(): void {
    this.editingPlacement = null;
    this.editingCatalog = null;
  }

  public render(
    catalog: FarmCatalogItem[],
    placements: FarmPlacementRecord[],
    tableMissing: boolean
  ): string {
    const pens = placements.filter((p) => p.item_type === 'pen');
    const crops = placements.filter((p) => p.item_type === 'crop_plot');
    const placedPens = pens.filter((p) => !p.stored).length;
    const storedPens = pens.filter((p) => p.stored).length;
    const totalAnimals = pens.reduce((acc, p) => acc + (p.animal_count || 0), 0);
    const ripeCrops = crops.filter((c) => !c.stored && computeCropGrowth(c, catalog).stage === 'mature').length;
    const storedCrops = crops.filter((c) => c.stored).length;

    const warningBanner = tableMissing
      ? `
        <div class="admin-alert" style="background:rgba(245,158,11,0.16);border:1px solid rgba(251,191,36,0.48);color:#fde68a;">
          <strong>⚠️ Chưa tạo bảng Nông Trại trên Supabase!</strong><br />
          Hiện đang hiển thị dữ liệu mẫu mặc định. Để lưu trữ & đồng bộ realtime vào database thật, hãy mở <strong>Supabase SQL Editor</strong> và chạy file <code>supabase/farm_management.sql</code> (một lần duy nhất), sau đó bấm <strong>🔄 Tải lại</strong>.
        </div>
      `
      : '';

    let contentHtml = '';
    if (this.activeTab === 'pens') {
      contentHtml = this.renderPensTable(pens, catalog);
    } else if (this.activeTab === 'crops') {
      contentHtml = this.renderCropsTable(crops, catalog);
    } else {
      contentHtml = this.renderCatalogTable(catalog);
    }

    return `
      ${warningBanner}

      <div class="admin-stats-grid">
        <div class="admin-stat-card">
          <div class="admin-stat-label">🏡 Chuồng Vật Nuôi</div>
          <div class="admin-stat-value">${placedPens} <span style="font-size:13px;color:#94a3b8;font-weight:600;">đang đặt · ${storedPens} trong kho</span></div>
        </div>
        <div class="admin-stat-card">
          <div class="admin-stat-label">🐾 Tổng Số Vật Nuôi</div>
          <div class="admin-stat-value">${totalAnimals} <span style="font-size:13px;color:#94a3b8;font-weight:600;">con</span></div>
        </div>
        <div class="admin-stat-card">
          <div class="admin-stat-label">🌱 Luống Đất Trồng</div>
          <div class="admin-stat-value">${crops.length - storedCrops} <span style="font-size:13px;color:#86efac;font-weight:600;">(${ripeCrops} đã chín · ${storedCrops} kho)</span></div>
        </div>
        <div class="admin-stat-card">
          <div class="admin-stat-label">📚 Mẫu Chuồng & Hạt Giống</div>
          <div class="admin-stat-value">${catalog.length}</div>
        </div>
      </div>

      <div class="admin-panel">
        <div class="admin-toolbar">
          <div class="admin-tabs">
            <button type="button" class="admin-tab-btn ${this.activeTab === 'pens' ? 'active' : ''}" data-farm-tab="pens">
              🏡 Chuồng & Vật Nuôi (${pens.length})
            </button>
            <button type="button" class="admin-tab-btn ${this.activeTab === 'crops' ? 'active' : ''}" data-farm-tab="crops">
              🌱 Đất Trồng & Mùa Vụ (${crops.length})
            </button>
            <button type="button" class="admin-tab-btn ${this.activeTab === 'catalog' ? 'active' : ''}" data-farm-tab="catalog">
              📚 Danh Mục Chuồng & Cây (${catalog.length})
            </button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a href="/nongtrai" target="_blank" class="admin-btn admin-btn-ghost admin-btn-sm" style="text-decoration:none;">🌾 Mở /nongtrai</a>
            <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="btn-farm-seed">🌱 Nạp dữ liệu mẫu</button>
            <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="btn-refresh-all">🔄 Tải lại</button>
            ${
              this.activeTab === 'pens'
                ? `<button type="button" class="admin-btn admin-btn-primary admin-btn-sm" id="btn-farm-add-pen">➕ Thêm Chuồng</button>`
                : this.activeTab === 'crops'
                  ? `<button type="button" class="admin-btn admin-btn-primary admin-btn-sm" id="btn-farm-add-crop">➕ Thêm Luống Đất</button>`
                  : `<button type="button" class="admin-btn admin-btn-primary admin-btn-sm" id="btn-farm-add-cat">➕ Thêm Mẫu Danh Mục</button>`
            }
          </div>
        </div>
        ${contentHtml}
      </div>

      ${this.editingPlacement ? this.renderPlacementModal(catalog) : ''}
      ${this.editingCatalog ? this.renderCatalogModal() : ''}
    `;
  }

  private renderPensTable(pens: FarmPlacementRecord[], catalog: FarmCatalogItem[]): string {
    const rows = pens
      .map((p) => {
        const meta = getPenMeta(p.species_id, catalog);
        return `
          <tr>
            <td>
              <span class="admin-swatch" style="background:${esc(p.accent_color || meta.mau_nhan)};"></span>
              <strong>${esc(p.label)}</strong>
              <div style="font-size:11px;color:#94a3b8;"><code>${esc(p.id)}</code></div>
            </td>
            <td>${esc(meta.icon)} ${esc(meta.ten)}</td>
            <td><strong>🐾 ${p.animal_count}</strong> / 8</td>
            <td><code>(${p.x.toFixed(1)}, ${p.z.toFixed(1)})</code></td>
            <td>${esc(formatCardinalDirection(p.rotation_y))}</td>
            <td>${p.width.toFixed(1)}×${p.depth.toFixed(1)}m</td>
            <td>
              <span class="admin-status-pill ${p.stored ? 'off' : 'on'}">
                ${p.stored ? '📦 Trong kho' : '✅ Đang đặt'}
              </span>
            </td>
            <td>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" data-farm-rotate="${esc(p.id)}" title="Xoay 90°">🔄 90°</button>
                <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" data-farm-toggle-store="${esc(p.id)}">
                  ${p.stored ? '📍 Lấy ra' : '📦 Thu hồi'}
                </button>
                <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" data-farm-edit-plc="${esc(p.id)}">✏️</button>
                <button type="button" class="admin-btn admin-btn-danger admin-btn-sm" data-farm-del-plc="${esc(p.id)}">🗑️</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    return `
      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Tên Chuồng & ID</th>
              <th>Loài Vật Nuôi</th>
              <th>Số Con</th>
              <th>Tọa Độ (X, Z)</th>
              <th>Hướng Cửa</th>
              <th>Kích Thước</th>
              <th>Trạng Thái</th>
              <th>Thao Tác</th>
            </tr>
          </thead>
          <tbody>
            ${rows || '<tr><td colspan="8" style="text-align:center;color:#94a3b8;padding:24px;">Chưa có chuồng vật nuôi nào.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  private renderCropsTable(crops: FarmPlacementRecord[], catalog: FarmCatalogItem[]): string {
    const rows = crops
      .map((c) => {
        const meta = c.species_id ? getCropMeta(c.species_id, catalog) : null;
        return `
          <tr>
            <td>
              <strong>${esc(c.label)}</strong>
              <div style="font-size:11px;color:#94a3b8;"><code>${esc(c.id)}</code></div>
            </td>
            <td>${meta ? `${esc(meta.icon)} ${esc(meta.ten)}` : '<span style="color:#94a3b8;">— Đất trống —</span>'}</td>
            <td>${stageBadgeHtml(c, catalog)}</td>
            <td>${c.watered ? '💧 Đã tưới (×2)' : '<span style="color:#94a3b8;">Chưa tưới</span>'}</td>
            <td><code>(${c.x.toFixed(1)}, ${c.z.toFixed(1)})</code> · ${esc(formatCardinalDirection(c.rotation_y))}</td>
            <td>
              <span class="admin-status-pill ${c.stored ? 'off' : 'on'}">
                ${c.stored ? '📦 Trong kho' : '✅ Đang đặt'}
              </span>
            </td>
            <td>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                ${
                  c.species_id && c.crop_stage !== 'mature' && !c.stored
                    ? `<button type="button" class="admin-btn admin-btn-primary admin-btn-sm" data-farm-ripen="${esc(c.id)}" title="Làm chín ngay để thu hoạch">✨ Chín ngay</button>`
                    : ''
                }
                <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" data-farm-rotate="${esc(c.id)}" title="Xoay 90°">🔄 90°</button>
                <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" data-farm-toggle-store="${esc(c.id)}">
                  ${c.stored ? '📍 Lấy ra' : '📦 Thu hồi'}
                </button>
                <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" data-farm-edit-plc="${esc(c.id)}">✏️</button>
                <button type="button" class="admin-btn admin-btn-danger admin-btn-sm" data-farm-del-plc="${esc(c.id)}">🗑️</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    return `
      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Luống Đất & ID</th>
              <th>Cây Đang Trồng</th>
              <th>Giai Đoạn</th>
              <th>Tưới Nước</th>
              <th>Vị Trí & Hướng</th>
              <th>Trạng Thái</th>
              <th>Thao Tác</th>
            </tr>
          </thead>
          <tbody>
            ${rows || '<tr><td colspan="7" style="text-align:center;color:#94a3b8;padding:24px;">Chưa có luống đất trồng nào.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  private renderCatalogTable(catalog: FarmCatalogItem[]): string {
    const rows = catalog
      .map(
        (item) => `
        <tr>
          <td><span class="admin-thumb">${esc(item.icon)}</span></td>
          <td><code>${esc(item.ma_muc)}</code></td>
          <td>${item.loai === 'pen' ? '🏡 Chuồng' : '🌱 Cây trồng'}</td>
          <td><code>${esc(item.species_id)}</code></td>
          <td>
            <span class="admin-swatch" style="background:${esc(item.mau_nhan)};"></span>
            <strong>${esc(item.ten)}</strong>
          </td>
          <td>
            ${
              item.loai === 'pen'
                ? `${item.chieu_rong}×${item.chieu_sau}m · 🐾 ${item.so_vat_nuoi_mac_dinh} con`
                : `⏱ ${item.thoi_gian_lon_giay}s · 💰 +${item.thu_hoach_xu} Xu · ×${item.thu_hoach_san_luong}`
            }
          </td>
          <td><span class="admin-status-pill ${item.dang_mo ? 'on' : 'off'}">${item.dang_mo ? 'Đang mở' : 'Đang ẩn'}</span></td>
          <td>
            <div style="display:flex;gap:5px;">
              <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" data-farm-edit-cat="${esc(item.ma_muc)}">✏️</button>
              <button type="button" class="admin-btn admin-btn-danger admin-btn-sm" data-farm-del-cat="${esc(item.ma_muc)}">🗑️</button>
            </div>
          </td>
        </tr>
      `
      )
      .join('');

    return `
      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Icon</th>
              <th>Mã Mục (PK)</th>
              <th>Loại</th>
              <th>Species ID</th>
              <th>Tên Hiển Thị</th>
              <th>Thông Số</th>
              <th>Trạng Thái</th>
              <th>Thao Tác</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  private renderPlacementModal(catalog: FarmCatalogItem[]): string {
    const { isNew, record: r } = this.editingPlacement!;
    const isPen = r.item_type === 'pen';
    const penSpecs = catalog.filter((c) => c.loai === 'pen');
    const cropSpecs = catalog.filter((c) => c.loai === 'crop');
    const rotDeg = normalizeAngleDeg(r.rotation_y);
    const snappedDeg = rotDeg >= 315 || rotDeg < 45 ? 0 : rotDeg < 135 ? 90 : rotDeg < 225 ? 180 : 270;

    return `
      <div class="admin-modal-backdrop" id="farm-modal-backdrop">
        <div class="admin-modal">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
            <h3 style="margin:0;font-size:16px;">${isNew ? '➕ Thêm' : '✏️ Chỉnh sửa'} ${isPen ? 'Chuồng Vật Nuôi' : 'Luống Đất Trồng'}</h3>
            <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="btn-farm-modal-close">✕</button>
          </div>
          <form id="farm-plc-form">
            <div class="admin-form-grid">
              <div class="admin-field">
                <label>ID (duy nhất)</label>
                <input class="admin-input" name="id" value="${esc(r.id)}" ${isNew ? '' : 'readonly'} required />
              </div>
              <div class="admin-field">
                <label>${isPen ? 'Loài Vật Nuôi' : 'Cây Đang Trồng'}</label>
                <select class="admin-select" name="species_id">
                  ${
                    isPen
                      ? penSpecs
                          .map(
                            (p) =>
                              `<option value="${esc(p.species_id)}" ${r.species_id === p.species_id ? 'selected' : ''}>${esc(p.icon)} ${esc(p.ten)} (${esc(p.species_id)})</option>`
                          )
                          .join('')
                      : `<option value="" ${!r.species_id ? 'selected' : ''}>🪵 Đất trống</option>` +
                        cropSpecs
                          .map(
                            (c) =>
                              `<option value="${esc(c.species_id)}" ${r.species_id === c.species_id ? 'selected' : ''}>${esc(c.icon)} ${esc(c.ten)} (${esc(c.species_id)})</option>`
                          )
                          .join('')
                  }
                </select>
              </div>
              <div class="admin-field full">
                <label>Tên hiển thị (biển gỗ / tên luống)</label>
                <input class="admin-input" name="label" value="${esc(r.label)}" required />
              </div>
              <div class="admin-field">
                <label>Tọa độ X (-32 đến 32)</label>
                <input class="admin-input" type="number" step="0.5" name="x" value="${r.x}" required />
              </div>
              <div class="admin-field">
                <label>Tọa độ Z (-28 đến 23)</label>
                <input class="admin-input" type="number" step="0.5" name="z" value="${r.z}" required />
              </div>
              <div class="admin-field">
                <label>Hướng cửa / Hướng xoay</label>
                <select class="admin-select" name="rot_deg">
                  <option value="0" ${snappedDeg === 0 ? 'selected' : ''}>Đông (0°)</option>
                  <option value="90" ${snappedDeg === 90 ? 'selected' : ''}>Bắc (90°)</option>
                  <option value="180" ${snappedDeg === 180 ? 'selected' : ''}>Tây (180°)</option>
                  <option value="270" ${snappedDeg === 270 ? 'selected' : ''}>Nam (270°)</option>
                </select>
              </div>
              <div class="admin-field">
                <label>Màu điểm nhấn</label>
                <input class="admin-input" type="color" name="accent_color" value="${esc(r.accent_color || '#3b82f6')}" style="height:40px;padding:4px;" />
              </div>
              <div class="admin-field">
                <label>Chiều rộng (m)</label>
                <input class="admin-input" type="number" step="0.1" min="2" max="18" name="width" value="${r.width}" required />
              </div>
              <div class="admin-field">
                <label>Chiều sâu (m)</label>
                <input class="admin-input" type="number" step="0.1" min="2" max="16" name="depth" value="${r.depth}" required />
              </div>
              ${
                isPen
                  ? `
                <div class="admin-field">
                  <label>Số lượng vật nuôi (0–8)</label>
                  <input class="admin-input" type="number" min="0" max="8" name="animal_count" value="${r.animal_count}" required />
                </div>
              `
                  : `
                <div class="admin-field">
                  <label>Giai đoạn mùa vụ</label>
                  <select class="admin-select" name="crop_stage">
                    <option value="empty" ${r.crop_stage === 'empty' ? 'selected' : ''}>🪵 Đất trống (empty)</option>
                    <option value="seed" ${r.crop_stage === 'seed' ? 'selected' : ''}>🌱 Mới gieo (seed)</option>
                    <option value="sprout" ${r.crop_stage === 'sprout' ? 'selected' : ''}>🌿 Nảy mầm (sprout)</option>
                    <option value="growing" ${r.crop_stage === 'growing' ? 'selected' : ''}>🪴 Đang lớn (growing)</option>
                    <option value="mature" ${r.crop_stage === 'mature' ? 'selected' : ''}>✨ Đã chín (mature)</option>
                  </select>
                </div>
                <div class="admin-field" style="justify-content:center;">
                  <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-top:16px;">
                    <input type="checkbox" name="watered" ${r.watered ? 'checked' : ''} />
                    💧 Đã tưới nước (×2 tốc độ)
                  </label>
                </div>
              `
              }
              <div class="admin-field" style="justify-content:center;">
                <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-top:16px;">
                  <input type="checkbox" name="stored" ${r.stored ? 'checked' : ''} />
                  📦 Cất trong Kho Nông Trại (thu hồi)
                </label>
              </div>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
              <button type="button" class="admin-btn admin-btn-ghost" id="btn-farm-modal-cancel">Hủy</button>
              <button type="submit" class="admin-btn admin-btn-primary">💾 Lưu & Đồng bộ Game</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  private renderCatalogModal(): string {
    const { isNew, item: c } = this.editingCatalog!;
    return `
      <div class="admin-modal-backdrop" id="farm-modal-backdrop">
        <div class="admin-modal">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
            <h3 style="margin:0;font-size:16px;">${isNew ? '➕ Thêm' : '✏️ Sửa'} Mẫu Danh Mục Nông Trại</h3>
            <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="btn-farm-modal-close">✕</button>
          </div>
          <form id="farm-cat-form">
            <div class="admin-form-grid">
              <div class="admin-field">
                <label>Mã mục (PK)</label>
                <input class="admin-input" name="ma_muc" value="${esc(c.ma_muc)}" ${isNew ? '' : 'readonly'} required />
              </div>
              <div class="admin-field">
                <label>Loại</label>
                <select class="admin-select" name="loai">
                  <option value="pen" ${c.loai === 'pen' ? 'selected' : ''}>🏡 Chuồng Vật Nuôi (pen)</option>
                  <option value="crop" ${c.loai === 'crop' ? 'selected' : ''}>🌱 Cây Trồng (crop)</option>
                </select>
              </div>
              <div class="admin-field">
                <label>Species ID (cow/pig/... hoặc pumpkin/cabbage/...)</label>
                <input class="admin-input" name="species_id" value="${esc(c.species_id)}" required />
              </div>
              <div class="admin-field">
                <label>Icon (Emoji)</label>
                <input class="admin-input" name="icon" value="${esc(c.icon)}" required />
              </div>
              <div class="admin-field full">
                <label>Tên hiển thị</label>
                <input class="admin-input" name="ten" value="${esc(c.ten)}" required />
              </div>
              <div class="admin-field">
                <label>Màu nhãn</label>
                <input class="admin-input" type="color" name="mau_nhan" value="${esc(c.mau_nhan)}" style="height:40px;padding:4px;" />
              </div>
              <div class="admin-field">
                <label>Thứ tự hiển thị</label>
                <input class="admin-input" type="number" name="thu_tu" value="${c.thu_tu}" />
              </div>
              <div class="admin-field">
                <label>Chiều rộng mặc định (m)</label>
                <input class="admin-input" type="number" step="0.05" name="chieu_rong" value="${c.chieu_rong}" />
              </div>
              <div class="admin-field">
                <label>Chiều sâu mặc định (m)</label>
                <input class="admin-input" type="number" step="0.05" name="chieu_sau" value="${c.chieu_sau}" />
              </div>
              <div class="admin-field">
                <label>Số vật nuôi mặc định (chuồng)</label>
                <input class="admin-input" type="number" min="0" max="8" name="so_vat_nuoi_mac_dinh" value="${c.so_vat_nuoi_mac_dinh}" />
              </div>
              <div class="admin-field">
                <label>Thời gian lớn (giây — cây trồng)</label>
                <input class="admin-input" type="number" min="0" name="thoi_gian_lon_giay" value="${c.thoi_gian_lon_giay}" />
              </div>
              <div class="admin-field">
                <label>Xu thưởng khi thu hoạch</label>
                <input class="admin-input" type="number" min="0" name="thu_hoach_xu" value="${c.thu_hoach_xu}" />
              </div>
              <div class="admin-field">
                <label>Sản lượng thu hoạch</label>
                <input class="admin-input" type="number" min="0" name="thu_hoach_san_luong" value="${c.thu_hoach_san_luong}" />
              </div>
              <div class="admin-field full">
                <label>Mô tả</label>
                <input class="admin-input" name="mo_ta" value="${esc(c.mo_ta ?? '')}" />
              </div>
              <div class="admin-field full">
                <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                  <input type="checkbox" name="dang_mo" ${c.dang_mo ? 'checked' : ''} />
                  ✅ Đang mở bán / hiển thị trong Nông Trại
                </label>
              </div>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
              <button type="button" class="admin-btn admin-btn-ghost" id="btn-farm-modal-cancel">Hủy</button>
              <button type="submit" class="admin-btn admin-btn-primary">💾 Lưu Mẫu</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  public bindEvents(
    root: HTMLElement,
    catalog: FarmCatalogItem[],
    placements: FarmPlacementRecord[]
  ): void {
    root.querySelectorAll<HTMLButtonElement>('[data-farm-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = (btn.dataset.farmTab as FarmAdminTab) || 'pens';
        this.onRequestRender();
      });
    });

    root.querySelector('#btn-farm-seed')?.addEventListener('click', async () => {
      if (!window.confirm('Nạp lại bộ dữ liệu mẫu Nông Trại (11 mẫu danh mục + 7 chuồng + 12 luống đất) vào Supabase?')) return;
      try {
        await this.service.seedDefaultFarmData();
        this.onNotify('✅ Đã nạp dữ liệu Nông Trại mẫu vào Supabase và đồng bộ sang game!');
        await this.onReload();
      } catch (err) {
        this.onNotify(err instanceof Error ? err.message : 'Lỗi nạp dữ liệu mẫu.', true);
      }
    });

    root.querySelector('#btn-farm-add-pen')?.addEventListener('click', () => {
      const idx = placements.filter((p) => p.item_type === 'pen').length + 1;
      this.editingPlacement = {
        isNew: true,
        record: {
          id: `pen_custom_${idx}_${Date.now().toString(36).slice(-3)}`,
          item_type: 'pen',
          species_id: 'cow',
          label: `🐄 CHUỒNG MỚI #${idx}`,
          accent_color: '#3b82f6',
          x: 0,
          z: 6,
          rotation_y: 0,
          width: 10.5,
          depth: 9.0,
          animal_count: 3,
          crop_stage: 'empty',
          planted_at: null,
          watered: false,
          stored: false
        }
      };
      this.onRequestRender();
    });

    root.querySelector('#btn-farm-add-crop')?.addEventListener('click', () => {
      const idx = placements.filter((p) => p.item_type === 'crop_plot').length + 1;
      this.editingPlacement = {
        isNew: true,
        record: {
          id: `crop_plot_${idx}_${Date.now().toString(36).slice(-3)}`,
          item_type: 'crop_plot',
          species_id: 'pumpkin',
          label: `Luống #${idx}`,
          accent_color: '#ea580c',
          x: -5.5,
          z: 19.5,
          rotation_y: 0,
          width: 3.85,
          depth: 3.05,
          animal_count: 0,
          crop_stage: 'mature',
          planted_at: Date.now() - 60_000,
          watered: false,
          stored: false
        }
      };
      this.onRequestRender();
    });

    root.querySelector('#btn-farm-add-cat')?.addEventListener('click', () => {
      const nextOrd = catalog.length + 1;
      this.editingCatalog = {
        isNew: true,
        item: {
          ma_muc: `FARM_ITEM_${nextOrd}`,
          loai: 'pen',
          species_id: 'cow',
          ten: 'Mẫu Nông Trại Mới',
          icon: '🐄',
          mau_nhan: '#22c55e',
          chieu_rong: 10.5,
          chieu_sau: 9.0,
          so_vat_nuoi_mac_dinh: 3,
          thoi_gian_lon_giay: 35,
          thu_hoach_xu: 40,
          thu_hoach_san_luong: 6,
          mo_ta: '',
          dang_mo: true,
          thu_tu: nextOrd
        }
      };
      this.onRequestRender();
    });

    // Quick rotate 90°
    root.querySelectorAll<HTMLButtonElement>('[data-farm-rotate]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const rec = placements.find((p) => p.id === btn.dataset.farmRotate);
        if (!rec) return;
        try {
          await this.service.upsertFarmPlacement({
            ...rec,
            rotation_y: (rec.rotation_y + Math.PI * 0.5) % (Math.PI * 2)
          });
          this.onNotify(`🔄 Đã xoay "${rec.label}" 90° và đồng bộ game!`);
          await this.onReload();
        } catch (err) {
          this.onNotify(err instanceof Error ? err.message : 'Lỗi xoay vật thể.', true);
        }
      });
    });

    // Quick toggle stored (Recall <-> Deploy)
    root.querySelectorAll<HTMLButtonElement>('[data-farm-toggle-store]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const rec = placements.find((p) => p.id === btn.dataset.farmToggleStore);
        if (!rec) return;
        const nextStored = !rec.stored;
        try {
          await this.service.upsertFarmPlacement({ ...rec, stored: nextStored });
          this.onNotify(
            nextStored
              ? `📦 Đã thu hồi "${rec.label}" về Kho Nông Trại!`
              : `📍 Đã lấy "${rec.label}" từ Kho đặt ra sân!`
          );
          await this.onReload();
        } catch (err) {
          this.onNotify(err instanceof Error ? err.message : 'Lỗi đổi trạng thái kho.', true);
        }
      });
    });

    // Quick ripen crop instantly
    root.querySelectorAll<HTMLButtonElement>('[data-farm-ripen]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const rec = placements.find((p) => p.id === btn.dataset.farmRipen);
        if (!rec) return;
        try {
          await this.service.upsertFarmPlacement({
            ...rec,
            crop_stage: 'mature',
            planted_at: Date.now() - 120_000
          });
          this.onNotify(`✨ "${rec.label}" đã chín rộ — người chơi có thể thu hoạch ngay!`);
          await this.onReload();
        } catch (err) {
          this.onNotify(err instanceof Error ? err.message : 'Lỗi làm chín cây.', true);
        }
      });
    });

    // Edit / Delete placement
    root.querySelectorAll<HTMLButtonElement>('[data-farm-edit-plc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = placements.find((p) => p.id === btn.dataset.farmEditPlc);
        if (rec) {
          this.editingPlacement = { isNew: false, record: { ...rec } };
          this.onRequestRender();
        }
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-farm-del-plc]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.farmDelPlc!;
        if (!window.confirm(`Xóa vĩnh viễn "${id}" khỏi Nông Trại?`)) return;
        try {
          await this.service.deleteFarmPlacement(id);
          this.onNotify(`🗑️ Đã xóa "${id}" khỏi Nông Trại!`);
          await this.onReload();
        } catch (err) {
          this.onNotify(err instanceof Error ? err.message : 'Lỗi xóa vật thể.', true);
        }
      });
    });

    // Edit / Delete catalog item
    root.querySelectorAll<HTMLButtonElement>('[data-farm-edit-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = catalog.find((c) => c.ma_muc === btn.dataset.farmEditCat);
        if (item) {
          this.editingCatalog = { isNew: false, item: { ...item } };
          this.onRequestRender();
        }
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-farm-del-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const code = btn.dataset.farmDelCat!;
        if (!window.confirm(`Xóa mẫu danh mục "${code}"?`)) return;
        try {
          await this.service.deleteFarmCatalog(code);
          this.onNotify(`🗑️ Đã xóa mẫu "${code}".`);
          await this.onReload();
        } catch (err) {
          this.onNotify(err instanceof Error ? err.message : 'Lỗi xóa danh mục.', true);
        }
      });
    });

    // Close modals
    const closeModals = () => {
      this.resetModals();
      this.onRequestRender();
    };
    root.querySelector('#btn-farm-modal-close')?.addEventListener('click', closeModals);
    root.querySelector('#btn-farm-modal-cancel')?.addEventListener('click', closeModals);

    // Submit Placement Modal
    const plcForm = root.querySelector<HTMLFormElement>('#farm-plc-form');
    plcForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!this.editingPlacement) return;
      const base = this.editingPlacement.record;
      const fd = new FormData(plcForm);
      const isPen = base.item_type === 'pen';
      const speciesId = String(fd.get('species_id') || '').trim();
      const stage = isPen
        ? 'empty'
        : ((String(fd.get('crop_stage') || 'empty') as FarmCropStage) || 'empty');
      const payload: FarmPlacementRecord = {
        id: String(fd.get('id') || base.id).trim(),
        item_type: base.item_type,
        species_id: !isPen && stage === 'empty' ? '' : speciesId,
        label: String(fd.get('label') || base.label).trim(),
        accent_color: String(fd.get('accent_color') || base.accent_color).trim(),
        x: Number(fd.get('x') ?? base.x),
        z: Number(fd.get('z') ?? base.z),
        rotation_y: degToRad(Number(fd.get('rot_deg') ?? 0)),
        width: Math.max(2, Number(fd.get('width') ?? base.width)),
        depth: Math.max(2, Number(fd.get('depth') ?? base.depth)),
        animal_count: isPen ? Math.max(0, Math.min(8, Number(fd.get('animal_count') ?? base.animal_count))) : 0,
        crop_stage: !isPen && !speciesId ? 'empty' : stage,
        planted_at:
          !isPen && speciesId && stage !== 'empty'
            ? stage === 'mature'
              ? Date.now() - 120_000
              : base.planted_at ?? Date.now()
            : null,
        watered: isPen ? false : fd.get('watered') === 'on',
        stored: fd.get('stored') === 'on'
      };
      try {
        await this.service.upsertFarmPlacement(payload);
        this.editingPlacement = null;
        this.onNotify(`✅ Đã lưu "${payload.label}" và đồng bộ trực tiếp sang Nông Trại 3D!`);
        await this.onReload();
      } catch (err) {
        this.onNotify(err instanceof Error ? err.message : 'Lỗi lưu dữ liệu Nông Trại.', true);
      }
    });

    // Submit Catalog Modal
    const catForm = root.querySelector<HTMLFormElement>('#farm-cat-form');
    catForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(catForm);
      const payload: FarmCatalogItem = {
        ma_muc: String(fd.get('ma_muc') || '').trim(),
        loai: String(fd.get('loai') || 'pen') === 'crop' ? 'crop' : 'pen',
        species_id: String(fd.get('species_id') || '').trim(),
        ten: String(fd.get('ten') || '').trim(),
        icon: String(fd.get('icon') || '🌾').trim(),
        mau_nhan: String(fd.get('mau_nhan') || '#22c55e').trim(),
        chieu_rong: Number(fd.get('chieu_rong') ?? 10.5),
        chieu_sau: Number(fd.get('chieu_sau') ?? 9.0),
        so_vat_nuoi_mac_dinh: Number(fd.get('so_vat_nuoi_mac_dinh') ?? 2),
        thoi_gian_lon_giay: Number(fd.get('thoi_gian_lon_giay') ?? 35),
        thu_hoach_xu: Number(fd.get('thu_hoach_xu') ?? 40),
        thu_hoach_san_luong: Number(fd.get('thu_hoach_san_luong') ?? 6),
        mo_ta: String(fd.get('mo_ta') || '').trim() || null,
        dang_mo: fd.get('dang_mo') === 'on',
        thu_tu: Number(fd.get('thu_tu') ?? 0)
      };
      try {
        await this.service.upsertFarmCatalog(payload);
        this.editingCatalog = null;
        this.onNotify(`✅ Đã lưu mẫu "${payload.ten}" vào Danh Mục Nông Trại!`);
        await this.onReload();
      } catch (err) {
        this.onNotify(err instanceof Error ? err.message : 'Lỗi lưu mẫu danh mục.', true);
      }
    });
  }
}
