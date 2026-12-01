import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { LureId, SaveState, SkiffColorwayId, WardrobeSelection } from '../types';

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
  private pendingState: {
    displayName: string;
    saveState: SaveState;
  } | null = null;

  public onAuthOrProfileChanged?: () => void;
  public onCloudProfileLoaded?: (profile: PlayerCloudProfile) => void;

  constructor() {
    this.localAvatarUrl = window.localStorage.getItem(LOCAL_AVATAR_KEY);

    const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
    const anonKey = (
      (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
      (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)
    )?.trim();
    if (url && anonKey) {
      this.client = createClient(url, anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true
        }
      });
    }
  }

  public isConfigured(): boolean {
    return this.client !== null;
  }

  public getAvatarUrl(): string | null {
    return this.profile?.avatar_url || this.localAvatarUrl;
  }

  public async init(fallbackName: string, localSave: SaveState): Promise<void> {
    if (!this.client) return;

    const { data } = await this.client.auth.getSession();
    this.user = data.session?.user ?? null;
    if (this.user) {
      await this.hydrateOrCreateProfile(fallbackName, localSave);
    }

    this.client.auth.onAuthStateChange(async (_event, session) => {
      const nextUser = session?.user ?? null;
      const changed = nextUser?.id !== this.user?.id;
      this.user = nextUser;
      if (!nextUser) {
        this.profile = null;
        this.onAuthOrProfileChanged?.();
        return;
      }
      if (changed || !this.profile) {
        await this.hydrateOrCreateProfile(fallbackName, localSave);
      }
    });
  }

  private async hydrateOrCreateProfile(
    fallbackName: string,
    localSave: SaveState
  ): Promise<void> {
    if (!this.client || !this.user) return;

    const { data, error } = await this.client
      .from('player_profiles')
      .select('*')
      .eq('id', this.user.id)
      .maybeSingle();

    if (error) {
      console.warn('Supabase load profile error:', error.message);
      this.onAuthOrProfileChanged?.();
      return;
    }

    if (data) {
      this.profile = data as PlayerCloudProfile;
      this.onCloudProfileLoaded?.(this.profile);
      this.onAuthOrProfileChanged?.();
      return;
    }

    // First login: seed cloud profile from current local character wardrobe & records
    const metaName =
      (this.user.user_metadata?.display_name as string | undefined)?.trim() || fallbackName;
    const initial: PlayerCloudProfile = {
      id: this.user.id,
      display_name: metaName.slice(0, 20) || 'Cần Thủ',
      avatar_url: this.localAvatarUrl,
      wardrobe: localSave.wardrobe,
      equipped_colorway: localSave.equippedColorway,
      equipped_lure: localSave.equippedLure,
      total_caught: localSave.totalCaught,
      records: localSave.records
    };

    const { error: insertErr } = await this.client.from('player_profiles').upsert(initial);
    if (!insertErr) {
      this.profile = initial;
    }
    this.onAuthOrProfileChanged?.();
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
    const cleanName = displayName.trim().slice(0, 20) || 'Cần Thủ';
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
      await this.hydrateOrCreateProfile(cleanName, localSave);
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
    const { data, error } = await this.client.auth.signInWithPassword({
      email: email.trim(),
      password
    });
    if (error) {
      return { ok: false, message: error.message };
    }
    this.user = data.user;
    await this.hydrateOrCreateProfile(fallbackName, localSave);
    return { ok: true, message: 'Đăng nhập thành công! Đã đồng bộ đồ & hồ sơ của bạn.' };
  }

  public async signOut(): Promise<void> {
    if (!this.client) return;
    await this.client.auth.signOut();
    this.user = null;
    this.profile = null;
    this.onAuthOrProfileChanged?.();
  }

  public async updateDisplayName(nextName: string): Promise<void> {
    const clean = nextName.trim().slice(0, 20);
    if (!clean) return;
    if (!this.client || !this.user) return;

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

      // Always save compressed local preview immediately so guest mode also gets a custom avatar!
      this.localAvatarUrl = dataUrl;
      try {
        window.localStorage.setItem(LOCAL_AVATAR_KEY, dataUrl);
      } catch {
        // ignore storage quota errors
      }

      if (!this.client || !this.user) {
        this.onAuthOrProfileChanged?.();
        return { ok: true, url: dataUrl, message: 'Đã cập nhật ảnh đại diện (lưu cục bộ trên máy).' };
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
   * lure, or catches a fish — zero FPS impact!
   */
  public scheduleSaveGameState(displayName: string, saveState: SaveState): void {
    if (!this.client || !this.user) return;
    this.pendingState = {
      displayName: displayName.trim().slice(0, 20) || 'Cần Thủ',
      saveState: {
        ...saveState,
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

  private async flushSaveGameState(): Promise<void> {
    if (!this.client || !this.user || !this.pendingState) return;
    const { displayName, saveState } = this.pendingState;
    this.pendingState = null;

    const payload: PlayerCloudProfile = {
      id: this.user.id,
      display_name: displayName,
      avatar_url: this.getAvatarUrl(),
      wardrobe: saveState.wardrobe,
      equipped_colorway: saveState.equippedColorway,
      equipped_lure: saveState.equippedLure,
      total_caught: saveState.totalCaught,
      records: saveState.records,
      updated_at: new Date().toISOString()
    };

    const { error } = await this.client.from('player_profiles').upsert(payload);
    if (!error) {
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
}
