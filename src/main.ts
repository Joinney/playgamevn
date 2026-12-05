import * as THREE from 'three';
import './style.css';
import { Soundscape } from './audio/Soundscape';
import { SPECIES_CATALOG } from './data/catalog';
import { MapSceneManager, GameMapId } from './core/MapSceneManager';
import { FishingController } from './game/FishingController';
import { AccountModal } from './net/AccountModal';
import { MultiplayerClient } from './net/MultiplayerClient';
import { MultiplayerHUD } from './net/MultiplayerHUD';
import { RemotePlayerManager } from './net/RemotePlayerManager';
import { SupabaseService } from './net/SupabaseService';
import { customOutfitRegistry } from './player/CustomOutfitSystem';
import { PlayerProfileHUD } from './ui/PlayerProfileHUD';
import { ProfileModal } from './ui/ProfileModal';
import { UIManager } from './ui/UIManager';
import { VehicleDrawer } from './ui/VehicleDrawer';
import { WardrobeDrawer } from './ui/WardrobeDrawer';
import { FarmManagerHUD } from './ui/FarmManagerHUD';
import { CoveEnvironment } from './world/CoveEnvironment';
import { CovePostProcessor } from './world/PostProcessing';
import { SkiffAndAngler } from './world/SkiffAndAngler';
import { VillaInteriorScene } from './world/VillaInteriorScene';
import { FarmhouseInteriorScene } from './world/FarmhouseInteriorScene';
import { FarmWorldScene } from './world/FarmWorldScene';
import { CityWorldScene } from './world/CityWorldScene';
import { WaterVFX } from './world/WaterVFX';
import { WaveSimulation } from './world/WaveSimulation';
import { WildlifeAndFish } from './world/WildlifeAndFish';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

const MAX_DPR = 1.5;
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_DPR));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // Update shadow map ONCE per frame instead of twice!
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;

const scene = new THREE.Scene();

// Telephoto isometric-feel camera (28 deg FOV) matching the clean parallel lines of https://fishing-3d.pages.dev/!
const camera = new THREE.PerspectiveCamera(
  28.5,
  window.innerWidth / window.innerHeight,
  0.22,
  480
);
camera.position.set(-1.4, 22.8, 21.4);

const waveSim = new WaveSimulation();
const vfx = new WaterVFX(scene);
const env = new CoveEnvironment(scene, vfx, waveSim);
const villaInterior = new VillaInteriorScene(scene);
const farmhouseInterior = new FarmhouseInteriorScene(scene);
const farmWorld = new FarmWorldScene(scene);
const cityWorld = new CityWorldScene(scene);
const skiff = new SkiffAndAngler(scene);
const wildlife = new WildlifeAndFish(scene, env);
const postProcessor = new CovePostProcessor(renderer, scene, camera);
const sound = new Soundscape();
const controller = new FishingController(
  camera,
  env,
  skiff,
  wildlife,
  vfx,
  waveSim,
  sound,
  villaInterior,
  farmhouseInterior,
  farmWorld,
  cityWorld
);
const ui = new UIManager(uiRoot, controller);

// Realtime Multiplayer (Cloudflare Worker Durable Object WS) + Supabase Cloud Accounts
const mpClient = new MultiplayerClient();
const remotePlayers = new RemotePlayerManager(scene, vfx, waveSim);
controller.setMultiplayerClient(mpClient);
const mpHud = new MultiplayerHUD(mpClient);
const supabase = new SupabaseService();
const accountModal = new AccountModal(
  supabase,
  mpClient,
  () => controller.saveState,
  () => {
    mpHud.syncStatus();
    profileHud.sync();
  }
);
const profileModal = new ProfileModal(
  mpClient,
  supabase,
  () => controller.saveState,
  () => accountModal.show(),
  () => {
    mpHud.syncStatus();
    profileHud.sync();
  },
  (msg) => ui.showEnvironmentToast(msg)
);
const wardrobeDrawer = new WardrobeDrawer(controller, (msg) => ui.showEnvironmentToast(msg));
const vehicleDrawer = new VehicleDrawer(controller, (msg) => ui.showEnvironmentToast(msg));
const farmHud = new FarmManagerHUD(farmWorld, (msg) => ui.showEnvironmentToast(msg));
farmWorld.onPlacementSaved = (rec) => {
  void supabase.upsertFarmPlacement(rec);
};
farmWorld.onPlacementDeleted = (id) => {
  void supabase.deleteFarmPlacement(id);
};
controller.onToastMessage = (msg) => ui.showEnvironmentToast(msg);
wardrobeDrawer.onOpenChanged = (isOpen) => {
  if (isOpen) {
    if (vehicleDrawer.isOpen()) vehicleDrawer.toggle(false);
    wardrobeSpinOffset = 0;
    controller.clearKeys();
    void syncAdminCatalogLive(false);
  }
};
vehicleDrawer.onOpenChanged = (isOpen) => {
  if (isOpen) {
    if (wardrobeDrawer.isOpen()) wardrobeDrawer.toggle(false);
    controller.clearKeys();
  }
};
wardrobeDrawer.onSaveRequested = () => {
  supabase.scheduleSaveGameState(mpClient.playerName, controller.saveState);
  supabase.flushPendingSaveNow();
};
window.addEventListener('pagehide', () => {
  supabase.flushPendingSaveNow();
});
ui.onWardrobeRequest = (force) => {
  if (force !== false && profileModal.isOpen()) profileModal.close();
  wardrobeDrawer.toggle(force);
};

type CameraViewMode = 'third' | 'first' | 'second';
let cameraViewMode: CameraViewMode = 'third';

const profileHud = new PlayerProfileHUD(
  mpClient,
  supabase,
  () => controller.saveState,
  () => profileModal.toggle(),
  () => {
    if (profileModal.isOpen()) profileModal.close();
    if (vehicleDrawer.isOpen()) vehicleDrawer.toggle(false);
    wardrobeDrawer.toggle();
  },
  () => {
    if (profileModal.isOpen()) profileModal.close();
    if (wardrobeDrawer.isOpen()) wardrobeDrawer.toggle(false);
    vehicleDrawer.toggle();
  },
  {
    getState: () => ({
      discovered: controller.getDiscoveredCount(),
      totalSpecies: SPECIES_CATALOG.length,
      tod: controller.tod,
      weather: controller.weather,
      muted: controller.saveState.muted,
      cameraMode: cameraViewMode
    }),
    onOpenJournal: () => ui.toggleJournal(),
    onCycleTimeOfDay: () => {
      const tod = controller.cycleTimeOfDay();
      const names = {
        midday: '☀️ Ban trưa',
        golden: '🌅 Hoàng hôn',
        starlight: '🌙 Đêm sao',
        dawn: '🌤️ Bình minh'
      };
      ui.showEnvironmentToast(names[tod]);
      profileHud.sync();
    },
    onToggleWeather: () => {
      const w = controller.toggleWeather();
      ui.showEnvironmentToast(w === 'rain' ? '🌧️ Mưa nhẹ' : '🌤️ Trời quang đãng');
      profileHud.sync();
    },
    onToggleMute: () => {
      controller.toggleMute();
      profileHud.sync();
    },
    onCycleCameraView: () => cycleCameraViewMode(),
    onOpenAccount: () => {
      profileModal.close();
      accountModal.toggle();
    }
  }
);

