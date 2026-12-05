import * as THREE from 'three';
import { GameMapId } from '../core/MapSceneManager';
import { FishingPhase, LocomotionMode, SkiffColorwayId, WardrobeSelection } from '../types';
import { SkiffAndAngler } from '../world/SkiffAndAngler';
import { WaterVFX } from '../world/WaterVFX';
import { WaveSimulation } from '../world/WaveSimulation';
import { RemotePlayerState } from './MultiplayerClient';

interface RemoteAvatarEntity {
  id: string;
  root: THREE.Group;
  skiff: SkiffAndAngler;
  nameSprite: THREE.Sprite;
  chatSprite: THREE.Sprite;
  chatExpireAt: number;
  bobberVec: THREE.Vector3;
  lastName: string;
  lastColorway: SkiffColorwayId;
  lastWardrobeKey: string;
  // Pre-allocated Three.js Vector3 & Quaternion buffers for silky 60 FPS lerp/slerp interpolation (0 GC!)
  curBoatPos: THREE.Vector3;
  targetBoatPos: THREE.Vector3;
  curBoatQuat: THREE.Quaternion;
  targetBoatQuat: THREE.Quaternion;
  curPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  curQuat: THREE.Quaternion;
  targetQuat: THREE.Quaternion;
  curOarPhase: number;
  curOarActivity: number;
  curLocoPhase: number;
  curLocoSpeed: number;
  // Velocity dead-reckoning for smooth 60FPS glide across 20Hz binary packets
  lastNetBoatX: number;
  lastNetBoatZ: number;
  lastNetX: number;
  lastNetZ: number;
  lastNetTs: number;
  velBoatX: number;
  velBoatZ: number;
  velX: number;
  velZ: number;
  shadowEnabled: boolean;
  // Water VFX & refraction tracking so remote players produce live waves, splashes & underwater bodies!
  prevMode: LocomotionMode;
  prevFishingState: FishingPhase;
  rippleTimer: number;
  refractionSavedVisible?: { root: boolean; boat: boolean; name: boolean; chat: boolean };
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);
const TEMP_EULER = new THREE.Euler(0, 0, 0, 'YXZ');

