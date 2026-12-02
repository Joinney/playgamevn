import {
  AdminCategoryRow,
  AdminPlayerRow,
  AdminService,
  AdminWardrobeItemRow,
  AdminWardrobeTable,
  WARDROBE_TABLE_META
} from './AdminService';

type SectionId = 'overview' | 'wardrobe' | 'categories' | 'players';

function esc(val: string | number | null | undefined): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class AdminDashboard {
  private section: SectionId = 'overview';
  private activeTable: AdminWardrobeTable = 'wardrobe_tops';
  private searchQuery = '';
  private toastMsg = '';
  private toastError = false;

  private categories: AdminCategoryRow[] = [];
  private players: AdminPlayerRow[] = [];
  private tableData: Record<AdminWardrobeTable, AdminWardrobeItemRow[]> = {
    wardrobe_tops: [],
    wardrobe_bags: [],
    wardrobe_hats: [],
    wardrobe_hairs: [],
    wardrobe_eyes: [],
    wardrobe_bottoms: [],
    wardrobe_shoes: []
  };

  private modalItem: {
    table: AdminWardrobeTable;
    isNew: boolean;
    row: Omit<AdminWardrobeItemRow, 'ngay_tao'>;
  } | null = null;

  constructor(
    private root: HTMLElement,
    private service: AdminService,
    private onLogout: () => void
  ) {}

  public async mount(): Promise<void> {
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
      const [cats, players, ...tables] = await Promise.all([
        this.service.listCategories(),
        this.service.listPlayers(),
        ...WARDROBE_TABLE_META.map((m) => this.service.listWardrobeTable(m.table))
      ]);
      this.categories = cats;
      this.players = players;
      WARDROBE_TABLE_META.forEach((m, idx) => {
        this.tableData[m.table] = tables[idx] ?? [];
      });
      this.render();
    } catch (err) {
      this.setToast(err instanceof Error ? err.message : 'Lỗi tải dữ liệu từ Supabase.', true);
    }
  }

  private openItemModal(table: AdminWardrobeTable, existing?: AdminWardrobeItemRow): void {
    const meta = WARDROBE_TABLE_META.find((m) => m.table === table)!;
    const rows = this.tableData[table];
    const nextIdx = rows.length > 0 ? Math.max(...rows.map((r) => r.item_index)) + 1 : 0;
    const nextCode = `${meta.prefix}_${String(nextIdx).padStart(2, '0')}`;

    this.modalItem = {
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

  public render(): void {
    const id = this.service.identity;
    if (!id) return;

    const totalItems = WARDROBE_TABLE_META.reduce(
      (sum, m) => sum + this.tableData[m.table].length,
      0
    );
    const totalCaught = this.players.reduce((s, p) => s + (p.total_caught || 0), 0);
    const adminCount = this.players.filter((p) => p.role === 'admin').length;

    let bodyHtml = '';
    if (this.section === 'overview') {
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
              r.anh_url
                ? `<img class="admin-thumb" src="${esc(r.anh_url)}" alt="${esc(r.ten)}" />`
                : `<span class="admin-thumb">${meta.icon}</span>`
            }
          </td>
          <td>
            <div style="font-weight:700;">${esc(r.ten)}</div>
            <div style="font-size:11.5px;color:#94a3b8;">${esc(r.mo_ta || '')}</div>
          </td>
          <td><code>${r.item_index}</code></td>
          <td>
            <span class="admin-swatch" style="background:${esc(r.mau_chinh || '#64748b')}"></span>
            <span class="admin-swatch" style="background:${esc(r.mau_phu || '#1e293b')}"></span>
          </td>
          <td>${r.gia} xu</td>
          <td>${r.thu_tu}</td>
          <td>
            <span class="admin-status-pill ${r.dang_mo ? 'on' : 'off'}">
              ${r.dang_mo ? 'Đang mở' : 'Đang ẩn'}
            </span>
          </td>
          <td style="white-space:nowrap;">
            <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" data-edit="${esc(r.ma_do)}">✏️ Sửa</button>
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
                  <th>Màu</th>
                  <th>Giá</th>
                  <th>Thứ tự</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml || '<tr><td colspan="9" style="text-align:center;color:#94a3b8;padding:24px;">Chưa có dữ liệu trong bảng này.</td></tr>'}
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
          <td><input class="admin-input" data-cat-icon="${esc(c.ma_danh_muc)}" value="${esc(c.icon)}" style="width:68px;text-align:center;" /></td>
          <td><input class="admin-input" data-cat-name="${esc(c.ma_danh_muc)}" value="${esc(c.ten_danh_muc)}" /></td>
          <td><input type="number" class="admin-input" data-cat-order="${esc(c.ma_danh_muc)}" value="${c.thu_tu}" style="width:82px;" /></td>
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
            <strong>📂 Bảng Danh Mục Cha (<code>wardrobe_categories</code>)</strong>
            <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="btn-refresh-all">🔄 Tải lại</button>
          </div>
          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Mã danh mục (PK)</th>
                  <th>Icon</th>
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
                ? `<img class="admin-thumb" src="${esc(p.avatar_url)}" alt="" />`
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

    const modalHtml = this.modalItem ? this.renderModalHtml() : '';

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
            <button type="button" class="admin-nav-btn ${this.section === 'overview' ? 'active' : ''}" data-sec="overview">📊 Tổng quan</button>
            <button type="button" class="admin-nav-btn ${this.section === 'wardrobe' ? 'active' : ''}" data-sec="wardrobe">👕 Quản lý Tủ Đồ (7 bảng)</button>
            <button type="button" class="admin-nav-btn ${this.section === 'categories' ? 'active' : ''}" data-sec="categories">📂 Danh Mục Tủ Đồ</button>
            <button type="button" class="admin-nav-btn ${this.section === 'players' ? 'active' : ''}" data-sec="players">👥 Người Chơi & Role</button>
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
      ${modalHtml}
    `;

    this.bindEvents();
  }

  private renderModalHtml(): string {
    const m = this.modalItem!;
    const r = m.row;
    const meta = WARDROBE_TABLE_META.find((x) => x.table === m.table)!;
    return `
      <div class="admin-modal-backdrop" id="modal-backdrop">
        <div class="admin-modal">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
            <h3 style="margin:0;font-size:16px;">${m.isNew ? `➕ Thêm ${meta.label} mới` : `✏️ Sửa ${esc(r.ma_do)}`}</h3>
            <button type="button" class="admin-btn admin-btn-ghost admin-btn-sm" id="modal-close">✕</button>
          </div>
          <form id="modal-item-form" class="admin-form-grid">
            <div class="admin-field">
              <label>Mã đồ (PK)</label>
              <input class="admin-input" name="ma_do" required value="${esc(r.ma_do)}" ${m.isNew ? '' : 'readonly'} />
            </div>
            <div class="admin-field">
              <label>Index 3D (item_index)</label>
              <input type="number" class="admin-input" name="item_index" required value="${r.item_index}" />
            </div>
            <div class="admin-field full">
              <label>Tên món đồ</label>
              <input class="admin-input" name="ten" required placeholder="VD: Áo Khoác Mùa Đông" value="${esc(r.ten)}" />
            </div>
            <div class="admin-field full">
              <label>Link ảnh thumbnail (anh_url) hoặc Upload ảnh lên Supabase Storage</label>
              <div style="display:flex;gap:8px;">
                <input class="admin-input" name="anh_url" id="modal-anh-url" placeholder="https://..." value="${esc(r.anh_url || '')}" />
                <label class="admin-btn admin-btn-ghost admin-btn-sm" style="white-space:nowrap;cursor:pointer;">
                  📤 Upload ảnh
                  <input type="file" id="modal-img-file" accept="image/*" style="display:none;" />
                </label>
              </div>
            </div>
            <div class="admin-field full">
              <label>Link file 3D (model_url — tùy chọn .drc/.glb)</label>
              <input class="admin-input" name="model_url" placeholder="/assets/models/..." value="${esc(r.model_url || '')}" />
            </div>
            <div class="admin-field">
              <label>Màu chính (mau_chinh)</label>
              <input type="color" class="admin-input" name="mau_chinh" value="${esc(r.mau_chinh || '#38bdf8')}" style="height:40px;padding:4px;" />
            </div>
            <div class="admin-field">
              <label>Màu phụ (mau_phu)</label>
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
              <label>Mô tả món đồ</label>
              <textarea class="admin-textarea" name="mo_ta" rows="2">${esc(r.mo_ta || '')}</textarea>
            </div>
            <div class="admin-field full">
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                <input type="checkbox" name="dang_mo" ${r.dang_mo ? 'checked' : ''} />
                <span>Hiển thị món đồ trong Tủ Đồ (dang_mo = true)</span>
              </label>
            </div>
            <div class="full" style="display:flex;justify-content:flex-end;gap:8px;margin-top:6px;">
              <button type="button" class="admin-btn admin-btn-ghost" id="modal-cancel">Hủy</button>
              <button type="submit" class="admin-btn admin-btn-primary">💾 Lưu vào Supabase</button>
            </div>
          </form>
        </div>
      </div>`;
  }

  private bindEvents(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-sec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.section = btn.dataset.sec as SectionId;
        this.toastMsg = '';
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-jump-table]').forEach((card) => {
      card.addEventListener('click', () => {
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
      this.openItemModal(this.activeTable);
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const maDo = btn.dataset.edit!;
        const row = this.tableData[this.activeTable].find((x) => x.ma_do === maDo);
        if (row) this.openItemModal(this.activeTable, row);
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
        const name = this.root.querySelector<HTMLInputElement>(`[data-pl-name="${pid}"]`)?.value.trim() || 'Cần Thủ';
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

    // Modal handlers
    if (this.modalItem) {
      const closeModal = () => {
        this.modalItem = null;
        this.render();
      };
      this.root.querySelector('#modal-close')?.addEventListener('click', closeModal);
      this.root.querySelector('#modal-cancel')?.addEventListener('click', closeModal);
      this.root.querySelector('#modal-backdrop')?.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).id === 'modal-backdrop') closeModal();
      });

      const fileInput = this.root.querySelector<HTMLInputElement>('#modal-img-file');
      fileInput?.addEventListener('change', async () => {
        const file = fileInput.files?.[0];
        if (!file || !this.modalItem) return;
        const maDoInput = this.root.querySelector<HTMLInputElement>('input[name="ma_do"]');
        const urlInput = this.root.querySelector<HTMLInputElement>('#modal-anh-url');
        try {
          const uploadedUrl = await this.service.uploadWardrobeImage(
            this.modalItem.row.ma_danh_muc,
            maDoInput?.value.trim() || this.modalItem.row.ma_do,
            file
          );
          if (urlInput) urlInput.value = uploadedUrl;
          this.modalItem.row.anh_url = uploadedUrl;
        } catch (err) {
          window.alert(err instanceof Error ? err.message : 'Lỗi upload ảnh.');
        }
      });

      const form = this.root.querySelector<HTMLFormElement>('#modal-item-form');
      form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!this.modalItem) return;
        const fd = new FormData(form);
        const payload: Omit<AdminWardrobeItemRow, 'ngay_tao'> = {
          ma_do: String(fd.get('ma_do') || '').trim(),
          ma_danh_muc: this.modalItem.row.ma_danh_muc,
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
          await this.service.upsertWardrobeItem(this.modalItem.table, payload);
          const savedCode = payload.ma_do;
          this.modalItem = null;
          this.setToast(`✅ Đã lưu món đồ "${savedCode}" lên Supabase!`);
          await this.reloadAll();
        } catch (err) {
          window.alert(err instanceof Error ? err.message : 'Lỗi lưu dữ liệu.');
        }
      });
    }
  }
}