mpHud.onOpenAccount = () => accountModal.toggle();
mpHud.getAvatarUrl = () => supabase.getAvatarUrl();
mpHud.isSignedIn = () => Boolean(supabase.user);

mpClient.onStatusChanged = () => {
  mpHud.syncStatus();
  profileHud.sync();
};
mpClient.onPlayerLeave = (id) => remotePlayers.removePlayer(id);
mpClient.onChatMessage = (msg) => {
  mpHud.pushChatMessage(msg);
  if (msg.playerId !== mpClient.selfId) {
    remotePlayers.showChatBubble(msg.playerId, msg.text);
  }
};

supabase.onAuthOrProfileChanged = () => {
  mpHud.syncStatus();
  profileHud.sync();
};
supabase.onCloudProfileLoaded = (profile) => {
  if (profile.display_name) {
    mpClient.setPlayerName(profile.display_name);
  }
  controller.applyCloudProfile(profile);
  // Every signed-in user spawns inside their own private house (avoid re-triggering if already inside on frame 0!)
  if (!controller.isIndoors) {
    controller.enterPrivateHome(profile.display_name || mpClient.playerName);
  } else {
    ui.showEnvironmentToast(
      `🏠 Nhà riêng của ${profile.display_name || mpClient.playerName} · Đi ra cửa hoặc bấm E để ra hồ`
    );
  }
  mpHud.syncStatus();
  profileHud.sync();
};
supabase.onSignedOut = () => {
  const guestName = `Người Dùng #${Math.floor(100 + Math.random() * 900)}`;
  mpClient.setPlayerName(guestName);
  controller.resetToGuestDefault();
  controller.spawnGuestOnWater();
  mpHud.syncStatus();
  profileHud.sync();
};
void supabase.init(mpClient.playerName, controller.saveState);

// Live Realtime Admin -> Game Synchronization (Zero Page Reload!):
// Automatically re-hydrates WardrobeDrawer UI, CustomOutfitRegistry (3D avatar materials),
// and signed-in player profile whenever Admin adds, edits, deletes, or toggles anything!
let lastAdminCatalogHash = '';
let adminSyncInFlight = false;
async function syncAdminCatalogLive(notifyToast: boolean): Promise<void> {
  if (!supabase.isConfigured() || adminSyncInFlight) return;
  adminSyncInFlight = true;
  try {
    const [cats, rows, vehicles] = await Promise.all([
      supabase.fetchWardrobeCategories(),
      supabase.fetchWardrobeCatalog(),
      supabase.fetchVehicles()
    ]);
    const nextHash = JSON.stringify({ cats, rows, vehicles });
    if (nextHash === lastAdminCatalogHash) return;
    const isUpdateAfterBoot = lastAdminCatalogHash !== '';
    lastAdminCatalogHash = nextHash;

    if (cats.length > 0) {
      wardrobeDrawer.setRemoteCategories(cats);
    }
    if (rows.length > 0) {
      customOutfitRegistry.registerFromCatalogRows(rows);
      wardrobeDrawer.setRemoteCatalog(rows);
    }
    if (vehicles.length > 0) {
      vehicleDrawer.setRemoteVehicles(vehicles);
    }
    if (isUpdateAfterBoot && notifyToast) {
      ui.showEnvironmentToast('🔄 Dữ liệu từ Admin vừa được cập nhật realtime!');
    }
  } finally {
    adminSyncInFlight = false;
  }
}

let lastFarmDataHash = '';
let farmSyncInFlight = false;
async function syncFarmDataLive(notifyToast: boolean): Promise<void> {
  if (!supabase.isConfigured() || farmSyncInFlight) return;
  farmSyncInFlight = true;
  try {
    const [farmCat, farmPlc] = await Promise.all([
      supabase.fetchFarmCatalog(),
      supabase.fetchFarmPlacements()
    ]);
    // Keep default 3D farm intact if SQL tables haven't been created/seeded yet
    if (!farmPlc.fromDb || farmPlc.rows.length === 0) return;
    const nextHash = JSON.stringify({ farmCat, rows: farmPlc.rows });
    if (nextHash === lastFarmDataHash) return;
    const isUpdateAfterBoot = lastFarmDataHash !== '';
    lastFarmDataHash = nextHash;
    farmWorld.setFarmData(farmCat.length > 0 ? farmCat : farmWorld.catalog, farmPlc.rows);
    farmHud.render(true);
    if (isUpdateAfterBoot && notifyToast && controller.activeMap === 'farm-world') {
      ui.showEnvironmentToast('🌾 Dữ liệu Nông Trại vừa đồng bộ realtime!');
    }
  } finally {
    farmSyncInFlight = false;
  }
}

void syncAdminCatalogLive(false);
void syncFarmDataLive(false);

supabase.subscribeAdminRealtime({
  onCatalogChanged: () => {
    void syncAdminCatalogLive(true);
  },
  onFarmChanged: () => {
    void syncFarmDataLive(true);
  },
  onPlayerProfileChanged: (playerId) => {
    if (supabase.user && (!playerId || supabase.user.id === playerId)) {
      void supabase.refreshSignedInProfile().then((prof) => {
        if (prof?.display_name) {
          mpClient.setPlayerName(prof.display_name);
        }
        mpHud.syncStatus();
        profileHud.sync();
      });
    }
  }
});

// Bulletproof fallback: silently sync when returning to the game tab or every 15s while visible
window.addEventListener('focus', () => {
  void syncAdminCatalogLive(true);
  void syncFarmDataLive(false);
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    void syncAdminCatalogLive(true);
    void syncFarmDataLive(false);
  }
});
window.setInterval(() => {
  if (!document.hidden) {
    void syncAdminCatalogLive(false);
  }
}, 15000);

const origOnStateChanged = controller.onStateChanged;
controller.onStateChanged = () => {
  origOnStateChanged?.();
  profileHud.sync();
  supabase.scheduleSaveGameState(mpClient.playerName, controller.saveState);
};

const origOnCatch = controller.onCatchCallback;
controller.onCatchCallback = (result) => {
  origOnCatch?.(result);
  mpClient.publishCatch(result.species.name, result.lengthCm);
  supabase.scheduleSaveGameState(mpClient.playerName, controller.saveState);
};

const indoorBgColor = new THREE.Color(0x252830);
const mapManager = new MapSceneManager();

