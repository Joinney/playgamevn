import * as THREE from 'three';

export type GameMapId = 'outdoor-cove' | 'villa-interior' | 'farm-world' | 'farm-interior' | 'city-world';

export interface ManagedGameMap {
  id: GameMapId;
  /** Called once when switching INTO this map (enables world group, lights, background). */
  onEnter: () => void;
  /** Called once when switching OUT of this map (hides world group & lights so 0 GPU cost). */
  onExit: () => void;
  /** Called every frame ONLY while this map is active. */
  onUpdate: (dt: number, elapsed: number) => void;
  /** Optional extra GPU render passes (e.g., outdoor wave sim & water refraction). */
  onPreRender?: (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, dt: number) => void;
}

/**
 * Clean, extensible Scene / Map Manager (`src/core/MapSceneManager.ts`).
 * Keeps the 3D Player Character (`SkiffAndAngler` + `MessengerSkinnedPlayer`) 100% PERSISTENT
 * in memory across all map/scene transitions — switching maps NEVER recreates or reloads the character!
 * Also renders a silky-smooth 200ms screen fade pulse on map switches.
 */
export class MapSceneManager {
  private readonly maps = new Map<GameMapId, ManagedGameMap>();
  private activeMapId: GameMapId | null = null;
  private fadeOverlay: HTMLDivElement;
  private fadeTimer: number | null = null;

  constructor() {
    this.fadeOverlay = document.createElement('div');
    this.fadeOverlay.className = 'map-fade-overlay';
    this.fadeOverlay.style.cssText =
      'position:fixed;inset:0;background:#14161c;opacity:0;pointer-events:none;z-index:999;transition:opacity 180ms ease-out;';
    document.body.appendChild(this.fadeOverlay);
  }

  public registerMap(map: ManagedGameMap): void {
    this.maps.set(map.id, map);
  }

  public getActiveMapId(): GameMapId | null {
    return this.activeMapId;
  }

  public switchMap(targetId: GameMapId, withFade = true): void {
    const nextMap = this.maps.get(targetId);
    if (!nextMap) {
      console.warn(`MapSceneManager: unknown map "${targetId}"`);
      return;
    }

    if (this.activeMapId && this.activeMapId !== targetId) {
      this.maps.get(this.activeMapId)?.onExit();
    }

    this.activeMapId = targetId;
    nextMap.onEnter();

    if (withFade) {
      if (this.fadeTimer !== null) {
        window.clearTimeout(this.fadeTimer);
      }
      this.fadeOverlay.style.transition = 'none';
      this.fadeOverlay.style.opacity = '0.55';
      // Force layout flush then fade cleanly to 0
      void this.fadeOverlay.offsetHeight;
      this.fadeOverlay.style.transition = 'opacity 220ms ease-out';
      this.fadeOverlay.style.opacity = '0';
      this.fadeTimer = window.setTimeout(() => {
        this.fadeTimer = null;
      }, 240);
    }
  }

  public updateActive(dt: number, elapsed: number): void {
    if (!this.activeMapId) return;
    this.maps.get(this.activeMapId)?.onUpdate(dt, elapsed);
  }

  public preRenderActive(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    dt: number
  ): void {
    if (!this.activeMapId) return;
    this.maps.get(this.activeMapId)?.onPreRender?.(renderer, scene, camera, dt);
  }
}
