import { createClient, RealtimeChannel, SupabaseClient, User } from '@supabase/supabase-js';
import { DEFAULT_GUEST_WARDROBE, LureId, SaveState, SkiffColorwayId, WardrobeSelection } from '../types';
import {
  DEFAULT_FARM_CATALOG,
  FarmCatalogItem,
  FarmPlacementRecord
} from '../farm/FarmData';

const ADMIN_LIVE_CHANNEL = 'sanctuary-cove-admin-live';
const REALTIME_WARDROBE_TABLES = [
  'wardrobe_categories',
  'wardrobe_tops',
  'wardrobe_bags',
  'wardrobe_hats',
  'wardrobe_hairs',
  'wardrobe_eyes',
  'wardrobe_head_accessories',
  'wardrobe_face_accessories',
  'wardrobe_bottoms',
  'wardrobe_shoes'
] as const;

export interface PlayerCloudProfile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  wardrobe: WardrobeSelection;
  equipped_colorway: SkiffColorwayId;
  equipped_lure: LureId;
  total_caught: number;
  records: SaveState['records'];
  updated_at?: string;
}

export interface LeaderboardEntry {
  id: string;
  display_name: string;
  avatar_url: string | null;
  total_caught: number;
}

export type WardrobeItemCategory =
  | 'top'
  | 'bag'
  | 'hat'
  | 'hair'
  | 'eye'
  | 'head_accessory'
  | 'face_accessory'
  | 'bottom'
  | 'shoes';

export interface WardrobeCategoryRow {
  ma_danh_muc: WardrobeItemCategory;
  ten_danh_muc: string;
  icon: string;
  thu_tu: number;
  dang_mo: boolean;
}

export interface WardrobeCatalogRow {
  ma_do: string;
  ma_danh_muc: WardrobeItemCategory;
  item_index: number;
  ten: string;
  anh_url: string | null;
  model_url: string | null;
  mau_chinh: string | null;
  mau_phu: string | null;
  gia: number;
  mo_ta: string | null;
  dang_mo: boolean;
  thu_tu: number;
}

export interface VehicleCatalogRow {
  ma_phuong_tien: string;
  loai: 'boat' | 'land';
  colorway_id: string;
  ten: string;
  anh_url: string | null;
  model_url: string | null;
  mau_chinh: string | null;
  mau_phu: string | null;
  mau_nhan: string | null;
  toc_do: number;
  mo_khoa_so_loai: number;
  gia: number;
  mo_ta: string | null;
  dang_mo: boolean;
  thu_tu: number;
}

const LOCAL_AVATAR_KEY = 'sanctuary_cove_local_avatar_v1';

/**
 * Center-crops & compresses an uploaded image File to a crisp 160x160 JPEG (~12-24KB)
 * so avatar uploads are instant and lightweight for both Storage and WebGL/HUD rendering.
 */
async function compressAvatarFile(file: File): Promise<{ blob: Blob; dataUrl: string }> {
  const bitmap = await createImageBitmap(file);
  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) * 0.5;
  const sy = (bitmap.height - side) * 0.5;
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
  bitmap.close();

  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode avatar'))),
      'image/jpeg',
      0.82
    );
  });
  return { blob, dataUrl };
}

/**
 * Modular Supabase Auth + Cloud Profile / Wardrobe / Avatar / Leaderboard service.
 * Works gracefully in local guest mode when `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`
 * are not configured yet, and seamlessly upgrades to full cloud sync once configured!
 */
export class SupabaseService {
  private client: SupabaseClient | null = null;
  public user: User | null = null;
  public profile: PlayerCloudProfile | null = null;
  public localAvatarUrl: string | null = null;

  private saveTimer: number | null = null;
  private isHydrating = false;
  private cloudHydratedUserId: string | null = null;
  private pendingState: {
    userId: string;
    displayName: string;
    saveState: SaveState;
  } | null = null;

  public onAuthOrProfileChanged?: () => void;
  public onCloudProfileLoaded?: (profile: PlayerCloudProfile) => void;
  public onSignedOut?: () => void;

