import * as THREE from 'three';
import {
  BOTTOM_CATALOG,
  HAIR_CATALOG,
  LURE_CATALOG,
  SHOES_CATALOG,
  SKIFF_COLORWAYS,
  SPECIES_CATALOG,
  TOP_CATALOG,
  loadSaveState,
  persistSaveState
} from '../data/catalog';
import { Soundscape } from '../audio/Soundscape';
import {
  CatchResult,
  DEFAULT_GUEST_WARDROBE,
  FishingPhase,
  GameMode,
  LocomotionMode,
  LureId,
  ReplayFrame,
  SaveState,
  SkiffColorwayId,
  TimeOfDay,
  WardrobeSelection,
  WeatherMode
} from '../types';
import { GameMapId } from '../core/MapSceneManager';
import { CoveEnvironment } from '../world/CoveEnvironment';
import { SkiffAndAngler } from '../world/SkiffAndAngler';
import { VillaInteriorScene } from '../world/VillaInteriorScene';
import { FarmhouseInteriorScene } from '../world/FarmhouseInteriorScene';
import { FarmWorldScene } from '../world/FarmWorldScene';
import { CityWorldScene } from '../world/CityWorldScene';
import { WaterVFX } from '../world/WaterVFX';
import { WaveSimulation } from '../world/WaveSimulation';
import { LiveFish, WildlifeAndFish } from '../world/WildlifeAndFish';
import type { MultiplayerClient, RemotePlayerState } from '../net/MultiplayerClient';

const SHOWCASE_WAYPOINTS: [number, number][] = [
  [-3.8, -1.2],   // Boathouse Lotus Cove (wide-open clear water!)
  [7.4, -7.8],    // North-Central Sunny Shallows
  [19.8, -13.2],  // NE Waterfall Plunge Approach
  [21.5, 4.2],    // Outer East Channel past Pine Islet
  [8.6, 13.8],    // SE Sanctuary & Campsite Bay
  [-5.2, 14.2],   // South Open Bay
  [-12.8, 5.8]    // West Willow & Lotus Bay
];

export class FishingController {
  public mode: GameMode = 'play';
  public firstPersonLookYaw: number | null = null;
  public tod: TimeOfDay = 'midday';
  public weather: WeatherMode = 'clear';
  public saveState: SaveState;
  public hasUsedCastInPlay = false;

  public fishingState: FishingPhase = 'idle';
  public bobberPos = new THREE.Vector3();
  public reelProgress = 0;
  public rodBend = 0;

  public leapWorldPos = new THREE.Vector3();
  public leapProgress = 0;
  private leapStartPos = new THREE.Vector3();

  private keys = new Set<string>();
  private pointerDown = false;
  private pointerNDC = new THREE.Vector2();
  private pointerInside = false;
  private raycaster = new THREE.Raycaster();
  private waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private hoverPoint = new THREE.Vector3();

  // Biomechanical Heavy Rowing & Stroke Follow-Through Physics
  private forwardVelocity = 0;
  private turnVelocity = 0;
  private prevStrokeCos = 1;
  private sternWakeTimer = 0;
  private strokeFinishing = false; // Ensures started oar strokes complete smoothly without mid-air snap!
  private lastThrottleDir = 1;

  // 2-Player Shared Motorboat Passenger & Seat-Swap State
  private mpClient: MultiplayerClient | null = null;
  public boatSeat: 'driver' | 'passenger' = 'driver';
  public ridingHostPlayerId: string | null = null;
  public ridingHostSlot = 0;
  public seatSwapNonce = 0;
  private partnerSwapNonces = new Map<string, number>();
  private lastPartnerBoatX = 0;
  private lastPartnerBoatZ = 0;
  private lastKeyEPressMs = 0;
  public onToastMessage?: (msg: string) => void;

  // On-Foot Walking, Wading & Swimming Physics + Foley Timers
  private charVelX = 0;
  private charVelZ = 0;
  private charJumpVy = 0;
  private jumpOffset = 0;
  private isCharJumping = false;
  private jumpCooldown = 0;
  private fallTime = 0;
  private fallPeakY = 0;
  private landRecoveryTimer = 0;
  private landRecoveryDuration = 0.48;
  private isSitting = false;
  private idleTimer = 0;
  private prevStepCos = 1;
  private prevSwimCycle = 0;
  private treadRippleTimer = 0;
  private isMantling = false;
  private mantleTimer = 0;
  private mantleDuration = 0.84;
  private mantleStepPlayed = false;
  private mantleStart = new THREE.Vector3();
  private mantleEnd = new THREE.Vector3();
  private mantleYaw = 0;
  private lockedClimbRock: {
    x: number;
    z: number;
    rx: number;
    rz: number;
    r: number;
    yaw: number;
    topY: number;
  } | null = null;

  // Cast, Nibble, Bite & Heavy Fish-Fight Surge states
  private castStartPos = new THREE.Vector3();
  private castTargetPos = new THREE.Vector3();
  private castFlightTimer = 0;
  private castFlightDuration = 0.52;
  private activeFish: LiveFish | null = null;
  private stateTimer = 0;
  private nibbleCountRemaining = 0;
  private nibbleCooldown = 0;
  private nibbleDipOffset = 0;
  private reelVfxTimer = 0;
  private bubbleTimer = 0;
  private fishSurgeTimer = 0;
  private fishLateralOffset = 0;
  private fishLateralTarget = 0;

  private showcaseWpIdx = 0;
  private showcasePhaseTimer = 0;
  private aiAvoidSide: 1 | -1 = 1;
  private aiStuckCheckTimer = 1.25;
  private aiLastProgressPos = new THREE.Vector2(-1.4, 0.8);
  private aiUnstuckTimer = 0;
  private aiUnstuckTurnDir: 1 | -1 = 1;
  private lastHullHit = false;

  private recordedFrames: ReplayFrame[] = [];
  private recordSampleAccum = 0;
  private replayCursor = 0;

  public recentCatchColors: string[] = [];
  public activeMap: GameMapId = 'outdoor-cove';
  public ownHousePlot = 0; // 0 = guest (no house), 1..9 = assigned village house plot
  public currentInsideHousePlot = 0; // 0 = outdoor, 1..9 = currently inside that house's interior
  public boatSummoned = false;
  public get isIndoors(): boolean {
    return this.activeMap === 'villa-interior' || this.activeMap === 'farm-interior';
  }
  public isPlayerInWater(): boolean {
    return (
      this.activeMap === 'outdoor-cove' &&
      (this.skiff.locomotionMode === 'swimming' ||
        this.skiff.locomotionMode === 'wading' ||
        this.skiff.waterDepth > 0.06)
    );
  }
  private doorCooldown = 0;

