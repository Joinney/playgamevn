import * as THREE from 'three';
import { GameMapId } from '../core/MapSceneManager';
import { SKIFF_COLORWAYS } from '../data/catalog';
import { SkiffColorwayId, WardrobeSelection } from '../types';
import { MessengerSkinnedPlayer } from '../world/MessengerSkinnedPlayer';
import { RemotePlayerState } from './MultiplayerClient';

interface RemoteAvatarEntity {
  id: string;
  root: THREE.Group;
  boatGroup: THREE.Group;
  hullMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  leftOar: THREE.Object3D;
  rightOar: THREE.Object3D;
  playerGroup: THREE.Group;
  messenger: MessengerSkinnedPlayer;
  nameSprite: THREE.Sprite;
  chatSprite: THREE.Sprite;
  chatExpireAt: number;
  bobberMesh: THREE.Mesh;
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

function createLightweightSkiff(): {
  boatGroup: THREE.Group;
  hullMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  leftOar: THREE.Object3D;
  rightOar: THREE.Object3D;
} {
  const boatGroup = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({ color: 0xb67b4d, roughness: 0.72 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b6e8c, roughness: 0.58 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5334, roughness: 0.8 });

  // Streamlined wooden skiff hull
  const hullGeo = new THREE.BoxGeometry(1.18, 0.34, 2.75);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = 0.14;
  hull.castShadow = true;
  hull.receiveShadow = true;
  boatGroup.add(hull);

  // Tapered bow nose
  const bowGeo = new THREE.ConeGeometry(0.62, 0.92, 4);
  bowGeo.rotateY(Math.PI / 4);
  bowGeo.rotateX(Math.PI / 2);
  const bow = new THREE.Mesh(bowGeo, hullMat);
  bow.scale.set(1.0, 0.42, 1.0);
  bow.position.set(0, 0.16, 1.78);
  bow.castShadow = true;
  boatGroup.add(bow);

  // Gunwale trim rails
  const railGeo = new THREE.BoxGeometry(0.08, 0.08, 2.82);
  const leftRail = new THREE.Mesh(railGeo, trimMat);
  leftRail.position.set(-0.58, 0.33, 0);
  const rightRail = new THREE.Mesh(railGeo, trimMat);
  rightRail.position.set(0.58, 0.33, 0);
  boatGroup.add(leftRail, rightRail);

  // Bench plank
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.06, 0.38), woodMat);
  bench.position.set(0, 0.30, -0.05);
  boatGroup.add(bench);

  // Animated left & right oars
  const makeOar = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.62, 0.34, 0.1);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.85, 6), woodMat);
    shaft.rotation.z = side * (Math.PI * 0.42);
    shaft.position.set(side * 0.72, -0.14, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.42), trimMat);
    blade.position.set(side * 1.56, -0.34, 0);
    blade.rotation.y = Math.PI / 2;
    pivot.add(shaft, blade);
    boatGroup.add(pivot);
    return pivot;
  };

  const leftOar = makeOar(-1);
  const rightOar = makeOar(1);

  return { boatGroup, hullMat, trimMat, leftOar, rightOar };
}

