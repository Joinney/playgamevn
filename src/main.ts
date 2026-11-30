import * as THREE from 'three';
import './style.css';
import { Soundscape } from './audio/Soundscape';
import { FishingController } from './game/FishingController';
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
  0.22,
  260
);
camera.position.set(-1.4, 22.8, 21.4);

const waveSim = new WaveSimulation();
const vfx = new WaterVFX(scene);
const env = new CoveEnvironment(scene, vfx, waveSim);
const villaInterior = new VillaInteriorScene(scene);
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
  villaInterior
);
const ui = new UIManager(uiRoot, controller);

const indoorBgColor = new THREE.Color(0x252830);
controller.onMapTransition = (indoors: boolean, message: string) => {
  env.group.visible = !indoors;
  env.setOutdoorLightsVisible(!indoors);
  skiff.boatGroup.visible = !indoors;
  wildlife.group.visible = !indoors;
  vfx.group.visible = !indoors;
  villaInterior.setActive(indoors);

  // Snap camera focus cleanly to the new room / porch so camera doesn't pan across the whole lake!
  const focus = skiff.getActiveFocusWorldPos();
  camLookTarget.set(focus.x, focus.y, focus.z);
  if (message) {
    ui.showEnvironmentToast(message);
  }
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
  if (e.code === 'Equal' || e.code === 'NumpadAdd') {
    targetUserZoom = THREE.MathUtils.clamp(targetUserZoom * 0.88, MIN_ZOOM, MAX_ZOOM);
    return;
  }
  if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
    targetUserZoom = THREE.MathUtils.clamp(targetUserZoom * 1.14, MIN_ZOOM, MAX_ZOOM);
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

// Smooth User Scroll/Pinch Zoom + Optional Right-Drag Camera Orbit + Dynamic Action Zoom!
let targetUserZoom = 1.0;
let currentUserZoom = 1.0;
const MIN_ZOOM = 0.085; // Extreme face portrait & macro wildlife inspection view
const MAX_ZOOM = 2.55; // Grand panoramic view across the expanded multi-bay lake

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
    if (ui.isJournalOpen()) return;
    e.preventDefault();
    const zoomDelta = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY) * 0.0012, 0.14);
    targetUserZoom = THREE.MathUtils.clamp(targetUserZoom * (1 + zoomDelta), MIN_ZOOM, MAX_ZOOM);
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
      target.closest('#ui-root button, .journal-book, .replay-banner')
  );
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
    targetOrbitPitch = THREE.MathUtils.clamp(targetOrbitPitch + dy * 0.005, 0.15, 1.22);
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
      targetUserZoom = THREE.MathUtils.clamp(targetUserZoom * scale, MIN_ZOOM, MAX_ZOOM);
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

const camLookTarget = new THREE.Vector3(0.35, 0, 1.35);
const desiredCamPos = new THREE.Vector3();
let currentActionZoom = 0.72;
const BASE_CAM_DIST = 30.8;

// Start the game with the player right inside their own luxury Ottervplay Villa!
controller.spawnInsideVilla(true);
camera.position.set(0.35, 16.2, 16.8);
camera.lookAt(0.35, 0, 1.35);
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

  const bowLanternPos = skiff.getBowLanternWorldPos();
  const activeFocusPos = skiff.getActiveFocusWorldPos();
  if (controller.isIndoors) {
    villaInterior.update(elapsed);
    (scene.background as THREE.Color).copy(indoorBgColor);
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) fog.density = 0;
  } else {
    env.update(dt, elapsed, bowLanternPos, activeFocusPos);
    wildlife.update(dt, elapsed, controller.tod, activeFocusPos);
    vfx.update(dt, elapsed);
  }

  const distWaterfall = Math.hypot(
    activeFocusPos.x - 27.3,
    activeFocusPos.z + 20.6
  );
  const wfProx = controller.isIndoors ? 0 : THREE.MathUtils.clamp(1 - distWaterfall / 38, 0, 1);
  sound.updateAmbience(dt, controller.tod, controller.isIndoors ? 'clear' : controller.weather, wfProx);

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

  // 1. Step GPU 2D Shallow-Water Wave PDE Simulation (paused while indoors!)
  if (!controller.isIndoors) {
    waveSim.step(renderer, dt);
  }

  // 2. Update Shadow Map every frame (at 1536x1536) + full-rate Underwater Refraction Pass
  //    so sunLight.position and shadow.matrix stay 100% synced (ZERO shadow strobing on character!)
  renderer.shadowMap.needsUpdate = true;
  if (!controller.isIndoors) {
    env.renderRefractionPass(renderer, scene, camera);
  }

  // 3. Render Main Scene + Post-Processing (1/3-res Bloom + Fast Early-Out Diorama Lens)
  postProcessor.render();
}

animate();