  constructor() {
    // Strictly NEVER persist auth tokens, names, outfits, or save states in localStorage!
    // Purge any legacy tokens/data on every boot so every visit starts completely clean.
    this.purgeAllLocalStorage();
    this.localAvatarUrl = null;

    const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
    const anonKey = (
      (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
      (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)
    )?.trim();
    if (url && anonKey) {
      this.client = createClient(url, anonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: true,
          detectSessionInUrl: false
        }
      });
    }
  }

  public purgeAllLocalStorage(): void {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (
          k &&
          (k.startsWith('sb-') ||
            k.startsWith('supabase.') ||
            k.startsWith('sanctuary_cove') ||
            k.startsWith('wardrobe_') ||
            k === LOCAL_AVATAR_KEY)
        ) {
          keysToRemove.push(k);
        }
      }
      for (const k of keysToRemove) {
        window.localStorage.removeItem(k);
      }
    } catch {
      // ignore storage access errors
    }
  }

  public isConfigured(): boolean {
    return this.client !== null;
  }

  /**
   * Sessions are strictly in-memory only (NEVER stored in localStorage),
   * so every fresh load starts unauthenticated as a clean guest.
   */
  public hasStoredSession(): boolean {
    return false;
  }

  public getAvatarUrl(): string | null {
    // When signed in, ONLY use the signed-in account's own cloud avatar (never leak local/previous user's avatar!)
    if (this.user) {
      return this.profile?.avatar_url ?? null;
    }
    return this.localAvatarUrl;
  }

  private cancelPendingSave(): void {
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.pendingState = null;
  }

  public async init(fallbackName: string, localSave: SaveState): Promise<void> {
    if (!this.client) return;

    const { data } = await this.client.auth.getSession();
    this.user = data.session?.user ?? null;
    if (this.user) {
      await this.hydrateOrCreateProfile(fallbackName, localSave, false);
    }

    this.client.auth.onAuthStateChange(async (_event, session) => {
      const nextUser = session?.user ?? null;
      const changed = nextUser?.id !== this.user?.id;
      if (changed) {
        this.cancelPendingSave();
        this.cloudHydratedUserId = null;
      }
      this.user = nextUser;
      if (!nextUser) {
        this.profile = null;
        this.cloudHydratedUserId = null;
        this.onAuthOrProfileChanged?.();
        return;
      }
      if (changed || (!this.profile && !this.isHydrating)) {
        await this.hydrateOrCreateProfile(fallbackName, localSave, false);
      }
    });
  }

  private async hydrateOrCreateProfile(
    fallbackName: string,
    localSave: SaveState,
    allowSeedFromLocal: boolean
  ): Promise<void> {
    if (!this.client || !this.user) return;
    const targetUserId = this.user.id;
    this.cancelPendingSave();
    this.isHydrating = true;
    this.cloudHydratedUserId = null;

    try {
      const { data, error } = await this.client
        .from('player_profiles')
        .select('*')
        .eq('id', targetUserId)
        .maybeSingle();

      if (error) {
        console.warn('Supabase load profile error:', error.message);
        this.onAuthOrProfileChanged?.();
        return;
      }

      if (data) {
        this.profile = data as PlayerCloudProfile;
        this.cloudHydratedUserId = targetUserId;
        // Apply cloud profile while isHydrating=true so controller.onStateChanged NEVER echoes back a save!
        this.onCloudProfileLoaded?.(this.profile);
        this.onAuthOrProfileChanged?.();
        return;
      }

      // No profile row exists yet for this user ID.
      // Only seed from localSave on explicit brand-new signUp; on signIn, create a clean default profile
      // so we NEVER overwrite an account with another user's or guest's localStorage data!
      const metaName =
        (this.user.user_metadata?.display_name as string | undefined)?.trim() || fallbackName;
      const initial: PlayerCloudProfile = {
        id: targetUserId,
        display_name: metaName.slice(0, 20) || 'Người Dùng',
        avatar_url: allowSeedFromLocal ? this.localAvatarUrl : null,
        wardrobe: allowSeedFromLocal
          ? { ...localSave.wardrobe }
          : { ...DEFAULT_GUEST_WARDROBE },
        equipped_colorway: allowSeedFromLocal ? localSave.equippedColorway : 'classic-cedar',
        equipped_lure: allowSeedFromLocal ? localSave.equippedLure : 'cork-bobber',
        total_caught: allowSeedFromLocal ? localSave.totalCaught : 0,
        records: allowSeedFromLocal ? { ...localSave.records } : {}
      };

      const { error: insertErr } = await this.client.from('player_profiles').insert(initial);
      if (!insertErr) {
        this.profile = initial;
        this.cloudHydratedUserId = targetUserId;
        this.onCloudProfileLoaded?.(this.profile);
      } else {
        // Row may have been created concurrently — re-fetch instead of overwriting!
        const { data: retryData } = await this.client
          .from('player_profiles')
          .select('*')
          .eq('id', targetUserId)
          .maybeSingle();
        if (retryData) {
          this.profile = retryData as PlayerCloudProfile;
          this.cloudHydratedUserId = targetUserId;
          this.onCloudProfileLoaded?.(this.profile);
        }
      }
      this.onAuthOrProfileChanged?.();
    } finally {
      this.isHydrating = false;
    }
  }

  public async signUp(
    email: string,
    password: string,
    displayName: string,
    localSave: SaveState
  ): Promise<{ ok: boolean; message: string }> {
    if (!this.client) {
      return { ok: false, message: 'Chưa cấu hình VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY.' };
    }
    this.cancelPendingSave();
    const cleanName = displayName.trim().slice(0, 20) || 'Người Dùng';
    const { data, error } = await this.client.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { display_name: cleanName }
      }
    });
    if (error) {
      return { ok: false, message: error.message };
    }
    if (data.session?.user) {
      this.user = data.session.user;
      await this.hydrateOrCreateProfile(cleanName, localSave, true);
      return { ok: true, message: 'Đăng ký & đăng nhập thành công!' };
    }
    return {
      ok: true,
      message: 'Đăng ký thành công! Kiểm tra email để xác nhận tài khoản rồi đăng nhập nhé.'
    };
  }

  public async signIn(
    email: string,
    password: string,
    fallbackName: string,
    localSave: SaveState
  ): Promise<{ ok: boolean; message: string }> {
    if (!this.client) {
      return { ok: false, message: 'Chưa cấu hình VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY.' };
    }
    this.cancelPendingSave();
    this.cloudHydratedUserId = null;
    const { data, error } = await this.client.auth.signInWithPassword({
      email: email.trim(),
      password
    });
    if (error) {
      return { ok: false, message: error.message };
    }
    this.user = data.user;
    // Strictly load the signed-in account's own cloud profile — NEVER push local/guest data over it!
    await this.hydrateOrCreateProfile(fallbackName, localSave, false);
    return { ok: true, message: 'Đăng nhập thành công! Đã tải đúng dữ liệu tài khoản của bạn.' };
  }

  public async signOut(): Promise<void> {
    this.cancelPendingSave();
    if (this.client) {
      try {
        await this.client.auth.signOut();
      } catch {
        // ignore network signOut errors and still wipe local session
      }
    }
    this.user = null;
    this.profile = null;
    this.cloudHydratedUserId = null;
    this.localAvatarUrl = null;
    this.purgeAllLocalStorage();
    this.onSignedOut?.();
    this.onAuthOrProfileChanged?.();
  }

  public async updateDisplayName(nextName: string): Promise<void> {
    const clean = nextName.trim().slice(0, 20);
    if (!clean) return;
    if (!this.client || !this.user || this.cloudHydratedUserId !== this.user.id) return;

    const { error } = await this.client
      .from('player_profiles')
      .update({ display_name: clean, updated_at: new Date().toISOString() })
      .eq('id', this.user.id);
    if (!error && this.profile) {
      this.profile.display_name = clean;
      this.onAuthOrProfileChanged?.();
    }
  }

  public async uploadAvatar(file: File): Promise<{ ok: boolean; url?: string; message: string }> {
    try {
      const { blob, dataUrl } = await compressAvatarFile(file);

      if (!this.client || !this.user) {
        this.localAvatarUrl = dataUrl;
        this.onAuthOrProfileChanged?.();
        return { ok: true, url: dataUrl, message: 'Đã cập nhật ảnh đại diện tạm thời (đăng nhập để lưu vĩnh viễn).' };
      }

      let finalUrl = dataUrl;
      const path = `${this.user.id}/avatar.jpg`;
      const { error: uploadErr } = await this.client.storage
        .from('avatars')
        .upload(path, blob, { upsert: true, contentType: 'image/jpeg' });

      if (!uploadErr) {
        const { data: pub } = this.client.storage.from('avatars').getPublicUrl(path);
        if (pub?.publicUrl) {
          finalUrl = `${pub.publicUrl}?t=${Date.now()}`;
        }
      }

      const { error: dbErr } = await this.client
        .from('player_profiles')
        .update({ avatar_url: finalUrl, updated_at: new Date().toISOString() })
        .eq('id', this.user.id);

      if (dbErr) {
        return { ok: false, message: dbErr.message };
      }

      if (this.profile) {
        this.profile.avatar_url = finalUrl;
      }
      this.onAuthOrProfileChanged?.();
      return { ok: true, url: finalUrl, message: 'Đã lưu ảnh đại diện lên Supabase!' };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Không thể xử lý ảnh.'
      };
    }
  }

  /**
   * Debounced cloud sync (850ms) whenever the signed-in player changes wardrobe, boat color,
   * lure, or catches a fish — strictly blocked until the signed-in user's cloud profile has loaded!
   */
  public scheduleSaveGameState(displayName: string, saveState: SaveState): void {
    if (!this.client || !this.user) return;
    if (this.isHydrating || this.cloudHydratedUserId !== this.user.id) return;

    const clonedRecords: SaveState['records'] = {};
    for (const [k, v] of Object.entries(saveState.records)) {
      clonedRecords[k] = { count: v.count, bestCm: v.bestCm };
    }

    this.pendingState = {
      userId: this.user.id,
      displayName: displayName.trim().slice(0, 20) || 'Người Dùng',
      saveState: {
        ...saveState,
        records: clonedRecords,
        wardrobe: { ...saveState.wardrobe }
      }
    };
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
    }
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      void this.flushSaveGameState();
    }, 850);
  }

  /**
   * Immediately flushes any pending debounced game state save to Supabase
   * (called when clicking "Lưu Trang Phục" or right before page unload/reload).
   */
  public flushPendingSaveNow(): void {
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (this.pendingState) {
      void this.flushSaveGameState();
    }
  }

  private async flushSaveGameState(): Promise<void> {
    if (!this.client || !this.user || !this.pendingState || this.isHydrating) return;
    const { userId, displayName, saveState } = this.pendingState;
    this.pendingState = null;

    // Never write if the active user changed or isn't hydrated!
    if (userId !== this.user.id || this.cloudHydratedUserId !== this.user.id) return;

    const payload: PlayerCloudProfile = {
      id: userId,
      display_name: displayName,
      avatar_url: this.profile?.avatar_url ?? null,
      wardrobe: saveState.wardrobe,
      equipped_colorway: saveState.equippedColorway,
      equipped_lure: saveState.equippedLure,
      total_caught: saveState.totalCaught,
      records: saveState.records,
      updated_at: new Date().toISOString()
    };

    const { error } = await this.client.from('player_profiles').upsert(payload);
    if (!error && this.user?.id === userId) {
      this.profile = payload;
    }
  }

  public async fetchLeaderboard(limit = 10): Promise<LeaderboardEntry[]> {
    if (!this.client) return [];
    const { data, error } = await this.client
      .from('player_profiles')
      .select('id, display_name, avatar_url, total_caught')
      .order('total_caught', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data as LeaderboardEntry[];
  }

  public async fetchWardrobeCategories(): Promise<WardrobeCategoryRow[]> {
    if (!this.client) return [];
    const { data, error } = await this.client
      .from('wardrobe_categories')
      .select('ma_danh_muc, ten_danh_muc, icon, thu_tu, dang_mo')
      .eq('dang_mo', true)
      .order('thu_tu', { ascending: true });
    if (error || !data) return [];
    return data as WardrobeCategoryRow[];
  }

  /**
   * Loads the live wardrobe catalog from the normalized relational view `public.v_wardrobe_catalog`
   * (union of wardrobe_tops, wardrobe_bags, wardrobe_hats, wardrobe_hairs, wardrobe_eyes,
   * wardrobe_bottoms, wardrobe_shoes linked via FK to wardrobe_categories).
   */
  public async fetchWardrobeCatalog(): Promise<WardrobeCatalogRow[]> {
    if (!this.client) return [];
    const { data, error } = await this.client
      .from('v_wardrobe_catalog')
      .select('ma_do, ma_danh_muc, item_index, ten, anh_url, model_url, mau_chinh, mau_phu, gia, mo_ta, dang_mo, thu_tu')
      .eq('dang_mo', true)
      .order('thu_tu', { ascending: true })
      .order('item_index', { ascending: true });
    if (error || !data) return [];
    return data as WardrobeCatalogRow[];
  }

  public async fetchVehicles(): Promise<VehicleCatalogRow[]> {
    if (!this.client) return [];
    const { data, error } = await this.client
      .from('vehicles')
      .select('ma_phuong_tien, loai, colorway_id, ten, anh_url, model_url, mau_chinh, mau_phu, mau_nhan, toc_do, mo_khoa_so_loai, gia, mo_ta, dang_mo, thu_tu')
      .eq('dang_mo', true)
      .order('thu_tu', { ascending: true });
    if (error || !data) return [];
    return data as VehicleCatalogRow[];
  }

  public async fetchFarmCatalog(): Promise<FarmCatalogItem[]> {
    if (!this.client) return DEFAULT_FARM_CATALOG;
    const { data, error } = await this.client
      .from('farm_catalog')
      .select('*')
      .eq('dang_mo', true)
      .order('thu_tu', { ascending: true });
    if (error || !data || data.length === 0) return DEFAULT_FARM_CATALOG;
    return data as FarmCatalogItem[];
  }

  public async fetchFarmPlacements(): Promise<{ rows: FarmPlacementRecord[]; fromDb: boolean }> {
    if (!this.client) return { rows: [], fromDb: false };
    const { data, error } = await this.client
      .from('farm_placements')
      .select('*')
      .order('id', { ascending: true });
    if (error || !data) {
      return { rows: [], fromDb: false };
    }
    return { rows: data as FarmPlacementRecord[], fromDb: true };
  }

  public async upsertFarmPlacement(rec: FarmPlacementRecord): Promise<{ ok: boolean; error?: string }> {
    const payload = {
      id: rec.id,
      item_type: rec.item_type,
      species_id: rec.species_id,
      label: rec.label,
      accent_color: rec.accent_color,
      x: Number(rec.x.toFixed(2)),
      z: Number(rec.z.toFixed(2)),
      rotation_y: Number(rec.rotation_y.toFixed(4)),
      width: Number(rec.width.toFixed(2)),
      depth: Number(rec.depth.toFixed(2)),
      animal_count: Math.max(0, Math.min(8, Math.round(rec.animal_count))),
      crop_stage: rec.crop_stage,
      planted_at: rec.planted_at,
      watered: Boolean(rec.watered),
      stored: Boolean(rec.stored),
      updated_at: new Date().toISOString()
    };
    this.broadcastFarmChanged(rec.id);
    if (!this.client) return { ok: true };
    const { error } = await this.client.from('farm_placements').upsert(payload, { onConflict: 'id' });
    if (error) {
      console.warn('[Farm] upsertFarmPlacement fallback (run supabase/farm_management.sql):', error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  }

  public async deleteFarmPlacement(id: string): Promise<{ ok: boolean; error?: string }> {
    this.broadcastFarmChanged(id);
    if (!this.client) return { ok: true };
    const { error } = await this.client.from('farm_placements').delete().eq('id', id);
    if (error) {
      console.warn('[Farm] deleteFarmPlacement warning:', error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  }

  private broadcastFarmChanged(id?: string): void {
    const msg = { event: 'farm_changed', id, ts: Date.now() };
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const bc = new BroadcastChannel(ADMIN_LIVE_CHANNEL);
        bc.postMessage(msg);
        bc.close();
      } catch {
        // ignore
      }
    }
    if (this.activeRtChannel) {
      void this.activeRtChannel.send({
        type: 'broadcast',
        event: 'farm_changed',
        payload: msg
      });
    }
  }

  private activeRtChannel: RealtimeChannel | null = null;

  /**
   * Refreshes the currently signed-in player's profile from Supabase (e.g. when Admin edits their name/role live).
   */
  public async refreshSignedInProfile(): Promise<PlayerCloudProfile | null> {
    if (!this.client || !this.user) return null;
    const { data, error } = await this.client
      .from('player_profiles')
      .select('*')
      .eq('id', this.user.id)
      .maybeSingle();
    if (error || !data) return null;
    this.profile = data as PlayerCloudProfile;
    this.onAuthOrProfileChanged?.();
    return this.profile;
  }

  /**
   * Subscribes to LIVE realtime Admin updates with 2 instant push channels:
   *  1. Supabase Realtime Broadcast (`sanctuary-cove-admin-live`) + Postgres Changes on all wardrobe & player tables
   *  2. Browser-native `BroadcastChannel` for <5ms same-browser Admin <-> Game tab sync
   */
  public subscribeAdminRealtime(handlers: {
    onCatalogChanged: () => void;
    onPlayerProfileChanged?: (playerId?: string) => void;
    onFarmChanged?: () => void;
  }): () => void {
    let catalogTimer: number | null = null;
    const scheduleCatalog = () => {
      if (catalogTimer !== null) window.clearTimeout(catalogTimer);
      catalogTimer = window.setTimeout(() => {
        catalogTimer = null;
        handlers.onCatalogChanged();
      }, 150);
    };

    let farmTimer: number | null = null;
    const scheduleFarm = () => {
      if (farmTimer !== null) window.clearTimeout(farmTimer);
      farmTimer = window.setTimeout(() => {
        farmTimer = null;
        handlers.onFarmChanged?.();
      }, 160);
    };

    let playerTimer: number | null = null;
    const schedulePlayer = (playerId?: string) => {
      if (playerTimer !== null) window.clearTimeout(playerTimer);
      playerTimer = window.setTimeout(() => {
        playerTimer = null;
        handlers.onPlayerProfileChanged?.(playerId);
      }, 150);
    };

    // 1. Same-browser tab BroadcastChannel (<5ms latency)
    let localBc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        localBc = new BroadcastChannel(ADMIN_LIVE_CHANNEL);
        localBc.onmessage = (ev) => {
          const data = ev.data as { event?: string; playerId?: string } | null;
          if (!data?.event) return;
          if (data.event === 'catalog_changed' || data.event === 'vehicles_changed') scheduleCatalog();
          else if (data.event === 'farm_changed') scheduleFarm();
          else if (data.event === 'player_changed') schedulePlayer(data.playerId);
        };
      } catch {
        localBc = null;
      }
    }

    // 2. Supabase Realtime Broadcast + Postgres Changes (global across all devices/browsers)
    let rtChannel: RealtimeChannel | null = null;
    if (this.client) {
      rtChannel = this.client.channel(ADMIN_LIVE_CHANNEL, {
        config: { broadcast: { self: false } }
      });
      this.activeRtChannel = rtChannel;

      rtChannel
        .on('broadcast', { event: 'catalog_changed' }, () => {
          scheduleCatalog();
        })
        .on('broadcast', { event: 'vehicles_changed' }, () => {
          scheduleCatalog();
        })
        .on('broadcast', { event: 'farm_changed' }, () => {
          scheduleFarm();
        })
        .on('broadcast', { event: 'player_changed' }, (msg) => {
          const payload = msg.payload as { playerId?: string } | undefined;
          schedulePlayer(payload?.playerId);
        });

      for (const table of [...REALTIME_WARDROBE_TABLES, 'vehicles'] as const) {
        rtChannel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table },
          () => {
            scheduleCatalog();
          }
        );
      }

      for (const fTable of ['farm_catalog', 'farm_placements'] as const) {
        rtChannel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table: fTable },
          () => {
            scheduleFarm();
          }
        );
      }

      rtChannel.on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'player_profiles' },
        (payload) => {
          const row = payload.new as { id?: string } | undefined;
          if (row?.id && this.user?.id === row.id) {
            schedulePlayer(row.id);
          }
        }
      );

      rtChannel.subscribe();
    }

    return () => {
      if (catalogTimer !== null) window.clearTimeout(catalogTimer);
      if (farmTimer !== null) window.clearTimeout(farmTimer);
      if (playerTimer !== null) window.clearTimeout(playerTimer);
      try {
        localBc?.close();
      } catch {
        // ignore
      }
      if (rtChannel && this.client) {
        if (this.activeRtChannel === rtChannel) this.activeRtChannel = null;
        void this.client.removeChannel(rtChannel);
      }
    };
  }
}
