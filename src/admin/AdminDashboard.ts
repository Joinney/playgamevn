import {
  AdminCategoryRow,
  AdminPlayerRow,
  AdminService,
  AdminVehicleRow,
  AdminWardrobeItemRow,
  AdminWardrobeTable,
  WARDROBE_TABLE_META
} from './AdminService';
import { FarmCatalogItem, FarmPlacementRecord } from '../farm/FarmData';
import { AdminFarmPanel } from './AdminFarmPanel';
import { OutfitDesignerStudio } from './OutfitDesignerStudio';

type SectionId = 'overview' | 'designer' | 'wardrobe' | 'vehicles' | 'farm' | 'categories' | 'players';

function esc(val: string | number | null | undefined): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isImgUrl(val: string | null | undefined): boolean {
  if (!val) return false;
  const s = val.trim();
  return s.startsWith('http://') || s.startsWith('https://') || s.startsWith('/') || s.startsWith('data:image/');
}

export class AdminDashboard {
  private section: SectionId = 'overview';
  private activeTable: AdminWardrobeTable = 'wardrobe_tops';
  private searchQuery = '';
  private toastMsg = '';
  private toastError = false;

  private categories: AdminCategoryRow[] = [];
  private players: AdminPlayerRow[] = [];
  private vehicles: AdminVehicleRow[] = [];
  private farmCatalog: FarmCatalogItem[] = [];
  private farmPlacements: FarmPlacementRecord[] = [];
  private farmTableMissing = false;
  private tableData: Record<AdminWardrobeTable, AdminWardrobeItemRow[]> = {
    wardrobe_tops: [],
    wardrobe_bags: [],
    wardrobe_hats: [],
    wardrobe_hairs: [],
    wardrobe_eyes: [],
    wardrobe_head_accessories: [],
    wardrobe_face_accessories: [],
    wardrobe_bottoms: [],
    wardrobe_shoes: []
  };

  /** Full-page Detail & Edit view for a wardrobe item */
  private detailItem: {
    table: AdminWardrobeTable;
    isNew: boolean;
    row: Omit<AdminWardrobeItemRow, 'ngay_tao'>;
  } | null = null;

  /** Full-page Detail & Edit view for a vehicle */
  private detailVehicle: {
    isNew: boolean;
    row: Omit<AdminVehicleRow, 'ngay_tao'>;
  } | null = null;

  private designer: OutfitDesignerStudio;
  private farmPanel: AdminFarmPanel;
  private unsubFarmUpdates: (() => void) | null = null;

  constructor(
    private root: HTMLElement,
    private service: AdminService,
    private onLogout: () => void
  ) {
    this.designer = new OutfitDesignerStudio(
      this.service,
      (table) => this.tableData[table],
      async (msg) => {
        this.section = 'wardrobe';
        this.toastMsg = msg;
        this.toastError = false;
        await this.reloadAll();
      }
    );
    this.farmPanel = new AdminFarmPanel(
      this.service,
      (msg, isErr) => this.setToast(msg, Boolean(isErr)),
      () => this.reloadAll(),
      () => this.render()
    );
  }

  public async mount(): Promise<void> {
    this.unsubFarmUpdates?.();
    this.unsubFarmUpdates = this.service.subscribeFarmExternalUpdates(() => {
      void this.reloadAll();
    });
    this.render();
    await this.reloadAll();
  }

  private setToast(msg: string, isError = false): void {
    this.toastMsg = msg;
    this.toastError = isError;
    this.render();
  }

  private async reloadAll(): Promise<void> {
    try {
      const [cats, players, vehicles, farmCatRes, farmPlcRes, ...tables] = await Promise.all([
        this.service.listCategories(),
        this.service.listPlayers(),
        this.service.listVehicles(),
        this.service.listFarmCatalog(),
        this.service.listFarmPlacements(),
        ...WARDROBE_TABLE_META.map((m) => this.service.listWardrobeTable(m.table))
      ]);
      this.categories = cats;
      this.players = players;
      this.vehicles = vehicles;
      this.farmCatalog = farmCatRes.rows;
      this.farmPlacements = farmPlcRes.rows;
      this.farmTableMissing = farmCatRes.tableMissing || farmPlcRes.tableMissing;
      WARDROBE_TABLE_META.forEach((m, idx) => {
        this.tableData[m.table] = tables[idx] ?? [];
      });
      this.render();
    } catch (err) {
      this.setToast(err instanceof Error ? err.message : 'Lỗi tải dữ liệu từ Supabase.', true);
    }
  }

  private openVehicleDetail(existing?: AdminVehicleRow): void {
    const nextOrder = this.vehicles.length > 0 ? Math.max(...this.vehicles.map((v) => v.thu_tu)) + 1 : 1;
    const nextCode = `THUYEN_${String(nextOrder).padStart(2, '0')}`;
    this.section = 'vehicles';
    this.detailItem = null;
    this.toastMsg = '';
    this.detailVehicle = {
      isNew: !existing,
      row: existing
        ? {
            ma_phuong_tien: existing.ma_phuong_tien,
            loai: existing.loai,
            colorway_id: existing.colorway_id,
            ten: existing.ten,
            anh_url: existing.anh_url,
            model_url: existing.model_url,
            mau_chinh: existing.mau_chinh,
            mau_phu: existing.mau_phu,
            mau_nhan: existing.mau_nhan,
            toc_do: existing.toc_do,
            mo_khoa_so_loai: existing.mo_khoa_so_loai,
            gia: existing.gia,
            mo_ta: existing.mo_ta,
            dang_mo: existing.dang_mo,
            thu_tu: existing.thu_tu
          }
        : {
            ma_phuong_tien: nextCode,
            loai: 'boat',
            colorway_id: 'classic-cedar',
            ten: '',
            anh_url: null,
            model_url: null,
            mau_chinh: '#c94538',
            mau_phu: '#f3efe4',
            mau_nhan: '#1d3342',
            toc_do: 1.0,
            mo_khoa_so_loai: 0,
            gia: 0,
            mo_ta: '',
            dang_mo: true,
            thu_tu: nextOrder
          }
    };
    this.render();
  }

