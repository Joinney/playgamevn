import * as THREE from 'three';
import './style.css';
import { Soundscape } from './audio/Soundscape';
import { MapSceneManager, GameMapId } from './core/MapSceneManager';
import { FishingController } from './game/FishingController';
import { TopoTownMapScene } from './maps/TopoTownMapScene';
import { UIManager } from './ui/UIManager';
import { CoveEnvironment } from './world/CoveEnvironment';
import { CovePostProcessor } from './world/PostProcessing';
import { SkiffAndAngler } from './world/SkiffAndAngler';
import { VillaInteriorScene } from './world/VillaInteriorScene';
import { WaterVFX } from './world/WaterVFX';
import { WaveSimulation } from './world/WaveSimulation';
import { WildlifeAndFish } from './world/WildlifeAndFish';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

const MAX_DPR = 1.25;
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false, // Handled by HalfFloat 2x MSAA EffectComposer renderTarget!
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
  0.28,
  3800
);
camera.position.set(-1.4, 22.8, 21.4);

const waveSim = new WaveSimulation();
const vfx = new WaterVFX(scene);
const env = new CoveEnvironment(scene, vfx, waveSim);
const villaInterior = new VillaInteriorScene(scene);
// Liên Sơn map is parked on standby (lazy-loaded only if ever opened via KeyG — 0 startup cost!)
const topoTown = new TopoTownMapScene(scene);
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
  topoTown
);
const ui = new UIManager(uiRoot, controller);

const indoorBgColor = new THREE.Color(0x252830);
const topoSkyColor = new THREE.Color(0x8ecae6);
const mapManager = new MapSceneManager();

mapManager.registerMap({
  id: 'outdoor-cove',
  onEnter: () => {
    env.group.visible = true;
    env.setOutdoorLightsVisible(true);
    skiff.boatGroup.visible = true;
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
    env.renderRefractionPass(r, s, c);
  }
});

mapManager.registerMap({
  id: 'villa-interior',
  onEnter: () => {
    villaInterior.setActive(true);
    (scene.background as THREE.Color).copy(indoorBgColor);
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) fog.density = 0;
  },
  onExit: () => {
    villaInterior.setActive(false);
  },
  onUpdate: (dt, elapsed) => {
    villaInterior.update(elapsed);
    (scene.background as THREE.Color).copy(indoorBgColor);
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) fog.density = 0;
    sound.updateAmbience(dt, controller.tod, 'clear', 0);
  }
});

mapManager.registerMap({
  id: 'topo-town',
  onEnter: () => {
    topoTown.setActive(true);
    (scene.background as THREE.Color).copy(topoSkyColor);
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) {
      fog.color.copy(topoSkyColor);
      fog.density = 0.0022;
    }
  },
  onExit: () => {
    topoTown.setActive(false);
  },
  onUpdate: (dt, elapsed) => {
    const activeFocusPos = controller.getCameraFocusWorldPos();
    topoTown.update(elapsed, activeFocusPos, camera.position);
    (scene.background as THREE.Color).copy(topoSkyColor);
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) {
      fog.color.copy(topoSkyColor);
      // Ease fog density down when zooming far out so the full 1.3km town stays crisp!
      const overviewT = THREE.MathUtils.clamp((currentUserZoom - 1.2) / 8.0, 0, 1);
      fog.density = THREE.MathUtils.lerp(0.0012, 0.00018, overviewT);
    }
    sound.updateAmbience(dt, controller.tod, 'clear', 0);
  }
});

// Floating Map-Builder & Character Toggle Bar (quick mouse access alongside G & P hotkeys)
const mapToolbar = document.createElement('div');
mapToolbar.style.cssText =
  'position:fixed;top:14px;left:50%;transform:translateX(-50%);display:flex;gap:8px;z-index:850;pointer-events:auto;font-family:system-ui,-apple-system,Segoe UI,sans-serif;';

const btnStyle =
  'padding:7px 14px;border-radius:999px;border:1px solid rgba(255,255,255,0.35);background:rgba(18,28,42,0.78);color:#fff;font-size:13px;font-weight:600;cursor:pointer;backdrop-filter:blur(8px);box-shadow:0 4px 14px rgba(0,0,0,0.28);transition:transform 120ms ease,background 160ms ease;';

const mapSwitchBtn = document.createElement('button');
mapSwitchBtn.type = 'button';
mapSwitchBtn.style.cssText = btnStyle;

const charToggleBtn = document.createElement('button');
charToggleBtn.type = 'button';
charToggleBtn.style.cssText = btnStyle;