/**
 * Renders all remote online players smoothly at 60 FPS with wooden skiffs,
 * authentic Draco skinned characters, floating Vietnamese name tags, and chat bubbles.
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
    const { boatGroup, hullMat, trimMat, leftOar, rightOar } = createLightweightSkiff();
    root.add(boatGroup);

    const playerGroup = new THREE.Group();
    const messenger = new MessengerSkinnedPlayer();
    messenger.setWardrobe(state.wardrobe);
    playerGroup.add(messenger.root);
    root.add(playerGroup);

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

    // Remote fishing bobber
    const bobberMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, roughness: 0.35 })
    );
    bobberMesh.visible = false;
    root.add(bobberMesh);

    this.group.add(root);

    const ent: RemoteAvatarEntity = {
      id: state.id,
      root,
      boatGroup,
      hullMat,
      trimMat,
      leftOar,
      rightOar,
      playerGroup,
      messenger,
      nameSprite,
      chatSprite,
      chatExpireAt: 0,
      bobberMesh,
      lastName: state.name,
      lastColorway: state.colorway,
      lastWardrobeKey: this.wardrobeKey(state.wardrobe),
      curBoatX: state.boatX,
      curBoatZ: state.boatZ,
      curBoatYaw: state.boatYaw,
      curX: state.x,
      curY: state.y,
      curZ: state.z,
      curYaw: state.yaw
    };

    this.applyColorway(ent, state.colorway);
    this.entities.set(state.id, ent);
    return ent;
  }

  private wardrobeKey(w: WardrobeSelection): string {
    return `${w.hairIndex}_${w.topIndex}_${w.bottomIndex}_${w.shoesIndex}`;
  }

  private applyColorway(ent: RemoteAvatarEntity, colorway: SkiffColorwayId): void {
    const def = SKIFF_COLORWAYS.find((c) => c.id === colorway) ?? SKIFF_COLORWAYS[0];
    ent.hullMat.color.setHex(def.hullColor);
    ent.trimMat.color.setHex(def.trimColor);
    ent.lastColorway = colorway;
  }

  public update(
    dt: number,
    elapsed: number,
    localMapId: GameMapId,
    remoteStates: Map<string, RemotePlayerState>
  ): void {
    const now = performance.now();

    // Remove entities no longer present
    for (const id of this.entities.keys()) {
      if (!remoteStates.has(id)) {
        this.removePlayer(id);
      }
    }

    const lerpRate = Math.min(1, dt * 11.5);

    for (const state of remoteStates.values()) {
      const ent = this.getOrCreateEntity(state);

      // Only show remote players in the same scene/map as the local player
      const sameMap = state.mapId === localMapId;
      ent.root.visible = sameMap;
      if (!sameMap) continue;

      // Sync name tag / colorway / wardrobe if changed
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
        this.applyColorway(ent, state.colorway);
      }

      const wKey = this.wardrobeKey(state.wardrobe);
      if (ent.lastWardrobeKey !== wKey) {
        ent.messenger.setWardrobe(state.wardrobe);
        ent.lastWardrobeKey = wKey;
      }

      // Smoothly interpolate boat & character transforms
      ent.curBoatX += (state.boatX - ent.curBoatX) * lerpRate;
      ent.curBoatZ += (state.boatZ - ent.curBoatZ) * lerpRate;
      ent.curBoatYaw += wrapAngle(state.boatYaw - ent.curBoatYaw) * lerpRate;

      ent.curX += (state.x - ent.curX) * lerpRate;
      ent.curY += (state.y - ent.curY) * lerpRate;
      ent.curZ += (state.z - ent.curZ) * lerpRate;
      ent.curYaw += wrapAngle(state.yaw - ent.curYaw) * lerpRate;

      // Outdoor boat visibility & gentle water bobbing
      ent.boatGroup.visible = localMapId === 'outdoor-cove';
      const bobY = Math.sin(elapsed * 2.1 + ent.curBoatX * 0.4) * 0.03;
      ent.boatGroup.position.set(ent.curBoatX, bobY, ent.curBoatZ);
      ent.boatGroup.rotation.set(0, ent.curBoatYaw, 0);

      // Animate remote oars
      const oarSwing = Math.sin(state.oarPhase) * 0.42 * state.oarActivity;
      const oarDip = Math.cos(state.oarPhase) * 0.14 * state.oarActivity;
      ent.leftOar.rotation.set(oarDip, oarSwing, 0);
      ent.rightOar.rotation.set(oarDip, -oarSwing, 0);

      // Position remote character either aboard their skiff or on foot/swimming
      if (state.locomotionMode === 'boating' && localMapId === 'outdoor-cove') {
        ent.playerGroup.position.set(ent.curBoatX, bobY + 0.12, ent.curBoatZ);
        ent.playerGroup.rotation.set(0, ent.curBoatYaw, 0);
      } else {
        ent.playerGroup.position.set(ent.curX, ent.curY, ent.curZ);
        ent.playerGroup.rotation.set(0, ent.curYaw, 0);
      }

      // Drive Draco skeleton animations cleanly
      const isFishing = state.fishingState !== 'idle';
      const expr =
        state.fishingState === 'caught'
          ? 'happy'
          : state.fishingState === 'bite'
            ? 'surprised'
            : state.fishingState === 'reeling'
              ? 'focused'
              : 'idle';
      ent.messenger.update(
        dt,
        state.locomotionMode,
        state.locoSpeed,
        state.isJumping,
        state.oarPhase,
        state.oarActivity,
        undefined,
        undefined,
        isFishing,
        0,
        0,
        0,
        expr,
        false,
        0,
        0,
        0,
        0,
        state.isSitting ? 1 : 0
      );

      // Position floating name tag & chat bubble cleanly above the remote player's head
      const labelX = state.locomotionMode === 'boating' ? ent.curBoatX : ent.curX;
      const labelY =
        (state.locomotionMode === 'boating' ? bobY + 1.95 : ent.curY + 1.88) +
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

      // Remote bobber on water
      const hasBobber =
        localMapId === 'outdoor-cove' &&
        (state.fishingState === 'waiting' ||
          state.fishingState === 'bite' ||
          state.fishingState === 'reeling');
      ent.bobberMesh.visible = hasBobber;
      if (hasBobber) {
        const dip = state.fishingState === 'bite' ? Math.sin(elapsed * 18) * 0.08 : Math.sin(elapsed * 3) * 0.025;
        ent.bobberMesh.position.set(state.bobberX, 0.03 + dip, state.bobberZ);
      }
    }
  }
}
