import * as THREE from 'three';
import { GameMapId } from '../core/MapSceneManager';
import { SkiffColorwayId, WardrobeSelection } from '../types';
import { SkiffAndAngler } from '../world/SkiffAndAngler';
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
  // Interpolated render state
  curBoatX: number;
  curBoatZ: number;
  curBoatYaw: number;
  curX: number;
  curY: number;
  curZ: number;
  curYaw: number;
  curOarPhase: number;
  curOarActivity: number;
  curLocoPhase: number;
  curLocoSpeed: number;
  // Velocity dead-reckoning for silky-smooth 60FPS glide across network jitter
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
}

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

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

  constructor(scene: THREE.Scene) {
    this.group.name = 'RemotePlayerManager';
    scene.add(this.group);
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
      curBoatX: state.boatX,
      curBoatZ: state.boatZ,
      curBoatYaw: state.boatYaw,
      curX: state.x,
      curY: state.y,
      curZ: state.z,
      curYaw: state.yaw,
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
      shadowEnabled: true
    };

    this.entities.set(state.id, ent);
    return ent;
  }

  private wardrobeKey(w: WardrobeSelection): string {
    return `${w.hairIndex}_${w.topIndex}_${w.bottomIndex}_${w.shoesIndex}_${w.hatIndex ?? 0}_${w.bagIndex ?? 0}_${w.eyeIndex ?? 0}`;
  }

  public update(
    dt: number,
    elapsed: number,
    localMapId: GameMapId,
    remoteStates: Map<string, RemotePlayerState>,
    localFocusPos?: THREE.Vector3
  ): void {
    const now = performance.now();

    for (const id of this.entities.keys()) {
      if (!remoteStates.has(id)) {
        this.removePlayer(id);
      }
    }

    // Frame-rate-independent exponential smoothing (butter-smooth at 60Hz / 120Hz / 144Hz!)
    const posLerp = 1 - Math.exp(-15.0 * dt);
    const rotLerp = 1 - Math.exp(-13.5 * dt);
    const nowMs = Date.now();

    for (const state of remoteStates.values()) {
      const ent = this.getOrCreateEntity(state);

      // Private villa interior is instanced per-user: never show other players inside your private house!
      const sameMap = localMapId !== 'villa-interior' && state.mapId === localMapId;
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

      // Gentle dead-reckoning lead (max 110ms) bridges gaps between 20Hz packets seamlessly
      const leadSec = THREE.MathUtils.clamp((nowMs - ent.lastNetTs) / 1000, 0, 0.11);
      const targetBoatX = state.boatX + ent.velBoatX * leadSec;
      const targetBoatZ = state.boatZ + ent.velBoatZ * leadSec;
      const targetX = state.x + ent.velX * leadSec;
      const targetZ = state.z + ent.velZ * leadSec;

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

      if (ent.lastColorway !== state.colorway) {
        ent.skiff.setColorway(state.colorway);
        ent.lastColorway = state.colorway;
      }

      const wKey = this.wardrobeKey(state.wardrobe);
      if (ent.lastWardrobeKey !== wKey) {
        ent.skiff.setWardrobe(state.wardrobe);
        ent.lastWardrobeKey = wKey;
      }

      // Exponentially smooth boat, character & animation phases at full frame rate
      ent.curBoatX += (targetBoatX - ent.curBoatX) * posLerp;
      ent.curBoatZ += (targetBoatZ - ent.curBoatZ) * posLerp;
      ent.curBoatYaw += wrapAngle(state.boatYaw - ent.curBoatYaw) * rotLerp;

      ent.curX += (targetX - ent.curX) * posLerp;
      ent.curY += (state.y - ent.curY) * posLerp;
      ent.curZ += (targetZ - ent.curZ) * posLerp;
      ent.curYaw += wrapAngle(state.yaw - ent.curYaw) * rotLerp;

      ent.curOarPhase += (state.oarPhase - ent.curOarPhase) * posLerp;
      ent.curOarActivity += (state.oarActivity - ent.curOarActivity) * posLerp;
      ent.curLocoPhase += (state.locoPhase - ent.curLocoPhase) * posLerp;
      ent.curLocoSpeed += (state.locoSpeed - ent.curLocoSpeed) * posLerp;

      // Distance-based shadow culling: full crisp shadows nearby, skip shadow pass for far players (> 28m)
      if (localFocusPos) {
        const rx = state.locomotionMode === 'boating' ? ent.curBoatX : ent.curX;
        const rz = state.locomotionMode === 'boating' ? ent.curBoatZ : ent.curZ;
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
      sk.boatGroup.visible = localMapId === 'outdoor-cove';
      sk.boatGroup.position.x = ent.curBoatX;
      sk.boatGroup.position.z = ent.curBoatZ;
      sk.boatGroup.rotation.y = ent.curBoatYaw;

      if (sk.locomotionMode !== state.locomotionMode) {
        sk.setLocomotionMode(state.locomotionMode, ent.curX, ent.curY, ent.curZ, ent.curYaw);
      } else {
        sk.playerWorldPos.set(ent.curX, ent.curY, ent.curZ);
        sk.playerYaw = ent.curYaw;
      }

      sk.oarPhase = ent.curOarPhase;
      sk.oarActivity = ent.curOarActivity;
      sk.locoPhase = ent.curLocoPhase;
      sk.locoSpeed = ent.curLocoSpeed;
      sk.waterDepth = state.locomotionMode === 'swimming' ? 0.9 : 0;
      sk.isJumping = state.isJumping;
      const targetSit = state.isSitting ? 1 : 0;
      sk.sitBlend += (targetSit - sk.sitBlend) * Math.min(1, dt * 6);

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

      // Position floating name tag & chat bubble cleanly above the remote player's head
      const labelX = state.locomotionMode === 'boating' ? ent.curBoatX : ent.curX;
      const labelY =
        (state.locomotionMode === 'boating' ? 2.15 : ent.curY + 2.02) +
        (state.isSitting ? -0.35 : 0);
      const labelZ = state.locomotionMode === 'boating' ? ent.curBoatZ : ent.curZ;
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
