import * as THREE from 'three';
import './style.css';
import { Soundscape } from './audio/Soundscape';
import { FishingController } from './game/FishingController';
import { UIManager } from './ui/UIManager';
import { CoveEnvironment } from './world/CoveEnvironment';
import { CovePostProcessor } from './world/PostProcessing';
import { SkiffAndAngler } from './world/SkiffAndAngler';
import { WaterVFX } from './world/WaterVFX';
import { WaveSimulation } from './world/WaveSimulation';
import { WildlifeAndFish } from './world/WildlifeAndFish';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;

const scene = new THREE.Scene();

// Telephoto isometric-feel camera (28 deg FOV) matching the clean parallel lines of https://fishing-3d.pages.dev/!
const camera = new THREE.PerspectiveCamera(
  28.5,
  window.innerWidth / window.innerHeight,
  1.0,
  260
);
camera.position.set(-1.4, 22.8, 21.4);

const waveSim = new WaveSimulation();
const vfx = new WaterVFX(scene);
const env = new CoveEnvironment(scene, vfx, waveSim);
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
  sound
);
const ui = new UIManager(uiRoot, controller);

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyJ') {
    ui.toggleJournal();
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
const MIN_ZOOM = 0.42; // Close-up macro view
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
    targetOrbitPitch = THREE.MathUtils.clamp(targetOrbitPitch + dy * 0.005, 0.42, 1.22);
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

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio, 2);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  env.setSize(w, h, dpr);
  postProcessor.setSize(w, h);
});

const camLookTarget = new THREE.Vector3(-1.4, 0, 0.8);
const desiredCamPos = new THREE.Vector3();
let currentActionZoom = 1.0;
const BASE_CAM_DIST = 30.8;
const clock = new THREE.Clock();

function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  controller.update(dt, elapsed, ui.isJournalOpen());

  const lanternStrength =
    controller.tod === 'starlight'
      ? 2.55
      : controller.tod === 'golden'
        ? 1.8
        : controller.tod === 'dawn'
          ? 1.35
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
  env.update(dt, elapsed, bowLanternPos);
  wildlife.update(dt, elapsed, controller.tod);
  vfx.update(dt, elapsed);

  const distWaterfall = Math.hypot(
    skiff.boatGroup.position.x - 27.3,
    skiff.boatGroup.position.z + 20.6
  );
  const wfProx = THREE.MathUtils.clamp(1 - distWaterfall / 38, 0, 1);
  sound.updateAmbience(dt, controller.tod, controller.weather, wfProx);

  const boatPos = skiff.boatGroup.position;
  let focusX = boatPos.x;
  let focusZ = boatPos.z;
  if (
    controller.fishingState !== 'idle' &&
    controller.fishingState !== 'caught' &&
    controller.fishingState !== 'leaping'
  ) {
    focusX = THREE.MathUtils.lerp(boatPos.x, controller.bobberPos.x, 0.24);
    focusZ = THREE.MathUtils.lerp(boatPos.z, controller.bobberPos.z, 0.24);
  }

  camLookTarget.x += (focusX - camLookTarget.x) * Math.min(1, dt * 3.8);
  camLookTarget.z += (focusZ - camLookTarget.z) * Math.min(1, dt * 3.8);

  // Dynamic Cinematic Action Zoom:
  // - Widens subtly when rowing briskly so you see open water ahead
  // - Zooms in smoothly on Bite, Reeling & Catch Celebration for dramatic focus!
  let targetActionZoom = 1.0;
  if (controller.fishingState === 'bite') {
    targetActionZoom = 0.88;
  } else if (controller.fishingState === 'reeling') {
    targetActionZoom = THREE.MathUtils.lerp(0.84, 0.74, controller.reelProgress);
  } else if (controller.fishingState === 'leaping' || controller.fishingState === 'caught') {
    targetActionZoom = 0.74;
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

  const horizDist = Math.cos(currentOrbitPitch) * effectiveDist;
  const vertDist = Math.sin(currentOrbitPitch) * effectiveDist;

  desiredCamPos.set(
    camLookTarget.x + Math.sin(totalYaw) * horizDist,
    vertDist,
    camLookTarget.z + Math.cos(totalYaw) * horizDist
  );
  camera.position.lerp(desiredCamPos, Math.min(1, dt * 5.2));
  camera.lookAt(camLookTarget.x, -0.15, camLookTarget.z - 0.6);

  // 1. Step GPU 2D Shallow-Water Wave PDE Simulation
  waveSim.step(renderer, dt);

  // 2. Render Underwater Refraction + Depth Pass
  env.renderRefractionPass(renderer, scene, camera);

  // 3. Render Main Scene + Post-Processing (Bloom + Diorama Lens)
  postProcessor.render();
}

animate();