  private renderVehicleDetailView(): string {
    const d = this.detailVehicle!;
    const r = d.row;
    const hasImg = isImgUrl(r.anh_url);
    return `
      <div class="admin-panel">
        <div class="admin-toolbar">
          <div style="display:flex;align-items:center;gap:10px;">
            <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="btn-veh-back">← Quay lại danh sách</button>
            <strong style="font-size:15px;">
              ${d.isNew ? '➕ Thêm Phương Tiện mới' : `⛵ Chỉnh Sửa Phương Tiện: ${esc(r.ten || r.ma_phuong_tien)}`}
            </strong>
            <code style="font-size:12px;color:#7dd3fc;">public.vehicles</code>
          </div>
          ${
            !d.isNew
              ? `<button type="button" class="admin-btn admin-btn-danger admin-btn-sm" id="btn-veh-detail-del">🗑️ Xóa phương tiện</button>`
              : ''
          }
        </div>
        <div class="admin-detail-grid">
          <div class="admin-preview-card">
            <div style="font-size:12px;font-weight:700;color:#7dd3fc;text-transform:uppercase;letter-spacing:0.05em;">
              Ảnh xem trước trong Gara
            </div>
            <div class="admin-preview-box" id="veh-preview-box">
              ${
                hasImg
                  ? `<img src="${esc(r.anh_url)}" alt="${esc(r.ten)}" referrerpolicy="no-referrer" />`
                  : `<div class="admin-preview-placeholder">${r.loai === 'boat' ? '⛵' : '🚲'}</div>`
              }
            </div>
            <div class="admin-preview-meta" id="veh-img-status">
              ${hasImg ? '🔗 Đang hiển thị ảnh từ link' : 'Chưa có ảnh — dán link hoặc upload ảnh'}
            </div>
            <label class="admin-btn admin-btn-primary admin-btn-sm" style="width:100%;cursor:pointer;text-align:center;">
              📤 Upload ảnh phương tiện
              <input type="file" id="veh-img-file" accept="image/*" style="display:none;" />
            </label>
          </div>
          <form id="detail-vehicle-form" class="admin-form-grid">
            <div class="admin-field">
              <label>Mã phương tiện (PK)</label>
              <input class="admin-input" name="ma_phuong_tien" required value="${esc(r.ma_phuong_tien)}" ${d.isNew ? '' : 'readonly'} />
            </div>
            <div class="admin-field">
              <label>Loại phương tiện (loai)</label>
              <select class="admin-select" name="loai">
                <option value="boat" ${r.loai === 'boat' ? 'selected' : ''}>⛵ Thuyền (boat)</option>
                <option value="land" ${r.loai === 'land' ? 'selected' : ''}>🚲 Xe trên bờ (land)</option>
              </select>
            </div>
            <div class="admin-field full">
              <label>Tên phương tiện (ten)</label>
              <input class="admin-input" name="ten" required placeholder="VD: Thuyền Gỗ Tuyết Tùng" value="${esc(r.ten)}" />
            </div>
            <div class="admin-field">
              <label>Mã màu / Model 3D (colorway_id)</label>
              <input class="admin-input" name="colorway_id" required value="${esc(r.colorway_id)}" placeholder="classic-cedar, sage-pine, midnight-indigo, sunset-ochre" />
            </div>
            <div class="admin-field">
              <label>Tốc độ (toc_do)</label>
              <input type="number" step="0.1" min="0.5" max="3" class="admin-input" name="toc_do" value="${r.toc_do}" />
            </div>
            <div class="admin-field full">
              <label>Link ảnh phương tiện (anh_url)</label>
              <input class="admin-input" name="anh_url" id="veh-anh-url" placeholder="https://..." value="${esc(r.anh_url || '')}" />
            </div>
            <div class="admin-field full">
              <label>Link file 3D / JSON (model_url — tùy chọn)</label>
              <input class="admin-input" name="model_url" placeholder="/assets/models/..." value="${esc(r.model_url || '')}" />
            </div>
            <div class="admin-field">
              <label>Màu chính (mau_chinh)</label>
              <input type="color" class="admin-input" name="mau_chinh" value="${esc(r.mau_chinh || '#c94538')}" style="height:40px;padding:4px;" />
            </div>
            <div class="admin-field">
              <label>Màu phụ (mau_phu)</label>
              <input type="color" class="admin-input" name="mau_phu" value="${esc(r.mau_phu || '#f3efe4')}" style="height:40px;padding:4px;" />
            </div>
            <div class="admin-field">
              <label>Màu nhấn (mau_nhan)</label>
              <input type="color" class="admin-input" name="mau_nhan" value="${esc(r.mau_nhan || '#1d3342')}" style="height:40px;padding:4px;" />
            </div>
            <div class="admin-field">
              <label>Yêu cầu số loài cá mở khóa</label>
              <input type="number" min="0" class="admin-input" name="mo_khoa_so_loai" value="${r.mo_khoa_so_loai}" />
            </div>
            <div class="admin-field">
              <label>Giá bán (xu)</label>
              <input type="number" min="0" class="admin-input" name="gia" value="${r.gia}" />
            </div>
            <div class="admin-field">
              <label>Thứ tự (thu_tu)</label>
              <input type="number" class="admin-input" name="thu_tu" value="${r.thu_tu}" />
            </div>
            <div class="admin-field full">
              <label>Mô tả (mo_ta)</label>
              <textarea class="admin-textarea" name="mo_ta" rows="2">${esc(r.mo_ta || '')}</textarea>
            </div>
            <div class="admin-field full">
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                <input type="checkbox" name="dang_mo" ${r.dang_mo ? 'checked' : ''} />
                <span>Hiển thị phương tiện này trong Gara game (dang_mo = true)</span>
              </label>
            </div>
            <div class="full" style="display:flex;justify-content:flex-end;gap:10px;margin-top:6px;">
              <button type="button" class="admin-btn admin-btn-ghost" id="btn-veh-cancel">Hủy</button>
              <button type="submit" class="admin-btn admin-btn-primary">💾 Lưu phương tiện lên Supabase</button>
            </div>
          </form>
        </div>
      </div>`;
  }

  private openItemDetail(table: AdminWardrobeTable, existing?: AdminWardrobeItemRow): void {
    const meta = WARDROBE_TABLE_META.find((m) => m.table === table)!;
    const rows = this.tableData[table];
    const nextIdx = rows.length > 0 ? Math.max(...rows.map((r) => r.item_index)) + 1 : 0;
    const nextCode = `${meta.prefix}_${String(nextIdx).padStart(2, '0')}`;

    this.section = 'wardrobe';
    this.activeTable = table;
    this.toastMsg = '';
    this.detailItem = {
      table,
      isNew: !existing,
      row: existing
        ? {
            ma_do: existing.ma_do,
            ma_danh_muc: existing.ma_danh_muc,
            item_index: existing.item_index,
            ten: existing.ten,
            anh_url: existing.anh_url,
            model_url: existing.model_url,
            mau_chinh: existing.mau_chinh,
            mau_phu: existing.mau_phu,
            gia: existing.gia,
            mo_ta: existing.mo_ta,
            dang_mo: existing.dang_mo,
            thu_tu: existing.thu_tu
          }
        : {
            ma_do: nextCode,
            ma_danh_muc: meta.code,
            item_index: nextIdx,
            ten: '',
            anh_url: null,
            model_url: null,
            mau_chinh: '#38bdf8',
            mau_phu: '#1e293b',
            gia: 0,
            mo_ta: '',
            dang_mo: true,
            thu_tu: nextIdx
          }
    };
    this.render();
  }