function syncMapToolbar(): void {
  const inTown = controller.activeMap === 'topo-town';
  // Hide the map-builder toolbar during normal Fishing Cove & Villa gameplay so the UI stays clean!
  mapToolbar.style.display = inTown ? 'flex' : 'none';
  const charOn = controller.isCharacterVisible();
  mapSwitchBtn.textContent = inTown ? '🎣 Về Hồ Câu (G)' : '🗺️ Map Liên Sơn (G)';
  charToggleBtn.textContent = charOn ? '👁️ Ẩn Nhân Vật · Xem Map (P)' : '👤 Hiện Nhân Vật (P)';
  charToggleBtn.style.background = charOn
    ? 'rgba(22, 101, 52, 0.86)'
    : 'rgba(18, 28, 42, 0.80)';
}

mapSwitchBtn.addEventListener('click', () => {
  mapSwitchBtn.blur();
  void controller.toggleTopoTownMap();
});

charToggleBtn.addEventListener('click', () => {
  charToggleBtn.blur();
  const msg = controller.toggleCharacterVisibility();
  syncMapToolbar();
  ui.showEnvironmentToast(msg);
});

mapToolbar.appendChild(mapSwitchBtn);
mapToolbar.appendChild(charToggleBtn);
document.body.appendChild(mapToolbar);

// Start in the Outdoor Cove map (persistent character is created ONCE and never recreated across map switches!)
mapManager.switchMap('outdoor-cove', false);
syncMapToolbar();

controller.onMapTransition = (mapId: GameMapId, message: string) => {
  mapManager.switchMap(mapId, true);
  targetUserZoom = THREE.MathUtils.clamp(targetUserZoom, MIN_ZOOM, getMaxZoom());
  // Snap camera focus cleanly to the active focus (persistent character or free map camera)
  const focus = controller.getCameraFocusWorldPos();
  camLookTarget.set(focus.x, focus.y, focus.z);
  syncMapToolbar();
  ui.showEnvironmentToast(message);
};

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyJ') {
    ui.toggleJournal();
    return;
  }
  if (e.code === 'KeyC' || e.code === 'KeyO') {
    ui.toggleWardrobe();
    return;
  }
  if (e.code === 'Escape' && ui.isWardrobeOpen()) {
    ui.toggleWardrobe(false);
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
    return;
  }
  if (e.code === 'KeyV') {
    const w = controller.toggleWeather();
    ui.showEnvironmentToast(w === 'rain' ? 'Gentle Rain' : 'Clear Skies');
    return;
  }
  if (e.code === 'KeyM') {
    controller.toggleMute();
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
      const msg = controller.toggleSit();
      if (msg) ui.showEnvironmentToast(msg);
    }
    return;
  }
  if (e.code === 'KeyG') {
    if (!ui.isJournalOpen()) {
      void controller.toggleTopoTownMap();
    }
    return;
  }
  if (e.code === 'KeyP') {
    if (!ui.isJournalOpen()) {
      const msg = controller.toggleCharacterVisibility();
      syncMapToolbar();
      ui.showEnvironmentToast(msg);
    }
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
  if (e.code === 'Digit0' || e.code === 'KeyR') {
    targetUserZoom = 1.0;
    targetOrbitYaw = 0.0;
    targetOrbitPitch = 0.81;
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
  panDragging = false;
});

// Smooth User Scroll/Pinch Zoom + Optional Right-Drag Camera Orbit + Dynamic Action Zoom!
let targetUserZoom = 1.0;
let currentUserZoom = 1.0;
const MIN_ZOOM = 0.085; // Extreme face portrait & macro wildlife inspection view
function getMaxZoom(): number {
  if (controller.activeMap === 'topo-town') return 44.0; // Full 2.4km bird's-eye overview of a1 + a2 + a3 + a4
  if (controller.activeMap === 'villa-interior') return 2.2;
  return 4.8; // Grand panoramic view across the entire lake, waterfall & village
}

let targetOrbitYaw = 0.0;
let currentOrbitYaw = 0.0;
let targetOrbitPitch = 0.81; // ~46.5 deg isometric elevation
let currentOrbitPitch = 0.81;
let orbitDragging = false;
let panDragging = false;
let lastOrbitX = 0;
let lastOrbitY = 0;
let lastPanX = 0;
let lastPanY = 0;
let activePinchDist = 0;

window.addEventListener(
  'wheel',
  (e) => {
    if (ui.isJournalOpen()) return;
    e.preventDefault();
    const zoomDelta = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY) * 0.0014, 0.18);
    targetUserZoom = THREE.MathUtils.clamp(targetUserZoom * (1 + zoomDelta), MIN_ZOOM, getMaxZoom());
  },
  { passive: false }
);

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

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
        mapToolbar.contains(target))
  );
  if (!isUIClick && !ui.isJournalOpen() && !controller.isCharacterVisible()) {
    panDragging = true;
    lastPanX = e.clientX;
    lastPanY = e.clientY;
    return;
  }
  const ndcX = (e.clientX / window.innerWidth) * 2 - 1;
  const ndcY = -(e.clientY / window.innerHeight) * 2 + 1;
  controller.onPointerDown(ndcX, ndcY, isUIClick || ui.isJournalOpen());
});