mapManager.registerMap({
  id: 'outdoor-cove',
  onEnter: () => {
    env.group.visible = true;
    env.setOutdoorLightsVisible(true);
    villaInterior.setActive(false);
    farmhouseInterior.setActive(false);
    farmWorld.setActive(false);
    cityWorld.setActive(false);
    skiff.boatGroup.visible = controller.boatSummoned;
    wildlife.group.visible = true;
    vfx.group.visible = true;
  },
  onExit: () => {
    env.group.visible = false;
    env.setOutdoorLightsVisible(false);
    skiff.boatGroup.visible = false;
    wildlife.group.visible = false;
    vfx.group.visible = false;
  },
  onUpdate: (dt, elapsed) => {
    const bowLanternPos = skiff.getBowLanternWorldPos();
    const activeFocusPos = skiff.getActiveFocusWorldPos();
    env.update(dt, elapsed, bowLanternPos, activeFocusPos);
    wildlife.update(dt, elapsed, controller.tod, activeFocusPos);
    vfx.update(dt, elapsed);

    const distWaterfall = Math.hypot(activeFocusPos.x - 27.3, activeFocusPos.z + 20.6);
    const wfProx = THREE.MathUtils.clamp(1 - distWaterfall / 38, 0, 1);
    sound.updateAmbience(dt, controller.tod, controller.weather, wfProx);
  },
  onPreRender: (r, s, c, dt) => {
    waveSim.step(r, dt);
    // Render 0.38x underwater refraction pass EVERY frame so camera zoom/orbit NEVER causes 30Hz alignment flicker!
    // Keep swimming/wading local AND remote characters visible in the underwater refraction pass
    // so underwater bodies, arms & kicking legs render clearly through the lake water for everyone!
    const isInWater = skiff.locomotionMode === 'swimming' || skiff.locomotionMode === 'wading';
    const skiffWasVisible = skiff.worldGroup.visible;
    const boatWasVisible = skiff.boatGroup.visible;
    if (isInWater) {
      skiff.boatGroup.visible = false;
    } else {
      skiff.worldGroup.visible = false;
    }
    remotePlayers.setRefractionPassMode(true);
    env.renderRefractionPass(r, s, c);
    skiff.worldGroup.visible = skiffWasVisible;
    skiff.boatGroup.visible = boatWasVisible;
    remotePlayers.setRefractionPassMode(false);
  }
});

mapManager.registerMap({
  id: 'villa-interior',
  onEnter: () => {
    // Explicitly hide all outdoor cove objects so booting straight into villa-interior NEVER overlaps the lake!
    env.group.visible = false;
    env.setOutdoorLightsVisible(false);
    skiff.boatGroup.visible = false;
    wildlife.group.visible = false;
    vfx.group.visible = false;
    villaInterior.setActive(true);
    // Keep remotePlayers.group visible — RemotePlayerManager filters strictly to friends in the SAME house plot!
    remotePlayers.group.visible = true;
    (scene.background as THREE.Color).copy(indoorBgColor);
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) fog.density = 0;
  },
  onExit: () => {
    villaInterior.setActive(false);
    remotePlayers.group.visible = true;
  },
  onUpdate: (dt, elapsed) => {
    villaInterior.update(elapsed);
    (scene.background as THREE.Color).copy(indoorBgColor);
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) fog.density = 0;
    sound.updateAmbience(dt, controller.tod, 'clear', 0);
  }
});

const farmSkyColor = new THREE.Color(0xbce6ff);

mapManager.registerMap({
  id: 'farm-world',
  onEnter: () => {
    env.group.visible = false;
    env.setOutdoorLightsVisible(false);
    villaInterior.setActive(false);
    skiff.boatGroup.visible = false;
    wildlife.group.visible = false;
    vfx.group.visible = false;
    farmWorld.setActive(true);
    farmhouseInterior.setActive(false);
    farmHud.setVisible(true);
    void syncFarmDataLive(false);
    remotePlayers.group.visible = true;
    (scene.background as THREE.Color).copy(farmSkyColor);
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) {
      fog.color.copy(farmSkyColor);
      fog.density = 0.0045;
    }
  },
  onExit: () => {
    farmWorld.setActive(false);
    farmHud.setVisible(false);
  },
  onUpdate: (dt, elapsed) => {
    const focus = skiff.getActiveFocusWorldPos();
    const farmActors: { x: number; z: number }[] = [{ x: focus.x, z: focus.z }];
    for (const rp of mpClient.remotePlayers.values()) {
      if (rp.mapId === 'farm-world') {
        farmActors.push({ x: rp.x, z: rp.z });
      }
    }
    farmWorld.update(dt, elapsed, controller.tod, controller.weather, focus, scene, farmActors);
    if (frameCounter % 15 === 0) {
      farmHud.tickProximityAndTimers(focus.x, focus.z);
    }
    sound.updateAmbience(dt, controller.tod, controller.weather, 0);
  }
});

const farmhouseBgColor = new THREE.Color(0x2b221b);

mapManager.registerMap({
  id: 'farm-interior',
  onEnter: () => {
    env.group.visible = false;
    env.setOutdoorLightsVisible(false);
    villaInterior.setActive(false);
    farmWorld.setActive(false);
    cityWorld.setActive(false);
    farmHud.setVisible(false);
    skiff.boatGroup.visible = false;
    wildlife.group.visible = false;
    vfx.group.visible = false;
    farmhouseInterior.setActive(true);
    remotePlayers.group.visible = true;
    (scene.background as THREE.Color).copy(farmhouseBgColor);
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) fog.density = 0;
  },
  onExit: () => {
    farmhouseInterior.setActive(false);
  },
  onUpdate: (dt, elapsed) => {
    farmhouseInterior.update(elapsed);
    (scene.background as THREE.Color).copy(farmhouseBgColor);
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) fog.density = 0;
    sound.updateAmbience(dt, controller.tod, 'clear', 0);
  }
});

const citySkyColor = new THREE.Color(0xc5e5ff);

mapManager.registerMap({
  id: 'city-world',
  onEnter: () => {
    env.group.visible = false;
    env.setOutdoorLightsVisible(false);
    villaInterior.setActive(false);
    farmWorld.setActive(false);
    skiff.boatGroup.visible = false;
    wildlife.group.visible = false;
    vfx.group.visible = false;
    cityWorld.setActive(true);
    remotePlayers.group.visible = true;
    (scene.background as THREE.Color).copy(citySkyColor);
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) {
      fog.color.copy(citySkyColor);
      fog.density = 0.004;
    }
  },
  onExit: () => {
    cityWorld.setActive(false);
  },
  onUpdate: (dt, elapsed) => {
    const focus = skiff.getActiveFocusWorldPos();
    cityWorld.update(dt, elapsed, controller.tod, controller.weather, focus, scene);
    sound.updateAmbience(dt, controller.tod, controller.weather, 0);
  }
});

function syncBrowserUrlForMap(mapId: GameMapId): void {
  try {
    const search = window.location.search || '';
    const wantPath =
      mapId === 'farm-world' || mapId === 'farm-interior'
        ? '/nongtrai'
        : mapId === 'city-world'
          ? '/thanhpho'
          : '/';
    if (window.location.pathname !== wantPath) {
      window.history.pushState({ mapId }, '', `${wantPath}${search}`);
    }
  } catch {
    // ignore history errors in sandboxed iframes
  }
}

window.addEventListener('popstate', () => {
  const path = window.location.pathname.toLowerCase();
  if (path.startsWith('/nongtrai') && controller.activeMap !== 'farm-world' && controller.activeMap !== 'farm-interior') {
    controller.enterFarmWorld();
  } else if (path.startsWith('/thanhpho') && controller.activeMap !== 'city-world') {
    controller.enterCityWorld();
  } else if (!path.startsWith('/nongtrai') && !path.startsWith('/thanhpho')) {
    if (controller.activeMap === 'farm-world' || controller.activeMap === 'farm-interior') controller.exitFarmWorld();
    else if (controller.activeMap === 'city-world') controller.exitCityWorld();
  }
});