  private renderDetailView(): string {
    const d = this.detailItem!;
    const r = d.row;
    const meta = WARDROBE_TABLE_META.find((x) => x.table === d.table)!;
    const hasImg = isImgUrl(r.anh_url);

    return `
      <div class="admin-panel">
        <div class="admin-toolbar">
          <div style="display:flex;align-items:center;gap:10px;">
            <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="btn-back-list">← Quay lại danh sách</button>
            <strong style="font-size:15px;">
              ${d.isNew ? `➕ Thêm ${meta.label} mới` : `👁️ Chi Tiết & Chỉnh Sửa: ${esc(r.ten || r.ma_do)}`}
            </strong>
            <code style="font-size:12px;color:#7dd3fc;">${esc(d.table)}</code>
          </div>
          ${
            !d.isNew
              ? `<div style="display:flex;gap:8px;">
                  <button type="button" class="admin-btn admin-btn-primary admin-btn-sm" id="btn-open-in-studio">🎨 Sửa 3D / Xuất JSON</button>
                  <button type="button" class="admin-btn admin-btn-danger admin-btn-sm" id="btn-detail-delete">🗑️ Xóa món đồ</button>
                </div>`
              : ''
          }
        </div>

        <div class="admin-detail-grid">
          <div class="admin-preview-card">
            <div style="font-size:12px;font-weight:700;color:#7dd3fc;text-transform:uppercase;letter-spacing:0.05em;">
              Xem trước ảnh trong Tủ Đồ
            </div>
            <div class="admin-preview-box" id="detail-preview-box">
              ${
                hasImg
                  ? `<img id="detail-preview-img" src="${esc(r.anh_url)}" alt="${esc(r.ten)}" referrerpolicy="no-referrer" />`
                  : `<div class="admin-preview-placeholder">${meta.icon}</div>`
              }
            </div>
            <div class="admin-preview-meta" id="detail-img-status">
              ${hasImg ? '🔗 Đang hiển thị ảnh từ link bên phải' : 'Chưa có ảnh — dán link ảnh hoặc upload từ máy'}
            </div>
            <div style="display:flex;gap:8px;width:100%;">
              <label class="admin-btn admin-btn-primary admin-btn-sm" style="flex:1;cursor:pointer;">
                📤 Upload ảnh từ máy
                <input type="file" id="detail-img-file" accept="image/*" style="display:none;" />
              </label>
              <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="btn-clear-img" title="Xóa link ảnh">✕</button>
            </div>
            <div style="font-size:11.5px;color:#94a3b8;line-height:1.45;text-align:center;">
              Hỗ trợ link ảnh trực tiếp (Google Photos <code>lh3.googleusercontent.com</code>, Imgur, Supabase Storage...) hoặc tải ảnh PNG/JPG từ máy.
            </div>
          </div>

          <form id="detail-item-form" class="admin-form-grid">
            <div class="admin-field">
              <label>Mã đồ (Khóa chính PK)</label>
              <input class="admin-input" name="ma_do" required value="${esc(r.ma_do)}" ${d.isNew ? '' : 'readonly'} />
            </div>
            <div class="admin-field">
              <label>Chỉ số 3D trong game (item_index)</label>
              <input type="number" class="admin-input" name="item_index" required value="${r.item_index}" />
            </div>
            <div class="admin-field full">
              <label>Tên món đồ (ten)</label>
              <input class="admin-input" name="ten" required placeholder="VD: Áo Khoác VDT Trắng" value="${esc(r.ten)}" />
            </div>
            <div class="admin-field full">
              <label>Link ảnh món đồ (anh_url — dán link vào là xem trước ngay)</label>
              <input
                class="admin-input"
                name="anh_url"
                id="detail-anh-url"
                placeholder="https://lh3.googleusercontent.com/..."
                value="${esc(r.anh_url || '')}"
              />
            </div>
            <div class="admin-field full">
              <label>Link file 3D (model_url — tùy chọn .drc / .glb)</label>
              <input class="admin-input" name="model_url" placeholder="/assets/models/..." value="${esc(r.model_url || '')}" />
            </div>
            <div class="admin-field">
              <label>Màu chính dự phòng (mau_chinh)</label>
              <input type="color" class="admin-input" name="mau_chinh" value="${esc(r.mau_chinh || '#38bdf8')}" style="height:40px;padding:4px;" />
            </div>
            <div class="admin-field">
              <label>Màu phụ dự phòng (mau_phu)</label>
              <input type="color" class="admin-input" name="mau_phu" value="${esc(r.mau_phu || '#1e293b')}" style="height:40px;padding:4px;" />
            </div>
            <div class="admin-field">
              <label>Giá bán (xu)</label>
              <input type="number" class="admin-input" name="gia" value="${r.gia}" min="0" />
            </div>
            <div class="admin-field">
              <label>Thứ tự sắp xếp (thu_tu)</label>
              <input type="number" class="admin-input" name="thu_tu" value="${r.thu_tu}" />
            </div>
            <div class="admin-field full">
              <label>Mô tả chi tiết (mo_ta)</label>
              <textarea class="admin-textarea" name="mo_ta" rows="3" placeholder="Mô tả hiển thị khi rê chuột vào món đồ...">${esc(r.mo_ta || '')}</textarea>
            </div>
            <div class="admin-field full">
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                <input type="checkbox" name="dang_mo" ${r.dang_mo ? 'checked' : ''} />
                <span>Hiển thị món đồ này trong Tủ Đồ game (dang_mo = true)</span>
              </label>
            </div>
            <div class="full" style="display:flex;justify-content:flex-end;gap:10px;margin-top:6px;">
              <button type="button" class="admin-btn admin-btn-ghost" id="btn-detail-cancel">Hủy</button>
              <button type="submit" class="admin-btn admin-btn-primary">💾 Lưu thay đổi lên Supabase</button>
            </div>
          </form>
        </div>
      </div>`;
  }

