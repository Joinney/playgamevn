import {
  BOTTOM_CATALOG,
  HAIR_CATALOG,
  LURE_CATALOG,
  RARITY_META,
  SHOES_CATALOG,
  SKIFF_COLORWAYS,
  SPECIES_CATALOG,
  TOP_CATALOG
} from '../data/catalog';
import { FishingController } from '../game/FishingController';
import { CatchResult, LureId, SkiffColorwayId, TimeOfDay } from '../types';

const ICONS = {
  book: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M12 6v11"/></svg>`,
  tshirt: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.38 3.46L16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/></svg>`,
  sun: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,
  horizon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 18a5 5 0 0 0-10 0"/><line x1="12" y1="9" x2="12" y2="2"/><line x1="4.22" y1="10.22" x2="5.64" y2="11.64"/><line x1="1" y1="18" x2="3" y2="18"/><line x1="21" y1="18" x2="23" y2="18"/><line x1="18.36" y1="11.64" x2="19.78" y2="10.22"/></svg>`,
  moon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
  dawn: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="M16 18a4 4 0 0 0-8 0"/></svg>`,
  cloud: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>`,
  rain: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 14v6"/><path d="M8 14v6"/><path d="M12 16v6"/></svg>`,
  play: `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
  walk: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="4.5" r="2"/><path d="m9.5 21 2-7 3 2.5V21"/><path d="m14.5 11.5-2-3-3.5 2-2 3.5"/><path d="m12.5 8.5 2.5 3 3 .5"/></svg>`,
  boat: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2 17c2 1.2 4.5 1.2 6.5 0 2-1.2 4.5-1.2 6.5 0 2 1.2 4.5 1.2 7 0"/><path d="M4 13h16l-2.5 4.2H6.5L4 13Z"/><path d="M12 4v9"/><path d="m12 4 5 6h-5"/></svg>`,
  showcase: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>`,
  replay: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>`,
  volumeOn: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  volumeOff: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`,
  fishSilhouette: `<svg viewBox="0 0 64 32" width="54" height="27"><path d="M8 16 C16 4, 38 4, 48 16 C38 28, 16 28, 8 16 Z M46 16 L58 8 Q54 16 58 24 Z" fill="currentColor"/></svg>`,
  miniFish: `<svg viewBox="0 0 24 14" width="16" height="10"><path d="M2 7 C6 1, 15 1, 19 7 C15 13, 6 13, 2 7 Z M18 7 L23 3 L22 7 L23 11 Z" fill="currentColor"/></svg>`
};

const TOD_NAMES: Record<TimeOfDay, string> = {
  midday: 'Midday Sun',
  golden: 'Golden Hour',
  starlight: 'Starlight Night',
  dawn: 'Dawn Mist'
};

export class UIManager {
  private root: HTMLElement;
  private journalOpen = false;
  private wardrobeOpen = false;
  private activeTab: 'guide' | 'bench' = 'guide';

  private dockEl!: HTMLElement;
  private replayBannerEl!: HTMLElement;
  private hintPillEl!: HTMLElement;
  private catchCounterEl!: HTMLElement;
  private envToastEl!: HTMLElement;
  private catchCardEl!: HTMLElement;
  private journalBackdropEl!: HTMLElement;
  private wardrobeOverlayEl!: HTMLElement;

  private btnJournalEl!: HTMLButtonElement;
  private btnWardrobeEl!: HTMLButtonElement;
  private speciesPillEl!: HTMLElement;
  private btnTodEl!: HTMLButtonElement;
  private btnWeatherEl!: HTMLButtonElement;
  private btnEmbarkEl!: HTMLButtonElement;
  private btnReplayEl!: HTMLButtonElement;
  private btnAudioEl!: HTMLButtonElement;

  private envToastTimer: number | null = null;
  private catchCardTimer: number | null = null;

  constructor(root: HTMLElement, private controller: FishingController) {
    this.root = root;
    this.buildShell();
    this.controller.onStateChanged = () => this.renderHUD();
    this.controller.onCatchCallback = (res) => this.showCatchCard(res);
    this.renderHUD();
  }

  public isJournalOpen(): boolean {
    return this.journalOpen;
  }

  public onWardrobeRequest?: (force?: boolean) => void;

  public isWardrobeOpen(): boolean {
    return this.wardrobeOpen;
  }

  public toggleWardrobe(force?: boolean): void {
    if (this.onWardrobeRequest) {
      if (force !== false && this.journalOpen) this.toggleJournal(false);
      this.onWardrobeRequest(force);
      return;
    }
    this.wardrobeOpen = force !== undefined ? force : !this.wardrobeOpen;
    this.wardrobeOverlayEl.classList.toggle('open', this.wardrobeOpen);
    if (this.wardrobeOpen) {
      if (this.journalOpen) this.toggleJournal(false);
      this.renderWardrobe();
    }
  }

  public toggleJournal(force?: boolean): void {
    this.journalOpen = force !== undefined ? force : !this.journalOpen;
    this.journalBackdropEl.classList.toggle('open', this.journalOpen);
    if (this.journalOpen) {
      if (this.wardrobeOpen) this.toggleWardrobe(false);
      this.renderJournalContents();
    }
  }

  public showEnvironmentToast(label: string): void {
    this.envToastEl.textContent = label;
    this.envToastEl.classList.add('visible');
    if (this.envToastTimer !== null) window.clearTimeout(this.envToastTimer);
    this.envToastTimer = window.setTimeout(() => {
      this.envToastEl.classList.remove('visible');
    }, 1850);
  }

  private buildShell(): void {
    this.root.innerHTML = `
      <div class="replay-banner" id="replay-banner" role="button" tabindex="0">
        <span class="replay-dot"></span>
        <span>Session Replay · Click to resume</span>
      </div>

      <header class="hud-dock" id="hud-dock">
        <button class="dock-btn dock-journal-btn" id="btn-journal" title="Field Journal (J)">
          ${ICONS.book}
          <span class="species-pill" id="species-pill">0/12</span>
        </button>

        <button class="dock-icon-btn" id="btn-tod" title="Time of Day (T)"></button>

        <button class="dock-icon-btn" id="btn-weather" title="Toggle Gentle Rain (V)"></button>

        <button class="dock-btn dock-wardrobe-btn" id="btn-wardrobe" title="Wardrobe / Đổi trang phục (C hoặc O)">
          ${ICONS.tshirt}
          <span>Trang Phục (C)</span>
        </button>

        <span class="dock-divider"></span>

        <button class="dock-btn dock-mode-btn" id="btn-embark" title="Xuống thuyền đi bộ / bơi hoặc Lên thuyền (Phím E)"></button>

        <button class="dock-btn dock-mode-btn" id="btn-replay" title="Session Replay" style="display:none">
          ${ICONS.replay}
          <span>Replay</span>
        </button>

        <button class="dock-audio-btn" id="btn-audio" title="Toggle Audio (M)"></button>
      </header>

      <div class="catch-card" id="catch-card" aria-live="polite"></div>

      <div class="control-hint" id="control-hint">
        WASD to row · Scroll to zoom · Click water to cast · Hold to reel · J Journal
      </div>

      <div class="env-toast" id="env-toast"></div>

      <div class="catch-counter-pill" id="catch-counter"></div>

      <div class="journal-backdrop" id="journal-backdrop" role="dialog" aria-modal="true" aria-label="Fishing 3D Field Journal">
        <div class="journal-book" id="journal-book">
          <div class="journal-header">
            <div class="journal-tabs">
              <button class="journal-tab active" data-tab="guide">Field Guide</button>
              <button class="journal-tab" data-tab="bench">Boathouse Bench</button>
            </div>
            <button class="journal-close" id="journal-close" aria-label="Close Journal">×</button>
          </div>
          <div class="journal-body" id="journal-body"></div>
        </div>
      </div>

      <div class="wardrobe-overlay" id="wardrobe-overlay" role="dialog" aria-modal="true" aria-label="Wardrobe Customizer">
        <div class="wardrobe-panel">
          <div class="wardrobe-header">
            <span class="wardrobe-title">WARDROBE · ĐỔI TRANG PHỤC</span>
            <button class="wardrobe-close" id="wardrobe-close" title="Close (Phím C hoặc Esc)">✕</button>
          </div>
          
          <div class="wardrobe-rows">
            <!-- Row 1: Hair / Headwear -->
            <div class="wardrobe-row" data-category="hair">
              <span class="wardrobe-row-label">Tóc & Mũ</span>
              <div class="wardrobe-selector">
                <button class="wardrobe-arrow btn-prev" data-cat="hair" title="Previous Hair">◀</button>
                <div class="wardrobe-pill" id="wardrobe-pill-hair">
                  <span class="pill-name">Twin Space Buns</span>
                  <span class="pill-count">1/6</span>
                </div>
                <button class="wardrobe-arrow btn-next" data-cat="hair" title="Next Hair">▶</button>
              </div>
            </div>

            <!-- Row 2: Tops -->
            <div class="wardrobe-row" data-category="top">
              <span class="wardrobe-row-label">Áo & Túi</span>
              <div class="wardrobe-selector">
                <button class="wardrobe-arrow btn-prev" data-cat="top" title="Previous Top">◀</button>
                <div class="wardrobe-pill" id="wardrobe-pill-top">
                  <span class="pill-name">Cyan Diagonal Tee & Yellow Bag</span>
                  <span class="pill-count">1/6</span>
                </div>
                <button class="wardrobe-arrow btn-next" data-cat="top" title="Next Top">▶</button>
              </div>
            </div>

            <!-- Row 3: Bottoms -->
            <div class="wardrobe-row" data-category="bottom">
              <span class="wardrobe-row-label">Quần & Váy</span>
              <div class="wardrobe-selector">
                <button class="wardrobe-arrow btn-prev" data-cat="bottom" title="Previous Bottom">◀</button>
                <div class="wardrobe-pill" id="wardrobe-pill-bottom">
                  <span class="pill-name">Olive Cargo Shorts</span>
                  <span class="pill-count">1/6</span>
                </div>
                <button class="wardrobe-arrow btn-next" data-cat="bottom" title="Next Bottom">▶</button>
              </div>
            </div>

            <!-- Row 4: Shoes -->
            <div class="wardrobe-row" data-category="shoes">
              <span class="wardrobe-row-label">Giày & Tất</span>
              <div class="wardrobe-selector">
                <button class="wardrobe-arrow btn-prev" data-cat="shoes" title="Previous Shoes">◀</button>
                <div class="wardrobe-pill" id="wardrobe-pill-shoes">
                  <span class="pill-name">Chunky Skate Sneakers</span>
                  <span class="pill-count">1/6</span>
                </div>
                <button class="wardrobe-arrow btn-next" data-cat="shoes" title="Next Shoes">▶</button>
              </div>
            </div>
          </div>
          
          <div class="wardrobe-hint">Phím [C] / [O] bật tắt · Tự động lưu trang phục</div>
        </div>
      </div>
    `;

    this.dockEl = this.root.querySelector('#hud-dock')!;
    this.btnJournalEl = this.root.querySelector('#btn-journal')!;
    this.btnWardrobeEl = this.root.querySelector('#btn-wardrobe')!;
    this.speciesPillEl = this.root.querySelector('#species-pill')!;
    this.btnTodEl = this.root.querySelector('#btn-tod')!;
    this.btnWeatherEl = this.root.querySelector('#btn-weather')!;
    this.btnEmbarkEl = this.root.querySelector('#btn-embark')!;
    this.btnReplayEl = this.root.querySelector('#btn-replay')!;
    this.btnAudioEl = this.root.querySelector('#btn-audio')!;
    this.replayBannerEl = this.root.querySelector('#replay-banner')!;
    this.hintPillEl = this.root.querySelector('#control-hint')!;
    this.catchCounterEl = this.root.querySelector('#catch-counter')!;
    this.envToastEl = this.root.querySelector('#env-toast')!;
    this.catchCardEl = this.root.querySelector('#catch-card')!;
    this.journalBackdropEl = this.root.querySelector('#journal-backdrop')!;
    this.wardrobeOverlayEl = this.root.querySelector('#wardrobe-overlay')!;

    this.btnJournalEl.addEventListener('click', () => this.toggleJournal());
    this.btnWardrobeEl.addEventListener('click', () => this.toggleWardrobe());
    this.btnTodEl.addEventListener('click', () => {
      const next = this.controller.cycleTimeOfDay();
      this.showEnvironmentToast(TOD_NAMES[next]);
    });
    this.btnWeatherEl.addEventListener('click', () => {
      const w = this.controller.toggleWeather();
      this.showEnvironmentToast(w === 'rain' ? 'Gentle Rain' : 'Clear Skies');
    });
    this.btnEmbarkEl.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement)?.blur();
      const msg = this.controller.toggleEmbarkDisembark();
      if (msg) this.showEnvironmentToast(msg);
    });
    this.btnReplayEl.addEventListener('click', () => {
      this.controller.setMode(this.controller.mode === 'replay' ? 'play' : 'replay');
    });
    this.btnAudioEl.addEventListener('click', () => {
      this.controller.toggleMute();
    });

    this.replayBannerEl.addEventListener('click', () => {
      this.controller.setMode('play');
    });

    this.root.querySelector('#journal-close')!.addEventListener('click', () => {
      this.toggleJournal(false);
    });

    this.journalBackdropEl.addEventListener('click', (ev) => {
      if (ev.target === this.journalBackdropEl) {
        this.toggleJournal(false);
      }
    });

    this.root.querySelector('#wardrobe-close')!.addEventListener('click', () => {
      this.toggleWardrobe(false);
    });

    this.wardrobeOverlayEl.addEventListener('click', (ev) => {
      if (ev.target === this.wardrobeOverlayEl) {
        this.toggleWardrobe(false);
      }
    });

    this.root.querySelectorAll<HTMLButtonElement>('.wardrobe-arrow').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const cat = btn.dataset.cat as 'hair' | 'top' | 'bottom' | 'shoes';
        const delta = btn.classList.contains('btn-prev') ? -1 : 1;
        this.controller.cycleWardrobe(cat, delta);
        this.renderWardrobe();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('.journal-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = (btn.dataset.tab as 'guide' | 'bench') ?? 'guide';
        this.root.querySelectorAll('.journal-tab').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.renderJournalContents();
      });
    });

    // Prevent any button from retaining DOM focus after click or focus
    // so pressing the Space key to jump NEVER activates a focused HUD button!
    this.root.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      b.addEventListener('focus', () => b.blur());
      b.addEventListener('click', () => b.blur());
    });
  }

  private getTodIcon(tod: TimeOfDay): string {
    switch (tod) {
      case 'midday':
        return ICONS.sun;
      case 'golden':
        return ICONS.horizon;
      case 'starlight':
        return ICONS.moon;
      case 'dawn':
        return ICONS.dawn;
    }
  }

  public renderHUD(): void {
    const discovered = this.controller.getDiscoveredCount();
    const totalSpecies = SPECIES_CATALOG.length;
    const isRain = this.controller.weather === 'rain';
    const isMuted = this.controller.saveState.muted;
    const mode = this.controller.mode;

    this.speciesPillEl.textContent = `${discovered}/${totalSpecies}`;

    this.btnTodEl.title = `Time of Day (T): ${TOD_NAMES[this.controller.tod]}`;
    this.btnTodEl.innerHTML = this.getTodIcon(this.controller.tod);

    this.btnWeatherEl.classList.toggle('active-gold', isRain);
    this.btnWeatherEl.setAttribute('aria-pressed', String(isRain));
    this.btnWeatherEl.innerHTML = isRain ? ICONS.rain : ICONS.cloud;

    const locoMode = this.controller.getLocomotionMode();
    const isIndoors = this.controller.isIndoors;
    const isFarmInterior = this.controller.activeMap === 'farm-interior';
    const isFarmWorld = this.controller.activeMap === 'farm-world';
    const isOffBoat = locoMode !== 'boating';
    this.btnEmbarkEl.classList.toggle('active-gold', isOffBoat);
    this.btnEmbarkEl.innerHTML = isFarmInterior
      ? `${ICONS.walk}<span>Ra sân (E)</span>`
      : isIndoors
        ? `${ICONS.walk}<span>Ra ngoài (E)</span>`
        : isFarmWorld
          ? `${ICONS.walk}<span>Vào nhà (E)</span>`
          : isOffBoat
            ? `${ICONS.boat}<span>Lên thuyền (E)</span>`
            : `${ICONS.walk}<span>Xuống thuyền (E)</span>`;

    const showReplay = this.controller.hasReplayAvailable();
    this.btnReplayEl.style.display = showReplay ? 'inline-flex' : 'none';
    this.btnReplayEl.classList.toggle('active-gold', mode === 'replay');

    this.btnAudioEl.classList.toggle('audio-on', !isMuted);
    this.btnAudioEl.setAttribute('aria-pressed', String(isMuted));
    this.btnAudioEl.innerHTML = isMuted ? ICONS.volumeOff : ICONS.volumeOn;

    // Replay top banner
    this.replayBannerEl.classList.toggle('visible', mode === 'replay');

    // Bottom-left control hint (updates dynamically for Farmhouse, Private Home, Farm, Boating, Walking, Swimming!)
    if (isFarmInterior) {
      this.hintPillEl.textContent =
        '🏡 Nhà Nông Trại · WASD đi bộ · F ngồi nghỉ · C Tủ đồ · Đi lên thảm cửa hoặc bấm E để ra sân nông trại';
    } else if (isIndoors) {
      this.hintPillEl.textContent =
        '🏠 Nhà riêng · WASD đi bộ · F ngồi sofa · C Tủ đồ · Đi ra cửa hoặc bấm E để ra hồ câu cá';
    } else if (isFarmWorld) {
      this.hintPillEl.textContent =
        '🌾 Nông Trại · Click luống đất trồng/thu hoạch · B Sửa Nông Trại · Bước lên thềm Nhà Cối Xay Gió để vào nhà';
    } else if (locoMode === 'swimming') {
      this.hintPillEl.textContent =
        'WASD bơi · Shift bơi nhanh · Bơi vào cầu tàu / bờ để đi bộ · E lên thuyền';
    } else if (isOffBoat) {
      this.hintPillEl.textContent =
        'WASD đi bộ · Shift chạy · Space nhảy · Click mặt nước câu cá · E lên thuyền · J Sổ tay';
    } else {
      this.hintPillEl.textContent =
        'WASD chèo thuyền · E xuống thuyền / bơi · Click mặt nước câu cá · Giữ chuột kéo cá · J Sổ tay';
    }
    this.hintPillEl.classList.toggle(
      'visible',
      mode === 'play' && (!this.controller.hasUsedCastInPlay || isOffBoat)
    );

    // Bottom-right catch counter pill
    const totalCaught = this.controller.saveState.totalCaught;
    if (totalCaught > 0) {
      const iconsColors =
        this.controller.recentCatchColors.length > 0
          ? this.controller.recentCatchColors.slice(-3)
          : ['#4e7b47'];
      const iconsHtml = iconsColors
        .map((c) => `<span class="mini-fish-icon" style="color:${c}">${ICONS.miniFish}</span>`)
        .join('');
      this.catchCounterEl.innerHTML = `${iconsHtml}<span class="catch-num">${totalCaught}</span>`;
      this.catchCounterEl.classList.add('visible');
    } else {
      this.catchCounterEl.classList.remove('visible');
    }

    if (this.journalOpen) {
      this.renderJournalContents();
    }
    if (this.wardrobeOpen) {
      this.renderWardrobe();
    }
  }

  public renderWardrobe(): void {
    const w = this.controller.saveState.wardrobe;
    const hair = HAIR_CATALOG[w.hairIndex] || HAIR_CATALOG[0];
    const top = TOP_CATALOG[w.topIndex] || TOP_CATALOG[0];
    const bottom = BOTTOM_CATALOG[w.bottomIndex] || BOTTOM_CATALOG[0];
    const shoes = SHOES_CATALOG[w.shoesIndex] || SHOES_CATALOG[0];

    const hairEl = this.root.querySelector('#wardrobe-pill-hair');
    if (hairEl) {
      hairEl.querySelector('.pill-name')!.textContent = hair.name;
      hairEl.querySelector('.pill-count')!.textContent = `${w.hairIndex + 1}/${HAIR_CATALOG.length}`;
    }
    const topEl = this.root.querySelector('#wardrobe-pill-top');
    if (topEl) {
      topEl.querySelector('.pill-name')!.textContent = top.name;
      topEl.querySelector('.pill-count')!.textContent = `${w.topIndex + 1}/${TOP_CATALOG.length}`;
    }
    const botEl = this.root.querySelector('#wardrobe-pill-bottom');
    if (botEl) {
      botEl.querySelector('.pill-name')!.textContent = bottom.name;
      botEl.querySelector('.pill-count')!.textContent = `${w.bottomIndex + 1}/${BOTTOM_CATALOG.length}`;
    }
    const shoesEl = this.root.querySelector('#wardrobe-pill-shoes');
    if (shoesEl) {
      shoesEl.querySelector('.pill-name')!.textContent = shoes.name;
      shoesEl.querySelector('.pill-count')!.textContent = `${w.shoesIndex + 1}/${SHOES_CATALOG.length}`;
    }
  }

  private showCatchCard(result: CatchResult): void {
    const rMeta = RARITY_META[result.species.rarity];
    const badges: string[] = [];
    if (result.isNewEntry) {
      badges.push(`<span class="catch-badge badge-new">NEW ENTRY</span>`);
    }
    if (result.isRecord) {
      badges.push(`<span class="catch-badge badge-record">RECORD</span>`);
    }

    this.catchCardEl.innerHTML = `
      ${badges.length > 0 ? `<div class="catch-badges">${badges.join('')}</div>` : ''}
      <div class="catch-art-frame">
        ${result.species.svgIllustration}
      </div>
      <div class="catch-meta-row">
        <span class="rarity-pill" style="background:${rMeta.badgeBg}; color:${rMeta.badgeText}">
          ${rMeta.label}
        </span>
        <span class="catch-length">${result.lengthCm} cm</span>
      </div>
      <h3 class="catch-species-name">${result.species.name}</h3>
      <p class="catch-quote">${result.species.quote}</p>
    `;

    this.catchCardEl.classList.add('visible');
    if (this.catchCardTimer !== null) window.clearTimeout(this.catchCardTimer);
    this.catchCardTimer = window.setTimeout(() => {
      this.catchCardEl.classList.remove('visible');
    }, 4600);
  }

  private renderJournalContents(): void {
    const bodyEl = this.root.querySelector<HTMLElement>('#journal-body')!;
    const discoveredCount = this.controller.getDiscoveredCount();
    const totalCaught = this.controller.saveState.totalCaught;

    if (this.activeTab === 'guide') {
      const cardsHtml = SPECIES_CATALOG.map((sp) => {
        const rec = this.controller.saveState.records[sp.id];
        const discovered = Boolean(rec && rec.count > 0);
        const rMeta = RARITY_META[sp.rarity];

        if (discovered) {
          return `
            <article class="species-card discovered">
              <div class="species-illustration">
                ${sp.svgIllustration}
              </div>
              <div class="species-title-row">
                <h4>${sp.name}</h4>
                <span class="rarity-dot" style="background:${rMeta.dotColor}" title="${rMeta.label}"></span>
              </div>
              <p class="species-clue">“${sp.quote}” — ${sp.clue}</p>
              <div class="species-stats-row">
                <span>Best ${rec.bestCm} cm</span>
                <span>×${rec.count}</span>
              </div>
            </article>
          `;
        }

        return `
          <article class="species-card undiscovered">
            <div class="species-silhouette">
              ${ICONS.fishSilhouette}
              <span class="unknown-mark">?</span>
            </div>
            <div class="species-title-row">
              <h4>Undiscovered</h4>
              <span class="rarity-dot" style="background:${rMeta.dotColor}" title="${rMeta.label}"></span>
            </div>
            <p class="species-clue">${sp.clue}</p>
            <div class="species-schedule">${sp.scheduleLabel}</div>
          </article>
        `;
      }).join('');

      bodyEl.innerHTML = `
        <div class="guide-top-bar">
          <div>
            <h2>Sanctuary Field Guide</h2>
            <p class="guide-subtitle">Watercolors &amp; field observations from the cove</p>
          </div>
          <div class="guide-counters">
            <span class="guide-stat-pill"><strong>${discoveredCount}</strong> / ${SPECIES_CATALOG.length} Species</span>
            <span class="guide-stat-pill"><strong>${totalCaught}</strong> Caught</span>
          </div>
        </div>
        <div class="species-grid">
          ${cardsHtml}
        </div>
      `;
    } else {
      // Boathouse Bench: Tackle & Lures + Skiff Colorways
      const luresHtml = LURE_CATALOG.map((lure) => {
        const unlocked = totalCaught >= lure.unlockCatches;
        const equipped = this.controller.saveState.equippedLure === lure.id;

        return `
          <div class="bench-item ${equipped ? 'equipped' : ''} ${!unlocked ? 'locked' : ''}">
            <div class="lure-swatch" style="background:${lure.swatchColor}; border-color:${lure.swatchBorder}"></div>
            <div class="bench-info">
              <h4>${lure.name}</h4>
              <p>${lure.description}</p>
              ${
                !unlocked
                  ? `<span class="unlock-req">Catch ${lure.unlockCatches} fish to unlock (${totalCaught}/${lure.unlockCatches})</span>`
                  : ''
              }
            </div>
            <button
              class="craft-btn ${equipped ? 'is-equipped' : ''}"
              data-lure="${lure.id}"
              ${!unlocked || equipped ? 'disabled' : ''}
            >
              ${equipped ? 'Equipped' : unlocked ? 'Equip' : 'Locked'}
            </button>
          </div>
        `;
      }).join('');

      const skiffsHtml = SKIFF_COLORWAYS.map((cw) => {
        const unlocked = discoveredCount >= cw.unlockSpecies;
        const equipped = this.controller.saveState.equippedColorway === cw.id;

        return `
          <div class="bench-item ${equipped ? 'equipped' : ''} ${!unlocked ? 'locked' : ''}">
            <div class="skiff-swatch">
              <span style="background:${cw.swatchTop}"></span>
              <span style="background:${cw.swatchMid}"></span>
              <span style="background:${cw.swatchBot}"></span>
            </div>
            <div class="bench-info">
              <h4>${cw.name}</h4>
              <p>${cw.description}</p>
              ${
                !unlocked
                  ? `<span class="unlock-req">Discover ${cw.unlockSpecies} species to unlock (${discoveredCount}/${cw.unlockSpecies})</span>`
                  : ''
              }
            </div>
            <button
              class="craft-btn ${equipped ? 'is-equipped' : ''}"
              data-colorway="${cw.id}"
              ${!unlocked || equipped ? 'disabled' : ''}
            >
              ${equipped ? 'Equipped' : unlocked ? 'Equip' : 'Locked'}
            </button>
          </div>
        `;
      }).join('');

      bodyEl.innerHTML = `
        <div class="bench-spread">
          <section class="bench-column">
            <h2>Tackle &amp; Lures</h2>
            <p class="guide-subtitle">Crafted at the lantern boathouse bench</p>
            <div class="bench-list">${luresHtml}</div>
          </section>
          <section class="bench-column">
            <h2>Skiff Colorways</h2>
            <p class="guide-subtitle">Fresh cedar varnish &amp; braided hat ribbons</p>
            <div class="bench-list">${skiffsHtml}</div>
          </section>
        </div>
      `;

      bodyEl.querySelectorAll<HTMLButtonElement>('[data-lure]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.controller.equipLure(btn.dataset.lure as LureId);
        });
      });

      bodyEl.querySelectorAll<HTMLButtonElement>('[data-colorway]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.controller.equipColorway(btn.dataset.colorway as SkiffColorwayId);
        });
      });
    }
  }
}