controller.onMapTransition = (mapId: GameMapId, message: string) => {
  mapManager.switchMap(mapId, true);
  syncBrowserUrlForMap(mapId);
  targetUserZoom = THREE.MathUtils.clamp(targetUserZoom, MIN_ZOOM, getMaxZoom());
  // Snap BOTH camera lookAt and camera position cleanly so there is zero swoop/flash across maps!
  const focus = skiff.getActiveFocusWorldPos();
  camLookTarget.set(focus.x, focus.y, focus.z);
  const snapDist =
    BASE_CAM_DIST * targetUserZoom * (mapId === 'villa-interior' || mapId === 'farm-interior' ? 0.72 : 1.0);
  camera.position.set(
    focus.x + Math.sin(currentOrbitYaw) * Math.cos(currentOrbitPitch) * snapDist,
    focus.y + Math.sin(currentOrbitPitch) * snapDist,
    focus.z + Math.cos(currentOrbitYaw) * Math.cos(currentOrbitPitch) * snapDist
  );
  camera.lookAt(focus.x, focus.y, focus.z);
  ui.showEnvironmentToast(message);
};

// ---- Clean screen mode: press P to hide / show all UI (UI is visible by default) ----
let uiHidden = false;
const uiToggleHint = document.createElement('div');
uiToggleHint.className = 'ui-toggle-hint';
document.body.appendChild(uiToggleHint);
let uiToggleHintTimer: number | null = null;
const toggleUIVisibility = (): void => {
  uiHidden = !uiHidden;
  document.body.classList.toggle('ui-hidden', uiHidden);
  if (uiHidden && ui.isJournalOpen()) ui.toggleJournal(false);
  if (uiHidden && vehicleDrawer.isOpen()) vehicleDrawer.toggle(false);
  uiToggleHint.textContent = uiHidden ? 'Đã ẩn giao diện — nhấn P để hiện lại' : 'Đã hiện giao diện — nhấn P để ẩn';
  uiToggleHint.classList.add('visible');
  if (uiToggleHintTimer !== null) window.clearTimeout(uiToggleHintTimer);
  uiToggleHintTimer = window.setTimeout(() => {
    uiToggleHint.classList.remove('visible');
    uiToggleHintTimer = null;
  }, 1800);
};

window.addEventListener('keydown', (e) => {
  if (accountModal.isOpen()) {
    if (e.code === 'Escape') {
      accountModal.close();
    }
    return;
  }
  if (profileModal.isOpen()) {
    if (e.code === 'Escape') {
      profileModal.close();
    }
    return;
  }
  if (mpHud.isTyping()) {
    if (e.code === 'Escape') {
      mpHud.toggleChat(false);
    }
    return;
  }
  if (e.repeat) return;
  if (wardrobeDrawer.isOpen()) {
    if (e.code === 'Escape' || e.code === 'KeyC' || e.code === 'KeyO') {
      wardrobeDrawer.toggle(false);
    }
    return;
  }
  if (e.code === 'KeyP') {
    toggleUIVisibility();
    return;
  }
  if (uiHidden && (e.code === 'KeyJ' || e.code === 'KeyC' || e.code === 'KeyO')) {
    // Panels can't be seen while UI is hidden — ignore panel hotkeys until UI is shown again
    return;
  }
  if (e.code === 'KeyJ') {
    ui.toggleJournal();
    return;
  }
  if (e.code === 'KeyC' || e.code === 'KeyO') {
    if (ui.isJournalOpen()) ui.toggleJournal(false);
    wardrobeDrawer.toggle();
    return;
  }
  if (e.code === 'Escape' && profileHud.isSettingsOpen()) {
    profileHud.closeSettings();
    return;
  }
  if (e.code === 'Escape' && ui.isJournalOpen()) {
    ui.toggleJournal(false);
    return;
  }
  if (e.code === 'KeyT') {
    const tod = controller.cycleTimeOfDay();
    const names = {
      midday: 'Midday Sun',
      golden: 'Golden Hour',
      starlight: 'Starlight Night',
      dawn: 'Dawn Mist'
    };
    ui.showEnvironmentToast(names[tod]);
    profileHud.sync();
    return;
  }
  if (e.code === 'KeyG') {
    if (!ui.isJournalOpen() && !wardrobeDrawer.isOpen() && !vehicleDrawer.isOpen() && !profileModal.isOpen() && !accountModal.isOpen()) {
      cycleCameraViewMode();
    }
    return;
  }
  if (e.code === 'KeyV') {
    const w = controller.toggleWeather();
    ui.showEnvironmentToast(w === 'rain' ? 'Gentle Rain' : 'Clear Skies');
    profileHud.sync();
    return;
  }
  if (e.code === 'KeyM') {
    controller.toggleMute();
    profileHud.sync();
    return;
  }
  if (e.code === 'Space') {
    e.preventDefault();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    controller.onKeyDown('Space');
    return;
  }
  if (e.code === 'KeyE') {
    if (!ui.isJournalOpen()) {
      const msg = controller.toggleEmbarkDisembark();
      if (msg) ui.showEnvironmentToast(msg);
    }
    return;
  }
  if (e.code === 'KeyF') {
    if (!ui.isJournalOpen()) {
      const msg =
        controller.getLocomotionMode() === 'boating'
          ? controller.switchMotorboatSeat()
          : controller.toggleSit();
      if (msg) ui.showEnvironmentToast(msg);
    }
    return;
  }
  if (e.code === 'KeyG') {
    if (!ui.isJournalOpen() && !wardrobeDrawer.isOpen() && !vehicleDrawer.isOpen() && !profileModal.isOpen() && !accountModal.isOpen()) {
      cycleCameraViewMode();
    }
    return;
  }
  if (e.code === 'KeyV') {
    if (!ui.isJournalOpen()) {
      if (profileModal.isOpen()) profileModal.close();
      if (wardrobeDrawer.isOpen()) wardrobeDrawer.toggle(false);
      vehicleDrawer.toggle();
    }
    return;
  }
  if (e.code === 'KeyB' && controller.activeMap === 'farm-world') {
    if (!ui.isJournalOpen() && !wardrobeDrawer.isOpen() && !vehicleDrawer.isOpen() && !profileModal.isOpen() && !accountModal.isOpen()) {
      const next = !farmWorld.buildMode;
      farmWorld.setBuildMode(next);
      farmHud.render(true);
      ui.showEnvironmentToast(
        next
          ? '🛠️ Chế độ Sửa Nông Trại: Click Chuồng/Luống để chọn · R xoay 90° · Thu hồi về Kho!'
          : '✅ Đã thoát Chế độ Sửa Nông Trại!'
      );
    }
    return;
  }
  if (e.code === 'Escape' && controller.activeMap === 'farm-world' && farmWorld.buildMode) {
    if (farmWorld.ghostSession) {
      farmWorld.cancelGhostPlacement();
      ui.showEnvironmentToast('Đã hủy thao tác đặt.');
    } else if (farmWorld.selectedPlacementId) {
      farmWorld.setSelectedPlacement(null);
    } else {
      farmWorld.setBuildMode(false);
      ui.showEnvironmentToast('✅ Đã thoát Chế độ Sửa Nông Trại!');
    }
    farmHud.render(true);
    return;
  }
  if (e.code === 'Escape' && vehicleDrawer.isOpen()) {
    vehicleDrawer.toggle(false);
    return;
  }
  if (e.code === 'Equal' || e.code === 'NumpadAdd') {
    targetUserZoom = THREE.MathUtils.clamp(targetUserZoom * 0.84, MIN_ZOOM, getMaxZoom());
    return;
  }
  if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
    targetUserZoom = THREE.MathUtils.clamp(targetUserZoom * 1.18, MIN_ZOOM, getMaxZoom());
    return;
  }
  if (e.code === 'KeyR' && controller.activeMap === 'farm-world' && farmWorld.buildMode) {
    const msg = farmWorld.rotateActiveSelectionOrGhost(Math.PI * 0.5);
    if (msg) ui.showEnvironmentToast(msg);
    farmHud.render(true);
    return;
  }
  if (e.code === 'Digit0' || e.code === 'KeyR') {
    if (cameraViewMode === 'first') {
      targetFpYaw = skiff.locomotionMode === 'boating' ? 0 : skiff.playerYaw;
      targetFpPitch = -0.05;
    } else if (cameraViewMode === 'second') {
      targetSecondYawOffset = 0;
      secondBaseYaw = skiff.playerYaw;
      targetSecondPitch = 0.16;
      targetSecondDist = skiff.locomotionMode === 'boating' ? 6.4 : 4.6;
    } else {
      targetUserZoom = 1.0;
      targetOrbitYaw = 0.0;
      targetOrbitPitch = 0.81;
    }
    return;
  }
  controller.onKeyDown(e.code);
});