  public onCatchCallback?: (result: CatchResult) => void;
  public onStateChanged?: () => void;
  public onMapTransition?: (mapId: GameMapId, message: string) => void;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private env: CoveEnvironment,
    private skiff: SkiffAndAngler,
    private wildlife: WildlifeAndFish,
    private vfx: WaterVFX,
    private waveSim: WaveSimulation,
    private sound: Soundscape,
    private villaInterior: VillaInteriorScene,
    private farmhouseInterior: FarmhouseInteriorScene,
    private farmWorld: FarmWorldScene,
    private cityWorld: CityWorldScene
  ) {
    this.saveState = loadSaveState();
    this.sound.setMuted(this.saveState.muted);
    this.skiff.setLure(this.saveState.equippedLure);
    this.skiff.setColorway(this.saveState.equippedColorway);
    this.skiff.setWardrobe(this.saveState.wardrobe);
    // Unauthenticated guests always start standing on dry land (Central Lakeside Promenade), NOT on the boat!
    this.placeGuestOnLand();
  }

  private placeGuestOnLand(): void {
    const [sx, sz] = this.env.getShoreWorldPoint(1.50, 6.4);
    const surf = this.env.sampleWalkableSurface(sx, sz, 1.4);
    const yaw = Math.atan2(-sx, -sz);
    this.isSitting = false;
    this.skiff.sitBlend = 0;
    this.charVelX = 0;
    this.charVelZ = 0;
    this.forwardVelocity = 0;
    this.turnVelocity = 0;
    this.skiff.waterDepth = 0;
    this.skiff.setLocomotionMode('onFoot', sx, surf.height, sz, yaw);
    // Keep boat stowed until the player walks into the water and summons it!
    this.boatSummoned = false;
    this.skiff.boatGroup.visible = false;
    const [bx, bz] = this.env.getShoreWorldPoint(1.50, -5.2);
    this.skiff.boatGroup.position.set(bx, 0.04, bz);
    this.skiff.boatGroup.rotation.y = Math.atan2(-bx, -bz) + 0.35;
  }

  public getDiscoveredCount(): number {
    return Object.values(this.saveState.records).filter((r) => r.count > 0).length;
  }

  public hasReplayAvailable(): boolean {
    return this.recordedFrames.length > 25;
  }

  public setMode(newMode: GameMode): void {
    if (this.mode === newMode) return;
    this.cancelActiveCast();
    this.mode = newMode;
    this.pointerDown = false;

    if (newMode === 'play') {
      this.sound.unlock();
      if (this.recordedFrames.length > 1800) {
        this.recordedFrames = this.recordedFrames.slice(-900);
      }
    } else if (newMode === 'replay') {
      this.replayCursor = 0;
      this.env.setReticle(0, 0, false);
    }
    this.onStateChanged?.();
  }

  public getLocomotionMode(): LocomotionMode {
    return this.skiff.locomotionMode;
  }

  public setMultiplayerClient(client: MultiplayerClient): void {
    this.mpClient = client;
  }

  public getActiveRemoteAnchorId(): string | null {
    if (!this.mpClient || this.skiff.locomotionMode !== 'boating') return null;
    if (this.boatSeat !== 'passenger') return null;
    const partner = this.findBoatPartner();
    if (partner && (partner.boatSeat ?? 'driver') === 'driver') return partner.id;
    return this.ridingHostPlayerId;
  }

  public syncPassengerFromRemoteBoat(remoteBoatGroup: THREE.Group, speedNorm: number, dt: number): void {
    this.skiff.externalBoatTransformLocked = true;
    this.skiff.setHullOnlyHidden(true);
    this.skiff.boatGroup.position.copy(remoteBoatGroup.position);
    this.skiff.boatGroup.rotation.copy(remoteBoatGroup.rotation);
    this.skiff.boatGroup.updateMatrixWorld(true);

    if (this.skiff.isMotorboat) {
      this.skiff.motorSpeedNorm += (speedNorm - this.skiff.motorSpeedNorm) * Math.min(1, dt * 6.0);
      this.skiff.motorThrottle = this.skiff.motorSpeedNorm;
      if (this.mode === 'play') {
        const partner = this.findBoatPartner();
        const driverActive = Boolean(partner && (partner.boatSeat ?? 'driver') === 'driver');
        this.sound.updateMotorboatEngine(driverActive, this.skiff.motorSpeedNorm * 0.85, dt);
      }
    } else if (this.mode === 'play') {
      this.sound.updateMotorboatEngine(false, 0, dt);
    }
  }
  public isBoatVisibleOnWater(): boolean {
    return this.boatSummoned && this.activeMap === 'outdoor-cove' && this.ridingHostPlayerId === null;
  }

  public findNearbyBoardableMotorboat(): {
    host: RemotePlayerState;
    driverTaken: boolean;
    passengerTaken: boolean;
    dist: number;
  } | null {
    if (!this.mpClient || this.activeMap !== 'outdoor-cove') return null;
    const px = this.skiff.playerWorldPos.x;
    const pz = this.skiff.playerWorldPos.z;
    let best: {
      host: RemotePlayerState;
      driverTaken: boolean;
      passengerTaken: boolean;
      dist: number;
    } | null = null;

    for (const p of this.mpClient.remotePlayers.values()) {
      if (p.mapId !== 'outdoor-cove') continue;
      if ((p.boatHostSlot ?? 0) > 0) continue; // p is riding someone else's boat, not a host
      const hasBoatOut = Boolean(p.boatVisible) || p.locomotionMode === 'boating';
      if (!hasBoatOut) continue;

      const d = Math.hypot(p.boatX - px, p.boatZ - pz);
      if (d > 3.3) continue;

      let driverTaken = p.locomotionMode === 'boating' && (p.boatSeat ?? 'driver') === 'driver';
      let passengerTaken = p.locomotionMode === 'boating' && p.boatSeat === 'passenger';

      if (p.slot && p.slot > 0) {
        for (const o of this.mpClient.remotePlayers.values()) {
          if (o.id === p.id || o.locomotionMode !== 'boating') continue;
          if (o.boatHostSlot === p.slot) {
            if ((o.boatSeat ?? 'driver') === 'driver') driverTaken = true;
            else passengerTaken = true;
          }
        }
      }

      if (!best || d < best.dist) {
        best = { host: p, driverTaken, passengerTaken, dist: d };
      }
    }
    return best;
  }

  private findBoatPartner(): RemotePlayerState | null {
    if (!this.mpClient || this.skiff.locomotionMode !== 'boating') return null;
    if (this.ridingHostPlayerId) {
      const host = this.mpClient.remotePlayers.get(this.ridingHostPlayerId);
      if (host && host.locomotionMode === 'boating' && (host.boatHostSlot ?? 0) === 0) {
        return host;
      }
      for (const o of this.mpClient.remotePlayers.values()) {
        if (o.locomotionMode === 'boating' && o.boatHostSlot === this.ridingHostSlot && this.ridingHostSlot > 0) {
          return o;
        }
      }
      return null;
    }
    const mySlot = this.mpClient.selfSlot;
    if (mySlot > 0) {
      for (const o of this.mpClient.remotePlayers.values()) {
        if (o.locomotionMode === 'boating' && o.boatHostSlot === mySlot) {
          return o;
        }
      }
    }
    return null;
  }

  public switchMotorboatSeat(): string | null {
    if (this.skiff.locomotionMode !== 'boating') return null;
    this.cancelActiveCast();
    const isMotor = this.skiff.isMotorboat;
    const nextSeat: 'driver' | 'passenger' = this.boatSeat === 'driver' ? 'passenger' : 'driver';
    const partner = this.findBoatPartner();

    this.boatSeat = nextSeat;
    this.skiff.setBoatSeat(nextSeat);

    const driverLabel = isMotor ? 'ghế lái (phía sau)' : 'ghế chèo (giữa)';
    const passLabel = isMotor ? 'ghế trước' : 'ghế sau';

    if (partner) {
      this.seatSwapNonce = (this.seatSwapNonce + 1) & 7;
      // Only hide our local hull once the partner is actually in the 'driver' seat rendering the hull
      // (or we are a guest riding their host boat) so the boat never blinks out mid-swap!
      const partnerRendersHull =
        (partner.boatSeat ?? 'driver') === 'driver' || this.ridingHostPlayerId !== null;
      this.skiff.setHullOnlyHidden(nextSeat === 'passenger' && partnerRendersHull);
      this.onStateChanged?.();
      return nextSeat === 'driver'
        ? `⛵ Đã đổi sang ${driverLabel} với ${partner.name} · WASD điều khiển`
        : `🪑 Đã đổi sang ${passLabel} với ${partner.name} · F đổi lại`;
    }

    // Alone on the boat
    const hideHull = nextSeat === 'passenger' && this.ridingHostPlayerId !== null;
    this.skiff.setHullOnlyHidden(hideHull);
    this.onStateChanged?.();
    return nextSeat === 'driver'
      ? `⛵ Đã chuyển về ${driverLabel} · WASD điều khiển · F đổi ghế`
      : `🪑 Đã chuyển sang ${passLabel} · Bạn khác nhấn E sẽ ngồi ${driverLabel} · F quay lại`;
  }

  /**
   * Disembark onto nearby dock/pier/shore or dive into the lake (`KeyE` or HUD button),
   * and seamlessly climb back aboard the wooden skiff!
   */
  public toggleEmbarkDisembark(): string | null {
    if (this.activeMap === 'villa-interior') {
      return this.exitVillaInterior();
    }
    if (this.activeMap === 'farm-interior') {
      return this.exitFarmhouseInterior();
    }
    if (this.activeMap === 'farm-world') {
      const px = this.skiff.playerWorldPos.x;
      const pz = this.skiff.playerWorldPos.z;
      if (this.farmWorld.isNearFarmhouseDoor(px, pz)) {
        return this.enterFarmhouseInterior();
      }
      if (this.farmWorld.isAtExitGate(px, pz)) {
        return this.exitFarmWorld();
      }
      return '🌾 Đang ở Nông Trại Xanh · Lại gần Nhà Cối Xay Gió để vào nhà hoặc ra cổng Nam về Hồ Câu';
    }
    if (this.activeMap === 'city-world') {
      if (this.cityWorld.isAtExitGate(this.skiff.playerWorldPos.x, this.skiff.playerWorldPos.z)) {
        return this.exitCityWorld();
      }
      return '🏙️ Đang ở Thành Phố Sanctuary · Đi ra cổng phía Nam để quay lại Hồ Câu';
    }
    if (this.mode !== 'play') {
      this.setMode('play');
    }
    this.sound.unlock();
    this.cancelActiveCast();
    this.env.setReticle(0, 0, false);

    const boat = this.skiff.boatGroup;
    const nowMs = performance.now();
    const isDoublePressE = nowMs - this.lastKeyEPressMs <= 460;
    this.lastKeyEPressMs = nowMs;

    // Double-press `E` (within 460ms): immediately recall/stow YOUR OWN boat from anywhere!
    if (isDoublePressE && this.ridingHostPlayerId === null && (this.boatSummoned || this.skiff.locomotionMode === 'boating')) {
      this.lastKeyEPressMs = 0; // reset so a 3rd press doesn't re-trigger
      if (this.skiff.locomotionMode === 'boating') {
        const spot = this.env.findNearestDisembarkSpot(boat.position.x, boat.position.z, boat.rotation.y);
        const surf = this.env.sampleWalkableSurface(spot.x, spot.z, spot.y);
        const nextMode: LocomotionMode =
          surf.waterDepth >= 0.54 ? 'swimming' : surf.waterDepth > 0.06 ? 'wading' : 'onFoot';
        const startY = nextMode === 'swimming' ? 0 : surf.height;
        this.charVelX = 0;
        this.charVelZ = 0;
        this.forwardVelocity = 0;
        this.turnVelocity = 0;
        this.strokeFinishing = false;
        this.boatSeat = 'driver';
        this.skiff.setBoatSeat('driver');
        this.skiff.setHullOnlyHidden(false);
        this.skiff.waterDepth = surf.waterDepth;
        this.skiff.setLocomotionMode(nextMode, spot.x, startY, spot.z, spot.yaw);
        if (nextMode === 'swimming' || surf.waterDepth > 0.14) {
          this.sound.playWaterPlunge();
        } else {
          this.sound.playFootstep(surf.surface === 'water' ? 'sand' : surf.surface, false);
        }
      }
      this.boatSummoned = false;
      boat.visible = false;
      this.sound.updateMotorboatEngine(false, 0, 0.05);
      this.onStateChanged?.();
      return '⛵ Đã thu hồi thuyền của bạn về kho!';
    }

    if (this.skiff.locomotionMode === 'boating') {
      const wasRidingRemote = this.ridingHostPlayerId !== null;
      const partnerStillOnboard = this.findBoatPartner();
      const spot = this.env.findNearestDisembarkSpot(
        boat.position.x,
        boat.position.z,
        boat.rotation.y
      );
      const surf = this.env.sampleWalkableSurface(spot.x, spot.z, spot.y);
      const nextMode: LocomotionMode =
        surf.waterDepth >= 0.54 ? 'swimming' : surf.waterDepth > 0.06 ? 'wading' : 'onFoot';
      const startY = nextMode === 'swimming' ? 0 : surf.height;

      this.charVelX = 0;
      this.charVelZ = 0;
      this.forwardVelocity *= 0.25;
      this.turnVelocity *= 0.25;
      this.strokeFinishing = false;

      this.ridingHostPlayerId = null;
      this.ridingHostSlot = 0;
      this.boatSeat = 'driver';
      this.skiff.setBoatSeat('driver');
      this.skiff.setHullOnlyHidden(false);
      if (wasRidingRemote) {
        this.skiff.setColorway(this.saveState.equippedColorway);
      }

      this.skiff.waterDepth = surf.waterDepth;
      this.skiff.setLocomotionMode(nextMode, spot.x, startY, spot.z, spot.yaw);
      this.skiff.addHullImpulse(-0.22, 0.06, 0.30);

      if (wasRidingRemote) {
        this.boatSummoned = false;
        boat.visible = false;
        if (nextMode === 'swimming' || surf.waterDepth > 0.14) {
          this.vfx.spawnSplashShards(spot.x, spot.z, 12, 1.45, 3.15, 0.92);
          this.vfx.spawnDashedRing(spot.x, spot.z, 0.32, 2.35, 1.5, 0.92, 16);
          this.waveSim.addWorldImpulse(spot.x, spot.z, 0.95, -0.52);
          this.sound.playWaterPlunge();
        } else {
          this.sound.playFootstep(surf.surface === 'water' ? 'sand' : surf.surface, false);
        }
        this.onStateChanged?.();
        return '🚶 Đã rời khỏi thuyền máy';
      }

      // Keep own boat floating on water after single-press E; double-press E recalls/stows it!
      this.boatSummoned = true;
      boat.visible = true;

      if (nextMode === 'swimming' || surf.waterDepth > 0.14 || partnerStillOnboard) {
        this.vfx.spawnSplashShards(spot.x, spot.z, 12, 1.45, 3.15, 0.92);
        this.vfx.spawnDashedRing(spot.x, spot.z, 0.32, 2.35, 1.5, 0.92, 16);
        this.vfx.spawnBubble(spot.x, spot.z);
        this.waveSim.addWorldImpulse(spot.x, spot.z, 0.95, -0.52);
        this.sound.playWaterPlunge();
        this.onStateChanged?.();
        return partnerStillOnboard
          ? `Nhảy xuống nước · ${partnerStillOnboard.name} vẫn trên thuyền · E×2 để thu hồi thuyền`
          : 'Nhảy xuống nước · E lên lại thuyền · Nhấn E 2 lần để thu hồi thuyền';
      }

      this.sound.playFootstep(surf.surface === 'water' ? 'sand' : surf.surface, false);
      this.onStateChanged?.();
      return 'Đã lên bờ · Thuyền vẫn neo dưới nước · Nhấn E 2 lần để thu hồi thuyền';
    }

    // 1. Check if standing/swimming RIGHT NEXT TO a friend's boat (rowboat OR motorboat, <= 3.3m) to board it!
    const nearbyBoat = this.findNearbyBoardableMotorboat();
    if (nearbyBoat) {
      const hostIsMotor = nearbyBoat.host.colorway === 'outboard-motorboat';
      if (nearbyBoat.driverTaken && nearbyBoat.passengerTaken) {
        return `⛵ Thuyền của ${nearbyBoat.host.name} đã đủ 2 người rồi!`;
      }
      const assignedSeat: 'driver' | 'passenger' = nearbyBoat.driverTaken ? 'passenger' : 'driver';
      this.ridingHostPlayerId = nearbyBoat.host.id;
      this.ridingHostSlot = nearbyBoat.host.slot ?? 0;
      this.boatSeat = assignedSeat;
      this.boatSummoned = false;
      this.charVelX = 0;
      this.charVelZ = 0;
      this.forwardVelocity = 0;
      this.turnVelocity = 0;

      this.skiff.setColorway(nearbyBoat.host.colorway);
      this.skiff.setBoatSeat(assignedSeat);
      this.skiff.setHullOnlyHidden(assignedSeat === 'passenger');

      boat.position.set(nearbyBoat.host.boatX, 0.04, nearbyBoat.host.boatZ);
      boat.rotation.y = nearbyBoat.host.boatYaw;
      boat.visible = true;
      this.lastPartnerBoatX = nearbyBoat.host.boatX;
      this.lastPartnerBoatZ = nearbyBoat.host.boatZ;

      this.skiff.setLocomotionMode('boating');
      this.sound.playFootstep('wood', false);
      this.onStateChanged?.();
      if (hostIsMotor) {
        return assignedSeat === 'passenger'
          ? `🪑 Đã lên ghế trước thuyền máy của ${nearbyBoat.host.name} · F đổi ghế lái · E xuống thuyền`
          : `🚤 Đã ngồi ghế lái thuyền máy của ${nearbyBoat.host.name} · WASD lái · F đổi ghế · E xuống thuyền`;
      }
      return assignedSeat === 'passenger'
        ? `🪑 Đã lên ngồi ghế sau thuyền chèo của ${nearbyBoat.host.name} · F đổi ghế chèo · E xuống thuyền`
        : `⛵ Đã ngồi ghế chèo thuyền của ${nearbyBoat.host.name} · WASD chèo · F đổi ghế · E xuống thuyền`;
    }

    // 2. Summoning & boarding your OWN boat: STRICTLY allowed ONLY when the player is in the water!
    if (!this.isPlayerInWater()) {
      if (this.boatSummoned) {
        return '⛵ Nhấn E thêm lần nữa để thu hồi thuyền của bạn (hoặc xuống nước để lên thuyền)!';
      }
      return '🌊 Hãy đi xuống nước trước rồi mới gọi thuyền ra được nhé!';
    }

    this.ridingHostPlayerId = null;
    this.ridingHostSlot = 0;
    this.boatSeat = 'driver';
    this.skiff.setBoatSeat('driver');
    this.skiff.setHullOnlyHidden(false);

    const px = this.skiff.playerWorldPos.x;
    const pz = this.skiff.playerWorldPos.z;
    // Place summoned boat right under the player if navigable, or on the nearest navigable water spot!
    if (this.env.isNavigableWater(px, pz, 1.28)) {
      boat.position.set(px, 0.04, pz);
      boat.rotation.y = this.skiff.playerYaw;
    } else {
      let placed = false;
      for (const r of [1.6, 2.5, 3.5, 4.6]) {
        for (let i = 0; i < 12; i++) {
          const ang = this.skiff.playerYaw + (i / 12) * Math.PI * 2;
          const cx = px + Math.sin(ang) * r;
          const cz = pz + Math.cos(ang) * r;
          if (this.env.isNavigableWater(cx, cz, 1.28)) {
            boat.position.set(cx, 0.04, cz);
            boat.rotation.y = this.skiff.playerYaw;
            placed = true;
            break;
          }
        }
        if (placed) break;
      }
    }

    this.boatSummoned = true;
    boat.visible = true;
    this.charVelX = 0;
    this.charVelZ = 0;
    this.skiff.setLocomotionMode('boating');
    this.skiff.addHullImpulse(-0.26, 0.09, -0.26);
    this.vfx.spawnDashedRing(boat.position.x, boat.position.z, 0.55, 2.15, 1.4, 0.68, 14);
    this.waveSim.addWorldImpulse(boat.position.x, boat.position.z, 0.92, -0.32);
    this.sound.playFootstep('wood', false);
    this.onStateChanged?.();
    return '⛵ Đã gọi thuyền ra mặt nước · WASD chèo thuyền · E xuống thuyền';
  }

  public cycleTimeOfDay(): TimeOfDay {
    const order: TimeOfDay[] = ['midday', 'golden', 'starlight', 'dawn'];
    const next = order[(order.indexOf(this.tod) + 1) % order.length];
    this.tod = next;
    this.env.setTimeOfDay(next);
    this.onStateChanged?.();
    return next;
  }

  public toggleWeather(): WeatherMode {
    this.weather = this.weather === 'clear' ? 'rain' : 'clear';
    this.env.setWeather(this.weather);
    this.onStateChanged?.();
    return this.weather;
  }

  public toggleMute(): boolean {
    this.sound.unlock();
    const next = !this.sound.isMuted();
    this.sound.setMuted(next);
    this.saveState.muted = next;
    persistSaveState(this.saveState);
    this.onStateChanged?.();
    return next;
  }

  public equipLure(id: LureId): void {
    const lure = LURE_CATALOG.find((l) => l.id === id);
    if (!lure || this.saveState.totalCaught < lure.unlockCatches) return;
    this.saveState.equippedLure = id;
    this.skiff.setLure(id);
    persistSaveState(this.saveState);
    this.onStateChanged?.();
  }

  public equipColorway(id: SkiffColorwayId): void {
    const cw = SKIFF_COLORWAYS.find((c) => c.id === id);
    if (!cw || this.getDiscoveredCount() < cw.unlockSpecies) return;
    this.saveState.equippedColorway = id;
    this.skiff.setColorway(id);
    persistSaveState(this.saveState);
    this.onStateChanged?.();
  }

  public setWardrobe(selection: WardrobeSelection): void {
    this.saveState.wardrobe = selection;
    this.skiff.setWardrobe(selection);
    persistSaveState(this.saveState);
    this.onStateChanged?.();
  }

  /**
   * Strictly replaces local character wardrobe, boat, lure, and fish journal
   * with the signed-in account's exact Supabase cloud profile — NEVER merges
   * previous local/guest records into the logged-in account!
   */
  public applyCloudProfile(profile: {
    wardrobe?: WardrobeSelection;
    equipped_colorway?: SkiffColorwayId;
    equipped_lure?: LureId;
    total_caught?: number;
    records?: SaveState['records'];
  }): void {
    const w = profile.wardrobe;
    this.saveState.wardrobe = {
      hairIndex: Number(w?.hairIndex ?? DEFAULT_GUEST_WARDROBE.hairIndex),
      topIndex: Number(w?.topIndex ?? DEFAULT_GUEST_WARDROBE.topIndex),
      bottomIndex: Number(w?.bottomIndex ?? DEFAULT_GUEST_WARDROBE.bottomIndex),
      shoesIndex: Number(w?.shoesIndex ?? DEFAULT_GUEST_WARDROBE.shoesIndex),
      hatIndex: Number(w?.hatIndex ?? DEFAULT_GUEST_WARDROBE.hatIndex),
      bagIndex: Number(w?.bagIndex ?? DEFAULT_GUEST_WARDROBE.bagIndex),
      eyeIndex: Number(w?.eyeIndex ?? DEFAULT_GUEST_WARDROBE.eyeIndex),
      headAccessoryIndex: Number(w?.headAccessoryIndex ?? DEFAULT_GUEST_WARDROBE.headAccessoryIndex),
      faceAccessoryIndex: Number(w?.faceAccessoryIndex ?? DEFAULT_GUEST_WARDROBE.faceAccessoryIndex)
    };
    this.skiff.setWardrobe(this.saveState.wardrobe);

    this.saveState.equippedColorway = profile.equipped_colorway ?? 'classic-cedar';
    this.skiff.setColorway(this.saveState.equippedColorway);

    this.saveState.equippedLure = profile.equipped_lure ?? 'cork-bobber';
    this.skiff.setLure(this.saveState.equippedLure);

    this.saveState.totalCaught = typeof profile.total_caught === 'number' ? profile.total_caught : 0;

    const nextRecords: SaveState['records'] = {};
    if (profile.records && typeof profile.records === 'object') {
      for (const [spId, rec] of Object.entries(profile.records)) {
        if (rec && typeof rec === 'object') {
          nextRecords[spId] = {
            count: Number(rec.count ?? 0),
            bestCm: Number(rec.bestCm ?? 0)
          };
        }
      }
    }
    this.saveState.records = nextRecords;

    persistSaveState(this.saveState);
    this.onStateChanged?.();
  }

  /**
   * Resets local save state to clean guest defaults upon sign-out so the signed-out
   * account's cloud data never remains on screen or leaks into the next login.
   */
  public resetToGuestDefault(): void {
    this.saveState = {
      totalCaught: 0,
      records: {},
      equippedLure: 'cork-bobber',
      equippedColorway: 'classic-cedar',
      wardrobe: { ...DEFAULT_GUEST_WARDROBE },
      muted: this.saveState.muted
    };
    this.skiff.setWardrobe(this.saveState.wardrobe);
    this.skiff.setColorway(this.saveState.equippedColorway);
    this.skiff.setLure(this.saveState.equippedLure);
    persistSaveState(this.saveState);
    this.onStateChanged?.();
  }

  public cycleWardrobe(category: 'hair' | 'top' | 'bottom' | 'shoes', delta: 1 | -1): void {
    const w: WardrobeSelection = { ...this.saveState.wardrobe };
    if (category === 'hair') {
      w.hairIndex = ((w.hairIndex + delta) % HAIR_CATALOG.length + HAIR_CATALOG.length) % HAIR_CATALOG.length;
    } else if (category === 'top') {
      w.topIndex = ((w.topIndex + delta) % TOP_CATALOG.length + TOP_CATALOG.length) % TOP_CATALOG.length;
    } else if (category === 'bottom') {
      w.bottomIndex = ((w.bottomIndex + delta) % BOTTOM_CATALOG.length + BOTTOM_CATALOG.length) % BOTTOM_CATALOG.length;
    } else if (category === 'shoes') {
      w.shoesIndex = ((w.shoesIndex + delta) % SHOES_CATALOG.length + SHOES_CATALOG.length) % SHOES_CATALOG.length;
    }
    this.setWardrobe(w);
  }

  public onKeyDown(code: string): void {
    this.keys.add(code);
    if (code === 'Space') {
      this.tryJump();
    }
  }

  public clearKeys(): void {
    this.keys.clear();
  }

  /**
   * Jump up on land / dock / shore (`Space` key) matching `messenger.abeto.co` physics & mechanics:
   * Instant takeoff ~0.65m vertical parabolic arc, running-leap mid-air pose & soft knee landing cushion!
   */
  public tryJump(): boolean {
    if (this.mode !== 'play') return false;
    const curMode = this.skiff.locomotionMode;
    if (curMode !== 'onFoot' && curMode !== 'wading') return false;
    if (this.fishingState !== 'idle') return false;
    if (this.skiff.isClimbing || this.isMantling) return false;
    if (this.isCharJumping || this.jumpCooldown > 0) return false;

    this.isSitting = false;
    this.isCharJumping = true;
    this.charJumpVy = 3.95; // Crisp takeoff with graceful gravity so high-ledge jumps read clearly!
    this.jumpOffset = 0.001;
    this.fallTime = 0;
    this.fallPeakY = this.skiff.playerWorldPos.y;
    this.landRecoveryTimer = 0;
    this.skiff.landRecoveryProgress = 0;
    this.jumpCooldown = 0.15;
    this.skiff.isJumping = true;
    this.skiff.fallTime = 0;
    this.skiff.jumpHeight = 0;
    this.skiff.jumpRatio = 0;

    const pos = this.skiff.playerWorldPos;
    const surf = this.env.sampleWalkableSurface(pos.x, pos.z, pos.y);
    this.sound.playFootstep(surf.surface === 'wood' ? 'wood' : 'sand', true);
    this.vfx.spawnDashedRing(pos.x, pos.z, 0.24, 1.25, 0.42, 0.58, 12);
    return true;
  }

  /**
   * Toggle cozy ground/rock/dock sitting pose (`F` key) when on foot.
   */
  public toggleSit(): string | null {
    if (this.mode !== 'play') return null;
    if (this.skiff.locomotionMode !== 'onFoot') return null;
    if (this.skiff.isClimbing || this.isMantling || this.isCharJumping) return null;

    this.isSitting = !this.isSitting;
    if (this.isSitting) {
      this.charVelX = 0;
      this.charVelZ = 0;
      this.sound.playFootstep('sand', false);
      return this.fishingState !== 'idle'
        ? '🪑 Đang ngồi câu cá · Nhấn F để đứng lên'
        : '🪑 Đang ngồi nghỉ · Click mặt nước để ngồi câu hoặc nhấn F / WASD để đứng dậy';
    }
    this.sound.playFootstep('sand', false);
    return 'Đã đứng dậy';
  }

  public claimHousePlot(): number {
    const used = new Set<number>();
    if (this.mpClient) {
      for (const p of this.mpClient.remotePlayers.values()) {
        if ((p.ownHousePlot ?? 0) > 0) used.add(p.ownHousePlot!);
      }
    }
    const mySlot = this.mpClient?.selfSlot || 1;
    const preferred = ((Math.max(1, mySlot) - 1) % 9) + 1;
    if (!used.has(preferred)) {
      this.ownHousePlot = preferred;
      return preferred;
    }
    for (let plot = 1; plot <= 9; plot++) {
      if (!used.has(plot)) {
        this.ownHousePlot = plot;
        return plot;
      }
    }
    this.ownHousePlot = preferred;
    return preferred;
  }

  public getHouseOwnersMap(): Map<number, { name: string; isSelf: boolean }> {
    const map = new Map<number, { name: string; isSelf: boolean }>();
    if (this.mpClient) {
      for (const p of this.mpClient.remotePlayers.values()) {
        const plot = p.ownHousePlot ?? 0;
        if (plot >= 1 && plot <= 9) {
          map.set(plot, { name: p.name, isSelf: false });
        }
      }
      if (this.ownHousePlot >= 1 && this.ownHousePlot <= 9) {
        map.set(this.ownHousePlot, { name: this.mpClient.playerName, isSelf: true });
      }
    } else if (this.ownHousePlot >= 1 && this.ownHousePlot <= 9) {
      map.set(this.ownHousePlot, { name: 'Bạn', isSelf: true });
    }
    return map;
  }

  public resolveHousePlotConflict(): void {
    if (!this.mpClient || this.ownHousePlot <= 0) return;
    const mySlot = this.mpClient.selfSlot || 0;
    if (mySlot <= 0) return;
    for (const p of this.mpClient.remotePlayers.values()) {
      if (p.ownHousePlot === this.ownHousePlot && (p.slot ?? 0) > 0 && (p.slot ?? 0) < mySlot) {
        const prevPlot = this.ownHousePlot;
        const nextPlot = this.claimHousePlot();
        if (this.activeMap === 'villa-interior' && this.currentInsideHousePlot === prevPlot) {
          this.currentInsideHousePlot = nextPlot;
        }
        break;
      }
    }
  }

  public enterPrivateHome(ownerName?: string): void {
    if (this.ownHousePlot <= 0) {
      this.claimHousePlot();
    }
    const label = ownerName?.trim()
      ? `🏠 Nhà riêng của ${ownerName.trim()} (Lô #${this.ownHousePlot}) · Đi ra cửa hoặc bấm E để ra xóm làng`
      : `🏠 Chào mừng về nhà riêng (Lô #${this.ownHousePlot}) · Đi ra cửa hoặc bấm E để ra xóm làng`;
    this.enterVillaInterior(this.ownHousePlot, label);
  }

  /**
   * Ensures unauthenticated / signed-out guests start outside standing on dry land (`outdoor-cove` promenade).
   */
  public spawnGuestOnWater(): void {
    this.cancelActiveCast();
    this.activeMap = 'outdoor-cove';
    this.ownHousePlot = 0;
    this.currentInsideHousePlot = 0;
    this.placeGuestOnLand();
    this.onMapTransition?.('outdoor-cove', 'Đã đăng xuất · Chuyển về chế độ khách trên bờ hồ');
    this.onStateChanged?.();
  }

  private enterVillaInterior(plotId: number, customToast?: string): void {
    this.cancelActiveCast();
    this.activeMap = 'villa-interior';
    this.currentInsideHousePlot = plotId > 0 ? plotId : this.ownHousePlot || 1;
    this.doorCooldown = 1.1;
    this.isSitting = false;
    this.skiff.sitBlend = 0;
    this.isCharJumping = false;
    this.charJumpVy = 0;
    this.jumpOffset = 0;
    this.fallTime = 0;
    this.skiff.isJumping = false;
    this.skiff.fallTime = 0;
    this.skiff.isClimbing = false;
    this.isMantling = false;
    this.skiff.mantleProgress = 0;
    this.charVelX = 0;
    this.charVelZ = 0;

    // MUST call setLocomotionMode('onFoot', ...) so rig.root (anglerPivot/rod) & messengerPlayer.root
    // are properly reparented from boatGroup into onFootGroup!
    this.skiff.waterDepth = 0;
    this.skiff.setLocomotionMode('onFoot', 0, 0, 2.95, Math.PI);
    this.env.setReticle(0, 0, false);
    this.sound.playFootstep('wood', false);

    let toast = customToast;
    if (!toast) {
      const owner = this.getHouseOwnersMap().get(this.currentInsideHousePlot);
      if (owner?.isSelf) {
        toast = `🏠 Chào mừng về nhà riêng của bạn (Lô #${this.currentInsideHousePlot}) · Đi ra cửa hoặc bấm E để ra ngoài`;
      } else if (owner) {
        toast = `🏠 Đã vào thăm nhà của ${owner.name} · Đi ra cửa hoặc bấm E để ra ngoài`;
      } else {
        toast = `🏠 Đã vào nhà làng #${this.currentInsideHousePlot} · Đi ra cửa hoặc bấm E để ra ngoài`;
      }
    }
    this.onMapTransition?.('villa-interior', toast);
    this.onStateChanged?.();
  }

  public enterCityWorld(customToast?: string): void {
    this.cancelActiveCast();
    this.activeMap = 'city-world';
    this.currentInsideHousePlot = 0;
    this.doorCooldown = 1.2;
    this.isSitting = false;
    this.skiff.sitBlend = 0;
    this.isCharJumping = false;
    this.charJumpVy = 0;
    this.jumpOffset = 0;
    this.fallTime = 0;
    this.skiff.isJumping = false;
    this.skiff.fallTime = 0;
    this.skiff.isClimbing = false;
    this.isMantling = false;
    this.skiff.mantleProgress = 0;
    this.charVelX = 0;
    this.charVelZ = 0;

    const sp = this.cityWorld.getEntrySpawn();
    this.skiff.waterDepth = 0;
    this.skiff.setLocomotionMode('onFoot', sp.x, sp.y, sp.z, sp.yaw);
    this.env.setReticle(0, 0, false);
    this.sound.playFootstep('rock', false);
    this.onMapTransition?.(
      'city-world',
      customToast ?? '🏙️ Chào mừng đến Thành Phố Sanctuary (/thanhpho) · Đi ra cổng Nam để về Hồ Câu!'
    );
    this.onStateChanged?.();
  }

  public exitCityWorld(): string {
    this.cancelActiveCast();
    this.activeMap = 'outdoor-cove';
    this.currentInsideHousePlot = 0;
    this.doorCooldown = 1.2;
    this.isSitting = false;
    this.skiff.sitBlend = 0;
    this.isCharJumping = false;
    this.charJumpVy = 0;
    this.jumpOffset = 0;
    this.fallTime = 0;
    this.skiff.isJumping = false;
    this.skiff.fallTime = 0;
    this.charVelX = 0;
    this.charVelZ = 0;

    const exit = this.env.getCityGateExitSpawn();
    this.skiff.waterDepth = 0;
    this.skiff.setLocomotionMode('onFoot', exit.x, exit.y, exit.z, exit.yaw);
    this.sound.playFootstep('rock', false);
    const msg = '🎣 Đã quay lại bờ hồ Sanctuary Cove!';
    this.onMapTransition?.('outdoor-cove', msg);
    this.onStateChanged?.();
    return msg;
  }

  public enterFarmhouseInterior(): string {
    this.cancelActiveCast();
    this.activeMap = 'farm-interior';
    this.currentInsideHousePlot = 0;
    this.doorCooldown = 1.1;
    this.isSitting = false;
    this.skiff.sitBlend = 0;
    this.isCharJumping = false;
    this.charJumpVy = 0;
    this.jumpOffset = 0;
    this.fallTime = 0;
    this.skiff.isJumping = false;
    this.skiff.fallTime = 0;
    this.skiff.isClimbing = false;
    this.isMantling = false;
    this.skiff.mantleProgress = 0;
    this.charVelX = 0;
    this.charVelZ = 0;

    this.skiff.waterDepth = 0;
    this.skiff.setLocomotionMode('onFoot', 0, 0, 2.95, Math.PI);
    this.env.setReticle(0, 0, false);
    this.sound.playFootstep('wood', false);
    const msg = '🏡 Chào mừng vào Nhà Nông Trại Cối Xay Gió · Đi lên thảm cửa hoặc bấm E để ra sân!';
    this.onMapTransition?.('farm-interior', msg);
    this.onStateChanged?.();
    return msg;
  }

  public exitFarmhouseInterior(): string {
    this.cancelActiveCast();
    this.activeMap = 'farm-world';
    this.currentInsideHousePlot = 0;
    this.doorCooldown = 1.1;
    this.isSitting = false;
    this.skiff.sitBlend = 0;
    this.isCharJumping = false;
    this.charJumpVy = 0;
    this.jumpOffset = 0;
    this.fallTime = 0;
    this.skiff.isJumping = false;
    this.skiff.fallTime = 0;
    this.charVelX = 0;
    this.charVelZ = 0;

    const exit = this.farmWorld.getFarmhouseExitSpawn();
    this.skiff.waterDepth = 0;
    this.skiff.setLocomotionMode('onFoot', exit.x, exit.y, exit.z, exit.yaw);
    this.sound.playFootstep('wood', false);
    const msg = '🌾 Đã bước ra sân Nông Trại Xanh!';
    this.onMapTransition?.('farm-world', msg);
    this.onStateChanged?.();
    return msg;
  }

  public enterFarmWorld(customToast?: string): void {
    this.cancelActiveCast();
    this.activeMap = 'farm-world';
    this.currentInsideHousePlot = 0;
    this.doorCooldown = 1.2;
    this.isSitting = false;
    this.skiff.sitBlend = 0;
    this.isCharJumping = false;
    this.charJumpVy = 0;
    this.jumpOffset = 0;
    this.fallTime = 0;
    this.skiff.isJumping = false;
    this.skiff.fallTime = 0;
    this.skiff.isClimbing = false;
    this.isMantling = false;
    this.skiff.mantleProgress = 0;
    this.charVelX = 0;
    this.charVelZ = 0;

    const sp = this.farmWorld.getEntrySpawn();
    this.skiff.waterDepth = 0;
    this.skiff.setLocomotionMode('onFoot', sp.x, sp.y, sp.z, sp.yaw);
    this.env.setReticle(0, 0, false);
    this.sound.playFootstep('sand', false);
    this.onMapTransition?.(
      'farm-world',
      customToast ?? '🌾 Chào mừng đến Nông Trại Xanh (/nongtrai) · Đi ra cổng Nam để về Hồ Câu!'
    );
    this.onStateChanged?.();
  }

  public exitFarmWorld(): string {
    this.cancelActiveCast();
    this.activeMap = 'outdoor-cove';
    this.currentInsideHousePlot = 0;
    this.doorCooldown = 1.2;
    this.isSitting = false;
    this.skiff.sitBlend = 0;
    this.isCharJumping = false;
    this.charJumpVy = 0;
    this.jumpOffset = 0;
    this.fallTime = 0;
    this.skiff.isJumping = false;
    this.skiff.fallTime = 0;
    this.charVelX = 0;
    this.charVelZ = 0;

    const exit = this.env.getFarmGateExitSpawn();
    this.skiff.waterDepth = 0;
    this.skiff.setLocomotionMode('onFoot', exit.x, exit.y, exit.z, exit.yaw);
    this.sound.playFootstep('sand', false);
    const msg = '🎣 Đã quay lại bờ hồ Sanctuary Cove!';
    this.onMapTransition?.('outdoor-cove', msg);
    this.onStateChanged?.();
    return msg;
  }

  private exitVillaInterior(): string {
    this.cancelActiveCast();
    const exitPlot = this.currentInsideHousePlot || this.ownHousePlot || 1;
    this.activeMap = 'outdoor-cove';
    this.currentInsideHousePlot = 0;
    this.doorCooldown = 1.1;
    this.isSitting = false;
    this.skiff.sitBlend = 0;
    this.isCharJumping = false;
    this.charJumpVy = 0;
    this.jumpOffset = 0;
    this.fallTime = 0;
    this.skiff.isJumping = false;
    this.skiff.fallTime = 0;
    this.charVelX = 0;
    this.charVelZ = 0;

    const exit = this.env.getHouseExitSpawn(exitPlot);
    this.skiff.waterDepth = 0;
    // Reparent cleanly into onFootGroup at porch spawn so shore fishing rod/line originates from the standing angler, NEVER the boat!
    this.skiff.setLocomotionMode('onFoot', exit.x, exit.y, exit.z, exit.yaw);
    this.sound.playFootstep('wood', false);
    const msg = 'Đã ra ngoài hiên nhà';
    this.onMapTransition?.('outdoor-cove', msg);
    this.onStateChanged?.();
    return msg;
  }

  public onKeyUp(code: string): void {
    this.keys.delete(code);
  }

  public onPointerMove(ndcX: number, ndcY: number): void {
    this.pointerNDC.set(ndcX, ndcY);
    this.pointerInside = true;
  }

  public onPointerDown(ndcX: number, ndcY: number, isUIClick: boolean): void {
    if (isUIClick) return;
    this.sound.unlock();
    this.pointerNDC.set(ndcX, ndcY);

    if (this.mode === 'replay') {
      this.setMode('play');
      return;
    }
    if (this.mode !== 'play') return;

    this.pointerDown = true;

    if (this.fishingState === 'idle') {
      if (this.activeMap !== 'outdoor-cove') return;
      if (this.skiff.locomotionMode === 'swimming') return;
      if (this.computeWaterHoverPoint()) {
        const origin = this.skiff.getActiveFocusWorldPos();
        const minCastDist = this.skiff.locomotionMode === 'boating' ? 2.1 : 1.55;
        const distFromPlayer = Math.hypot(
          this.hoverPoint.x - origin.x,
          this.hoverPoint.z - origin.z
        );
        if (distFromPlayer >= minCastDist && distFromPlayer <= 19.5) {
          this.startCast(this.hoverPoint.x, this.hoverPoint.z);
          this.hasUsedCastInPlay = true;
          this.onStateChanged?.();
        }
      }
    } else if (this.fishingState === 'waiting') {
      this.cancelActiveCast();
    } else if (this.fishingState === 'bite') {
      this.enterReeling();
    }
  }

  public onPointerUp(): void {
    this.pointerDown = false;
  }

  private computeWaterHoverPoint(): boolean {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.waterPlane, this.hoverPoint);
    if (!hit) return false;
    return this.env.isNavigableWater(this.hoverPoint.x, this.hoverPoint.z, 0.35);
  }

  private cancelActiveCast(): void {
    if (this.activeFish) {
      this.activeFish.state = 'cruise';
      this.activeFish.root.visible = true;
      this.activeFish = null;
    }
    this.skiff.configureCatchFishAppearance(null);
    this.fishingState = 'idle';
    this.reelProgress = 0;
    this.rodBend = 0;
    this.skiff.castWhipProgress = 1;
    this.skiff.fishSurgeIntensity = 0;
  }

  private startCast(targetX: number, targetZ: number): void {
    this.cancelActiveCast();
    this.fishingState = 'casting';
    const origin = this.skiff.getActiveFocusWorldPos();
    const castHeight = this.skiff.locomotionMode === 'boating' ? 1.45 : 1.32;
    this.castStartPos.copy(origin).add(new THREE.Vector3(0, castHeight, 0));
    this.castTargetPos.set(targetX, 0.02, targetZ);
    this.bobberPos.copy(this.castStartPos);
    this.castFlightTimer = 0;
    this.skiff.castWhipProgress = 0;
    this.rodBend = 0.25;
    if (this.skiff.locomotionMode === 'boating') {
      // Slight hull pitch reaction as the angler coils & whips the cast!
      this.skiff.addHullImpulse(-0.08, 0.16, 0);
    }
    this.sound.playCast();
  }

  private enterReeling(): void {
    this.fishingState = 'reeling';
    this.reelProgress = 0.08;
    this.skiff.reelPumpPhase = 0;
    this.fishSurgeTimer = 0.45;
    this.fishLateralOffset = 0;
    this.fishLateralTarget = 0.55;
    if (this.activeFish) {
      this.activeFish.state = 'hooked';
    }
    // Sharp hook-set jolt on rod (& skiff hull if aboard)!
    this.rodBend = 0.95;
    if (this.skiff.locomotionMode === 'boating') {
      this.skiff.addHullImpulse(-0.18, -0.26, 0.12);
    }
    this.vfx.spawnSplashShards(this.bobberPos.x, this.bobberPos.z, 8, 1.5, 3.0, 0.95);
    this.vfx.spawnDashedRing(this.bobberPos.x, this.bobberPos.z, 0.4, 2.3, 1.35, 0.95, 14);
    this.waveSim.addWorldImpulse(this.bobberPos.x, this.bobberPos.z, 0.85, -0.42);
  }

  /**
   * 100% Mighty Overhead Catch Heave + Hull Recoil + 18-Shard Water Crown!
   */
  private triggerFishLeap(): void {
    const sp = this.activeFish ? this.activeFish.species : SPECIES_CATALOG[0];

    this.vfx.spawnCatchCrownBurst(this.bobberPos.x, this.bobberPos.z);
    this.waveSim.addWorldImpulse(this.bobberPos.x, this.bobberPos.z, 1.05, -0.65);

    if (this.skiff.locomotionMode === 'boating') {
      // Mighty backward yank rocks the skiff stern-down / bow-up!
      this.skiff.addHullImpulse(-0.22, -0.45, 0);
    }
    this.skiff.fishSurgeIntensity = 0;

    if (this.activeFish) {
      this.activeFish.root.visible = false;
    }

    this.fishingState = 'leaping';
    this.leapStartPos.copy(this.bobberPos);
    this.leapWorldPos.copy(this.bobberPos);
    this.leapProgress = 0;
    this.rodBend = 0.12;
    this.skiff.configureCatchFishAppearance(sp);
    this.sound.playCatchFanfare();
  }

  private finalizeCatchAfterLeap(): void {
    const caughtFish = this.activeFish;
    const sp = caughtFish ? caughtFish.species : SPECIES_CATALOG[0];

    if (caughtFish) {
      caughtFish.root.visible = true;
      caughtFish.state = 'cruise';
      caughtFish.root.position.set(
        caughtFish.homePos.x + (Math.random() - 0.5) * 6,
        caughtFish.depthOffset,
        caughtFish.homePos.z + (Math.random() - 0.5) * 6
      );
      this.activeFish = null;
    }

    // Heavy fish lands in angler's hands -> body cushions impact (& boat bobs if aboard)!
    const weightScale = 0.7 + sp.fightStrength * 0.45;
    this.skiff.catchImpactRecoil = 1.0;
    if (this.skiff.locomotionMode === 'boating') {
      this.skiff.addHullImpulse(
        -0.42 * weightScale,
        0.25 * weightScale,
        (Math.random() - 0.5) * 0.18
      );
      const bp = this.skiff.boatGroup.position;
      this.vfx.spawnDashedRing(bp.x, bp.z, 0.65, 2.4, 1.5, 0.72, 16);
      this.waveSim.addWorldImpulse(bp.x, bp.z, 1.1, -0.35 * weightScale);
    }

    this.fishingState = 'caught';
    this.stateTimer = 2.5;
    this.reelProgress = 1;
    this.rodBend = 0;
    this.skiff.configureCatchFishAppearance(sp);

    if (this.mode === 'play') {
      const lengthCm = Math.round(
        sp.minCm + Math.pow(Math.random(), 0.78) * (sp.maxCm - sp.minCm)
      );
      const prev = this.saveState.records[sp.id];
      const isNewEntry = !prev || prev.count === 0;
      const isRecord = !prev || lengthCm > prev.bestCm;

      this.saveState.totalCaught += 1;
      this.saveState.records[sp.id] = {
        count: (prev?.count ?? 0) + 1,
        bestCm: Math.max(prev?.bestCm ?? 0, lengthCm)
      };
      persistSaveState(this.saveState);

      const hexStr = '#' + sp.bodyColor.toString(16).padStart(6, '0');
      this.recentCatchColors.push(hexStr);
      if (this.recentCatchColors.length > 4) this.recentCatchColors.shift();

      this.onCatchCallback?.({
        species: sp,
        lengthCm,
        isNewEntry,
        isRecord
      });
      this.onStateChanged?.();
    }
  }

  public update(dt: number, elapsed: number, modalOpen: boolean): void {
    if (this.mode === 'replay') {
      this.updateReplayPlayback(dt);
      return;
    }

    if (!modalOpen) {
      this.updatePlayerControls(dt);
    } else {
      this.env.setReticle(0, 0, false);
      this.skiff.locoSpeed = 0;
      this.applyRowSurgePhysics(dt, 0, 0);
    }

    this.syncSharedMotorboat(dt);
    this.updateFishingStateMachine(dt, elapsed);

    if (this.mode === 'play') {
      this.recordFrame(dt);
    }
  }

  private updatePlayerControls(dt: number): void {
    if (this.skiff.locomotionMode !== 'boating') {
      // Let the parked skiff glide naturally to rest on the water!
      this.applyRowSurgePhysics(dt, 0, 0);
      this.updateOnFootAndSwimControls(dt);
      return;
    }

    let throttle = 0;
    let turn = 0;
    const canDriveBoat = this.boatSeat === 'driver';
    if (canDriveBoat) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 0.78;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) turn += 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) turn -= 1;
    }

    if (
      (Math.abs(throttle) > 0.1 || Math.abs(turn) > 0.1) &&
      this.fishingState !== 'idle' &&
      this.fishingState !== 'leaping' &&
      this.fishingState !== 'caught'
    ) {
      this.cancelActiveCast();
    }

    this.applyRowSurgePhysics(dt, throttle, turn);

    if (this.fishingState === 'idle' && this.pointerInside && this.computeWaterHoverPoint()) {
      const dist = Math.hypot(
        this.hoverPoint.x - this.skiff.boatGroup.position.x,
        this.hoverPoint.z - this.skiff.boatGroup.position.z
      );
      this.env.setReticle(this.hoverPoint.x, this.hoverPoint.z, dist >= 2.1 && dist <= 19.5);
    } else {
      this.env.setReticle(0, 0, false);
    }
  }

  /**
   * Camera-Relative 3D Walking, Jogging (`Shift`), Shallow-Water Wading,
   * and Open-Water Breaststroke Swimming with Real Collisions, Stair Climbing & Foley!
   */
  private updateOnFootAndSwimControls(dt: number): void {
    let inFwd = 0;
    let inRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inFwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inRight -= 1;

    const isSprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const hasMoveInput = Math.abs(inFwd) > 0.05 || Math.abs(inRight) > 0.05;

    if (
      this.isSitting &&
      (hasMoveInput || this.skiff.locomotionMode !== 'onFoot')
    ) {
      this.isSitting = false;
    }
    if (this.isSitting) {
      this.skiff.sitBlend = Math.min(1, this.skiff.sitBlend + dt * 1.15);
    } else {
      this.skiff.sitBlend = Math.max(0, this.skiff.sitBlend - dt * 1.35);
    }

    if (
      hasMoveInput &&
      this.fishingState !== 'idle' &&
      this.fishingState !== 'leaping' &&
      this.fishingState !== 'caught'
    ) {
      this.cancelActiveCast();
    }

    const canLocomote = this.fishingState === 'idle';
    const camFwd = new THREE.Vector3();
    this.camera.getWorldDirection(camFwd);
    camFwd.y = 0;
    if (camFwd.lengthSq() < 1e-5) {
      camFwd.set(0, 0, -1);
    } else {
      camFwd.normalize();
    }
    const camRight = new THREE.Vector3(-camFwd.z, 0, camFwd.x);

    let wishX = 0;
    let wishZ = 0;
    if (canLocomote && hasMoveInput) {
      wishX = camFwd.x * inFwd + camRight.x * inRight;
      wishZ = camFwd.z * inFwd + camRight.z * inRight;
      const wLen = Math.hypot(wishX, wishZ);
      if (wLen > 1e-4) {
        wishX /= wLen;
        wishZ /= wLen;
      }
    }

    const curMode = this.skiff.locomotionMode;
    let maxSpeed = 2.68;
    if (curMode === 'swimming') {
      // Breaststroke surge pulse makes open-water swimming feel rhythmic & physical!
      const cyc = (((this.skiff.locoPhase / (Math.PI * 2)) % 1) + 1) % 1;
      const pullPulse = 0.78 + 0.42 * Math.max(0, Math.sin((cyc - 0.25) * Math.PI * 1.8));
      maxSpeed = (isSprint ? 3.45 : 2.25) * pullPulse;
    } else if (curMode === 'wading') {
      const depthDrag = 1.0 - THREE.MathUtils.clamp(this.skiff.waterDepth / 0.95, 0, 0.35);
      maxSpeed = (isSprint ? 3.35 : 2.25) * depthDrag;
    } else {
      maxSpeed = isSprint ? 4.65 : 3.05;
    }

    const accel = curMode === 'swimming' ? 6.8 : 13.5;
    const targetVx = wishX * maxSpeed;
    const targetVz = wishZ * maxSpeed;
    this.charVelX += (targetVx - this.charVelX) * Math.min(1, dt * accel);
    this.charVelZ += (targetVz - this.charVelZ) * Math.min(1, dt * accel);

    const actualSpeed = Math.hypot(this.charVelX, this.charVelZ);
    if (canLocomote) {
      if (this.firstPersonLookYaw !== null && !this.isSitting) {
        const turnRate = curMode === 'swimming' ? 10.5 : 16.5;
        this.skiff.playerYaw +=
          this.wrapAngle(this.firstPersonLookYaw - this.skiff.playerYaw) * Math.min(1, dt * turnRate);
      } else if (hasMoveInput) {
        const desiredYaw = Math.atan2(wishX, wishZ);
        const turnRate = curMode === 'swimming' ? 7.8 : 12.5;
        this.skiff.playerYaw +=
          this.wrapAngle(desiredYaw - this.skiff.playerYaw) * Math.min(1, dt * turnRate);
      }
    }

    const pos = this.skiff.playerWorldPos;
    const prevY = pos.y;
    const boat = this.skiff.boatGroup;

    if (this.doorCooldown > 0) {
      this.doorCooldown = Math.max(0, this.doorCooldown - dt);
    }

    // Dedicated Farm World (`/nongtrai`) & City World (`/thanhpho`) movement, normalized gait & exit gate triggers!
    if (this.activeMap === 'farm-world' || this.activeMap === 'city-world') {
      const nextX = pos.x + this.charVelX * dt;
      const nextZ = pos.z + this.charVelZ * dt;
      const res =
        this.activeMap === 'farm-world'
          ? this.farmWorld.resolveMovement(nextX, nextZ)
          : this.cityWorld.resolveMovement(nextX, nextZ);

      if (this.jumpCooldown > 0) this.jumpCooldown -= dt;
      let nextY = pos.y;
      if (this.isCharJumping) {
        this.charJumpVy -= (this.charJumpVy > 0 ? 11.2 : 9.81) * dt;
        nextY = pos.y + this.charJumpVy * dt;
        this.fallTime += dt;
        if (nextY <= res.height) {
          nextY = res.height;
          this.isCharJumping = false;
          this.charJumpVy = 0;
          this.jumpOffset = 0;
          this.fallTime = 0;
          this.skiff.isJumping = false;
          this.skiff.fallTime = 0;
          this.skiff.jumpHeight = 0;
          this.skiff.jumpRatio = 0;
          this.skiff.jumpLandRecoil = 1.0;
          this.sound.playFootstep(res.surface, true);
        } else {
          this.jumpOffset = nextY - res.height;
          this.skiff.jumpHeight = this.jumpOffset;
          this.skiff.jumpRatio = THREE.MathUtils.clamp(this.jumpOffset / 0.85, 0, 1);
          this.skiff.isJumping = true;
          this.skiff.fallTime = this.fallTime;
        }
      } else {
        nextY = res.height;
        this.jumpOffset = 0;
        this.skiff.isJumping = false;
        this.skiff.fallTime = 0;
        this.skiff.jumpHeight = 0;
        this.skiff.jumpRatio = 0;
      }

      pos.set(res.x, nextY, res.z);
      this.skiff.locomotionMode = 'onFoot';
      this.skiff.waterDepth = 0;

      if (!hasMoveInput && !this.isCharJumping && actualSpeed < 0.10) {
        this.idleTimer += dt;
      } else {
        this.idleTimer = 0;
      }
      this.skiff.idleDuration = this.idleTimer;

      // Exact same normalized walk/sprint gait speed as outdoor lake & villa interior!
      const normWalk = actualSpeed / 2.65;
      this.skiff.locoSpeed =
        actualSpeed > 0.08 ? THREE.MathUtils.clamp(normWalk, 0.15, isSprint ? 1.5 : 1.05) : 0;
      if (this.skiff.locoSpeed > 0.12 && !this.isCharJumping) {
        this.skiff.locoPhase += dt * (isSprint ? 13.0 : 9.6);
        const cosStep = Math.cos(this.skiff.locoPhase);
        if ((this.prevStepCos >= 0 && cosStep < 0) || (this.prevStepCos <= 0 && cosStep > 0)) {
          this.sound.playFootstep(res.surface, isSprint);
        }
        this.prevStepCos = cosStep;
      }
      this.env.setReticle(0, 0, false);

      if (this.doorCooldown <= 0) {
        if (this.activeMap === 'farm-world' && !this.farmWorld.buildMode && this.farmWorld.isAtFarmhouseDoor(pos.x, pos.z)) {
          this.enterFarmhouseInterior();
        } else if (this.activeMap === 'farm-world' && this.farmWorld.isAtExitGate(pos.x, pos.z)) {
          this.exitFarmWorld();
        } else if (this.activeMap === 'city-world' && this.cityWorld.isAtExitGate(pos.x, pos.z)) {
          this.exitCityWorld();
        }
      }
      return;
    }

    // Dedicated Villa Interior & Farmhouse Interior Map movement & exit door trigger!
    if (this.isIndoors) {
      const nextX = pos.x + this.charVelX * dt;
      const nextZ = pos.z + this.charVelZ * dt;
      const resolvedIn =
        this.activeMap === 'farm-interior'
          ? this.farmhouseInterior.resolveMovement(nextX, nextZ)
          : this.villaInterior.resolveMovement(nextX, nextZ);

      if (this.jumpCooldown > 0) this.jumpCooldown -= dt;
      let nextY = pos.y;
      if (this.isCharJumping) {
        this.charJumpVy -= (this.charJumpVy > 0 ? 11.2 : 9.81) * dt;
        nextY = pos.y + this.charJumpVy * dt;
        if (nextY <= 0) {
          nextY = 0;
          this.isCharJumping = false;
          this.charJumpVy = 0;
          this.jumpOffset = 0;
          this.fallTime = 0;
          this.skiff.isJumping = false;
          this.skiff.fallTime = 0;
          this.skiff.jumpHeight = 0;
          this.skiff.jumpLandRecoil = 1.0;
          this.sound.playFootstep('wood', false);
        } else {
          this.skiff.isJumping = true;
          this.skiff.jumpHeight = nextY;
        }
      } else {
        nextY = 0;
        this.skiff.isJumping = false;
        this.skiff.fallTime = 0;
      }

      pos.set(resolvedIn.x, nextY, resolvedIn.z);
      this.skiff.locomotionMode = 'onFoot';
      this.skiff.waterDepth = 0;

      if (!hasMoveInput && !this.isCharJumping && actualSpeed < 0.10) {
        this.idleTimer += dt;
      } else {
        this.idleTimer = 0;
      }
      this.skiff.idleDuration = this.idleTimer;

      const normWalk = actualSpeed / 2.65;
      this.skiff.locoSpeed = actualSpeed > 0.08 ? THREE.MathUtils.clamp(normWalk, 0.15, isSprint ? 1.5 : 1.05) : 0;
      if (this.skiff.locoSpeed > 0.12 && !this.isCharJumping) {
        const prevCos = this.prevStepCos;
        this.skiff.locoPhase += dt * (isSprint ? 13.0 : 9.6);
        const curCos = Math.cos(this.skiff.locoPhase);
        if ((prevCos >= 0 && curCos < 0) || (prevCos <= 0 && curCos > 0)) {
          this.sound.playFootstep('wood', isSprint);
        }
        this.prevStepCos = curCos;
      }

      // Stepping onto the glowing exit mat returns smoothly outside!
      if (this.doorCooldown <= 0) {
        if (this.activeMap === 'farm-interior' && this.farmhouseInterior.isAtExitDoor(pos.x, pos.z)) {
          this.exitFarmhouseInterior();
        } else if (this.activeMap === 'villa-interior' && this.villaInterior.isAtExitDoor(pos.x, pos.z)) {
          this.exitVillaInterior();
        }
      }
      return;
    }

    // Outdoor Farm Gate & City Gate portals: walking through either archway transitions cleanly to `/nongtrai` or `/thanhpho`!
    if (
      this.doorCooldown <= 0 &&
      !this.skiff.isClimbing &&
      !this.isMantling &&
      !this.isCharJumping
    ) {
      if (this.env.isAtFarmGate(pos.x, pos.z)) {
        this.enterFarmWorld();
        return;
      }
      if (this.env.isAtCityGate(pos.x, pos.z)) {
        this.enterCityWorld();
        return;
      }
    }

    // Outdoor doorway portal: walking through ANY house's front door (your own OR a friend's!) enters that house!
    if (
      this.doorCooldown <= 0 &&
      !this.skiff.isClimbing &&
      !this.isMantling &&
      !this.isCharJumping
    ) {
      const doorPlot = this.env.getDoorwayPlotAt(pos.x, pos.z, pos.y);
      if (doorPlot > 0) {
        this.enterVillaInterior(doorPlot);
        return;
      }
    }

    // Ledge-mantle / cliff top-out (`vượt mép đá`):
    // Realistic 3-phase climb top-out:
    //   1) Pull chest up to rim (Y rises while staying close to rock face)
    //   2) Press palms & hook high knee onto ledge (weight shifts forward over rock top)
    //   3) Step up & counterbalance cleanly into upright standing!
    if (this.isMantling) {
      this.mantleTimer += dt;
      const t = Math.min(1, this.mantleTimer / this.mantleDuration);
      this.skiff.playerYaw += this.wrapAngle(this.mantleYaw - this.skiff.playerYaw) * Math.min(1, dt * 16);

      // Weighted 3-phase Y curve (pulls up to rim in Phase 1-2, settles smoothly in Phase 3)
      let yRatio = 1;
      if (t < 0.35) {
        const u = t / 0.35;
        yRatio = 0.56 * (u * u * (3 - 2 * u));
      } else if (t < 0.70) {
        const u = (t - 0.35) / 0.35;
        yRatio = 0.56 + 0.44 * (u * u * (3 - 2 * u));
      }

      // Weighted 3-phase XZ curve (stays close to wall during pull-up, transfers weight over rim in Phase 2-3)
      let xzRatio = 1;
      if (t < 0.35) {
        const u = t / 0.35;
        xzRatio = 0.12 * (u * u);
      } else if (t < 0.70) {
        const u = (t - 0.35) / 0.35;
        xzRatio = 0.12 + 0.72 * (u * u * (3 - 2 * u));
      } else {
        const u = (t - 0.70) / 0.30;
        xzRatio = 0.84 + 0.16 * (1 - Math.pow(1 - u, 2));
      }

      // Mid-mantle foothold sound when lead shoe plants onto the rock ledge
      if (!this.mantleStepPlayed && t >= 0.56) {
        this.mantleStepPlayed = true;
        this.sound.playFootstep('sand', false);
      }

      pos.set(
        THREE.MathUtils.lerp(this.mantleStart.x, this.mantleEnd.x, xzRatio),
        THREE.MathUtils.lerp(this.mantleStart.y, this.mantleEnd.y, yRatio),
        THREE.MathUtils.lerp(this.mantleStart.z, this.mantleEnd.z, xzRatio)
      );

      this.charVelX = 0;
      this.charVelZ = 0;
      this.skiff.isClimbing = false;
      this.skiff.mantleProgress = t;
      this.skiff.locomotionMode = 'onFoot';
      this.skiff.waterDepth = 0;
      this.skiff.locoSpeed = 0;

      if (t >= 1) {
        pos.copy(this.mantleEnd);
        this.isMantling = false;
        this.mantleStepPlayed = false;
        this.skiff.mantleProgress = 0;
        this.sound.playFootstep('sand', false);
        this.onStateChanged?.();
      }
      return;
    }

    // Rock & Waterfall Cliff Climbing (`leo trèo`):
    // Push toward any tall waterfall ledge or boulder to latch on & climb hand-over-hand up to the mossy top!
    const nearbyClimbRock = !this.skiff.isClimbing
      ? this.env.findClimbableRock(
          pos.x,
          pos.y,
          pos.z,
          hasMoveInput ? wishX : 0,
          hasMoveInput ? wishZ : 0
        )
      : null;
    if (this.skiff.isClimbing || (nearbyClimbRock && hasMoveInput && this.fishingState === 'idle')) {
      const rock = this.skiff.isClimbing
        ? (this.lockedClimbRock ?? this.env.findClimbableRock(pos.x, pos.y, pos.z, 0, 0))
        : nearbyClimbRock;
      if (rock && this.fishingState === 'idle') {
        const toRockX = rock.x - pos.x;
        const toRockZ = rock.z - pos.z;
        const distToCenter = Math.max(0.001, Math.hypot(toRockX, toRockZ));
        const inDirX = toRockX / distToCenter;
        const inDirZ = toRockZ / distToCenter;
        const pushDot = hasMoveInput ? wishX * inDirX + wishZ * inDirZ : 0;

        if (!this.skiff.isClimbing && pushDot > 0.30) {
          this.skiff.isClimbing = true;
          this.lockedClimbRock = rock;
          this.isCharJumping = false;
          this.jumpOffset = 0;
          this.charJumpVy = 0;
          this.fallTime = 0;
          this.skiff.isJumping = false;
          this.skiff.fallTime = 0;
        }

        if (this.skiff.isClimbing) {
          // Face directly into the cliff wall
          const wallYaw = Math.atan2(inDirX, inDirZ);
          this.skiff.playerYaw += this.wrapAngle(wallYaw - this.skiff.playerYaw) * Math.min(1, dt * 14);

          // Climb up with rhythmic pull-up heave surges instead of robotic constant speed
          const baseClimbSpeed = pushDot > 0.15 ? 1.68 : pushDot < -0.20 ? -1.48 : 0;
          const heavePulse = 0.72 + 0.56 * Math.abs(Math.sin(this.skiff.climbPhase));
          const climbSpeed = baseClimbSpeed * heavePulse;
          const nextClimbY = pos.y + climbSpeed * dt;
          if (Math.abs(baseClimbSpeed) > 0.1) {
            const prevStep = Math.floor(this.skiff.climbPhase / Math.PI);
            this.skiff.climbPhase += dt * baseClimbSpeed * 3.8;
            if (Math.floor(this.skiff.climbPhase / Math.PI) !== prevStep) {
              this.sound.playFootstep('sand', false);
            }
          }

          // Hug the exact rotated-ellipse outer wall surface cleanly (zero gap or clipping!)
          const cosR = Math.cos(rock.yaw);
          const sinR = Math.sin(rock.yaw);
          const outX = -inDirX;
          const outZ = -inDirZ;
          const locX = outX * cosR - outZ * sinR;
          const locZ = outX * sinR + outZ * cosR;
          const ellipSurfR =
            (rock.rx * rock.rz) /
            Math.max(0.001, Math.hypot(rock.rz * locX, rock.rx * locZ));
          const clingDist = ellipSurfR + 0.30;
          let cx = rock.x - inDirX * clingDist;
          let cz = rock.z - inDirZ * clingDist;

          // Trigger realistic 3-phase ledge-mantle when reaching near the top rim!
          if (nextClimbY >= rock.topY - 0.52 && baseClimbSpeed > 0) {
            const topDist = Math.max(0, Math.min(ellipSurfR * 0.52, ellipSurfR - 0.45));
            this.isMantling = true;
            this.mantleTimer = 0;
            this.mantleStepPlayed = false;
            this.mantleYaw = wallYaw;
            this.mantleStart.set(cx, nextClimbY, cz);
            this.mantleEnd.set(
              rock.x - inDirX * topDist,
              rock.topY,
              rock.z - inDirZ * topDist
            );
            this.skiff.isClimbing = false;
            this.lockedClimbRock = null;
            this.skiff.mantleProgress = 0.001;
            this.skiff.locomotionMode = 'onFoot';
            this.skiff.waterDepth = 0;
            this.skiff.locoSpeed = 0;
            return;
          }

          // Detach smoothly when climbing back down to ground/water
          const groundBelow = this.env.sampleWalkableSurface(cx, cz, 0);
          if (climbSpeed < 0 && nextClimbY <= Math.max(0, groundBelow.height) + 0.08) {
            pos.set(cx, Math.max(0, groundBelow.height), cz);
            this.skiff.isClimbing = false;
            this.lockedClimbRock = null;
            return;
          }

          pos.set(cx, nextClimbY, cz);
          this.skiff.locomotionMode = 'onFoot';
          this.skiff.waterDepth = 0;
          this.skiff.locoSpeed = Math.abs(climbSpeed) > 0.1 ? 0.8 : 0;
          return;
        }
      } else {
        this.skiff.isClimbing = false;
        this.lockedClimbRock = null;
      }
    }

    const nextX = pos.x + this.charVelX * dt;
    const nextZ = pos.z + this.charVelZ * dt;

    const resolved = this.env.resolveCharacterMovement(
      pos.x,
      pos.y,
      pos.z,
      nextX,
      nextZ,
      boat.position.x,
      boat.position.z,
      boat.rotation.y
    );
    const surf = this.env.sampleWalkableSurface(resolved.x, resolved.z, pos.y);
    const groundMode: LocomotionMode =
      surf.waterDepth >= 0.54 ? 'swimming' : surf.waterDepth > 0.06 ? 'wading' : 'onFoot';

    // Sample left & right sneaker stance offsets (`+-0.11m`) on sloped banks so neither shoe clips uphill grass!
    let footClearHeight = surf.height;
    if (groundMode === 'onFoot' && surf.surface !== 'wood') {
      const rightVecX = Math.cos(this.skiff.playerYaw) * 0.11;
      const rightVecZ = -Math.sin(this.skiff.playerYaw) * 0.11;
      const surfL = this.env.sampleWalkableSurface(resolved.x - rightVecX, resolved.z - rightVecZ, pos.y);
      const surfR = this.env.sampleWalkableSurface(resolved.x + rightVecX, resolved.z + rightVecZ, pos.y);
      footClearHeight = Math.max(surf.height, Math.min(surf.height + 0.08, Math.max(surfL.height, surfR.height)));
    }

    if (this.jumpCooldown > 0) {
      this.jumpCooldown -= dt;
    }

    // Update high-drop landing crouch recovery timer
    if (this.landRecoveryTimer > 0) {
      this.landRecoveryTimer = Math.max(0, this.landRecoveryTimer - dt);
      this.skiff.landRecoveryProgress =
        this.landRecoveryTimer > 0 ? 1 - this.landRecoveryTimer / this.landRecoveryDuration : 0;
      if (this.skiff.landRecoveryProgress < 0.55) {
        this.charVelX *= Math.max(0, 1 - dt * 8.5);
        this.charVelZ *= Math.max(0, 1 - dt * 8.5);
      }
    } else {
      this.skiff.landRecoveryProgress = 0;
    }

    const targetY = groundMode === 'swimming' ? 0 : footClearHeight;
    let nextY = pos.y;

    // Stepping off a high rock/cliff automatically enters controlled airborne free-fall!
    if (!this.isCharJumping && pos.y > targetY + 0.24) {
      this.isCharJumping = true;
      this.fallPeakY = pos.y;
      this.charJumpVy = 0.22;
      this.fallTime = 0.08;
      this.landRecoveryTimer = 0;
      this.skiff.landRecoveryProgress = 0;
    }

    let landedDropHeight = 0;
    if (this.isCharJumping) {
      this.fallPeakY = Math.max(this.fallPeakY, pos.y);
      // Realistic Earth gravity (9.81 m/s^2 falling, 11.2 rising) with natural acceleration & momentum!
      if (this.charJumpVy > 0) {
        this.charJumpVy -= 11.2 * dt;
      } else {
        this.charJumpVy = Math.max(-11.5, this.charJumpVy - 9.81 * dt);
      }
      nextY = pos.y + this.charJumpVy * dt;

      if (this.charJumpVy < -0.25) {
        this.fallTime += dt;
      }

      if (nextY <= targetY) {
        // Touchdown landing!
        nextY = targetY;
        landedDropHeight = Math.max(0, this.fallPeakY - targetY);
        this.jumpOffset = 0;
        this.charJumpVy = 0;
        this.isCharJumping = false;
        this.fallTime = 0;
        this.skiff.isJumping = false;
        this.skiff.fallTime = 0;
        this.skiff.jumpHeight = 0;
        this.skiff.jumpRatio = 1.0;
        this.skiff.jumpLandRecoil = 1.0;

        if (groundMode !== 'swimming') {
          const isHighDrop = landedDropHeight > 1.05;
          this.sound.playFootstep(surf.surface === 'wood' ? 'wood' : 'sand', false);
          this.vfx.spawnDashedRing(
            resolved.x,
            resolved.z,
            isHighDrop ? 0.45 : 0.32,
            isHighDrop ? 2.35 : 1.65,
            isHighDrop ? 0.65 : 0.45,
            isHighDrop ? 0.85 : 0.65,
            14
          );
          if (isHighDrop) {
            this.landRecoveryTimer = this.landRecoveryDuration;
            this.skiff.landRecoveryProgress = 0.001;
          }
        }
      } else {
        this.jumpOffset = Math.max(0, nextY - targetY);
        this.skiff.isJumping = true;
        this.skiff.fallTime = this.fallTime;
        this.skiff.jumpHeight = this.jumpOffset;
        const estApex = Math.max(0.68, this.fallPeakY - targetY);
        this.skiff.jumpRatio =
          this.charJumpVy > 0
            ? THREE.MathUtils.clamp((this.jumpOffset / estApex) * 0.5, 0, 0.5)
            : THREE.MathUtils.clamp(0.5 + (1.0 - this.jumpOffset / estApex) * 0.5, 0.5, 1.0);
      }
    } else {
      nextY = pos.y + (targetY - pos.y) * Math.min(1, dt * 16.0);
      this.jumpOffset = 0;
      this.fallTime = 0;
      this.skiff.isJumping = false;
      this.skiff.fallTime = 0;
      this.skiff.jumpHeight = 0;
    }

    // Stay in airborne 'onFoot' mode while high above water — only splash into 'swimming' upon hitting the surface!
    const newMode: LocomotionMode =
      this.isCharJumping && nextY > 0.22 ? 'onFoot' : groundMode;

    pos.set(resolved.x, nextY, resolved.z);
    this.skiff.waterDepth = newMode === 'onFoot' && nextY > 0.22 ? 0 : surf.waterDepth;

    // Track standing still duration for organic idle breathing & fidget animations (`messenger.abeto.co`)
    if (!hasMoveInput && !this.isCharJumping && actualSpeed < 0.10 && this.fishingState === 'idle') {
      this.idleTimer += dt;
    } else {
      this.idleTimer = 0;
    }
    this.skiff.idleDuration = this.idleTimer;

    if (newMode !== curMode) {
      if (newMode === 'swimming') {
        this.cancelActiveCast();
        this.isCharJumping = false;
        this.jumpOffset = 0;
        this.charJumpVy = 0;
        this.fallTime = 0;
        this.skiff.isJumping = false;
        this.skiff.fallTime = 0;
        this.skiff.jumpHeight = 0;
        const jumpedFromHeight = prevY > 0.42 || landedDropHeight > 0.42;
        this.vfx.spawnSplashShards(
          pos.x,
          pos.z,
          jumpedFromHeight ? 13 : 6,
          jumpedFromHeight ? 1.55 : 0.85,
          jumpedFromHeight ? 3.3 : 1.9,
          jumpedFromHeight ? 0.95 : 0.65
        );
        this.vfx.spawnDashedRing(
          pos.x,
          pos.z,
          0.28,
          jumpedFromHeight ? 2.45 : 1.55,
          1.45,
          0.88,
          16
        );
        this.waveSim.addWorldImpulse(pos.x, pos.z, 0.92, jumpedFromHeight ? -0.56 : -0.28);
        if (jumpedFromHeight) {
          this.sound.playWaterPlunge();
        } else {
          this.sound.playSwimStroke(false);
        }
      }
      this.skiff.locomotionMode = newMode;
      this.onStateChanged?.();
    }

    // Normalized gait/swim animation speed & phase advancement
    if (newMode === 'swimming') {
      const normSwim = actualSpeed / 2.15;
      this.skiff.locoSpeed = hasMoveInput
        ? THREE.MathUtils.clamp(normSwim, 0.25, isSprint ? 1.55 : 1.05)
        : 0;

      if (this.skiff.locoSpeed > 0.12) {
        const swimCycleRate = (isSprint ? 1.28 : 0.92) * Math.PI * 2;
        this.skiff.locoPhase += dt * swimCycleRate;
        const curCyc = (((this.skiff.locoPhase / (Math.PI * 2)) % 1) + 1) % 1;

        // Trigger breaststroke splash, wake plume, bubbles & audio on each power pull (cyc crossing 0.32)!
        if (this.prevSwimCycle < 0.32 && curCyc >= 0.32) {
          const fwdX = Math.sin(this.skiff.playerYaw);
          const fwdZ = Math.cos(this.skiff.playerYaw);
          const strokeX = pos.x + fwdX * 0.22;
          const strokeZ = pos.z + fwdZ * 0.22;
          this.vfx.spawnDashedRing(strokeX, strokeZ, 0.26, 1.85, 1.45, 0.78, 14);
          this.vfx.spawnSplashShards(strokeX, strokeZ, isSprint ? 6 : 4, 0.85, 1.8, 0.62);
          this.vfx.spawnBubble(pos.x - fwdX * 0.25, pos.z - fwdZ * 0.25);
          this.vfx.spawnWakePlume(
            pos.x - fwdX * 0.32,
            pos.z - fwdZ * 0.32,
            this.skiff.playerYaw,
            isSprint ? 0.52 : 0.36
          );
          this.waveSim.addWorldImpulse(strokeX, strokeZ, 0.76, isSprint ? -0.34 : -0.24);
          this.sound.playSwimStroke(isSprint);
        }
        this.prevSwimCycle = curCyc;
      } else {
        // Gentle treading-water ripples while floating in place!
        this.treadRippleTimer -= dt;
        if (this.treadRippleTimer <= 0) {
          this.treadRippleTimer = 0.92;
          this.vfx.spawnDashedRing(pos.x, pos.z, 0.22, 1.15, 1.35, 0.45, 12);
          this.waveSim.addWorldImpulse(pos.x, pos.z, 0.55, -0.12);
        }
      }
      this.env.setReticle(0, 0, false);
      return;
    }

    // Walking / Jogging / Shallow Wading stride cadence & footstep foley
    const normWalk = actualSpeed / 3.05;
    this.skiff.locoSpeed =
      canLocomote && actualSpeed > 0.12
        ? THREE.MathUtils.clamp(normWalk, 0.18, isSprint ? 1.55 : 1.02)
        : 0;

    if (this.skiff.locoSpeed > 0.15) {
      const strideRate = 3.15 * actualSpeed;
      this.skiff.locoPhase += dt * strideRate;
      const curCos = Math.cos(this.skiff.locoPhase);

      // Left heel-strike occurs as cos(ph) crosses + -> -; Right heel-strike occurs as cos(ph) crosses - -> +!
      if ((this.prevStepCos > 0 && curCos <= 0) || (this.prevStepCos < 0 && curCos >= 0)) {
        if (newMode === 'wading') {
          const depthRatio = THREE.MathUtils.clamp(surf.waterDepth / 0.52, 0.15, 1.0);
          this.vfx.spawnDashedRing(pos.x, pos.z, 0.16, 1.15 + depthRatio * 0.55, 1.2, 0.72, 12);
          this.vfx.spawnSplashShards(
            pos.x,
            pos.z,
            isSprint ? 5 : 3,
            0.75,
            1.65 + depthRatio * 0.6,
            0.58
          );
          this.waveSim.addWorldImpulse(pos.x, pos.z, 0.58, -0.22 * (0.6 + depthRatio));
          this.sound.playWadeStep(depthRatio);
        } else {
          this.sound.playFootstep(surf.surface === 'water' ? 'sand' : surf.surface, isSprint);
        }
      }
      this.prevStepCos = curCos;
    }

    // Cast reticle from shore, docks, islands, or shallow wading!
    if (this.fishingState === 'idle' && this.pointerInside && this.computeWaterHoverPoint()) {
      const dist = Math.hypot(this.hoverPoint.x - pos.x, this.hoverPoint.z - pos.z);
      this.env.setReticle(this.hoverPoint.x, this.hoverPoint.z, dist >= 1.55 && dist <= 19.5);
    } else {
      this.env.setReticle(0, 0, false);
    }
  }

  /**
   * Asymmetric Biomechanical Heavy Rowing Physics:
   * - Quick effortless forward reach (recovery) -> Heavy water bite resistance -> Powerful full-body heave!
   * - Stroke-pulsed turning torque (`A`/`D`) with torso shoulder twist & gunwale roll!
   * - Commits to completing started strokes smoothly when keys are released (zero mid-air snap!).
   */
  private applyRowSurgePhysics(dt: number, throttle: number, turn: number): void {
    const isMotorboating = this.skiff.isMotorboat && this.skiff.locomotionMode === 'boating';
    const hasInput = Math.abs(throttle) > 0.05 || Math.abs(turn) > 0.05;

    // If sitting in the passenger seat (on motorboat OR wooden rowboat), do NOT drive/row the boat!
    if (this.skiff.locomotionMode === 'boating' && this.boatSeat === 'passenger') {
      this.forwardVelocity *= Math.exp(-dt * 2.5);
      this.turnVelocity *= Math.exp(-dt * 3.5);
      this.skiff.oarActivity += (0 - this.skiff.oarActivity) * Math.min(1, dt * 8.0);
      return;
    }

    let forwardThrust = 0;
    let turnImpulse = 0;

    if (isMotorboating) {
      // Smooth continuous outboard motorboat driving (1.5x faster, planing pitch, prop-wash wake & engine sound!)
      this.strokeFinishing = false;
      this.skiff.oarActivity += (0 - this.skiff.oarActivity) * Math.min(1, dt * 8.0);
      const isBoost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      const targetThrottle =
        this.fishingState === 'idle'
          ? Math.min(1, Math.abs(throttle) * (isBoost ? 1.0 : 0.78) + Math.abs(turn) * 0.18)
          : 0;
      const targetSteer = this.fishingState === 'idle' ? turn : 0;

      this.skiff.motorThrottle += (targetThrottle - this.skiff.motorThrottle) * Math.min(1, dt * 7.5);
      this.skiff.motorSteer += (targetSteer - this.skiff.motorSteer) * Math.min(1, dt * 9.0);
      this.skiff.motorReverse = this.fishingState === 'idle' && (throttle < -0.05 || this.forwardVelocity < -0.35);

      if (this.fishingState === 'idle') {
        const speedMul = isBoost ? 1.24 : 1.0;
        if (Math.abs(throttle) > 0.05) {
          forwardThrust = throttle * 14.5 * speedMul;
        }
        if (Math.abs(turn) > 0.05) {
          const speedSteerAuthority = 1.0 + Math.min(0.75, Math.abs(this.forwardVelocity) * 0.14);
          turnImpulse = turn * 6.2 * speedSteerAuthority;
        }
      }

      if (this.mode === 'play') {
        if (hasInput) {
          this.sound.unlock();
        }
        this.sound.updateMotorboatEngine(true, this.skiff.motorThrottle, dt);
      } else {
        this.sound.updateMotorboatEngine(false, 0, dt);
      }
    } else {
      this.skiff.motorThrottle += (0 - this.skiff.motorThrottle) * Math.min(1, dt * 8.0);
      this.skiff.motorSteer += (0 - this.skiff.motorSteer) * Math.min(1, dt * 8.0);
      this.skiff.motorSpeedNorm += (0 - this.skiff.motorSpeedNorm) * Math.min(1, dt * 6.0);
      this.skiff.motorReverse = false;
      this.sound.updateMotorboatEngine(false, 0, dt);

      if (Math.abs(throttle) > 0.05) {
        this.lastThrottleDir = throttle >= 0 ? 1 : -1;
      } else if (hasInput) {
        this.lastThrottleDir = 1;
      }

      if (hasInput && this.fishingState === 'idle') {
        this.strokeFinishing = true;
      }

      // Differential oar effort & torso twist when turning left (`A`: starboard right oar heaves hard!) or right (`D`)
      const targetLeftEffort = turn > 0.1 ? 0.25 : turn < -0.1 ? 1.32 : 1.0;
      const targetRightEffort = turn < -0.1 ? 0.25 : turn > 0.1 ? 1.32 : 1.0;
      const targetTwist = turn > 0.1 ? 1.0 : turn < -0.1 ? -1.0 : 0.0;

      this.skiff.leftOarEffort += (targetLeftEffort - this.skiff.leftOarEffort) * Math.min(1, dt * 9);
      this.skiff.rightOarEffort += (targetRightEffort - this.skiff.rightOarEffort) * Math.min(1, dt * 9);
      this.skiff.rowTorsoTwist += (targetTwist - this.skiff.rowTorsoTwist) * Math.min(1, dt * 8);

      if ((hasInput || this.strokeFinishing) && this.fishingState === 'idle') {
        this.skiff.oarActivity += (1.0 - this.skiff.oarActivity) * Math.min(1, dt * 10.0);

        const curCos = Math.cos(this.skiff.oarPhase);
        const curSin = Math.sin(this.skiff.oarPhase);

        // ASYMMETRIC STROKE SPEED:
        // Recovery in air (curCos > 0) is brisk (5.2 rad/s);
        // Underwater heavy bite (curCos < 0) resists strongly at peak catch (-curCos ~ 1 -> 2.75 rad/s) so you SEE the heavy water load!
        const inWaterLoad = curCos < 0 ? Math.pow(-curCos, 0.8) : 0;
        const strokeRate = (curCos > 0 ? 5.15 : 4.2 - inWaterLoad * 1.55) * this.lastThrottleDir;
        this.skiff.oarPhase += dt * strokeRate;

        const newCos = Math.cos(this.skiff.oarPhase);

        // Detect exact moment blades plunge into the water (Catch!)
        if (
          (this.lastThrottleDir > 0 && this.prevStrokeCos > 0 && newCos <= 0) ||
          (this.lastThrottleDir < 0 && this.prevStrokeCos < 0 && newCos >= 0)
        ) {
          // Hull slightly squats & rocks as blades bite into heavy water!
          this.skiff.addHullImpulse(-0.14, -0.34 * this.lastThrottleDir, -turn * 0.24);

          if (this.skiff.leftOarEffort > 0.45) {
            const lp = this.skiff.getOarBladeWorldPos('left');
            this.vfx.spawnDashedRing(lp.x, lp.z, 0.24, 1.62, 1.6, 0.88, 16);
            this.vfx.spawnSplashShards(lp.x, lp.z, 5, 0.85, 1.85, 0.68);
            this.waveSim.addWorldImpulse(lp.x, lp.z, 0.72, -0.42);
          }
          if (this.skiff.rightOarEffort > 0.45) {
            const rp = this.skiff.getOarBladeWorldPos('right');
            this.vfx.spawnDashedRing(rp.x, rp.z, 0.24, 1.62, 1.6, 0.88, 16);
            this.vfx.spawnSplashShards(rp.x, rp.z, 5, 0.85, 1.85, 0.68);
            this.waveSim.addWorldImpulse(rp.x, rp.z, 0.72, -0.42);
          }
          if (this.mode === 'play') {
            this.sound.playOarSplash();
          }
        }
        this.prevStrokeCos = newCos;

        // If player released keys, finish the stroke smoothly back to neutral feather (sin ~ 0, cos > 0)!
        if (!hasInput && newCos > 0.75 && Math.abs(curSin) < 0.32) {
          this.strokeFinishing = false;
        }

        // POWERFUL STROKE-PULSED PROPULSION & TURN TORQUE!
        // Boat checks slightly on forward body reach, then surges dramatically during underwater heave!
        const pullPower = this.lastThrottleDir > 0 ? Math.max(0, -newCos) : Math.max(0, newCos);
        const bodyReachCheck = newCos > 0 ? -newCos * 0.85 : 0;

        if (Math.abs(throttle) > 0.05 || this.strokeFinishing) {
          const effThrottle = hasInput ? throttle : this.lastThrottleDir * 0.45;
          forwardThrust = effThrottle * (Math.pow(pullPower, 1.25) * 14.8 + bodyReachCheck);
        }

        if (Math.abs(turn) > 0.05) {
          // Stroke-pulsed turning heave (plus small baseline rudder authority so turning feels responsive AND physical!)
          turnImpulse = turn * (0.95 + Math.pow(pullPower, 1.15) * 6.8);
        }
      } else {
        this.skiff.oarActivity += (0 - this.skiff.oarActivity) * Math.min(1, dt * 6.0);
      }
    }

    // Momentum glide & water resistance between strokes (fluid planing glide on motorboat!)
    this.forwardVelocity += forwardThrust * dt;
    this.forwardVelocity *= Math.exp(-dt * (isMotorboating ? 1.52 : 2.15));

    if (isMotorboating) {
      const targetSpdNorm = THREE.MathUtils.clamp(Math.abs(this.forwardVelocity) / 8.5, 0, 1);
      this.skiff.motorSpeedNorm += (targetSpdNorm - this.skiff.motorSpeedNorm) * Math.min(1, dt * 6.0);
    }

    this.turnVelocity += turnImpulse * dt;
    this.turnVelocity *= Math.exp(-dt * (isMotorboating ? 2.85 : 3.4));

    const boat = this.skiff.boatGroup;
    boat.rotation.y += this.turnVelocity * dt;

    const dirX = Math.sin(boat.rotation.y);
    const dirZ = Math.cos(boat.rotation.y);
    const nextX = boat.position.x + dirX * this.forwardVelocity * dt;
    const nextZ = boat.position.z + dirZ * this.forwardVelocity * dt;

    const moveRes = this.env.resolveBoatMovement(
      boat.position.x,
      boat.position.z,
      nextX,
      nextZ,
      1.25
    );
    boat.position.x = moveRes.x;
    boat.position.z = moveRes.z;
    this.lastHullHit = moveRes.hit;

    if (moveRes.hit) {
      // Dampen only the inward collision velocity component so tangential sliding stays smooth!
      const intoWall = -(dirX * moveRes.normalX + dirZ * moveRes.normalZ) * this.forwardVelocity;
      if (intoWall > 0.15) {
        const impactNorm = THREE.MathUtils.clamp(intoWall / 4.2, 0.25, 1.0);
        this.forwardVelocity -= Math.sign(this.forwardVelocity) * intoWall * 0.88;
        this.skiff.addHullImpulse(
          -0.11 * impactNorm,
          0.22 * impactNorm,
          (moveRes.normalX * dirZ - moveRes.normalZ * dirX) * 0.24 * impactNorm
        );
        if (this.mode === 'play' && this.skiff.locomotionMode === 'boating' && intoWall > 0.32) {
          this.sound.playBoatBump(impactNorm);
          const hitX = boat.position.x + dirX * 1.65;
          const hitZ = boat.position.z + dirZ * 1.65;
          this.vfx.spawnSplashShards(hitX, hitZ, 6, 1.0, 2.2, 0.65);
          this.waveSim.addWorldImpulse(hitX, hitZ, 0.9, -0.35 * impactNorm);
        }
      }
    }

    // Kelvin V-wake + frothy stern wake plumes synchronized with surge velocity!
    const speedMag = Math.abs(this.forwardVelocity);
    const turnMag = Math.abs(this.turnVelocity);
    if (speedMag > 0.14 || turnMag > 0.25) {
      const bowX = boat.position.x + dirX * 1.45;
      const bowZ = boat.position.z + dirZ * 1.45;
      const wakeDrive = Math.max(speedMag, turnMag * 0.65);
      this.waveSim.addWorldImpulse(bowX, bowZ, 0.82, -0.085 * Math.min(2.5, wakeDrive));

      this.sternWakeTimer -= dt;
      if (this.sternWakeTimer <= 0) {
        this.sternWakeTimer = isMotorboating ? 0.058 : 0.2;
        const stern = this.skiff.getSternWorldPos();
        if (speedMag > 0.35 || (isMotorboating && this.skiff.motorThrottle > 0.12)) {
          const wakeScale = isMotorboating
            ? Math.min(1.05, 0.38 + speedMag * 0.14)
            : Math.min(0.65, 0.25 + speedMag * 0.12);
          this.vfx.spawnWakePlume(stern.x, stern.z, boat.rotation.y, wakeScale);
        }
        this.waveSim.addWorldImpulse(
          stern.x,
          stern.z,
          isMotorboating ? 1.25 : 0.88,
          (isMotorboating ? 0.14 : 0.09) * Math.min(2.8, wakeDrive)
        );
        if ((speedMag > 1.8 && Math.random() < 0.55) || (isMotorboating && (speedMag > 1.2 || turnMag > 0.5) && Math.random() < 0.65)) {
          this.vfx.spawnDashedRing(stern.x, stern.z, 0.36, isMotorboating ? 2.25 : 1.65, 1.55, 0.62, 16);
        }
      }
    }
  }

  /**
   * Synchronizes 2-player shared motorboat seats:
   * - Detects partner `F` seat-swap requests (`seatSwapNonce`) and automatically swaps both players cleanly
   * - Locks a passenger's boatGroup smoothly onto the active driver's boat position/yaw + engine audio
   * - Auto-disembarks cleanly into the water if a remote boat host disconnects or enters their house
   */
  private syncSharedMotorboat(dt: number): void {
    if (!this.mpClient || this.skiff.locomotionMode !== 'boating') {
      return;
    }

    const boat = this.skiff.boatGroup;
    const partner = this.findBoatPartner();

    // 1. Check if remote host vanished/left lake OR recalled their own boat while we were riding it
    if (this.ridingHostPlayerId) {
      const host = this.mpClient.remotePlayers.get(this.ridingHostPlayerId);
      const hostRecalledBoat = host && !host.boatVisible && host.locomotionMode !== 'boating';
      if (!host || host.mapId !== 'outdoor-cove' || hostRecalledBoat) {
        this.ridingHostPlayerId = null;
        this.ridingHostSlot = 0;
        this.boatSeat = 'driver';
        this.skiff.setBoatSeat('driver');
        this.skiff.setHullOnlyHidden(false);
        this.skiff.setColorway(this.saveState.equippedColorway);
        const bx = boat.position.x;
        const bz = boat.position.z;
        this.boatSummoned = false;
        boat.visible = false;
        this.skiff.setLocomotionMode('swimming', bx, 0, bz, boat.rotation.y);
        this.onToastMessage?.(
          hostRecalledBoat
            ? `⛵ ${host.name} đã thu hồi thuyền — bạn đã chuyển sang bơi!`
            : '🚤 Chủ thuyền đã rời hồ — bạn đã chuyển sang bơi!'
        );
        this.onStateChanged?.();
        return;
      }
      // If the boat host switches between rowboat <-> motorboat while we are riding,
      // immediately update our local seat layout (rowboat rear bench <-> motorboat front bench)!
      const hostIsMotor = host.colorway === 'outboard-motorboat';
      if (this.skiff.isMotorboat !== hostIsMotor) {
        this.skiff.setColorway(host.colorway);
        this.skiff.setBoatSeat(this.boatSeat);
      }
    }

    // 2. Cooperative 1-press `F` seat swap with partner on the same boat
    if (partner && partner.seatSwapNonce !== undefined) {
      const prevNonce = this.partnerSwapNonces.get(partner.id);
      if (prevNonce !== undefined && prevNonce !== partner.seatSwapNonce) {
        const nextSeat: 'driver' | 'passenger' = partner.boatSeat === 'driver' ? 'passenger' : 'driver';
        if (nextSeat !== this.boatSeat) {
          this.boatSeat = nextSeat;
          this.skiff.setBoatSeat(nextSeat);
          this.skiff.setHullOnlyHidden(nextSeat === 'passenger');
          this.onToastMessage?.(
            nextSeat === 'driver'
              ? `🚤 ${partner.name} đã nhường ghế lái cho bạn · WASD để lái!`
              : `🪑 ${partner.name} đã chuyển sang cầm lái · Bạn đang ngồi ghế trước!`
          );
          this.onStateChanged?.();
        }
      }
      this.partnerSwapNonces.set(partner.id, partner.seatSwapNonce);
    }

    // 3. Hull ownership & passenger tracking:
    //    - Active DRIVER renders the boat hull & runs physics
    //    - PASSENGER hides duplicate hull; main.ts copies the exact 60FPS interpolated driver boatGroup!
    if (this.boatSeat === 'driver') {
      this.skiff.externalBoatTransformLocked = false;
      this.skiff.setHullOnlyHidden(false);
      return;
    }

    // We are in the front `'passenger'` seat!
    const anchor =
      partner && (partner.boatSeat ?? 'driver') === 'driver'
        ? partner
        : this.ridingHostPlayerId
          ? this.mpClient.remotePlayers.get(this.ridingHostPlayerId) ?? null
          : null;

    if (anchor) {
      // Exact 60FPS position/rotation copy happens in main.ts via syncPassengerFromRemoteBoat() right after remotePlayers.update()
      // so there is ZERO 20Hz network-step jitter!
      this.skiff.setHullOnlyHidden(true);
    } else {
      // Sitting alone in the front seat of our OWN parked motorboat!
      this.skiff.externalBoatTransformLocked = false;
      this.skiff.setHullOnlyHidden(false);
      this.skiff.motorThrottle += (0 - this.skiff.motorThrottle) * Math.min(1, dt * 6.0);
      this.skiff.motorSpeedNorm += (0 - this.skiff.motorSpeedNorm) * Math.min(1, dt * 6.0);
      if (this.mode === 'play') {
        this.sound.updateMotorboatEngine(false, 0, dt);
      }
    }
  }

  private wrapAngle(a: number): number {
    let r = a % (Math.PI * 2);
    if (r > Math.PI) r -= Math.PI * 2;
    if (r < -Math.PI) r += Math.PI * 2;
    return r;
  }

  /**
   * Multi-ray whisker lookahead steering so Showcase AI curves gracefully around
   * docks, moored dinghies, islands, piers, and shallow bays!
   */
  private computeObstacleFreeHeading(bx: number, bz: number, goalAngle: number): {
    angle: number;
    clearAhead: boolean;
  } {
    const isRayClear = (ang: number, maxDist: number): boolean => {
      const sx = Math.sin(ang);
      const sz = Math.cos(ang);
      for (const d of [1.8, 3.6, maxDist]) {
        if (d > maxDist) break;
        if (!this.env.isNavigableWater(bx + sx * d, bz + sz * d, 1.48)) {
          return false;
        }
      }
      return true;
    };

    if (isRayClear(goalAngle, 6.2)) {
      return { angle: goalAngle, clearAhead: true };
    }

    // Test fanned candidate feelers, preferring the committed avoidance side (`aiAvoidSide`) to prevent oscillation!
    const magnitudes = [0.30, 0.58, 0.88, 1.20, 1.55, 1.95, 2.40, 2.85];
    for (const mag of magnitudes) {
      const primary = goalAngle + mag * this.aiAvoidSide;
      if (isRayClear(primary, 5.6)) {
        return { angle: primary, clearAhead: mag < 1.0 };
      }
      const secondary = goalAngle - mag * this.aiAvoidSide;
      if (isRayClear(secondary, 5.6)) {
        this.aiAvoidSide = (this.aiAvoidSide === 1 ? -1 : 1);
        return { angle: secondary, clearAhead: mag < 1.0 };
      }
    }

    // Fallback: steer toward lake center (0, 0)
    return { angle: Math.atan2(-bx, -bz), clearAhead: false };
  }

  private pickClearNextWaypoint(bx: number, bz: number): number {
    for (let step = 1; step <= SHOWCASE_WAYPOINTS.length; step++) {
      const idx = (this.showcaseWpIdx + step) % SHOWCASE_WAYPOINTS.length;
      const [wx, wz] = SHOWCASE_WAYPOINTS[idx];
      const d = Math.hypot(wx - bx, wz - bz);
      if (d < 4.5) continue;
      const midX = (bx + wx) * 0.5;
      const midZ = (bz + wz) * 0.5;
      if (this.env.isNavigableWater(midX, midZ, 1.6)) {
        return idx;
      }
    }
    return (this.showcaseWpIdx + 1) % SHOWCASE_WAYPOINTS.length;
  }

  private updateShowcaseAI(dt: number): void {
    const boat = this.skiff.boatGroup;
    const bx = boat.position.x;
    const bz = boat.position.z;

    if (this.fishingState === 'idle') {
      // 1. Active Unstuck Reverse & Turn-Out Recovery Maneuver if wedged against dock/shore!
      if (this.aiUnstuckTimer > 0) {
        this.aiUnstuckTimer -= dt;
        // Back the oars while turning bow out toward open water!
        this.applyRowSurgePhysics(dt, -0.82, this.aiUnstuckTurnDir);
        if (this.aiUnstuckTimer <= 0) {
          this.aiLastProgressPos.set(bx, bz);
          this.aiStuckCheckTimer = 1.35;
        }
        return;
      }

      const [wx, wz] = SHOWCASE_WAYPOINTS[this.showcaseWpIdx];
      const dx = wx - bx;
      const dz = wz - bz;
      const dist = Math.hypot(dx, dz);

      // 2. Rolling Progress & Head-On Block Detector: never stay stuck in one spot!
      if (dist > 2.4) {
        this.aiStuckCheckTimer -= dt;
        const bowBlocked = !this.env.isNavigableWater(
          bx + Math.sin(boat.rotation.y) * 1.95,
          bz + Math.cos(boat.rotation.y) * 1.95,
          1.28
        );

        if (this.aiStuckCheckTimer <= 0 || (this.lastHullHit && bowBlocked)) {
          const moved = Math.hypot(bx - this.aiLastProgressPos.x, bz - this.aiLastProgressPos.y);
          this.aiLastProgressPos.set(bx, bz);
          this.aiStuckCheckTimer = 1.35;

          if (moved < 0.52 || (this.lastHullHit && bowBlocked)) {
            // Probe left (-1.3 rad) vs right (+1.3 rad) to pick whichever side has deeper/clearer open water!
            const leftAng = boat.rotation.y - 1.3;
            const rightAng = boat.rotation.y + 1.3;
            const leftScore = this.env.isNavigableWater(bx + Math.sin(leftAng) * 3.8, bz + Math.cos(leftAng) * 3.8, 1.35) ? 1 : 0;
            const rightScore = this.env.isNavigableWater(bx + Math.sin(rightAng) * 3.8, bz + Math.cos(rightAng) * 3.8, 1.35) ? 1 : 0;
            // Note: when reversing (`throttle < 0`), positive `turnCmd` rotates `boat.rotation.y` positively!
            this.aiUnstuckTurnDir = rightScore >= leftScore ? 1 : -1;
            this.aiAvoidSide = this.aiUnstuckTurnDir;
            this.aiUnstuckTimer = 1.45;
            this.showcaseWpIdx = this.pickClearNextWaypoint(bx, bz);
            return;
          }
        }
      }

      if (dist > 2.4) {
        const rawGoalAngle = Math.atan2(dx, dz);
        const { angle: safeAngle, clearAhead } = this.computeObstacleFreeHeading(bx, bz, rawGoalAngle);
        const diff = this.wrapAngle(safeAngle - boat.rotation.y);
        const turnCmd = THREE.MathUtils.clamp(diff * 1.55, -1, 1);
        // Turn briskly in place when sharply off-heading or avoiding an obstacle; row full power when aligned!
        const throttleCmd = Math.abs(diff) < 0.85 ? (clearAhead ? 0.82 : 0.58) : Math.abs(diff) < 1.45 ? 0.25 : 0.0;
        this.applyRowSurgePhysics(dt, throttleCmd, turnCmd);
      } else {
        this.applyRowSurgePhysics(dt, 0, 0);
        this.aiLastProgressPos.set(bx, bz);
        this.aiStuckCheckTimer = 1.35;
        this.showcasePhaseTimer -= dt;
        if (this.showcasePhaseTimer <= 0) {
          // Cast toward open navigable water!
          for (let attempt = 0; attempt < 6; attempt++) {
            const castAng =
              boat.rotation.y + (attempt === 0 ? (Math.random() - 0.5) * 0.9 : (attempt * 1.05));
            const cx = bx + Math.sin(castAng) * 5.2;
            const cz = bz + Math.cos(castAng) * 5.2;
            if (this.env.isNavigableWater(cx, cz, 0.6)) {
              this.startCast(cx, cz);
              break;
            }
          }
          this.showcaseWpIdx = (this.showcaseWpIdx + 1) % SHOWCASE_WAYPOINTS.length;
          this.showcasePhaseTimer = 1.6;
        }
      }
    } else {
      this.applyRowSurgePhysics(dt, 0, 0);
      this.aiLastProgressPos.set(bx, bz);
      this.aiStuckCheckTimer = 1.35;
      if (this.fishingState === 'bite') {
        this.showcasePhaseTimer -= dt;
        if (this.showcasePhaseTimer <= 0) {
          this.enterReeling();
        }
      }
    }
  }

  private updateFishingStateMachine(dt: number, elapsed: number): void {
    const lure = LURE_CATALOG.find((l) => l.id === this.saveState.equippedLure) ?? LURE_CATALOG[0];

    switch (this.fishingState) {
      case 'casting': {
        this.castFlightTimer += dt;
        const rawT = Math.min(1, this.castFlightTimer / this.castFlightDuration);
        this.skiff.castWhipProgress = rawT;

        // First 30% is full-body back-swing coil; remaining 70% whips bobber along high ballistic arc!
        const launchT = THREE.MathUtils.clamp((rawT - 0.3) / 0.7, 0, 1);
        this.bobberPos.lerpVectors(this.castStartPos, this.castTargetPos, launchT);
        this.bobberPos.y += Math.sin(launchT * Math.PI) * 2.05;
        this.rodBend = launchT > 0 ? 0.32 * (1 - launchT) : 0.18;

        if (rawT >= 1) {
          this.bobberPos.copy(this.castTargetPos);
          this.fishingState = 'waiting';

          this.vfx.spawnSplashShards(this.bobberPos.x, this.bobberPos.z, 8, 1.35, 3.1, 0.85);
          this.vfx.spawnDashedRing(this.bobberPos.x, this.bobberPos.z, 0.25, 2.05, 1.65, 0.92, 16);
          this.waveSim.addWorldImpulse(this.bobberPos.x, this.bobberPos.z, 0.75, -0.45);

          this.activeFish = this.wildlife.pickFishForCast(
            this.bobberPos.x,
            this.bobberPos.z,
            this.tod,
            this.weather,
            this.saveState.equippedLure
          );
          this.activeFish.state = 'approaching';
          this.nibbleCountRemaining = 1 + Math.floor(Math.random() * 2);
          this.nibbleCooldown = 0.9;
          this.nibbleDipOffset = 0;
          this.stateTimer = (2.5 + Math.random() * 1.8) / lure.biteSpeedMultiplier;
        }
        break;
      }

      case 'waiting': {
        this.nibbleDipOffset *= Math.exp(-dt * 9.0);
        this.bobberPos.y = 0.02 + Math.sin(elapsed * 3.1) * 0.02 + this.nibbleDipOffset;
        this.rodBend += (0.06 - this.rodBend) * Math.min(1, dt * 4);
        this.stateTimer -= dt;

        if (this.activeFish) {
          const f = this.activeFish;
          const toBobber = new THREE.Vector3(
            this.bobberPos.x - f.root.position.x,
            0,
            this.bobberPos.z - f.root.position.z
          );
          const d = toBobber.length();
          if (d > 0.36) {
            toBobber.normalize();
            f.root.position.x += toBobber.x * dt * 2.5;
            f.root.position.z += toBobber.z * dt * 2.5;
            f.root.rotation.y = Math.atan2(toBobber.x, toBobber.z);
          } else if (this.nibbleCountRemaining > 0 && this.stateTimer > 0.55) {
            this.nibbleCooldown -= dt;
            if (this.nibbleCooldown <= 0) {
              this.nibbleCountRemaining--;
              this.nibbleCooldown = 0.85;
              this.nibbleDipOffset = -0.06;
              this.rodBend = 0.18;
              this.vfx.spawnDashedRing(this.bobberPos.x, this.bobberPos.z, 0.18, 0.95, 1.05, 0.65, 12);
              this.vfx.spawnSplashShards(this.bobberPos.x, this.bobberPos.z, 3, 0.6, 1.5, 0.5);
              this.waveSim.addWorldImpulse(this.bobberPos.x, this.bobberPos.z, 0.45, -0.2);
            }
          }
          f.root.position.y += (-0.24 - f.root.position.y) * Math.min(1, dt * 2.8);
        }

        if (this.stateTimer <= 0) {
          this.fishingState = 'bite';
          this.stateTimer = 3.8;
          this.showcasePhaseTimer = 0.48;
          this.rodBend = 0.45; // Sharp rod tip yank when fish strikes!
          this.vfx.spawnSplashShards(this.bobberPos.x, this.bobberPos.z, 7, 1.3, 2.7, 0.82);
          this.vfx.spawnDashedRing(this.bobberPos.x, this.bobberPos.z, 0.35, 2.5, 1.6, 1.0, 14);
          this.waveSim.addWorldImpulse(this.bobberPos.x, this.bobberPos.z, 0.72, -0.38);
          if (this.mode === 'play') {
            this.sound.playBite();
          }
          if (this.pointerDown && this.mode === 'play') {
            this.enterReeling();
          }
        }
        break;
      }

      case 'bite': {
        this.bobberPos.y = -0.08 + Math.sin(elapsed * 15.0) * 0.055;
        this.rodBend += (0.38 - this.rodBend) * Math.min(1, dt * 6);
        this.stateTimer -= dt;

        this.bubbleTimer -= dt;
        if (this.bubbleTimer <= 0) {
          this.bubbleTimer = 0.22;
          this.vfx.spawnBubble(this.bobberPos.x, this.bobberPos.z);
        }

        if (this.pointerDown && this.mode === 'play') {
          this.enterReeling();
          break;
        }

        if (this.stateTimer <= 0) {
          this.fishingState = 'waiting';
          this.stateTimer = 2.4;
          if (this.activeFish) {
            this.activeFish.state = 'cruise';
            this.activeFish = this.wildlife.pickFishForCast(
              this.bobberPos.x,
              this.bobberPos.z,
              this.tod,
              this.weather,
              this.saveState.equippedLure
            );
            this.activeFish.state = 'approaching';
            this.nibbleCountRemaining = 1;
          }
        }
        break;
      }

      case 'reeling': {
        const holdingReel = this.pointerDown;
        const fight = this.activeFish ? this.activeFish.species.fightStrength : 1.0;

        this.skiff.fishSurgeIntensity *= Math.exp(-dt * 4.5);

        if (holdingReel) {
          // Advance Pump-and-Crank body exertion cycles!
          this.skiff.reelPumpPhase += dt * 6.2;
          this.skiff.reelCrankAngle += dt * 24.0;

          // Periodic heavy fish counter-surges / head-shakes that yank the rod (& tilt the skiff if aboard)!
          this.fishSurgeTimer -= dt;
          if (this.fishSurgeTimer <= 0) {
            this.fishSurgeTimer = 0.68 + Math.random() * 0.45;
            this.skiff.fishSurgeIntensity = 0.65 + 0.35 * Math.min(1.5, fight);
            this.fishLateralTarget = (Math.random() > 0.5 ? 1 : -1) * (0.45 + Math.random() * 0.45);

            if (this.skiff.locomotionMode === 'boating') {
              // Yank the skiff gunwale & bow toward the thrashing fish!
              const localBob = this.skiff.boatGroup.worldToLocal(this.bobberPos.clone());
              const sideSign = Math.sign(localBob.x) || 1;
              this.skiff.addHullImpulse(
                -0.1 * fight,
                0.18 * fight,
                -sideSign * 0.24 * fight
              );
            }
            this.vfx.spawnSplashShards(this.bobberPos.x, this.bobberPos.z, 7, 1.45, 2.9, 0.85);
            this.waveSim.addWorldImpulse(this.bobberPos.x, this.bobberPos.z, 0.8, -0.38);
          }

          // Progress advances faster during the upward heave of each rod pump!
          const pumpBoost = 0.72 + 0.56 * (Math.sin(this.skiff.reelPumpPhase) * 0.5 + 0.5);
          this.reelProgress += ((dt * 0.54) / fight) * pumpBoost;
          this.rodBend +=
            (0.86 + Math.sin(this.skiff.reelPumpPhase) * 0.14 - this.rodBend) *
            Math.min(1, dt * 9);

          const anchorPos = this.skiff.getActiveFocusWorldPos();
          const minLandingDist = this.skiff.locomotionMode === 'boating' ? 2.35 : 1.75;
          const toCastX = this.castTargetPos.x - anchorPos.x;
          const toCastZ = this.castTargetPos.z - anchorPos.z;
          const initialDist = Math.max(minLandingDist + 0.25, Math.hypot(toCastX, toCastZ));
          const curDist = THREE.MathUtils.lerp(initialDist, minLandingDist, this.reelProgress);

          this.fishLateralOffset +=
            (this.fishLateralTarget - this.fishLateralOffset) * Math.min(1, dt * 4.5);
          const perpX = -toCastZ / initialDist;
          const perpZ = toCastX / initialDist;
          const dart = this.fishLateralOffset * (1 - this.reelProgress * 0.35);

          const pullTargetX = anchorPos.x + (toCastX / initialDist) * curDist + perpX * dart;
          const pullTargetZ = anchorPos.z + (toCastZ / initialDist) * curDist + perpZ * dart;
          this.bobberPos.set(pullTargetX, -0.03, pullTargetZ);

          if (this.skiff.locomotionMode === 'boating') {
            // Heavy fish visibly tugs & slides the skiff slightly across the water toward it!
            const boatPos = this.skiff.boatGroup.position;
            const pullDirX = (pullTargetX - boatPos.x) / Math.max(1, curDist);
            const pullDirZ = (pullTargetZ - boatPos.z) / Math.max(1, curDist);
            const tugStep = dt * 0.42 * fight;
            if (
              this.env.isNavigableWater(
                boatPos.x + pullDirX * tugStep,
                boatPos.z + pullDirZ * tugStep,
                1.25
              )
            ) {
              boatPos.x += pullDirX * tugStep;
              boatPos.z += pullDirZ * tugStep;
            }

            const pullAngle = Math.atan2(pullTargetX - boatPos.x, pullTargetZ - boatPos.z);
            let boatDiff = pullAngle - this.skiff.boatGroup.rotation.y;
            while (boatDiff > Math.PI) boatDiff -= Math.PI * 2;
            while (boatDiff < -Math.PI) boatDiff += Math.PI * 2;
            this.skiff.boatGroup.rotation.y += boatDiff * dt * 0.42;
          }

          this.reelVfxTimer -= dt;
          if (this.reelVfxTimer <= 0) {
            this.reelVfxTimer = 0.16;
            this.vfx.spawnSplashShards(this.bobberPos.x, this.bobberPos.z, 4, 1.1, 2.4, 0.72);
            this.vfx.spawnBubble(this.bobberPos.x, this.bobberPos.z);
            this.vfx.spawnDashedRing(this.bobberPos.x, this.bobberPos.z, 0.55, 2.6, 1.35, 0.68, 14);
            this.waveSim.addWorldImpulse(this.bobberPos.x, this.bobberPos.z, 0.72, -0.28);
          }
        } else {
          // Fish pulls line back out if player stops holding!
          this.reelProgress -= dt * 0.24;
          this.rodBend += (0.32 - this.rodBend) * Math.min(1, dt * 5);
        }

        if (this.activeFish) {
          this.activeFish.root.position.set(this.bobberPos.x, -0.18, this.bobberPos.z);
          this.activeFish.root.rotation.y =
            Math.atan2(this.fishLateralTarget, -1) + Math.sin(elapsed * 22.0) * 0.38;
        }

        if (this.mode === 'play') {
          this.sound.updateReelSound(dt, holdingReel, this.reelProgress);
        }

        if (this.reelProgress >= 1.0) {
          this.triggerFishLeap();
        } else if (this.reelProgress <= 0) {
          this.cancelActiveCast();
        }
        break;
      }

      case 'leaping': {
        this.leapProgress += dt / 0.58;
        const t = Math.min(1, this.leapProgress);
        const dest = this.skiff.getChestHoldWorldPos();
        this.leapWorldPos.lerpVectors(this.leapStartPos, dest, t);
        // High dramatic arc launched by the overhead rod yank!
        this.leapWorldPos.y += Math.sin(t * Math.PI) * 2.45;

        if (t >= 1) {
          this.finalizeCatchAfterLeap();
        }
        break;
      }

      case 'caught': {
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.skiff.configureCatchFishAppearance(null);
          this.fishingState = 'idle';
        }
        break;
      }

      case 'idle':
        this.rodBend *= 0.85;
        break;
    }
  }

  private recordFrame(dt: number): void {
    this.recordSampleAccum += dt;
    if (this.recordSampleAccum < 0.05) return;
    this.recordSampleAccum = 0;

    const boat = this.skiff.boatGroup;
    const pPos = this.skiff.playerWorldPos;
    this.recordedFrames.push({
      t: this.recordedFrames.length * 0.05,
      boatX: boat.position.x,
      boatZ: boat.position.z,
      boatRot: boat.rotation.y,
      oarPhase: this.skiff.oarPhase,
      oarActive: this.skiff.oarActivity,
      locomotionMode: this.skiff.locomotionMode,
      playerX: pPos.x,
      playerY: pPos.y,
      playerZ: pPos.z,
      playerYaw: this.skiff.playerYaw,
      locoPhase: this.skiff.locoPhase,
      locoSpeed: this.skiff.locoSpeed,
      fishingState: this.fishingState,
      bobberX: this.bobberPos.x,
      bobberY: this.bobberPos.y,
      bobberZ: this.bobberPos.z,
      reelProgress: this.reelProgress,
      rodBend: this.rodBend
    });

    if (this.recordedFrames.length === 26) {
      this.onStateChanged?.();
    }
    if (this.recordedFrames.length > 2400) {
      this.recordedFrames.shift();
    }
  }

  private updateReplayPlayback(dt: number): void {
    if (this.recordedFrames.length < 2) {
      this.setMode('play');
      return;
    }
    this.replayCursor += dt * 20;
    if (this.replayCursor >= this.recordedFrames.length - 1) {
      this.replayCursor = 0;
    }
    const idx = Math.floor(this.replayCursor);
    const frac = this.replayCursor - idx;
    const a = this.recordedFrames[idx];
    const b = this.recordedFrames[Math.min(idx + 1, this.recordedFrames.length - 1)];

    const boat = this.skiff.boatGroup;
    boat.position.x = THREE.MathUtils.lerp(a.boatX, b.boatX, frac);
    boat.position.z = THREE.MathUtils.lerp(a.boatZ, b.boatZ, frac);

    let rotDiff = b.boatRot - a.boatRot;
    while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
    while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
    boat.rotation.y = a.boatRot + rotDiff * frac;

    this.skiff.oarPhase = THREE.MathUtils.lerp(a.oarPhase, b.oarPhase, frac);
    this.skiff.oarActivity = THREE.MathUtils.lerp(a.oarActive, b.oarActive, frac);

    if (this.skiff.locomotionMode !== a.locomotionMode) {
      this.skiff.setLocomotionMode(a.locomotionMode, a.playerX, a.playerY, a.playerZ, a.playerYaw);
    }
    if (a.locomotionMode !== 'boating') {
      this.skiff.playerWorldPos.set(
        THREE.MathUtils.lerp(a.playerX, b.playerX, frac),
        THREE.MathUtils.lerp(a.playerY, b.playerY, frac),
        THREE.MathUtils.lerp(a.playerZ, b.playerZ, frac)
      );
      let pYawDiff = b.playerYaw - a.playerYaw;
      while (pYawDiff > Math.PI) pYawDiff -= Math.PI * 2;
      while (pYawDiff < -Math.PI) pYawDiff += Math.PI * 2;
      this.skiff.playerYaw = a.playerYaw + pYawDiff * frac;
      this.skiff.locoPhase = THREE.MathUtils.lerp(a.locoPhase, b.locoPhase, frac);
      this.skiff.locoSpeed = THREE.MathUtils.lerp(a.locoSpeed, b.locoSpeed, frac);
    }

    this.fishingState = a.fishingState;
    this.bobberPos.set(
      THREE.MathUtils.lerp(a.bobberX, b.bobberX, frac),
      THREE.MathUtils.lerp(a.bobberY, b.bobberY, frac),
      THREE.MathUtils.lerp(a.bobberZ, b.bobberZ, frac)
    );
    this.reelProgress = THREE.MathUtils.lerp(a.reelProgress, b.reelProgress, frac);
    this.rodBend = THREE.MathUtils.lerp(a.rodBend, b.rodBend, frac);
  }
}