  public render(): void {
    const id = this.service.identity;
    if (!id) return;

    const totalItems = WARDROBE_TABLE_META.reduce(
      (sum, m) => sum + this.tableData[m.table].length,
      0
    );
    const totalCaught = this.players.reduce((s, p) => s + (p.total_caught || 0), 0);
    const adminCount = this.players.filter((p) => p.role === 'admin').length;

    if (this.section !== 'designer' || this.detailItem) {
      this.designer.dispose();
    }

    let bodyHtml = '';
    if (this.detailItem) {
      bodyHtml = this.renderDetailView();
    } else if (this.section === 'designer') {
      bodyHtml = `<div id="designer-studio-mount"></div>`;
    } else if (this.section === 'overview') {
      const catCards = WARDROBE_TABLE_META.map(
        (m) => `
        <div class="admin-stat-card" style="cursor:pointer;" data-jump-table="${m.table}">
          <div class="admin-stat-label">${m.icon} Bảng ${m.label} (<code>${m.table}</code>)</div>
          <div class="admin-stat-value">${this.tableData[m.table].length}</div>
        </div>`
      ).join('');

      bodyHtml = `
        <div class="admin-stats-grid">
          <div class="admin-stat-card">
            <div class="admin-stat-label">👥 Tổng Tài Khoản</div>
            <div class="admin-stat-value">${this.players.length}</div>
          </div>
          <div class="admin-stat-card">
            <div class="admin-stat-label">🛡️ Quản Trị Viên (Admin)</div>
            <div class="admin-stat-value">${adminCount}</div>
          </div>
          <div class="admin-stat-card">
            <div class="admin-stat-label">👕 Tổng Món Đồ (7 Bảng)</div>
            <div class="admin-stat-value">${totalItems}</div>
          </div>
          <div class="admin-stat-card">
            <div class="admin-stat-label">🐟 Tổng Số Cá Đã Câu</div>
            <div class="admin-stat-value">${totalCaught}</div>
          </div>
        </div>
        <div class="admin-panel">
          <div class="admin-toolbar">
            <strong>📦 Thống Kê Từng Bảng Tủ Đồ (Nhấp để quản lý)</strong>
            <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="btn-refresh-all">🔄 Làm mới</button>
          </div>
          <div class="admin-stats-grid">${catCards}</div>
        </div>`;
    } else if (this.section === 'wardrobe') {
      const meta = WARDROBE_TABLE_META.find((m) => m.table === this.activeTable)!;
      const q = this.searchQuery.trim().toLowerCase();
      const rows = this.tableData[this.activeTable].filter(
        (r) =>
          !q ||
          r.ma_do.toLowerCase().includes(q) ||
          r.ten.toLowerCase().includes(q) ||
          (r.mo_ta ?? '').toLowerCase().includes(q)
      );

      const tabsHtml = WARDROBE_TABLE_META.map(
        (m) => `
        <button type="button" class="admin-tab-btn ${this.activeTable === m.table ? 'active' : ''}" data-table="${m.table}">
          ${m.icon} ${m.label} (${this.tableData[m.table].length})
        </button>`
      ).join('');

      const rowsHtml = rows
        .map(
          (r) => `
        <tr>
          <td><code>${esc(r.ma_do)}</code></td>
          <td>
            ${
              isImgUrl(r.anh_url)
                ? `<img class="admin-thumb" src="${esc(r.anh_url)}" alt="${esc(r.ten)}" referrerpolicy="no-referrer" />`
                : `<span class="admin-thumb">${meta.icon}</span>`
            }
          </td>
          <td>
            <div style="font-weight:700;">${esc(r.ten)}</div>
            <div style="font-size:11.5px;color:#94a3b8;">${esc(r.mo_ta || '')}</div>
          </td>
          <td><code>${r.item_index}</code></td>
          <td>${r.gia} xu</td>
          <td>${r.thu_tu}</td>
          <td>
            <span class="admin-status-pill ${r.dang_mo ? 'on' : 'off'}">
              ${r.dang_mo ? 'Đang mở' : 'Đang ẩn'}
            </span>
          </td>
          <td style="white-space:nowrap;">
            <button type="button" class="admin-btn admin-btn-primary admin-btn-sm" data-edit="${esc(r.ma_do)}">👁️ Chi tiết / Sửa</button>
            <button type="button" class="admin-btn admin-btn-danger admin-btn-sm" data-del="${esc(r.ma_do)}">🗑️</button>
          </td>
        </tr>`
        )
        .join('');

      bodyHtml = `
        <div class="admin-panel">
          <div class="admin-toolbar">
            <div class="admin-tabs">${tabsHtml}</div>
          </div>
          <div class="admin-toolbar">
            <input type="search" class="admin-input" id="wd-search" placeholder="Tìm theo mã đồ, tên, mô tả..." value="${esc(this.searchQuery)}" style="max-width:300px;" />
            <div style="display:flex;gap:8px;">
              <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="btn-refresh-all">🔄 Tải lại</button>
              <button type="button" class="admin-btn admin-btn-primary admin-btn-sm" id="btn-add-item">➕ Thêm ${meta.label} mới</button>
            </div>
          </div>
          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Mã đồ (PK)</th>
                  <th>Ảnh</th>
                  <th>Tên & Mô tả</th>
                  <th>Index 3D</th>
                  <th>Giá</th>
                  <th>Thứ tự</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml || '<tr><td colspan="8" style="text-align:center;color:#94a3b8;padding:24px;">Chưa có dữ liệu trong bảng này.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>`;
    } else if (this.section === 'categories') {
      const rowsHtml = this.categories
        .map(
          (c) => `
        <tr>
          <td><code>${esc(c.ma_danh_muc)}</code></td>
          <td>
            <div id="cat-prev-${esc(c.ma_danh_muc)}">
              ${
                isImgUrl(c.icon)
                  ? `<img class="admin-thumb" src="${esc(c.icon)}" alt="${esc(c.ten_danh_muc)}" referrerpolicy="no-referrer" />`
                  : `<span class="admin-thumb">${esc(c.icon)}</span>`
              }
            </div>
          </td>
          <td>
            <div style="display:flex;gap:6px;align-items:center;">
              <input class="admin-input" data-cat-icon="${esc(c.ma_danh_muc)}" value="${esc(c.icon)}" placeholder="Dán link ảnh https://... hoặc emoji" style="min-width:210px;" />
              <label class="admin-btn admin-btn-ghost admin-btn-sm" style="white-space:nowrap;cursor:pointer;" title="Upload ảnh danh mục từ máy">
                📤 Ảnh
                <input type="file" data-cat-upload="${esc(c.ma_danh_muc)}" accept="image/*" style="display:none;" />
              </label>
            </div>
          </td>
          <td><input class="admin-input" data-cat-name="${esc(c.ma_danh_muc)}" value="${esc(c.ten_danh_muc)}" style="min-width:120px;" /></td>
          <td><input type="number" class="admin-input" data-cat-order="${esc(c.ma_danh_muc)}" value="${c.thu_tu}" style="width:74px;" /></td>
          <td>
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
              <input type="checkbox" data-cat-open="${esc(c.ma_danh_muc)}" ${c.dang_mo ? 'checked' : ''} />
              <span>${c.dang_mo ? 'Mở' : 'Ẩn'}</span>
            </label>
          </td>
          <td>
            <button type="button" class="admin-btn admin-btn-primary admin-btn-sm" data-save-cat="${esc(c.ma_danh_muc)}">💾 Lưu</button>
          </td>
        </tr>`
        )
        .join('');

      bodyHtml = `
        <div class="admin-panel">
          <div class="admin-toolbar">
            <div>
              <strong>📂 Bảng Danh Mục Cha (<code>wardrobe_categories</code>)</strong>
              <div style="font-size:12px;color:#94a3b8;margin-top:3px;">
                Dán link ảnh (kể cả Google Photos <code>lh3.googleusercontent.com</code>) hoặc bấm <strong>📤 Ảnh</strong> để tải từ máy rồi bấm <strong>💾 Lưu</strong>.
              </div>
            </div>
            <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="btn-refresh-all">🔄 Tải lại</button>
          </div>
          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Mã (PK)</th>
                  <th>Xem trước</th>
                  <th>Link Ảnh / Icon</th>
                  <th>Tên danh mục</th>
                  <th>Thứ tự</th>
                  <th>Hiển thị</th>
                  <th>Lưu</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        </div>`;
    } else {
      const rowsHtml = this.players
        .map(
          (p) => `
        <tr>
          <td>
            ${
              p.avatar_url
                ? `<img class="admin-thumb" src="${esc(p.avatar_url)}" alt="" referrerpolicy="no-referrer" />`
                : `<span class="admin-thumb">🎣</span>`
            }
          </td>
          <td><input class="admin-input" data-pl-name="${esc(p.id)}" value="${esc(p.display_name)}" /></td>
          <td><code>${esc(p.id.slice(0, 8))}…</code></td>
          <td><strong>${p.total_caught} cá</strong></td>
          <td>
            <select class="admin-select" data-pl-role="${esc(p.id)}" ${p.id === id.user.id ? 'disabled title="Không thể tự hạ quyền chính mình"' : ''}>
              <option value="user" ${p.role === 'user' ? 'selected' : ''}>user (Người chơi)</option>
              <option value="admin" ${p.role === 'admin' ? 'selected' : ''}>admin (Quản trị)</option>
            </select>
          </td>
          <td>
            <button type="button" class="admin-btn admin-btn-primary admin-btn-sm" data-save-player="${esc(p.id)}">💾 Cập nhật</button>
          </td>
        </tr>`
        )
        .join('');

      bodyHtml = `
        <div class="admin-panel">
          <div class="admin-toolbar">
            <strong>👥 Quản Lý Tài Khoản & Phân Quyền (<code>player_profiles</code>)</strong>
            <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="btn-refresh-all">🔄 Tải lại</button>
          </div>
          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Avatar</th>
                  <th>Tên hiển thị</th>
                  <th>UID</th>
                  <th>Thành tích</th>
                  <th>Vai trò (Role)</th>
                  <th>Lưu</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        </div>`;
    }

    if (this.detailVehicle) {
      bodyHtml = this.renderVehicleDetailView();
    } else if (this.section === 'farm' && !this.detailItem) {
      bodyHtml = this.farmPanel.render(this.farmCatalog, this.farmPlacements, this.farmTableMissing);
    } else if (this.section === 'vehicles' && !this.detailItem) {
      const vRows = this.vehicles
        .map(
          (v) => `
          <tr>
            <td>
              ${
                isImgUrl(v.anh_url)
                  ? `<img class="admin-thumb" src="${esc(v.anh_url)}" alt="${esc(v.ten)}" referrerpolicy="no-referrer" />`
                  : `<span class="admin-swatch" style="background:${esc(v.mau_chinh || '#c94538')};"></span>`
              }
            </td>
            <td><strong>${esc(v.ma_phuong_tien)}</strong></td>
            <td>${esc(v.ten)}</td>
            <td>${v.loai === 'boat' ? '⛵ Thuyền' : '🚲 Xe trên bờ'}</td>
            <td><code style="font-size:12px;color:#7dd3fc;">${esc(v.colorway_id)}</code></td>
            <td>${v.mo_khoa_so_loai} loài</td>
            <td>${v.gia}</td>
            <td><span class="admin-pill ${v.dang_mo ? 'open' : 'closed'}">${v.dang_mo ? 'Đang mở' : 'Đang ẩn'}</span></td>
            <td>
              <div style="display:flex;gap:6px;">
                <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" data-veh-edit="${esc(v.ma_phuong_tien)}">✏️ Sửa</button>
                <button type="button" class="admin-btn admin-btn-danger admin-btn-sm" data-veh-del="${esc(v.ma_phuong_tien)}">🗑️</button>
              </div>
            </td>
          </tr>`
        )
        .join('');

      bodyHtml = `
        <div class="admin-panel">
          <div class="admin-toolbar">
            <div>
              <strong style="font-size:15px;">⛵ Quản lý Phương Tiện (<code>public.vehicles</code>)</strong>
              <div style="font-size:12px;color:#94a3b8;margin-top:2px;">Thêm/sửa thuyền hoặc xe mới sẽ đồng bộ realtime sang nút Phương Tiện trong game!</div>
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="btn-refresh-all">🔄 Tải lại</button>
              <button type="button" class="admin-btn admin-btn-primary admin-btn-sm" id="btn-add-vehicle">➕ Thêm Phương Tiện</button>
            </div>
          </div>
          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Ảnh</th>
                  <th>Mã (PK)</th>
                  <th>Tên phương tiện</th>
                  <th>Loại</th>
                  <th>Colorway / Model</th>
                  <th>Mở khóa</th>
                  <th>Giá</th>
                  <th>Trạng thái</th>
                  <th>Hành động</th>
                </tr>
              </thead>
              <tbody>${vRows || '<tr><td colspan="9" style="text-align:center;color:#94a3b8;padding:24px;">Chưa có dữ liệu — hãy chạy file supabase/vehicles.sql trong Supabase SQL Editor hoặc bấm Thêm Phương Tiện!</td></tr>'}</tbody>
            </table>
          </div>
        </div>`;
    }

    this.root.innerHTML = `
      <div class="admin-shell">
        <aside class="admin-sidebar">
          <div class="admin-brand">
            <div class="admin-brand-icon">🛡️</div>
            <div>
              <h1>Admin Portal</h1>
              <p>Sanctuary Cove 3D</p>
            </div>
          </div>
          <nav class="admin-nav">
            <button type="button" class="admin-nav-btn ${this.section === 'overview' && !this.detailItem && !this.detailVehicle ? 'active' : ''}" data-sec="overview">📊 Tổng quan</button>
            <button type="button" class="admin-nav-btn ${this.section === 'designer' && !this.detailItem && !this.detailVehicle ? 'active' : ''}" data-sec="designer">🎨 Thiết Kế Đồ 3D (JSON)</button>
            <button type="button" class="admin-nav-btn ${this.section === 'wardrobe' || this.detailItem ? 'active' : ''}" data-sec="wardrobe">👕 Quản lý Tủ Đồ (9 bảng)</button>
            <button type="button" class="admin-nav-btn ${this.section === 'vehicles' || this.detailVehicle ? 'active' : ''}" data-sec="vehicles">⛵ Quản lý Phương Tiện</button>
            <button type="button" class="admin-nav-btn ${this.section === 'farm' && !this.detailItem && !this.detailVehicle ? 'active' : ''}" data-sec="farm">🌾 Quản lý Nông Trại</button>
            <button type="button" class="admin-nav-btn ${this.section === 'categories' && !this.detailItem && !this.detailVehicle ? 'active' : ''}" data-sec="categories">📂 Danh Mục Tủ Đồ</button>
            <button type="button" class="admin-nav-btn ${this.section === 'players' && !this.detailItem && !this.detailVehicle ? 'active' : ''}" data-sec="players">👥 Người Chơi & Role</button>
          </nav>
          <div style="margin-top:auto;padding-top:16px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:8px;">
            <a href="/" class="admin-btn admin-btn-ghost admin-btn-sm" style="text-decoration:none;">🎮 Về trang Game</a>
            <button type="button" class="admin-btn admin-btn-danger admin-btn-sm" id="btn-admin-logout">🚪 Đăng xuất Admin</button>
          </div>
        </aside>

        <div class="admin-main">
          <header class="admin-topbar">
            <div class="admin-topbar-title">/admin/dashboard · Quản Trị Dữ Liệu</div>
            <div class="admin-user-pill">
              <span class="admin-role-badge">ROLE: ADMIN</span>
              <span style="font-size:13px;font-weight:700;">${esc(id.profile.display_name)}</span>
              <span style="font-size:12px;color:#94a3b8;">(${esc(id.user.email)})</span>
            </div>
          </header>

          <main class="admin-content">
            ${
              this.toastMsg
                ? `<div class="admin-alert ${this.toastError ? 'error' : 'success'}">${esc(this.toastMsg)}</div>`
                : ''
            }
            ${bodyHtml}
          </main>
        </div>
      </div>
    `;

    this.bindEvents();

    if (this.section === 'designer' && !this.detailItem) {
      const mount = this.root.querySelector<HTMLElement>('#designer-studio-mount');
      if (mount) {
        this.designer.mountInto(mount);
      }
    }
  }