window.addEventListener('keyup', (e) => {
  controller.onKeyUp(e.code);
});

  window.addEventListener('blur', () => {
  controller.clearKeys();
  orbitDragging = false;
  leftDragCandidate = false;
  leftDragActive = false;
});

// Camera Perspective Modes:
// - 'third': Default isometric/orbit 3rd-person view (exact existing camera!)
// - 'first': First-person character eye / boat captain cockpit view (66 deg FOV)
// - 'second': Second-person front-facing view looking back at your character's face/bow (44 deg FOV)
let targetFpYaw = 0;
let currentFpYaw = 0;
let targetFpPitch = -0.05;
let currentFpPitch = -0.05;
let lastFpLocomotionBoating = false;

let secondBaseYaw = 0;
let targetSecondYawOffset = 0;
let currentSecondYawOffset = 0;
let targetSecondPitch = 0.16;
let currentSecondPitch = 0.16;
let targetSecondDist = 4.6;
let currentSecondDist = 4.6;

let leftDragCandidate = false;
let leftDragActive = false;
let leftDragStartX = 0;
let leftDragStartY = 0;

function cycleCameraViewMode(): void {
  if (cameraViewMode === 'third') {
    cameraViewMode = 'first';
    const isBoat = skiff.locomotionMode === 'boating';
    lastFpLocomotionBoating = isBoat;
    targetFpYaw = isBoat ? 0 : skiff.playerYaw;
    currentFpYaw = targetFpYaw;
    targetFpPitch = -0.05;
    currentFpPitch = -0.05;
    ui.showEnvironmentToast('👁️ Góc nhìn thứ 1 (Mắt nhân vật) · Kéo chuột xoay / cúi xuống nhìn tay chân · Phím G đổi góc');
  } else if (cameraViewMode === 'first') {
    cameraViewMode = 'second';
    secondBaseYaw = skiff.locomotionMode === 'boating' ? skiff.boatGroup.rotation.y : skiff.playerYaw;
    targetSecondYawOffset = 0;
    currentSecondYawOffset = 0;
    targetSecondPitch = 0.16;
    currentSecondPitch = 0.16;
    targetSecondDist = skiff.locomotionMode === 'boating' ? 6.4 : 4.6;
    currentSecondDist = targetSecondDist;
    ui.showEnvironmentToast('🤳 Góc nhìn thứ 2 (Đối diện nhân vật) · Kéo chuột xoay / cuộn thu phóng · Phím G đổi góc');
  } else {
    cameraViewMode = 'third';
    ui.showEnvironmentToast('🎥 Góc nhìn thứ 3 (Mặc định) · Phím G đổi góc');
  }
  profileHud.setCameraModeLabel(cameraViewMode);
}

// Smooth User Scroll/Pinch Zoom + Optional Right-Drag Camera Orbit + Dynamic Action Zoom!
let targetUserZoom = 1.0;
let currentUserZoom = 1.0;
const MIN_ZOOM = 0.085; // Extreme face portrait & macro wildlife inspection view
function getMaxZoom(): number {
  if (controller.activeMap === 'villa-interior' || controller.activeMap === 'farm-interior') return 2.2;
  return 4.8; // Grand panoramic view across the entire lake, waterfall & village
}

let targetOrbitYaw = 0.0;
let currentOrbitYaw = 0.0;
let targetOrbitPitch = 0.81; // ~46.5 deg isometric elevation
let currentOrbitPitch = 0.81;
let orbitDragging = false;
let lastOrbitX = 0;
let lastOrbitY = 0;
let activePinchDist = 0;

window.addEventListener(
  'wheel',
  (e) => {
    if (ui.isJournalOpen() || wardrobeDrawer.isOpen() || vehicleDrawer.isOpen() || profileModal.isOpen() || accountModal.isOpen()) return;
    e.preventDefault();
    const zoomDelta = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY) * 0.0014, 0.18);
    if (cameraViewMode === 'second') {
      targetSecondDist = THREE.MathUtils.clamp(targetSecondDist * (1 + zoomDelta), 2.1, 14.5);
    } else if (cameraViewMode === 'third') {
      targetUserZoom = THREE.MathUtils.clamp(targetUserZoom * (1 + zoomDelta), MIN_ZOOM, getMaxZoom());
    }
  },
  { passive: false }
);

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

const farmRaycaster = new THREE.Raycaster();
const farmNdc = new THREE.Vector2();

window.addEventListener('pointerdown', (e) => {
  if (e.button === 2 || e.button === 1) {
    if (!ui.isJournalOpen()) {
      orbitDragging = true;
      lastOrbitX = e.clientX;
      lastOrbitY = e.clientY;
    }
    return;
  }
  if (e.button !== 0) return;
  const target = e.target as HTMLElement | null;
  const isUIClick = Boolean(
    target &&
      target !== canvas &&
      (target.closest('#ui-root button, .journal-book, .replay-banner') ||
        mpHud.root.contains(target) ||
        profileHud.root.contains(target) ||
        profileModal.overlay.contains(target) ||
        wardrobeDrawer.root.contains(target) ||
        vehicleDrawer.root.contains(target) ||
        farmHud.root.contains(target) ||
        accountModal.overlay.contains(target))
  );
  const blocked =
    isUIClick || ui.isJournalOpen() || accountModal.isOpen() || profileModal.isOpen() || wardrobeDrawer.isOpen() || vehicleDrawer.isOpen();
  const ndcX = (e.clientX / window.innerWidth) * 2 - 1;
  const ndcY = -(e.clientY / window.innerHeight) * 2 + 1;

  // Farm Build Mode & Click-to-Farm Raycasting on /nongtrai
  if (!blocked && controller.activeMap === 'farm-world') {
    farmNdc.set(ndcX, ndcY);
    farmRaycaster.setFromCamera(farmNdc, camera);
    if (farmWorld.buildMode) {
      if (farmWorld.ghostSession) {
        const pt = farmWorld.raycastFarmGround(farmRaycaster);
        if (pt) farmWorld.updateGhostCursor(pt.x, pt.z);
        const res = farmWorld.confirmGhostPlacement();
        if (res.message) ui.showEnvironmentToast(res.message);
        farmHud.render(true);
        return;
      }
      const hit = farmWorld.raycastFarmPlacement(farmRaycaster);
      farmWorld.setSelectedPlacement(hit?.id ?? null);
      farmHud.render(true);
      if (hit) {
        ui.showEnvironmentToast(`📌 Đã chọn ${hit.label} · Bấm Di chuyển, Xoay (R) hoặc Thu hồi về kho!`);
        return;
      }
    } else {
      const hit = farmWorld.raycastFarmPlacement(farmRaycaster);
      if (hit && hit.item_type === 'crop_plot') {
        farmHud.focusCropPlot(hit.id);
        return;
      }
    }
  }

  if (!blocked && (cameraViewMode === 'first' || cameraViewMode === 'second')) {
    leftDragCandidate = true;
    leftDragActive = false;
    leftDragStartX = e.clientX;
    leftDragStartY = e.clientY;
    lastOrbitX = e.clientX;
    lastOrbitY = e.clientY;
  }
  controller.onPointerDown(ndcX, ndcY, blocked);
});