window.addEventListener('pointermove', (e) => {
  if (orbitDragging) {
    const dx = e.clientX - lastOrbitX;
    const dy = e.clientY - lastOrbitY;
    lastOrbitX = e.clientX;
    lastOrbitY = e.clientY;
    targetOrbitYaw -= dx * 0.0065;
    targetOrbitPitch = THREE.MathUtils.clamp(targetOrbitPitch + dy * 0.005, 0.15, 1.48);
  } else if (panDragging) {
    const dx = e.clientX - lastPanX;
    const dy = e.clientY - lastPanY;
    lastPanX = e.clientX;
    lastPanY = e.clientY;
    controller.panFreeMapCamera(dx, dy);
  }
  const ndcX = (e.clientX / window.innerWidth) * 2 - 1;
  const ndcY = -(e.clientY / window.innerHeight) * 2 + 1;
  controller.onPointerMove(ndcX, ndcY);
});

window.addEventListener('pointerup', (e) => {
  if (e.button === 2 || e.button === 1) {
    orbitDragging = false;
    return;
  }
  panDragging = false;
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

let activeDprScale = 1.0;

function applyViewportResolution(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.max(0.75, Math.min(window.devicePixelRatio, MAX_DPR) * activeDprScale);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  env.setSize(w, h, dpr);
  postProcessor.setSize(w, h, dpr);
}

window.addEventListener('resize', applyViewportResolution);

const camLookTarget = new THREE.Vector3(-1.4, 0, 0.8);
const desiredCamPos = new THREE.Vector3();
let currentActionZoom = 1.0;
const BASE_CAM_DIST = 30.8;
const clock = new THREE.Clock();
let perfFrameCount = 0;
let perfTimeAccum = 0;
let frameCounter = 0;

function animate(): void {
  requestAnimationFrame(animate);
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  const elapsed = clock.elapsedTime;
  frameCounter++;

  // Automatic Dynamic Resolution Governor: keeps integrated/laptop GPUs silky smooth at 60 FPS!
  if (rawDt < 0.25) {
    perfFrameCount++;
    perfTimeAccum += rawDt;
    if (perfTimeAccum >= 1.2) {
      const avgFps = perfFrameCount / perfTimeAccum;
      perfFrameCount = 0;
      perfTimeAccum = 0;
      if (avgFps < 48 && activeDprScale > 0.72) {
        activeDprScale = Math.max(0.72, activeDprScale - 0.12);
        applyViewportResolution();
      } else if (avgFps > 58 && activeDprScale < 1.0) {
        activeDprScale = Math.min(1.0, activeDprScale + 0.06);
        applyViewportResolution();
      }
    }
  }

  controller.update(dt, elapsed, ui.isJournalOpen());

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

  const activeFocusPos = controller.getCameraFocusWorldPos();
  mapManager.updateActive(dt, elapsed);

  let focusX = activeFocusPos.x;
  let focusY =
    !controller.isCharacterVisible() || skiff.locomotionMode === 'boating' ? 0 : activeFocusPos.y;
  let focusZ = activeFocusPos.z;
  if (
    controller.isCharacterVisible() &&
    controller.fishingState !== 'idle' &&
    controller.fishingState !== 'caught' &&
    controller.fishingState !== 'leaping'
  ) {
    focusX = THREE.MathUtils.lerp(activeFocusPos.x, controller.bobberPos.x, 0.24);
    focusZ = THREE.MathUtils.lerp(activeFocusPos.z, controller.bobberPos.z, 0.24);
  }

  const camFollowRate = Math.min(
    1,
    dt * (!controller.isCharacterVisible() ? 10.5 : skiff.locomotionMode === 'boating' ? 3.8 : 5.6)
  );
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
  const showcaseAzimuth =
    controller.mode === 'showcase' ? Math.sin(elapsed * 0.18) * 0.12 : 0;
  const totalYaw = currentOrbitYaw + showcaseAzimuth;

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

  desiredCamPos.set(
    camLookTarget.x + Math.sin(totalYaw) * horizDist,
    lookAtY + vertDist,
    lookAtZ + Math.cos(totalYaw) * horizDist
  );
  camera.position.lerp(desiredCamPos, Math.min(1, dt * 5.8));
  camera.lookAt(camLookTarget.x, lookAtY, lookAtZ);

  // Update Shadow Map every frame + active map pre-render passes (wave sim & refraction for outdoor map)
  renderer.shadowMap.needsUpdate = true;
  mapManager.preRenderActive(renderer, scene, camera, dt);

  // 3. Render Main Scene + Post-Processing (1/3-res Bloom + Fast Early-Out Diorama Lens)
  postProcessor.render();
}

animate();
