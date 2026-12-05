import {
  computeCropGrowth,
  FarmCropType,
  FarmPlacementRecord,
  formatCardinalDirection,
  getCropMeta,
  getPenMeta
} from '../farm/FarmData';
import { FarmWorldScene } from '../world/FarmWorldScene';

type BuildDockTab = 'storage' | 'pens' | 'crops';

function esc(val: string | number | null | undefined): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stageLabel(stage: string): string {
  if (stage === 'seed') return '🌱 Mới gieo hạt';
  if (stage === 'sprout') return '🌿 Đang nảy mầm';
  if (stage === 'growing') return '🪴 Đang phát triển';
  if (stage === 'mature') return '✨ Đã chín — Thu hoạch ngay!';
  return '🪵 Đất trống sạch cỏ';
}

export class FarmManagerHUD {
  public readonly root: HTMLDivElement;

  private visible = false;
  private dockTab: BuildDockTab = 'storage';
  private bagOpen = false;
  private clickedPlotId: string | null = null;
  private nearbyPlotId: string | null = null;
  private lastStructureSignature = '';

  constructor(
    private readonly farmWorld: FarmWorldScene,
    private readonly onToast: (msg: string) => void
  ) {
    this.root = document.createElement('div');
    this.root.className = 'farm-hud-root';
    this.root.style.display = 'none';
    document.body.appendChild(this.root);

    this.farmWorld.onFarmUiStateChanged = () => {
      if (this.visible) {
        this.render(true);
      }
    };

    // Delegate all button clicks once so live countdown updates never cancel clicks!
    this.root.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-farm-action]');
      if (!target) return;
      e.stopPropagation();
      this.handleAction(target.dataset.farmAction!, target);
    });
  }

  public setVisible(show: boolean): void {
    this.visible = show;
    this.root.style.display = show ? 'block' : 'none';
    if (!show) {
      this.clickedPlotId = null;
      this.nearbyPlotId = null;
      this.bagOpen = false;
      if (this.farmWorld.buildMode) {
        this.farmWorld.setBuildMode(false);
      }
      return;
    }
    this.render(true);
  }

  public isVisible(): boolean {
    return this.visible;
  }

  /** Called when the player clicks a crop plot directly in Play Mode */
  public focusCropPlot(plotId: string | null): void {
    this.clickedPlotId = plotId;
    if (this.visible) {
      this.render(true);
    }
  }

  /**
   * Called periodically (~4Hz) while in farm-world to update nearby crop proximity
   * and tick live crop growth countdowns smoothly without rebuilding button DOMs!
   */
  public tickProximityAndTimers(playerX: number, playerZ: number): void {
    if (!this.visible) return;

    if (!this.farmWorld.buildMode) {
      const near = this.farmWorld.findNearestCropPlot(playerX, playerZ, 3.25);
      const nextNearbyId = near?.id ?? null;

      // Clear manual click focus if player walked far away (> 9m) from that plot
      if (this.clickedPlotId) {
        const clicked = this.farmWorld.getPlacementById(this.clickedPlotId);
        if (!clicked || clicked.stored || Math.hypot(clicked.x - playerX, clicked.z - playerZ) > 9.5) {
          this.clickedPlotId = null;
        }
      }

      if (nextNearbyId !== this.nearbyPlotId) {
        this.nearbyPlotId = nextNearbyId;
        this.render(false);
      } else {
        this.updateLiveDynamicElements();
      }
    } else {
      this.updateLiveDynamicElements();
    }
  }

  private getActivePlayPlot(): FarmPlacementRecord | null {
    if (this.farmWorld.buildMode) return null;
    const id = this.clickedPlotId ?? this.nearbyPlotId;
    if (!id) return null;
    const rec = this.farmWorld.getPlacementById(id);
    if (!rec || rec.stored || rec.item_type !== 'crop_plot') return null;
    return rec;
  }

  private computeStructureSignature(): string {
    const plot = this.getActivePlayPlot();
    const plotGrowth = plot ? computeCropGrowth(plot, this.farmWorld.catalog) : null;
    const sel = this.farmWorld.selectedPlacementId
      ? this.farmWorld.getPlacementById(this.farmWorld.selectedPlacementId)
      : null;
    const ghost = this.farmWorld.ghostSession;
    const stored = this.farmWorld.getStoredPlacements();
    const bag = this.farmWorld.harvestBag;

    return JSON.stringify({
      bm: this.farmWorld.buildMode,
      tab: this.dockTab,
      bagOpen: this.bagOpen,
      coins: bag.coins,
      totalH: bag.totalHarvested,
      storedIds: stored.map((s) => `${s.id}:${s.animal_count}:${s.crop_stage}`),
      catLen: this.farmWorld.catalog.length,
      sel: sel ? `${sel.id}:${sel.x}:${sel.z}:${sel.rotation_y.toFixed(2)}:${sel.animal_count}:${sel.stored}` : '',
      ghost: ghost ? `${ghost.mode}:${ghost.record.id}:${ghost.record.rotation_y.toFixed(2)}` : '',
      plot: plot
        ? `${plot.id}:${plot.species_id}:${plotGrowth?.stage}:${plot.watered}`
        : ''
    });
  }

  public render(force = false): void {
    if (!this.visible) return;
    const sig = this.computeStructureSignature();
    if (!force && sig === this.lastStructureSignature) {
      this.updateLiveDynamicElements();
      return;
    }
    this.lastStructureSignature = sig;

    const bm = this.farmWorld.buildMode;
    const bag = this.farmWorld.harvestBag;
    const storedList = this.farmWorld.getStoredPlacements();
    const ghost = this.farmWorld.ghostSession;
    const selected =
      bm && !ghost && this.farmWorld.selectedPlacementId
        ? this.farmWorld.getPlacementById(this.farmWorld.selectedPlacementId) ?? null
        : null;
    const activePlot = this.getActivePlayPlot();

    this.root.innerHTML = `
      <!-- Top Center Farm Action Pill -->
      <div class="farm-top-pill">
        <button
          type="button"
          class="farm-pill-btn ${bm ? 'active-build' : ''}"
          data-farm-action="toggle-build"
          title="Bật/tắt chế độ sắp xếp chuồng & luống đất (Phím B)"
        >
          ${bm ? '✅ Xong Chỉnh Sửa (B)' : '🛠️ Sửa Nông Trại (B)'}
        </button>
        <button
          type="button"
          class="farm-pill-btn farm-pill-storage"
          data-farm-action="open-storage"
          title="Mở Kho Chuồng & Đất Trồng đã thu hồi"
        >
          📦 Kho <span class="farm-count-badge">${storedList.length}</span>
        </button>
        <button
          type="button"
          class="farm-pill-btn farm-pill-bag ${this.bagOpen ? 'active-bag' : ''}"
          data-farm-action="toggle-bag"
          title="Xem giỏ nông sản vừa thu hoạch"
        >
          💰 <strong>${bag.coins}</strong> Xu · 🧺 <strong>${bag.totalHarvested}</strong>
        </button>
      </div>

      ${this.bagOpen ? this.renderBagDropdown() : ''}
      ${!bm && activePlot ? this.renderCropCard(activePlot) : ''}
      ${bm && ghost ? this.renderGhostBanner() : ''}
      ${bm && !ghost && selected ? this.renderSelectedBar(selected) : ''}
      ${bm ? this.renderBuildDock(storedList) : ''}
    `;

    this.updateLiveDynamicElements();
  }

  private renderBagDropdown(): string {
    const bag = this.farmWorld.harvestBag;
    const rows: [FarmCropType, string, string][] = [
      ['pumpkin', '🎃', 'Bí Ngô Hoàng Kim'],
      ['cabbage', '🥬', 'Bắp Cải & Cà Rốt'],
      ['wheat', '🌾', 'Lúa Mì & Hướng Dương'],
      ['berry', '🍓', 'Dâu Tây Đỏ Mọng']
    ];
    return `
      <div class="farm-bag-dropdown">
        <div class="farm-bag-head">
          <span>🧺 Giỏ Nông Sản Thu Hoạch</span>
          <button type="button" class="farm-mini-x" data-farm-action="toggle-bag">✕</button>
        </div>
        <div class="farm-bag-grid">
          ${rows
            .map(
              ([k, icon, name]) => `
            <div class="farm-bag-row">
              <span>${icon} ${name}</span>
              <strong>×${bag.byCrop[k] ?? 0}</strong>
            </div>
          `
            )
            .join('')}
        </div>
        <div class="farm-bag-foot">
          Tổng thu nhập nông trại: <strong>💰 ${bag.coins} Xu</strong>
        </div>
      </div>
    `;
  }

  private renderCropCard(plot: FarmPlacementRecord): string {
    const g = computeCropGrowth(plot, this.farmWorld.catalog);
    const cropCatalog = this.farmWorld.catalog.filter((c) => c.loai === 'crop' && c.dang_mo);

    if (g.stage === 'empty') {
      return `
        <div class="farm-crop-card">
          <div class="farm-crop-head">
            <div>
              <div class="farm-crop-title">🪵 ${esc(plot.label)} · Đất Trống</div>
              <div class="farm-crop-sub">Chọn hạt giống hữu cơ để gieo trồng ngay</div>
            </div>
            <button type="button" class="farm-mini-x" data-farm-action="close-crop">✕</button>
          </div>
          <div class="farm-seed-grid">
            ${cropCatalog
              .map(
                (c) => `
              <button
                type="button"
                class="farm-seed-btn"
                data-farm-action="plant-crop"
                data-plot-id="${esc(plot.id)}"
                data-species="${esc(c.species_id)}"
              >
                <span class="farm-seed-icon">${esc(c.icon)}</span>
                <span class="farm-seed-info">
                  <strong>${esc(c.ten)}</strong>
                  <small>⏱ ${c.thoi_gian_lon_giay}s · 💰 +${c.thu_hoach_xu} Xu</small>
                </span>
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      `;
    }

    const meta = getCropMeta(plot.species_id, this.farmWorld.catalog);
    const pct = Math.round(g.progress * 100);

    if (g.stage === 'mature') {
      return `
        <div class="farm-crop-card farm-crop-ripe">
          <div class="farm-crop-head">
            <div>
              <div class="farm-crop-title">${esc(meta.icon)} ${esc(meta.ten)} · ${esc(plot.label)}</div>
              <div class="farm-crop-sub farm-ripe-text">✨ Đã chín rộ — sẵn sàng thu hoạch!</div>
            </div>
            <button type="button" class="farm-mini-x" data-farm-action="close-crop">✕</button>
          </div>
          <button
            type="button"
            class="farm-harvest-btn"
            data-farm-action="harvest-crop"
            data-plot-id="${esc(plot.id)}"
          >
            🧺 Thu Hoạch (+${meta.thu_hoach_san_luong} ${esc(meta.icon)} · +${meta.thu_hoach_xu} Xu)
          </button>
        </div>
      `;
    }

    return `
      <div class="farm-crop-card">
        <div class="farm-crop-head">
          <div>
            <div class="farm-crop-title">${esc(meta.icon)} ${esc(meta.ten)} · ${esc(plot.label)}</div>
            <div class="farm-crop-sub" id="farm-crop-stage-txt">${stageLabel(g.stage)}</div>
          </div>
          <button type="button" class="farm-mini-x" data-farm-action="close-crop">✕</button>
        </div>
        <div class="farm-progress-wrap">
          <div class="farm-progress-bar">
            <div class="farm-progress-fill" id="farm-crop-bar-fill" style="width:${pct}%"></div>
          </div>
          <div class="farm-progress-meta">
            <span id="farm-crop-pct">${pct}%</span>
            <span id="farm-crop-rem">⏳ Còn ${g.remainingSec} giây</span>
          </div>
        </div>
        <div class="farm-crop-actions">
          ${
            plot.watered
              ? `<div class="farm-watered-badge">💧 Đã tưới đẫm nước · Tốc độ phát triển ×2</div>`
              : `<button
                  type="button"
                  class="farm-water-btn"
                  data-farm-action="water-crop"
                  data-plot-id="${esc(plot.id)}"
                >
                  💧 Tưới Nước (Lớn Nhanh ×2)
                </button>`
          }
        </div>
      </div>
    `;
  }

  private renderGhostBanner(): string {
    const g = this.farmWorld.ghostSession!;
    return `
      <div class="farm-ghost-banner ${g.valid ? 'valid' : 'invalid'}" id="farm-ghost-banner">
        <div class="farm-ghost-info">
          <strong id="farm-ghost-title">📍 Đặt: ${esc(g.record.label)}</strong>
          <span id="farm-ghost-status">
            ${
              g.valid
                ? '🟢 Vị trí hợp lệ · Click chuột trái để đặt xuống'
                : '🔴 Đang bị vướng công trình/chuồng khác · Di chuột sang khoảng trống'
            }
          </span>
          <span class="farm-ghost-coords" id="farm-ghost-coords">
            (${g.cursorX.toFixed(1)}, ${g.cursorZ.toFixed(1)}) · Hướng cửa: ${formatCardinalDirection(g.record.rotation_y)}
          </span>
        </div>
        <div class="farm-ghost-btns">
          <button type="button" class="farm-act-btn" data-farm-action="rotate-active">🔄 Xoay 90° (R)</button>
          <button type="button" class="farm-act-btn farm-act-danger" data-farm-action="cancel-ghost">✕ Hủy (ESC)</button>
        </div>
      </div>
    `;
  }

  private renderSelectedBar(rec: FarmPlacementRecord): string {
    const isPen = rec.item_type === 'pen';
    const meta = isPen ? getPenMeta(rec.species_id, this.farmWorld.catalog) : null;
    return `
      <div class="farm-selected-bar">
        <div class="farm-sel-meta">
          <div class="farm-sel-title">${esc(rec.label)}</div>
          <div class="farm-sel-sub">
            Tọa độ (${rec.x.toFixed(1)}, ${rec.z.toFixed(1)}) · Hướng ${formatCardinalDirection(rec.rotation_y)}
            ${isPen ? ` · <strong>${meta?.icon ?? '🐾'} ${rec.animal_count}/8 con</strong>` : ` · ${stageLabel(rec.crop_stage)}`}
          </div>
        </div>
        <div class="farm-sel-actions">
          <button type="button" class="farm-act-btn farm-act-primary" data-farm-action="move-selected" data-id="${esc(rec.id)}">
            📍 Di chuyển
          </button>
          <button type="button" class="farm-act-btn" data-farm-action="rotate-active">
            🔄 Xoay 90° (R)
          </button>
          ${
            isPen
              ? `
                <button type="button" class="farm-act-btn" data-farm-action="animal-minus" data-id="${esc(rec.id)}" title="Giảm 1 con vật">🐾 -1</button>
                <button type="button" class="farm-act-btn" data-farm-action="animal-plus" data-id="${esc(rec.id)}" title="Thêm 1 con vật">🐾 +1</button>
              `
              : ''
          }
          <button type="button" class="farm-act-btn farm-act-warn" data-farm-action="recall-selected" data-id="${esc(rec.id)}">
            📦 Thu hồi về kho
          </button>
          <button type="button" class="farm-mini-x" data-farm-action="clear-selection" title="Bỏ chọn">✕</button>
        </div>
      </div>
    `;
  }

  private renderBuildDock(storedList: FarmPlacementRecord[]): string {
    const penCatalog = this.farmWorld.catalog.filter((c) => c.loai === 'pen' && c.dang_mo);
    const cropCatalog = this.farmWorld.catalog.filter((c) => c.loai === 'crop' && c.dang_mo);

    let itemsHtml = '';
    if (this.dockTab === 'storage') {
      if (storedList.length === 0) {
        itemsHtml = `
          <div class="farm-dock-empty">
            📦 Kho đang trống — Click trực tiếp vào <strong>Chuồng Vật Nuôi</strong> hoặc <strong>Luống Đất</strong> trên sân rồi bấm <strong>"📦 Thu hồi về kho"</strong> để cất vào đây và lấy ra đặt chỗ mới!
          </div>
        `;
      } else {
        itemsHtml = storedList
          .map((rec) => {
            const isPen = rec.item_type === 'pen';
            const icon = isPen
              ? getPenMeta(rec.species_id, this.farmWorld.catalog).icon
              : rec.species_id
                ? getCropMeta(rec.species_id, this.farmWorld.catalog).icon
                : '🪵';
            return `
              <button
                type="button"
                class="farm-dock-card"
                data-farm-action="deploy-stored"
                data-id="${esc(rec.id)}"
              >
                <span class="farm-dock-icon">${esc(icon)}</span>
                <span class="farm-dock-name">${esc(rec.label)}</span>
                <span class="farm-dock-sub">${isPen ? `🐾 ${rec.animal_count} con · Lấy ra đặt` : '🌱 Lấy ra đặt'}</span>
              </button>
            `;
          })
          .join('');
      }
    } else if (this.dockTab === 'pens') {
      itemsHtml = penCatalog
        .map(
          (p) => `
          <button
            type="button"
            class="farm-dock-card"
            data-farm-action="new-pen"
            data-species="${esc(p.species_id)}"
          >
            <span class="farm-dock-icon">${esc(p.icon)}</span>
            <span class="farm-dock-name">${esc(p.ten)}</span>
            <span class="farm-dock-sub">🐾 ${p.so_vat_nuoi_mac_dinh} con · ${p.chieu_rong}×${p.chieu_sau}m</span>
          </button>
        `
        )
        .join('');
    } else {
      itemsHtml = `
        <button
          type="button"
          class="farm-dock-card"
          data-farm-action="new-crop"
          data-species=""
        >
          <span class="farm-dock-icon">🪵</span>
          <span class="farm-dock-name">Luống Đất Trống</span>
          <span class="farm-dock-sub">3.85×3.05m · Tự chọn hạt</span>
        </button>
        ${cropCatalog
          .map(
            (c) => `
            <button
              type="button"
              class="farm-dock-card"
              data-farm-action="new-crop"
              data-species="${esc(c.species_id)}"
            >
              <span class="farm-dock-icon">${esc(c.icon)}</span>
              <span class="farm-dock-name">Luống ${esc(c.ten)}</span>
              <span class="farm-dock-sub">⏱ ${c.thoi_gian_lon_giay}s · +${c.thu_hoach_xu} Xu</span>
            </button>
          `
          )
          .join('')}
      `;
    }

    return `
      <div class="farm-build-dock">
        <div class="farm-dock-tabs">
          <button type="button" class="farm-dock-tab ${this.dockTab === 'storage' ? 'active' : ''}" data-farm-action="dock-tab" data-tab="storage">
            📦 Trong Kho (${storedList.length})
          </button>
          <button type="button" class="farm-dock-tab ${this.dockTab === 'pens' ? 'active' : ''}" data-farm-action="dock-tab" data-tab="pens">
            🏡 Đặt Chuồng Mới
          </button>
          <button type="button" class="farm-dock-tab ${this.dockTab === 'crops' ? 'active' : ''}" data-farm-action="dock-tab" data-tab="crops">
            🌱 Đặt Đất Trồng
          </button>
          <span class="farm-dock-tip">Click chuồng/đất trên sân để chọn · <strong>R</strong> xoay 90° · <strong>ESC</strong> hủy</span>
        </div>
        <div class="farm-dock-strip">
          ${itemsHtml}
        </div>
      </div>
    `;
  }

  /** Fast lightweight DOM text patcher for smooth 4Hz crop timers & live ghost cursor updates */
  public updateLiveDynamicElements(): void {
    if (!this.visible) return;

    const plot = this.getActivePlayPlot();
    if (plot) {
      const g = computeCropGrowth(plot, this.farmWorld.catalog);
      // If stage transitioned (e.g. growing -> mature!), trigger full card swap!
      const expectedSig = this.computeStructureSignature();
      if (expectedSig !== this.lastStructureSignature) {
        this.render(true);
        return;
      }
      const pct = Math.round(g.progress * 100);
      const fill = this.root.querySelector<HTMLElement>('#farm-crop-bar-fill');
      const pctEl = this.root.querySelector<HTMLElement>('#farm-crop-pct');
      const remEl = this.root.querySelector<HTMLElement>('#farm-crop-rem');
      const stageEl = this.root.querySelector<HTMLElement>('#farm-crop-stage-txt');
      if (fill) fill.style.width = `${pct}%`;
      if (pctEl) pctEl.textContent = `${pct}%`;
      if (remEl) remEl.textContent = `⏳ Còn ${g.remainingSec} giây`;
      if (stageEl) stageEl.textContent = stageLabel(g.stage);
    }

    const ghost = this.farmWorld.ghostSession;
    if (ghost) {
      const banner = this.root.querySelector<HTMLElement>('#farm-ghost-banner');
      const statusEl = this.root.querySelector<HTMLElement>('#farm-ghost-status');
      const coordsEl = this.root.querySelector<HTMLElement>('#farm-ghost-coords');
      if (banner) {
        banner.classList.toggle('valid', ghost.valid);
        banner.classList.toggle('invalid', !ghost.valid);
      }
      if (statusEl) {
        statusEl.textContent = ghost.valid
          ? '🟢 Vị trí hợp lệ · Click chuột trái để đặt xuống'
          : '🔴 Đang bị vướng công trình/chuồng khác · Di chuột sang khoảng trống';
      }
      if (coordsEl) {
        coordsEl.textContent = `(${ghost.cursorX.toFixed(1)}, ${ghost.cursorZ.toFixed(1)}) · Hướng cửa: ${formatCardinalDirection(ghost.record.rotation_y)}`;
      }
    }
  }

  private handleAction(action: string, el: HTMLElement): void {
    switch (action) {
      case 'toggle-build': {
        const next = !this.farmWorld.buildMode;
        this.farmWorld.setBuildMode(next);
        this.onToast(
          next
            ? '🛠️ Chế độ Chỉnh Sửa Nông Trại: Click Chuồng/Đất để di chuyển, xoay (R) hoặc thu hồi vào Kho!'
            : '✅ Đã lưu bố cục Nông Trại và quay lại chế độ Chơi!'
        );
        this.render(true);
        break;
      }
      case 'open-storage': {
        this.dockTab = 'storage';
        if (!this.farmWorld.buildMode) {
          this.farmWorld.setBuildMode(true);
        }
        this.render(true);
        break;
      }
      case 'toggle-bag': {
        this.bagOpen = !this.bagOpen;
        this.render(true);
        break;
      }
      case 'close-crop': {
        this.clickedPlotId = null;
        this.nearbyPlotId = null;
        this.render(true);
        break;
      }
      case 'plant-crop': {
        const plotId = el.dataset.plotId!;
        const species = el.dataset.species as FarmCropType;
        const msg = this.farmWorld.plantCrop(plotId, species);
        if (msg) this.onToast(msg);
        this.render(true);
        break;
      }
      case 'water-crop': {
        const plotId = el.dataset.plotId!;
        const msg = this.farmWorld.waterCrop(plotId);
        if (msg) this.onToast(msg);
        this.render(true);
        break;
      }
      case 'harvest-crop': {
        const plotId = el.dataset.plotId!;
        const res = this.farmWorld.harvestCrop(plotId);
        if (res.message) this.onToast(res.message);
        this.render(true);
        break;
      }
      case 'dock-tab': {
        this.dockTab = (el.dataset.tab as BuildDockTab) || 'storage';
        this.render(true);
        break;
      }
      case 'deploy-stored':
      case 'move-selected': {
        const id = el.dataset.id!;
        if (this.farmWorld.beginMovePlacement(id)) {
          this.onToast('📍 Di chuyển chuột đến vị trí mong muốn · Bấm R để xoay · Click trái để đặt!');
        }
        this.render(true);
        break;
      }
      case 'new-pen': {
        const species = el.dataset.species || 'cow';
        this.farmWorld.beginNewPlacement('pen', species);
        this.onToast('🏡 Di chuột ra vùng trống màu xanh · Bấm R xoay hướng cửa chuồng · Click trái để đặt!');
        this.render(true);
        break;
      }
      case 'new-crop': {
        const species = el.dataset.species || '';
        this.farmWorld.beginNewPlacement('crop_plot', species);
        this.onToast('🌱 Di chuột chọn vị trí đặt luống đất · Bấm R xoay chiều · Click trái để đặt!');
        this.render(true);
        break;
      }
      case 'rotate-active': {
        const msg = this.farmWorld.rotateActiveSelectionOrGhost(Math.PI * 0.5);
        if (msg) this.onToast(msg);
        this.render(true);
        break;
      }
      case 'animal-plus': {
        const id = el.dataset.id!;
        const msg = this.farmWorld.adjustPenAnimals(id, 1);
        if (msg) this.onToast(msg);
        this.render(true);
        break;
      }
      case 'animal-minus': {
        const id = el.dataset.id!;
        const msg = this.farmWorld.adjustPenAnimals(id, -1);
        if (msg) this.onToast(msg);
        this.render(true);
        break;
      }
      case 'recall-selected': {
        const id = el.dataset.id!;
        const msg = this.farmWorld.recallPlacement(id);
        if (msg) {
          this.dockTab = 'storage';
          this.onToast(msg);
        }
        this.render(true);
        break;
      }
      case 'clear-selection': {
        this.farmWorld.setSelectedPlacement(null);
        this.render(true);
        break;
      }
      case 'cancel-ghost': {
        this.farmWorld.cancelGhostPlacement();
        this.onToast('Đã hủy thao tác đặt.');
        this.render(true);
        break;
      }
    }
  }
}