window.addEventListener('pointermove', (e) => {
  if (leftDragCandidate && !leftDragActive) {
    if (Math.hypot(e.clientX - leftDragStartX, e.clientY - leftDragStartY) > 6) {
      leftDragActive = true;
      lastOrbitX = e.clientX;
      lastOrbitY = e.clientY;
    }
  }
  if (orbitDragging || leftDragActive) {
    const dx = e.clientX - lastOrbitX;
    const dy = e.clientY - lastOrbitY;
    lastOrbitX = e.clientX;
    lastOrbitY = e.clientY;
    if (wardrobeDrawer.isOpen()) {
      wardrobeSpinOffset -= dx * 0.0085;
    } else if (cameraViewMode === 'first') {
      targetFpYaw -= dx * 0.0055;
      targetFpPitch = THREE.MathUtils.clamp(targetFpPitch - dy * 0.0052, -1.28, 0.88);
    } else if (cameraViewMode === 'second') {
      targetSecondYawOffset -= dx * 0.0065;
      targetSecondPitch = THREE.MathUtils.clamp(targetSecondPitch + dy * 0.005, -0.18, 1.05);
    } else {
      targetOrbitYaw -= dx * 0.0065;
      targetOrbitPitch = THREE.MathUtils.clamp(targetOrbitPitch + dy * 0.005, 0.15, 1.48);
    }
  }
  const ndcX = (e.clientX / window.innerWidth) * 2 - 1;
  const ndcY = -(e.clientY / window.innerHeight) * 2 + 1;
  if (controller.activeMap === 'farm-world' && farmWorld.buildMode && farmWorld.ghostSession) {
    farmNdc.set(ndcX, ndcY);
    farmRaycaster.setFromCamera(farmNdc, camera);
    const pt = farmWorld.raycastFarmGround(farmRaycaster);
    if (pt) {
      farmWorld.updateGhostCursor(pt.x, pt.z);
      farmHud.updateLiveDynamicElements();
    }
  }
  controller.onPointerMove(ndcX, ndcY);
});

window.addEventListener('pointerup', (e) => {
  if (e.button === 2 || e.button === 1) {
    orbitDragging = false;
    return;
  }
  leftDragCandidate = false;
  leftDragActive = false;
  controller.onPointerUp();
});

// Touch pinch-to-zoom support for trackpads & touchscreens
canvas.addEventListener(
  'touchstart',
  (e) => {
    if (e.touches.length === 2) {
      activePinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
    }
  },
  { passive: true }
);

canvas.addEventListener(
  'touchmove',
  (e) => {
    if (e.touches.length === 2 && activePinchDist > 0) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const scale = activePinchDist / Math.max(10, dist);
      targetUserZoom = THREE.MathUtils.clamp(targetUserZoom * scale, MIN_ZOOM, getMaxZoom());
      activePinchDist = dist;
    }
  },
  { passive: true }
);

canvas.addEventListener('touchend', () => {
  activePinchDist = 0;
});

function applyViewportResolution(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.max(1.0, Math.min(window.devicePixelRatio, MAX_DPR));
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  env.setSize(w, h, dpr);
  postProcessor.setSize(w, h, dpr);
}

window.addEventListener('resize', applyViewportResolution);

const initialFocus = skiff.getActiveFocusWorldPos();
const camLookTarget = new THREE.Vector3(initialFocus.x, initialFocus.y, initialFocus.z);
camera.position.set(initialFocus.x, initialFocus.y + 12.5, initialFocus.z + 18.5);
const desiredCamPos = new THREE.Vector3();
const wdCamPos = new THREE.Vector3();
const wdLookPos = new THREE.Vector3();
const finalLookPos = new THREE.Vector3();
let wardrobeCamBlend = 0;
let wardrobeSpinOffset = 0;
let currentActionZoom = 1.0;
const BASE_CAM_DIST = 30.8;
const clock = new THREE.Clock();

// Boot directly into `/nongtrai` or `/thanhpho` if opened directly, else Private Home (signed-in) or Lakeside Promenade (guest)!
const bootPath = window.location.pathname.toLowerCase();
if (bootPath.startsWith('/nongtrai')) {
  if (supabase.hasStoredSession()) {
    controller.claimHousePlot();
  }
  controller.enterFarmWorld('🌾 Chào mừng đến bản đồ Nông Trại Xanh (/nongtrai)!');
} else if (bootPath.startsWith('/thanhpho')) {
  if (supabase.hasStoredSession()) {
    controller.claimHousePlot();
  }
  controller.enterCityWorld('🏙️ Chào mừng đến bản đồ Thành Phố Sanctuary (/thanhpho)!');
} else if (supabase.hasStoredSession()) {
  controller.enterPrivateHome();
} else {
  mapManager.switchMap('outdoor-cove', false);
}
let frameCounter = 0;