  private updateDetailPreview(url: string): void {
    const box = this.root.querySelector<HTMLElement>('#detail-preview-box');
    const status = this.root.querySelector<HTMLElement>('#detail-img-status');
    if (!box || !status || !this.detailItem) return;
    const meta = WARDROBE_TABLE_META.find((x) => x.table === this.detailItem!.table)!;
    const clean = url.trim();
    if (!isImgUrl(clean)) {
      box.innerHTML = `<div class="admin-preview-placeholder">${meta.icon}</div>`;
      status.textContent = 'Chưa có ảnh — dán link ảnh hoặc upload từ máy';
      return;
    }

    const img = document.createElement('img');
    img.referrerPolicy = 'no-referrer';
    img.src = clean;
    img.alt = 'Preview';
    status.textContent = '⏳ Đang tải ảnh xem trước...';
    img.onload = () => {
      status.textContent = `✅ Tải ảnh thành công (${img.naturalWidth}×${img.naturalHeight}px)`;
    };
    img.onerror = () => {
      status.textContent = '⚠️ Không tải được ảnh từ link này — kiểm tra lại link hoặc quyền chia sẻ công khai!';
    };
    box.innerHTML = '';
    box.appendChild(img);
  }

  private bindEvents(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-sec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.detailItem = null;
        this.detailVehicle = null;
        this.farmPanel.resetModals();
        this.section = btn.dataset.sec as SectionId;
        this.toastMsg = '';
        this.render();
      });
    });

    if (this.section === 'farm' && !this.detailItem && !this.detailVehicle) {
      this.farmPanel.bindEvents(this.root, this.farmCatalog, this.farmPlacements);
    }

    this.root.querySelectorAll<HTMLElement>('[data-jump-table]').forEach((card) => {
      card.addEventListener('click', () => {
        this.detailItem = null;
        this.activeTable = card.dataset.jumpTable as AdminWardrobeTable;
        this.section = 'wardrobe';
        this.render();
      });
    });

    this.root.querySelector('#btn-admin-logout')?.addEventListener('click', async () => {
      await this.service.logout();
      this.onLogout();
    });

    this.root.querySelector('#btn-refresh-all')?.addEventListener('click', () => {
      void this.reloadAll();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-table]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTable = btn.dataset.table as AdminWardrobeTable;
        this.render();
      });
    });

    const searchInput = this.root.querySelector<HTMLInputElement>('#wd-search');
    searchInput?.addEventListener('input', () => {
      this.searchQuery = searchInput.value;
      this.render();
      const restored = this.root.querySelector<HTMLInputElement>('#wd-search');
      if (restored) {
        restored.focus();
        restored.setSelectionRange(restored.value.length, restored.value.length);
      }
    });

    this.root.querySelector('#btn-add-item')?.addEventListener('click', () => {
      this.openItemDetail(this.activeTable);
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const maDo = btn.dataset.edit!;
        const row = this.tableData[this.activeTable].find((x) => x.ma_do === maDo);
        if (row) this.openItemDetail(this.activeTable, row);
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const maDo = btn.dataset.del!;
        if (!window.confirm(`Xóa vĩnh viễn món đồ "${maDo}" khỏi bảng ${this.activeTable}?`)) return;
        try {
          await this.service.deleteWardrobeItem(this.activeTable, maDo);
          this.setToast(`🗑️ Đã xóa ${maDo} thành công!`);
          await this.reloadAll();
        } catch (err) {
          this.setToast(err instanceof Error ? err.message : 'Lỗi xóa dữ liệu.', true);
        }
      });
    });

    // Live category image preview & upload
    this.root.querySelectorAll<HTMLInputElement>('[data-cat-icon]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const code = inp.dataset.catIcon!;
        const prev = this.root.querySelector<HTMLElement>(`#cat-prev-${code}`);
        if (!prev) return;
        const val = inp.value.trim();
        prev.innerHTML = isImgUrl(val)
          ? `<img class="admin-thumb" src="${esc(val)}" alt="" referrerpolicy="no-referrer" />`
          : `<span class="admin-thumb">${esc(val || '👕')}</span>`;
      });
    });

    this.root.querySelectorAll<HTMLInputElement>('[data-cat-upload]').forEach((fileInp) => {
      fileInp.addEventListener('change', async () => {
        const file = fileInp.files?.[0];
        if (!file) return;
        const code = fileInp.dataset.catUpload as AdminCategoryRow['ma_danh_muc'];
        try {
          const uploadedUrl = await this.service.uploadWardrobeImage(code, `cat_${code}`, file);
          const textInp = this.root.querySelector<HTMLInputElement>(`[data-cat-icon="${code}"]`);
          if (textInp) {
            textInp.value = uploadedUrl;
            textInp.dispatchEvent(new Event('input'));
          }
          const cat = this.categories.find((c) => c.ma_danh_muc === code);
          if (cat) {
            await this.service.updateCategory({ ...cat, icon: uploadedUrl });
            this.setToast(`✅ Đã tải ảnh lên & cập nhật danh mục "${cat.ten_danh_muc}"!`);
            await this.reloadAll();
          }
        } catch (err) {
          this.setToast(err instanceof Error ? err.message : 'Lỗi upload ảnh danh mục.', true);
        }
      });
    });

    // Save category row
    this.root.querySelectorAll<HTMLButtonElement>('[data-save-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const code = btn.dataset.saveCat!;
        const cat = this.categories.find((c) => c.ma_danh_muc === code);
        if (!cat) return;
        const icon = this.root.querySelector<HTMLInputElement>(`[data-cat-icon="${code}"]`)?.value.trim() || cat.icon;
        const ten = this.root.querySelector<HTMLInputElement>(`[data-cat-name="${code}"]`)?.value.trim() || cat.ten_danh_muc;
        const thuTu = Number(this.root.querySelector<HTMLInputElement>(`[data-cat-order="${code}"]`)?.value ?? cat.thu_tu);
        const dangMo = Boolean(this.root.querySelector<HTMLInputElement>(`[data-cat-open="${code}"]`)?.checked);
        try {
          await this.service.updateCategory({
            ...cat,
            icon,
            ten_danh_muc: ten,
            thu_tu: thuTu,
            dang_mo: dangMo
          });
          this.setToast(`✅ Đã cập nhật danh mục "${ten}"!`);
          await this.reloadAll();
        } catch (err) {
          this.setToast(err instanceof Error ? err.message : 'Lỗi cập nhật danh mục.', true);
        }
      });
    });

    // Save player role & name
    this.root.querySelectorAll<HTMLButtonElement>('[data-save-player]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pid = btn.dataset.savePlayer!;
        const name = this.root.querySelector<HTMLInputElement>(`[data-pl-name="${pid}"]`)?.value.trim() || 'Người Dùng';
        const role = (this.root.querySelector<HTMLSelectElement>(`[data-pl-role="${pid}"]`)?.value as 'user' | 'admin') || 'user';
        try {
          await this.service.updatePlayerRoleAndName(pid, name, role);
          this.setToast(`✅ Đã cập nhật tài khoản "${name}" (role: ${role})!`);
          await this.reloadAll();
        } catch (err) {
          this.setToast(err instanceof Error ? err.message : 'Lỗi cập nhật tài khoản.', true);
        }
      });
    });

    // Detail & Edit Page handlers
    if (this.detailItem) {
      const goBack = () => {
        this.detailItem = null;
        this.render();
      };
      this.root.querySelector('#btn-back-list')?.addEventListener('click', goBack);
      this.root.querySelector('#btn-detail-cancel')?.addEventListener('click', goBack);

      this.root.querySelector('#btn-open-in-studio')?.addEventListener('click', () => {
        if (!this.detailItem) return;
        this.designer.loadFromExistingItem(this.detailItem.row);
        this.detailItem = null;
        this.section = 'designer';
        this.render();
      });

      this.root.querySelector('#btn-detail-delete')?.addEventListener('click', async () => {
        if (!this.detailItem) return;
        const { table, row } = this.detailItem;
        if (!window.confirm(`Xóa vĩnh viễn món đồ "${row.ma_do}" khỏi bảng ${table}?`)) return;
        try {
          await this.service.deleteWardrobeItem(table, row.ma_do);
          this.detailItem = null;
          this.setToast(`🗑️ Đã xóa ${row.ma_do} thành công!`);
          await this.reloadAll();
        } catch (err) {
          this.setToast(err instanceof Error ? err.message : 'Lỗi xóa món đồ.', true);
        }
      });

      const urlInput = this.root.querySelector<HTMLInputElement>('#detail-anh-url');
      urlInput?.addEventListener('input', () => {
        this.updateDetailPreview(urlInput.value);
      });

      this.root.querySelector('#btn-clear-img')?.addEventListener('click', () => {
        if (urlInput) urlInput.value = '';
        if (this.detailItem) this.detailItem.row.anh_url = null;
        this.updateDetailPreview('');
      });

      const fileInput = this.root.querySelector<HTMLInputElement>('#detail-img-file');
      fileInput?.addEventListener('change', async () => {
        const file = fileInput.files?.[0];
        if (!file || !this.detailItem) return;
        const maDoInput = this.root.querySelector<HTMLInputElement>('input[name="ma_do"]');
        const status = this.root.querySelector<HTMLElement>('#detail-img-status');
        if (status) status.textContent = '⏳ Đang upload ảnh lên Supabase Storage...';
        try {
          const uploadedUrl = await this.service.uploadWardrobeImage(
            this.detailItem.row.ma_danh_muc,
            maDoInput?.value.trim() || this.detailItem.row.ma_do,
            file
          );
          if (urlInput) urlInput.value = uploadedUrl;
          this.detailItem.row.anh_url = uploadedUrl;
          this.updateDetailPreview(uploadedUrl);
        } catch (err) {
          if (status) status.textContent = `⚠️ ${err instanceof Error ? err.message : 'Lỗi upload ảnh'}`;
        }
      });

      const form = this.root.querySelector<HTMLFormElement>('#detail-item-form');
      form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!this.detailItem) return;
        const fd = new FormData(form);
        const payload: Omit<AdminWardrobeItemRow, 'ngay_tao'> = {
          ma_do: String(fd.get('ma_do') || '').trim(),
          ma_danh_muc: this.detailItem.row.ma_danh_muc,
          item_index: Number(fd.get('item_index') ?? 0),
          ten: String(fd.get('ten') || '').trim(),
          anh_url: String(fd.get('anh_url') || '').trim() || null,
          model_url: String(fd.get('model_url') || '').trim() || null,
          mau_chinh: String(fd.get('mau_chinh') || '').trim() || null,
          mau_phu: String(fd.get('mau_phu') || '').trim() || null,
          gia: Math.max(0, Number(fd.get('gia') ?? 0)),
          mo_ta: String(fd.get('mo_ta') || '').trim() || null,
          dang_mo: fd.get('dang_mo') === 'on',
          thu_tu: Number(fd.get('thu_tu') ?? 0)
        };
        try {
          await this.service.upsertWardrobeItem(this.detailItem.table, payload);
          const savedCode = payload.ma_do;
          this.detailItem = null;
          this.setToast(`✅ Đã lưu món đồ "${savedCode}" thành công!`);
          await this.reloadAll();
        } catch (err) {
          this.setToast(err instanceof Error ? err.message : 'Lỗi lưu dữ liệu.', true);
        }
      });
    }

    // ---- Vehicles list & detail event handlers ----
    this.root.querySelector('#btn-add-vehicle')?.addEventListener('click', () => {
      this.openVehicleDetail();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-veh-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.dataset.vehEdit!;
        const row = this.vehicles.find((v) => v.ma_phuong_tien === code);
        if (row) this.openVehicleDetail(row);
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-veh-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const code = btn.dataset.vehDel!;
        if (!window.confirm(`Xóa phương tiện "${code}"?`)) return;
        try {
          await this.service.deleteVehicle(code);
          this.setToast(`🗑️ Đã xóa phương tiện "${code}".`);
          await this.reloadAll();
        } catch (err) {
          this.setToast(err instanceof Error ? err.message : 'Lỗi xóa phương tiện.', true);
        }
      });
    });

    if (this.detailVehicle) {
      const goBackVeh = () => {
        this.detailVehicle = null;
        this.toastMsg = '';
        this.render();
      };
      this.root.querySelector('#btn-veh-back')?.addEventListener('click', goBackVeh);
      this.root.querySelector('#btn-veh-cancel')?.addEventListener('click', goBackVeh);
      this.root.querySelector('#btn-veh-detail-del')?.addEventListener('click', async () => {
        if (!this.detailVehicle) return;
        const code = this.detailVehicle.row.ma_phuong_tien;
        if (!window.confirm(`Xóa phương tiện "${code}"?`)) return;
        try {
          await this.service.deleteVehicle(code);
          this.detailVehicle = null;
          this.setToast(`🗑️ Đã xóa phương tiện "${code}".`);
          await this.reloadAll();
        } catch (err) {
          this.setToast(err instanceof Error ? err.message : 'Lỗi xóa phương tiện.', true);
        }
      });

      const fileInput = this.root.querySelector<HTMLInputElement>('#veh-img-file');
      fileInput?.addEventListener('change', async () => {
        const file = fileInput.files?.[0];
        if (!file || !this.detailVehicle) return;
        const status = this.root.querySelector<HTMLElement>('#veh-img-status');
        const urlInput = this.root.querySelector<HTMLInputElement>('#veh-anh-url');
        if (status) status.textContent = '⏳ Đang upload ảnh...';
        try {
          const uploadedUrl = await this.service.uploadVehicleImage(this.detailVehicle.row.ma_phuong_tien, file);
          if (urlInput) urlInput.value = uploadedUrl;
          this.detailVehicle.row.anh_url = uploadedUrl;
          this.render();
        } catch (err) {
          if (status) status.textContent = `⚠️ ${err instanceof Error ? err.message : 'Lỗi upload ảnh'}`;
        }
      });

      const vForm = this.root.querySelector<HTMLFormElement>('#detail-vehicle-form');
      vForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!this.detailVehicle) return;
        const fd = new FormData(vForm);
        const payload: Omit<AdminVehicleRow, 'ngay_tao'> = {
          ma_phuong_tien: String(fd.get('ma_phuong_tien') || '').trim(),
          loai: (String(fd.get('loai') || 'boat') === 'land' ? 'land' : 'boat') as 'boat' | 'land',
          colorway_id: String(fd.get('colorway_id') || 'classic-cedar').trim(),
          ten: String(fd.get('ten') || '').trim(),
          anh_url: String(fd.get('anh_url') || '').trim() || null,
          model_url: String(fd.get('model_url') || '').trim() || null,
          mau_chinh: String(fd.get('mau_chinh') || '#c94538').trim(),
          mau_phu: String(fd.get('mau_phu') || '#f3efe4').trim(),
          mau_nhan: String(fd.get('mau_nhan') || '#1d3342').trim(),
          toc_do: Number(fd.get('toc_do') ?? 1.0),
          mo_khoa_so_loai: Math.max(0, Number(fd.get('mo_khoa_so_loai') ?? 0)),
          gia: Math.max(0, Number(fd.get('gia') ?? 0)),
          mo_ta: String(fd.get('mo_ta') || '').trim() || null,
          dang_mo: fd.get('dang_mo') === 'on',
          thu_tu: Number(fd.get('thu_tu') ?? 0)
        };
        try {
          await this.service.upsertVehicle(payload);
          this.detailVehicle = null;
          this.setToast(`✅ Đã lưu phương tiện "${payload.ma_phuong_tien}" thành công!`);
          await this.reloadAll();
        } catch (err) {
          this.setToast(err instanceof Error ? err.message : 'Lỗi lưu phương tiện.', true);
        }
      });
    }
  }
}