function makeTextPillTexture(
  text: string,
  bgColor: string,
  borderColor: string,
  textColor = '#ffffff'
): { texture: THREE.CanvasTexture; aspect: number } {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const fontSize = 28;
  ctx.font = `700 ${fontSize}px "Segoe UI", system-ui, sans-serif`;
  const textW = Math.ceil(ctx.measureText(text).width);

  const padX = 20;
  const padY = 10;
  const w = Math.max(88, textW + padX * 2);
  const h = fontSize + padY * 2;
  canvas.width = w;
  canvas.height = h;

  const r = h * 0.46;
  ctx.beginPath();
  ctx.moveTo(r, 2);
  ctx.lineTo(w - r, 2);
  ctx.quadraticCurveTo(w - 2, 2, w - 2, r);
  ctx.lineTo(w - 2, h - r);
  ctx.quadraticCurveTo(w - 2, h - 2, w - r, h - 2);
  ctx.lineTo(r, h - 2);
  ctx.quadraticCurveTo(2, h - 2, 2, h - r);
  ctx.lineTo(2, r);
  ctx.quadraticCurveTo(2, 2, r, 2);
  ctx.closePath();

  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  ctx.font = `700 ${fontSize}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, aspect: w / h };
}

/**
 * Renders all remote online players smoothly at 60 FPS using the REAL full-detail
 * `SkiffAndAngler` (curved wooden skiff, white gunwales, lantern, oars, rod & Draco skinned character
 * with backward red cap & VDT shirt) plus floating Vietnamese name tags and chat bubbles!
 */
export class RemotePlayerManager {
  public readonly group = new THREE.Group();
  private entities = new Map<string, RemoteAvatarEntity>();

  private vfx?: WaterVFX;
  private waveSim?: WaveSimulation;

  constructor(scene: THREE.Scene, vfx?: WaterVFX, waveSim?: WaveSimulation) {
    this.group.name = 'RemotePlayerManager';
    this.vfx = vfx;
    this.waveSim = waveSim;
    scene.add(this.group);
  }

  /**
   * During the underwater refraction pass, keep swimming/wading remote players visible
   * (while hiding their boats & floating name tags) so you see their underwater bodies
   * and kicking legs through the clear lake water — 100% identical to your own character!
   */
  public setRefractionPassMode(active: boolean): void {
    for (const ent of this.entities.values()) {
      if (active) {
        const inWater =
          ent.root.visible &&
          (ent.skiff.locomotionMode === 'swimming' || ent.skiff.locomotionMode === 'wading');
        ent.refractionSavedVisible = {
          root: ent.root.visible,
          boat: ent.skiff.boatGroup.visible,
          name: ent.nameSprite.visible,
          chat: ent.chatSprite.visible
        };
        if (inWater) {
          ent.skiff.boatGroup.visible = false;
          ent.nameSprite.visible = false;
          ent.chatSprite.visible = false;
        } else {
          ent.root.visible = false;
        }
      } else if (ent.refractionSavedVisible) {
        ent.root.visible = ent.refractionSavedVisible.root;
        ent.skiff.boatGroup.visible = ent.refractionSavedVisible.boat;
        ent.nameSprite.visible = ent.refractionSavedVisible.name;
        ent.chatSprite.visible = ent.refractionSavedVisible.chat;
        ent.refractionSavedVisible = undefined;
      }
    }
  }

  public removePlayer(id: string): void {
    const ent = this.entities.get(id);
    if (!ent) return;
    this.group.remove(ent.root);
    ent.nameSprite.material.map?.dispose();
    ent.nameSprite.material.dispose();
    ent.chatSprite.material.map?.dispose();
    ent.chatSprite.material.dispose();
    this.entities.delete(id);
  }

  public getRemoteBoatTransform(playerId: string): {
    boatGroup: THREE.Group;
    speedNorm: number;
  } | null {
    const ent = this.entities.get(playerId);
    if (!ent || !ent.root.visible) return null;
    const spd = Math.hypot(ent.velBoatX, ent.velBoatZ);
    return {
      boatGroup: ent.skiff.boatGroup,
      speedNorm: THREE.MathUtils.clamp(spd / 8.0, 0, 1)
    };
  }

  public showChatBubble(playerId: string, text: string): void {
    const ent = this.entities.get(playerId);
    if (!ent) return;
    const { texture, aspect } = makeTextPillTexture(
      text.slice(0, 48),
      'rgba(255, 255, 255, 0.94)',
      '#38bdf8',
      '#0f172a'
    );
    ent.chatSprite.material.map?.dispose();
    ent.chatSprite.material.map = texture;
    ent.chatSprite.material.needsUpdate = true;
    const h = 0.42;
    ent.chatSprite.scale.set(h * aspect, h, 1);
    ent.chatSprite.visible = true;
    ent.chatExpireAt = performance.now() + 5500;
  }

  private getOrCreateEntity(state: RemotePlayerState): RemoteAvatarEntity {
    const existing = this.entities.get(state.id);
    if (existing) return existing;

    const root = new THREE.Group();
    // Full-detail SkiffAndAngler (`isRemote = true` disables duplicate PointLights for 60 FPS!)
    const skiff = new SkiffAndAngler(root, true);
    skiff.setColorway(state.colorway);
    skiff.setWardrobe(state.wardrobe);
    skiff.boatGroup.position.set(state.boatX, 0.04, state.boatZ);
    skiff.boatGroup.rotation.y = state.boatYaw;
    skiff.setLocomotionMode(state.locomotionMode, state.x, state.y, state.z, state.yaw);

    const { texture, aspect } = makeTextPillTexture(
      state.name,
      'rgba(15, 23, 42, 0.84)',
      'rgba(255, 255, 255, 0.55)',
      '#ffffff'
    );
    const nameMat = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false
    });
    const nameSprite = new THREE.Sprite(nameMat);
    const nameH = 0.34;
    nameSprite.scale.set(nameH * aspect, nameH, 1);
    nameSprite.renderOrder = 30;
    root.add(nameSprite);

    const chatMat = new THREE.SpriteMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false
    });
    const chatSprite = new THREE.Sprite(chatMat);
    chatSprite.visible = false;
    chatSprite.renderOrder = 32;
    root.add(chatSprite);

    this.group.add(root);

    const ent: RemoteAvatarEntity = {
      id: state.id,
      root,
      skiff,
      nameSprite,
      chatSprite,
      chatExpireAt: 0,
      bobberVec: new THREE.Vector3(state.bobberX, 0.02, state.bobberZ),
      lastName: state.name,
      lastColorway: state.colorway,
      lastWardrobeKey: this.wardrobeKey(state.wardrobe),
      curBoatPos: new THREE.Vector3(state.boatX, 0, state.boatZ),
      targetBoatPos: new THREE.Vector3(state.boatX, 0, state.boatZ),
      curBoatQuat: new THREE.Quaternion().setFromAxisAngle(UP_AXIS, state.boatYaw),
      targetBoatQuat: new THREE.Quaternion().setFromAxisAngle(UP_AXIS, state.boatYaw),
      curPos: new THREE.Vector3(state.x, state.y, state.z),
      targetPos: new THREE.Vector3(state.x, state.y, state.z),
      curQuat: new THREE.Quaternion().setFromAxisAngle(UP_AXIS, state.yaw),
      targetQuat: new THREE.Quaternion().setFromAxisAngle(UP_AXIS, state.yaw),
      curOarPhase: state.oarPhase,
      curOarActivity: state.oarActivity,
      curLocoPhase: state.locoPhase,
      curLocoSpeed: state.locoSpeed,
      lastNetBoatX: state.boatX,
      lastNetBoatZ: state.boatZ,
      lastNetX: state.x,
      lastNetZ: state.z,
      lastNetTs: state.updatedAt,
      velBoatX: 0,
      velBoatZ: 0,
      velX: 0,
      velZ: 0,
      shadowEnabled: true,
      prevMode: state.locomotionMode,
      prevFishingState: state.fishingState,
      rippleTimer: 0
    };

    this.entities.set(state.id, ent);
    return ent;
  }

  private wardrobeKey(w: WardrobeSelection): string {
    return `${w.hairIndex}_${w.topIndex}_${w.bottomIndex}_${w.shoesIndex}_${w.hatIndex ?? 0}_${w.bagIndex ?? 0}_${w.eyeIndex ?? 0}_${w.headAccessoryIndex ?? 0}_${w.faceAccessoryIndex ?? 0}`;
  }

  public update(
    dt: number,
    elapsed: number,
    localMapId: GameMapId,
    remoteStates: Map<string, RemotePlayerState>,
    localFocusPos?: THREE.Vector3,
    localBoatInfo?: {
      selfSlot: number;
      boatGroup: THREE.Group;
      colorway: SkiffColorwayId;
      isBoating: boolean;
      boatSeat: 'driver' | 'passenger';
      ridingHostSlot: number;
      boatVisible?: boolean;
    },
    localInsideHousePlot = 0
  ): void {
    const now = performance.now();

    for (const id of this.entities.keys()) {
      if (!remoteStates.has(id)) {
        this.removePlayer(id);
      }
    }

    // Silky 60 FPS frame-rate-independent Three.js Vector3.lerp & Quaternion.slerp for 20Hz binary packets
    const posAlpha = 1 - Math.exp(-16.0 * dt);
    const rotAlpha = 1 - Math.exp(-15.0 * dt);
    const nowMs = Date.now();

    // Quick slot -> RemotePlayerState lookup so 3rd-party spectators resolve any remote host boat's colorway & driver!
    const remoteBySlot = new Map<number, RemotePlayerState>();
    for (const s of remoteStates.values()) {
      if (s.slot && s.slot > 0) {
        remoteBySlot.set(s.slot, s);
      }
    }

    const findRemoteHullOwnerForBoat = (
      ownerSlot: number,
      excludeId: string,
      allowParkedHostFallback: boolean
    ): RemoteAvatarEntity | null => {
      if (ownerSlot <= 0) return null;
      // 1. Prefer another remote player actively driving this exact boat on the same map
      for (const s of remoteStates.values()) {
        if (s.id === excludeId || s.mapId !== localMapId || s.locomotionMode !== 'boating') continue;
        const onSameBoat =
          (s.slot === ownerSlot && (s.boatHostSlot ?? 0) === 0) ||
          s.boatHostSlot === ownerSlot;
        if (onSameBoat && (s.boatSeat ?? 'driver') === 'driver') {
          return this.entities.get(s.id) ?? null;
        }
      }
      // 2. For guests riding a host's boat when nobody is in the driver seat (e.g. host parked on shore
      //    or mid-swap), fall back to the host ONLY if the host is a DIFFERENT player with a visible boat!
      if (allowParkedHostFallback) {
        const hostState = remoteBySlot.get(ownerSlot);
        if (
          hostState &&
          hostState.id !== excludeId &&
          hostState.mapId === localMapId &&
          (hostState.boatHostSlot ?? 0) === 0 &&
          (hostState.locomotionMode === 'boating' || Boolean(hostState.boatVisible))
        ) {
          return this.entities.get(hostState.id) ?? null;
        }
      }
      return null;
    };

    // Update drivers/on-foot hosts FIRST (0), host passengers SECOND (1), guest passengers THIRD (2)
    // so every locked remote passenger copies exact current-frame transforms (0-frame lag!)
    const orderedStates = Array.from(remoteStates.values()).sort((a, b) => {
      const aScore =
        a.locomotionMode === 'boating' && a.boatSeat === 'passenger'
          ? (a.boatHostSlot ?? 0) > 0
            ? 2
            : 1
          : 0;
      const bScore =
        b.locomotionMode === 'boating' && b.boatSeat === 'passenger'
          ? (b.boatHostSlot ?? 0) > 0
            ? 2
            : 1
          : 0;
      return aScore - bScore;
    });

    for (const state of orderedStates) {
      const ent = this.getOrCreateEntity(state);

      // Shared multiplayer visibility:
      // - villa-interior: show friends inside the EXACT same house plot
      // - farm-world (/nongtrai): show all friends currently inside the Farm World!
      // - outdoor-cove: show all friends outdoors on the lake/village!
      const sameMap =
        localMapId === 'villa-interior'
          ? state.mapId === 'villa-interior' &&
            localInsideHousePlot > 0 &&
            (state.insideHousePlot ?? 0) === localInsideHousePlot
          : state.mapId === localMapId;
      ent.root.visible = sameMap;
      if (!sameMap) continue;

      // Update smoothed velocity estimate whenever a fresh network packet arrives
      if (state.updatedAt > ent.lastNetTs) {
        const netDt = THREE.MathUtils.clamp((state.updatedAt - ent.lastNetTs) / 1000, 0.03, 0.4);
        const rawBoatVx = THREE.MathUtils.clamp((state.boatX - ent.lastNetBoatX) / netDt, -9, 9);
        const rawBoatVz = THREE.MathUtils.clamp((state.boatZ - ent.lastNetBoatZ) / netDt, -9, 9);
        const rawVx = THREE.MathUtils.clamp((state.x - ent.lastNetX) / netDt, -8, 8);
        const rawVz = THREE.MathUtils.clamp((state.z - ent.lastNetZ) / netDt, -8, 8);
        ent.velBoatX = ent.velBoatX * 0.4 + rawBoatVx * 0.6;
        ent.velBoatZ = ent.velBoatZ * 0.4 + rawBoatVz * 0.6;
        ent.velX = ent.velX * 0.4 + rawVx * 0.6;
        ent.velZ = ent.velZ * 0.4 + rawVz * 0.6;
        ent.lastNetBoatX = state.boatX;
        ent.lastNetBoatZ = state.boatZ;
        ent.lastNetX = state.x;
        ent.lastNetZ = state.z;
        ent.lastNetTs = state.updatedAt;
      }

      // Gentle dead-reckoning lead (max 55ms) bridges 50ms (20Hz) binary packets smoothly with zero jitter
      const leadSec = THREE.MathUtils.clamp((nowMs - ent.lastNetTs) / 1000, 0, 0.055);
      ent.targetBoatPos.set(
        state.boatX + ent.velBoatX * leadSec,
        0,
        state.boatZ + ent.velBoatZ * leadSec
      );
      ent.targetPos.set(
        state.x + ent.velX * leadSec,
        state.y,
        state.z + ent.velZ * leadSec
      );
      ent.targetBoatQuat.setFromAxisAngle(UP_AXIS, state.boatYaw);
      ent.targetQuat.setFromAxisAngle(UP_AXIS, state.yaw);

      if (ent.lastName !== state.name) {
        const { texture, aspect } = makeTextPillTexture(
          state.name,
          'rgba(15, 23, 42, 0.84)',
          'rgba(255, 255, 255, 0.55)',
          '#ffffff'
        );
        ent.nameSprite.material.map?.dispose();
        ent.nameSprite.material.map = texture;
        ent.nameSprite.material.needsUpdate = true;
        ent.nameSprite.scale.set(0.34 * aspect, 0.34, 1);
        ent.lastName = state.name;
      }

      const wKey = this.wardrobeKey(state.wardrobe);
      if (ent.lastWardrobeKey !== wKey) {
        ent.skiff.setWardrobe(state.wardrobe);
        ent.lastWardrobeKey = wKey;
      }

      // Exponentially smooth boat, character & animation phases at full frame rate
      // True Three.js Vector3.lerp & Quaternion.slerp interpolation every 60 FPS frame!
      ent.curBoatPos.lerp(ent.targetBoatPos, posAlpha);
      ent.curBoatQuat.slerp(ent.targetBoatQuat, rotAlpha);
      ent.curPos.lerp(ent.targetPos, posAlpha);
      ent.curQuat.slerp(ent.targetQuat, rotAlpha);

      TEMP_EULER.setFromQuaternion(ent.curBoatQuat, 'YXZ');
      const curBoatYaw = TEMP_EULER.y;
      TEMP_EULER.setFromQuaternion(ent.curQuat, 'YXZ');
      const curYaw = TEMP_EULER.y;

      ent.curOarActivity += (state.oarActivity - ent.curOarActivity) * posAlpha;
      ent.curLocoSpeed += (state.locoSpeed - ent.curLocoSpeed) * posAlpha;
      // Advance limb/oar phase continuously at local 60 FPS and softly phase-lock to network packets (zero limb stutter!)
      if (state.locomotionMode === 'boating' && ent.curOarActivity > 0.1) {
        ent.curOarPhase += dt * 3.8 * ent.curOarActivity;
        ent.curOarPhase += (state.oarPhase - ent.curOarPhase) * (1 - Math.exp(-8.0 * dt));
      } else {
        ent.curOarPhase += (state.oarPhase - ent.curOarPhase) * posAlpha;
      }
      if (ent.curLocoSpeed > 0.1) {
        ent.curLocoPhase += dt * (state.locomotionMode === 'swimming' ? 4.4 : 7.5) * Math.min(1.4, ent.curLocoSpeed);
        ent.curLocoPhase += (state.locoPhase - ent.curLocoPhase) * (1 - Math.exp(-8.0 * dt));
      } else {
        ent.curLocoPhase += (state.locoPhase - ent.curLocoPhase) * posAlpha;
      }

      // Distance-based shadow culling: full crisp shadows nearby, skip shadow pass for far players (> 28m)
      if (localFocusPos) {
        const rx = state.locomotionMode === 'boating' ? ent.curBoatPos.x : ent.curPos.x;
        const rz = state.locomotionMode === 'boating' ? ent.curBoatPos.z : ent.curPos.z;
        const wantShadow = Math.hypot(rx - localFocusPos.x, rz - localFocusPos.z) < 28;
        if (wantShadow !== ent.shadowEnabled) {
          ent.shadowEnabled = wantShadow;
          ent.skiff.worldGroup.traverse((o) => {
            if ((o as THREE.Mesh).isMesh) {
              (o as THREE.Mesh).castShadow = wantShadow;
            }
          });
        }
      }

      const sk = ent.skiff;
      const remoteSeat = state.boatSeat ?? 'driver';
      const remoteHostSlot = state.boatHostSlot ?? 0;
      const isRidingLocalBoat =
        Boolean(localBoatInfo) &&
        localBoatInfo!.selfSlot > 0 &&
        state.locomotionMode === 'boating' &&
        remoteHostSlot === localBoatInfo!.selfSlot;
      const localIsDrivingThisRemoteBoat =
        Boolean(localBoatInfo) &&
        localBoatInfo!.isBoating &&
        localBoatInfo!.boatSeat === 'driver' &&
        localBoatInfo!.ridingHostSlot > 0 &&
        remoteHostSlot === 0 &&
        state.slot === localBoatInfo!.ridingHostSlot;

      // Resolve the actual boat's colorway (even for 3rd-party spectators watching two other players share a boat!)
      const remoteHostState = !isRidingLocalBoat && remoteHostSlot > 0 ? remoteBySlot.get(remoteHostSlot) : undefined;
      const effectiveColorway =
        isRidingLocalBoat && localBoatInfo
          ? localBoatInfo.colorway
          : remoteHostState
            ? remoteHostState.colorway
            : state.colorway;
      if (ent.lastColorway !== effectiveColorway) {
        sk.setColorway(effectiveColorway);
        ent.lastColorway = effectiveColorway;
      }

      sk.setBoatSeat(remoteSeat);

      // Show boat only when outdoor & actually on water (or being ridden)
      const remoteHasBoatOut =
        state.locomotionMode === 'boating' || Boolean(state.boatVisible) || isRidingLocalBoat;
      sk.boatGroup.visible = localMapId === 'outdoor-cove' && remoteHasBoatOut;

      // Hide duplicate boat hull ONLY when another player (local or remote) is ACTUALLY rendering
      // this exact boat hull! Never hide a lone host's boat when they sit in the passenger seat!
      const localOwnsThisGuestHull =
        isRidingLocalBoat &&
        Boolean(localBoatInfo) &&
        ((localBoatInfo!.isBoating && localBoatInfo!.boatSeat === 'driver') ||
          (!localBoatInfo!.isBoating && Boolean(localBoatInfo!.boatVisible) && remoteSeat === 'passenger'));
      const hostDriverEnt =
        !isRidingLocalBoat && !localIsDrivingThisRemoteBoat && remoteSeat === 'passenger' && remoteHostSlot > 0
          ? findRemoteHullOwnerForBoat(remoteHostSlot, state.id, true)
          : !isRidingLocalBoat && !localIsDrivingThisRemoteBoat && remoteSeat === 'passenger' && state.slot && state.slot > 0
            ? findRemoteHullOwnerForBoat(state.slot, state.id, false)
            : !isRidingLocalBoat &&
                !localIsDrivingThisRemoteBoat &&
                state.locomotionMode !== 'boating' &&
                Boolean(state.boatVisible) &&
                remoteHostSlot === 0 &&
                state.slot &&
                state.slot > 0
              ? findRemoteHullOwnerForBoat(state.slot, state.id, false)
              : null;
      const shouldHideRemoteHull =
        localIsDrivingThisRemoteBoat ||
        (state.locomotionMode === 'boating' &&
          remoteSeat === 'passenger' &&
          (localOwnsThisGuestHull || Boolean(hostDriverEnt))) ||
        (state.locomotionMode !== 'boating' && Boolean(hostDriverEnt));
      sk.setHullOnlyHidden(shouldHideRemoteHull);

      if (localOwnsThisGuestHull && localBoatInfo) {
        // Lock passenger riding on OUR boat directly onto our boatGroup (position + full 3D wave pitch/roll!)
        sk.externalBoatTransformLocked = true;
        sk.boatGroup.position.copy(localBoatInfo.boatGroup.position);
        sk.boatGroup.rotation.copy(localBoatInfo.boatGroup.rotation);
      } else if (localIsDrivingThisRemoteBoat && localBoatInfo && state.locomotionMode === 'boating') {
        sk.externalBoatTransformLocked = true;
        sk.boatGroup.position.copy(localBoatInfo.boatGroup.position);
        sk.boatGroup.rotation.copy(localBoatInfo.boatGroup.rotation);
      } else if (hostDriverEnt && state.locomotionMode === 'boating') {
        // 3rd-party spectator view: lock remote passenger directly onto their remote driver's/host's boatGroup!
        sk.externalBoatTransformLocked = true;
        sk.boatGroup.position.copy(hostDriverEnt.skiff.boatGroup.position);
        sk.boatGroup.rotation.copy(hostDriverEnt.skiff.boatGroup.rotation);
      } else {
        sk.externalBoatTransformLocked = false;
        sk.boatGroup.position.x = ent.curBoatPos.x;
        sk.boatGroup.position.z = ent.curBoatPos.z;
        sk.boatGroup.rotation.y = curBoatYaw;
      }

      // Drive remote motorboat propeller, prop-wash & wave-chop from smoothed boat speed!
      if (sk.isMotorboat) {
        const boatSpd = Math.hypot(ent.velBoatX, ent.velBoatZ);
        const spdNorm = state.locomotionMode === 'boating' ? THREE.MathUtils.clamp(boatSpd / 8.0, 0, 1) : 0;
        sk.motorSpeedNorm += (spdNorm - sk.motorSpeedNorm) * Math.min(1, dt * 6.0);
        sk.motorThrottle = spdNorm;
      }

      if (sk.locomotionMode !== state.locomotionMode) {
        sk.setLocomotionMode(state.locomotionMode, ent.curPos.x, ent.curPos.y, ent.curPos.z, curYaw);
      } else {
        sk.playerWorldPos.copy(ent.curPos);
        sk.playerYaw = curYaw;
      }

      sk.oarPhase = ent.curOarPhase;
      sk.oarActivity = ent.curOarActivity;
      sk.locoPhase = ent.curLocoPhase;
      sk.locoSpeed = ent.curLocoSpeed;
      sk.waterDepth =
        state.locomotionMode === 'swimming' ? 0.9 : state.locomotionMode === 'wading' ? 0.35 : 0;
      sk.isJumping = state.isJumping;
      if (state.isSitting) {
        sk.sitBlend = Math.min(1, sk.sitBlend + dt * 1.15);
      } else {
        sk.sitBlend = Math.max(0, sk.sitBlend - dt * 1.35);
      }

      // Emit real-time water waves, wake rings & splashes for ALL remote player water activities!
      if (localMapId === 'outdoor-cove' && (this.vfx || this.waveSim)) {
        // 1. Water-entry plunge splash when remote player dives/jumps into lake
        if (state.locomotionMode === 'swimming' && ent.prevMode !== 'swimming') {
          this.vfx?.spawnSplashShards(ent.curPos.x, ent.curPos.z, 12, 1.4, 3.0, 0.9);
          this.vfx?.spawnDashedRing(ent.curPos.x, ent.curPos.z, 0.32, 2.3, 1.4, 0.9, 16);
          this.waveSim?.addWorldImpulse(ent.curPos.x, ent.curPos.z, 0.95, -0.5);
        }

        // 2. Bobber splash when remote player casts or hooks a fish
        if (
          (state.fishingState === 'waiting' && ent.prevFishingState === 'casting') ||
          (state.fishingState === 'bite' && ent.prevFishingState !== 'bite')
        ) {
          this.vfx?.spawnDashedRing(state.bobberX, state.bobberZ, 0.18, 1.4, 1.1, 0.85, 12);
          this.vfx?.spawnSplashShards(state.bobberX, state.bobberZ, 5, 0.9, 2.0, 0.6);
          this.waveSim?.addWorldImpulse(state.bobberX, state.bobberZ, 0.45, -0.25);
        }

        // 3. Continuous swimming, wading, rowing & reeling ripples
        ent.rippleTimer -= dt;
        if (ent.rippleTimer <= 0) {
          if (state.locomotionMode === 'swimming') {
            const moving = ent.curLocoSpeed > 0.12;
            ent.rippleTimer = moving ? 0.24 : 0.48;
            this.waveSim?.addWorldImpulse(ent.curPos.x, ent.curPos.z, moving ? 0.65 : 0.45, moving ? -0.26 : -0.14);
            this.vfx?.spawnDashedRing(ent.curPos.x, ent.curPos.z, 0.28, moving ? 1.55 : 1.15, 1.1, 0.65, 12);
            if (moving && ent.curLocoSpeed > 0.5) {
              this.vfx?.spawnSplashShards(ent.curPos.x, ent.curPos.z, 4, 0.8, 1.7, 0.55);
            }
          } else if (state.locomotionMode === 'wading' && ent.curLocoSpeed > 0.1) {
            ent.rippleTimer = 0.30;
            this.waveSim?.addWorldImpulse(ent.curPos.x, ent.curPos.z, 0.48, -0.18);
            this.vfx?.spawnDashedRing(ent.curPos.x, ent.curPos.z, 0.22, 1.15, 0.95, 0.55, 10);
          } else if (state.locomotionMode === 'boating') {
            const boatSpeed = Math.hypot(ent.velBoatX, ent.velBoatZ);
            if (boatSpeed > 0.35 || ent.curOarActivity > 0.2) {
              ent.rippleTimer = 0.28;
              const sternX = ent.curBoatPos.x - Math.sin(curBoatYaw) * 0.9;
              const sternZ = ent.curBoatPos.z - Math.cos(curBoatYaw) * 0.9;
              this.waveSim?.addWorldImpulse(sternX, sternZ, 0.85, -0.24);
              this.vfx?.spawnDashedRing(sternX, sternZ, 0.45, 2.0, 1.25, 0.55, 14);
            } else {
              ent.rippleTimer = 0.35;
            }
          } else if (state.fishingState === 'reeling' || state.fishingState === 'bite') {
            ent.rippleTimer = 0.28;
            this.waveSim?.addWorldImpulse(state.bobberX, state.bobberZ, 0.5, -0.22);
            this.vfx?.spawnDashedRing(state.bobberX, state.bobberZ, 0.2, 1.35, 0.9, 0.75, 12);
          } else {
            ent.rippleTimer = 0.25;
          }
        }
      }
      ent.prevMode = state.locomotionMode;
      ent.prevFishingState = state.fishingState;

      ent.bobberVec.set(state.bobberX, 0.02, state.bobberZ);
      const remoteRodBend = state.fishingState === 'reeling' ? 0.65 : state.fishingState === 'bite' ? 0.35 : 0.05;

      // Drive the full SkiffAndAngler + MessengerSkinnedPlayer visual & animation pipeline!
      sk.updateVisuals(
        dt,
        elapsed,
        0,
        state.fishingState,
        ent.bobberVec,
        state.fishingState === 'reeling' ? 0.5 : 0,
        remoteRodBend
      );

      // Position floating name tag & chat bubble cleanly above the remote player's head (seat-accurate!)
      let labelX = state.locomotionMode === 'boating' ? sk.boatGroup.position.x : ent.curPos.x;
      let labelZ = state.locomotionMode === 'boating' ? sk.boatGroup.position.z : ent.curPos.z;
      if (state.locomotionMode === 'boating') {
        const seatLocalZ = sk.isMotorboat
          ? remoteSeat === 'passenger'
            ? 0.22
            : -1.04
          : remoteSeat === 'passenger'
            ? -1.22
            : 0;
        labelX += Math.sin(sk.boatGroup.rotation.y) * seatLocalZ;
        labelZ += Math.cos(sk.boatGroup.rotation.y) * seatLocalZ;
      }
      const labelY =
        (state.locomotionMode === 'boating' ? 2.15 : ent.curPos.y + 2.02) +
        (state.isSitting ? -0.35 : 0);
      ent.nameSprite.position.set(labelX, labelY, labelZ);

      if (ent.chatSprite.visible) {
        if (now > ent.chatExpireAt) {
          ent.chatSprite.visible = false;
        } else {
          ent.chatSprite.position.set(labelX, labelY + 0.45, labelZ);
        }
      }
    }
  }
}