function animate(): void {
  requestAnimationFrame(animate);
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  const elapsed = clock.elapsedTime;
  frameCounter++;

  // Pre-advance 1st-person gaze yaw/pitch BEFORE controller & character animation updates so
  // the character's torso, arms, and feet stay in exact 0-frame-lag alignment with your eyes!
  if (cameraViewMode === 'first') {
    const isBoatPre = skiff.locomotionMode === 'boating';
    if (isBoatPre !== lastFpLocomotionBoating) {
      lastFpLocomotionBoating = isBoatPre;
      targetFpYaw = isBoatPre ? 0 : skiff.playerYaw;
      currentFpYaw = targetFpYaw;
    }
    currentFpYaw += (targetFpYaw - currentFpYaw) * Math.min(1, dt * 18.0);
    currentFpPitch += (targetFpPitch - currentFpPitch) * Math.min(1, dt * 18.0);
    controller.firstPersonLookYaw = !isBoatPre && wardrobeCamBlend < 0.08 ? currentFpYaw : null;
  } else {
    controller.firstPersonLookYaw = null;
  }

  const anyModalBlocking =
    ui.isJournalOpen() ||
    wardrobeDrawer.isOpen() ||
    profileModal.isOpen() ||
    accountModal.isOpen();
  controller.update(dt, elapsed, anyModalBlocking);

  // Update remote players BEFORE locking passenger seat so the passenger copies the exact 60FPS interpolated driver boat!
  const preFocusPos = skiff.getActiveFocusWorldPos();
  if (frameCounter % 15 === 0) {
    controller.resolveHousePlotConflict();
    env.updateHousePlotOwners(controller.getHouseOwnersMap());
  }
  if (frameCounter % 30 === 0) {
    mpClient.pruneStalePlayers();
  }
  remotePlayers.update(
    dt,
    elapsed,
    controller.activeMap,
    mpClient.remotePlayers,
    preFocusPos,
    {
      selfSlot: mpClient.selfSlot,
      boatGroup: skiff.boatGroup,
      colorway: controller.saveState.equippedColorway,
      isBoating: skiff.locomotionMode === 'boating',
      boatSeat: controller.boatSeat,
      ridingHostSlot: controller.ridingHostSlot,
      boatVisible: controller.isBoatVisibleOnWater()
    },
    controller.currentInsideHousePlot
  );

  // If riding as a passenger on a friend's motorboat, lock directly to their 60FPS interpolated boatGroup (ZERO jitter!)
  const passengerAnchorId = controller.getActiveRemoteAnchorId();
  if (passengerAnchorId) {
    const remoteBoat = remotePlayers.getRemoteBoatTransform(passengerAnchorId);
    if (remoteBoat) {
      controller.syncPassengerFromRemoteBoat(remoteBoat.boatGroup, remoteBoat.speedNorm, dt);
    }
  } else {
    skiff.externalBoatTransformLocked = false;
  }

  const lanternStrength =
    controller.tod === 'starlight'
      ? 0.95
      : controller.tod === 'golden'
        ? 0.52
        : controller.tod === 'dawn'
          ? 0.38
          : 0.0;

  skiff.updateVisuals(
    dt,
    elapsed,
    lanternStrength,
    controller.fishingState,
    controller.bobberPos,
    controller.reelProgress,
    controller.rodBend,
    controller.leapWorldPos,
    controller.leapProgress
  );

  const activeFocusPos = skiff.getActiveFocusWorldPos();
  mapManager.updateActive(dt, elapsed);

  // Realtime multiplayer state sync (15Hz outbound, 60FPS smooth remote interpolation!)
  mpClient.publishLocalState({
    mapId: controller.activeMap,
    locomotionMode: skiff.locomotionMode,
    boatX: skiff.boatGroup.position.x,
    boatZ: skiff.boatGroup.position.z,
    boatYaw: skiff.boatGroup.rotation.y,
    oarPhase: skiff.oarPhase,
    oarActivity: skiff.oarActivity,
    x: skiff.playerWorldPos.x,
    y: skiff.playerWorldPos.y,
    z: skiff.playerWorldPos.z,
    yaw: skiff.playerYaw,
    locoSpeed: skiff.locoSpeed,
    locoPhase: skiff.locoPhase,
    isSitting: skiff.sitBlend > 0.35,
    isJumping: skiff.isJumping,
    fishingState: controller.fishingState,
    bobberX: controller.bobberPos.x,
    bobberZ: controller.bobberPos.z,
    colorway: controller.saveState.equippedColorway,
    wardrobe: controller.saveState.wardrobe,
    boatVisible: controller.isBoatVisibleOnWater(),
    boatSeat: controller.boatSeat,
    boatHostSlot: controller.ridingHostSlot,
    seatSwapNonce: controller.seatSwapNonce,
    ownHousePlot: controller.ownHousePlot,
    insideHousePlot: controller.currentInsideHousePlot
  });

  let focusX = activeFocusPos.x;
  let focusY = skiff.locomotionMode === 'boating' ? 0 : activeFocusPos.y;
  let focusZ = activeFocusPos.z;
  if (
    controller.fishingState !== 'idle' &&
    controller.fishingState !== 'caught' &&
    controller.fishingState !== 'leaping'
  ) {
    focusX = THREE.MathUtils.lerp(activeFocusPos.x, controller.bobberPos.x, 0.24);
    focusZ = THREE.MathUtils.lerp(activeFocusPos.z, controller.bobberPos.z, 0.24);
  }

  const camFollowRate = Math.min(1, dt * (skiff.locomotionMode === 'boating' ? 3.8 : 5.6));
  camLookTarget.x += (focusX - camLookTarget.x) * camFollowRate;
  camLookTarget.y += (focusY - camLookTarget.y) * camFollowRate;
  camLookTarget.z += (focusZ - camLookTarget.z) * camFollowRate;

  // Dynamic Cinematic Action Zoom:
  // - Widens subtly when rowing briskly so you see open water ahead
  // - Gently frames closer when walking ashore or swimming so character footwork & strokes shine!
  // - Zooms in smoothly on Bite, Reeling & Catch Celebration for dramatic focus!
  let targetActionZoom = 1.0;
  if (controller.isIndoors) {
    targetActionZoom = 0.72;
  } else if (controller.fishingState === 'bite') {
    targetActionZoom = 0.88;
  } else if (controller.fishingState === 'reeling') {
    targetActionZoom = THREE.MathUtils.lerp(0.84, 0.74, controller.reelProgress);
  } else if (controller.fishingState === 'leaping' || controller.fishingState === 'caught') {
    targetActionZoom = 0.74;
  } else if (skiff.locomotionMode !== 'boating') {
    targetActionZoom = 0.86;
  } else if (skiff.oarActivity > 0.25) {
    targetActionZoom = 1.07;
  }

  currentUserZoom += (targetUserZoom - currentUserZoom) * Math.min(1, dt * 8.5);
  currentActionZoom += (targetActionZoom - currentActionZoom) * Math.min(1, dt * 3.8);
  currentOrbitYaw += (targetOrbitYaw - currentOrbitYaw) * Math.min(1, dt * 8.0);
  currentOrbitPitch += (targetOrbitPitch - currentOrbitPitch) * Math.min(1, dt * 8.0);

  const effectiveDist = BASE_CAM_DIST * currentUserZoom * currentActionZoom;
  const totalYaw = currentOrbitYaw;

  // Two-stage portrait framing:
  // - Medium close-up (`zoom < 0.72`) frames full body cleanly at ~21 deg street-level
  // - Extreme macro (`zoom -> 0.085`) glides lookAt smoothly up to exact eye/nose height (+1.02m) at ~11 deg eye-level!
  const closePortraitBlend = THREE.MathUtils.clamp((0.72 - currentUserZoom) / 0.44, 0, 1);
  const macroFaceBlend = THREE.MathUtils.clamp((0.28 - currentUserZoom) / 0.195, 0, 1);
  const baseChestLift = skiff.locomotionMode === 'boating' ? 0.50 : 0.58;
  const macroHeadLift = skiff.locomotionMode === 'boating' ? 0.86 : 1.02;
  const portraitLiftY =
    closePortraitBlend * THREE.MathUtils.lerp(baseChestLift, macroHeadLift, macroFaceBlend);
  const targetPortraitPitch = THREE.MathUtils.lerp(0.36, 0.19, macroFaceBlend);
  const effectivePitch = THREE.MathUtils.lerp(
    currentOrbitPitch,
    Math.min(currentOrbitPitch, targetPortraitPitch),
    closePortraitBlend * 0.90
  );

  const horizDist = Math.cos(effectivePitch) * effectiveDist;
  const vertDist = Math.sin(effectivePitch) * effectiveDist;
  const lookAtY = camLookTarget.y - 0.15 * (1 - closePortraitBlend) + portraitLiftY;
  const lookAtZ = camLookTarget.z - 0.6 * (1 - closePortraitBlend * 0.96);

  if (cameraViewMode === 'first') {
    const isBoat = skiff.locomotionMode === 'boating';
    const eyePos = skiff.getFirstPersonEyeWorldPos();
    const lookYaw = isBoat ? skiff.boatGroup.rotation.y + currentFpYaw : currentFpYaw;
    // On boat, feel the bow lifting UP with the boat's physical pitch!
    const boatPitchCue = isBoat ? -skiff.boatGroup.rotation.x * 0.55 : 0;
    const lookPitch = THREE.MathUtils.clamp(currentFpPitch + boatPitchCue, -1.32, 1.05);

    const dirX = Math.sin(lookYaw) * Math.cos(lookPitch);
    const dirY = Math.sin(lookPitch);
    const dirZ = Math.cos(lookYaw) * Math.cos(lookPitch);

    // Natural head-lean forward clearance when pitching steeply downward so chest, hands, legs & shoes
    // frame cleanly with ZERO hollow collar-hole view at the bottom of the screen!
    const downT = THREE.MathUtils.clamp((-lookPitch - 0.25) / 0.98, 0, 1);
    const horizFwdX = Math.sin(lookYaw);
    const horizFwdZ = Math.cos(lookYaw);
    desiredCamPos.set(
      eyePos.x + horizFwdX * (0.11 * downT),
      eyePos.y + 0.02 * downT,
      eyePos.z + horizFwdZ * (0.11 * downT)
    );
    finalLookPos.set(desiredCamPos.x + dirX * 12, desiredCamPos.y + dirY * 12, desiredCamPos.z + dirZ * 12);
  } else if (cameraViewMode === 'second') {
    const isBoat = skiff.locomotionMode === 'boating';
    currentSecondYawOffset += (targetSecondYawOffset - currentSecondYawOffset) * Math.min(1, dt * 9.0);
    currentSecondPitch += (targetSecondPitch - currentSecondPitch) * Math.min(1, dt * 9.0);
    currentSecondDist += (targetSecondDist - currentSecondDist) * Math.min(1, dt * 8.5);

    // On boat, smoothly track right in front of the bow; on foot, stay facing the character's front!
    const frontYaw = (isBoat ? skiff.boatGroup.rotation.y : secondBaseYaw) + currentSecondYawOffset;
    const secondHoriz = Math.cos(currentSecondPitch) * currentSecondDist;
    const secondVert = Math.sin(currentSecondPitch) * currentSecondDist;
    const targetY = isBoat ? 0.95 : activeFocusPos.y + 1.06;

    finalLookPos.set(activeFocusPos.x, targetY, activeFocusPos.z);
    desiredCamPos.set(
      activeFocusPos.x + Math.sin(frontYaw) * secondHoriz,
      Math.max(0.45, targetY + secondVert),
      activeFocusPos.z + Math.cos(frontYaw) * secondHoriz
    );
  } else {
    desiredCamPos.set(
      camLookTarget.x + Math.sin(totalYaw) * horizDist,
      lookAtY + vertDist,
      lookAtZ + Math.cos(totalYaw) * horizDist
    );
    finalLookPos.set(camLookTarget.x, lookAtY, lookAtZ);
  }

  // Smooth Cinematic Wardrobe Dressing-Room Camera (Image 2):
  // Zooms close to full-body eye-level & shifts lookAt right so the 3D character stands on the LEFT
  // while the sky-blue TỦ ĐỒ drawer floats cleanly on the RIGHT!
  const targetWdBlend = wardrobeDrawer.isOpen() ? 1 : 0;
  wardrobeCamBlend += (targetWdBlend - wardrobeCamBlend) * (1 - Math.exp(-7.5 * dt));
  if (wardrobeCamBlend > 0.002) {
    const charFrontYaw =
      (skiff.locomotionMode === 'boating' ? skiff.boatGroup.rotation.y : skiff.playerYaw) +
      wardrobeSpinOffset;
    const wdDist = skiff.locomotionMode === 'boating' ? 5.8 : 5.15;
    const wdPitch = 0.16;
    const wdHoriz = Math.cos(wdPitch) * wdDist;
    const wdVert = Math.sin(wdPitch) * wdDist;
    const charChestY =
      (skiff.locomotionMode === 'boating' ? 0.92 : activeFocusPos.y + 0.92);

    // Camera right vector shifts lookAt to the right so character frames cleanly on the LEFT!
    const rightX = Math.cos(charFrontYaw);
    const rightZ = -Math.sin(charFrontYaw);
    const sideShift = 0.78;

    wdLookPos.set(
      activeFocusPos.x + rightX * sideShift,
      charChestY,
      activeFocusPos.z + rightZ * sideShift
    );
    wdCamPos.set(
      wdLookPos.x + Math.sin(charFrontYaw) * wdHoriz,
      wdLookPos.y + wdVert,
      wdLookPos.z + Math.cos(charFrontYaw) * wdHoriz
    );

    desiredCamPos.lerp(wdCamPos, wardrobeCamBlend);
    finalLookPos.lerp(wdLookPos, wardrobeCamBlend);
  }

  // Hide ONLY local character head/hair/hat in 1st-person (torso, arms, hands, legs & shoes stay VISIBLE!)
  skiff.setFirstPersonHidden(cameraViewMode === 'first' && wardrobeCamBlend < 0.08);

  // Smooth FOV & near-plane adaptation per perspective mode (28.5° isometric 3rd, 68° immersive 1st, 44° selfie 2nd)
  const targetFov =
    wardrobeCamBlend > 0.08
      ? 28.5
      : cameraViewMode === 'first'
        ? 68.0
        : cameraViewMode === 'second'
          ? 44.0
          : 28.5;
  const targetNear = cameraViewMode === 'first' && wardrobeCamBlend < 0.08 ? 0.04 : 0.22;
  if (Math.abs(camera.fov - targetFov) > 0.05 || Math.abs(camera.near - targetNear) > 0.01) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 10.0);
    camera.near = targetNear;
    camera.updateProjectionMatrix();
  }

  if (cameraViewMode === 'first' && wardrobeCamBlend < 0.02) {
    camera.position.copy(desiredCamPos);
  } else {
    const camLerpRate = wardrobeCamBlend > 0.05 ? 9.5 : cameraViewMode === 'second' ? 9.5 : 5.8;
    camera.position.lerp(desiredCamPos, Math.min(1, dt * camLerpRate));
  }
  camera.lookAt(finalLookPos);

  // 1. Pre-render passes (wave simulation & 30Hz underwater refraction) with shadowMap.needsUpdate = false
  // so neither waveSim nor refractionPass can steal/corrupt the main shadow map!
  mapManager.preRenderActive(renderer, scene, camera, dt);

  // 2. Update shadow map ONCE cleanly for the main scene (AFTER pre-render passes!)
  renderer.shadowMap.needsUpdate = true;

  // 3. Always render through PostProcessor so water color/tone-mapping never flips dark!
  postProcessor.render();
}

animate();
