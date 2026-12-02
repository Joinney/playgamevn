import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { adminCookieStorage } from './adminCookieStorage';

export type AdminWardrobeTable =
  | 'wardrobe_tops'
  | 'wardrobe_bags'
  | 'wardrobe_hats'
  | 'wardrobe_hairs'
  | 'wardrobe_eyes'
  | 'wardrobe_bottoms'
  | 'wardrobe_shoes';

export type AdminCategoryCode = 'top' | 'bag' | 'hat' | 'hair' | 'eye' | 'bottom' | 'shoes';

export const WARDROBE_TABLE_META: {
  table: AdminWardrobeTable;
  code: AdminCategoryCode;
  label: string;
  icon: string;
  prefix: string;
}[] = [
  { table: 'wardrobe_tops',    code: 'top',    label: 'Áo',       icon: '👕', prefix: 'AO' },
  { table: 'wardrobe_bags',    code: 'bag',    label: 'Túi xách', icon: '🎒', prefix: 'TUI' },
  { table: 'wardrobe_hats',    code: 'hat',    label: 'Mũ',       icon: '🧢', prefix: 'MU' },
  { table: 'wardrobe_hairs',   code: 'hair',   label: 'Tóc',      icon: '💇', prefix: 'TOC' },
  { table: 'wardrobe_eyes',    code: 'eye',    label: 'Mắt',      icon: '👀', prefix: 'MAT' },
  { table: 'wardrobe_bottoms', code: 'bottom', label: 'Quần',     icon: '👖', prefix: 'QUAN' },
  { table: 'wardrobe_shoes',   code: 'shoes',  label: 'Giày',     icon: '👟', prefix: 'GIAY' }
];

export interface AdminCategoryRow {
  ma_danh_muc: AdminCategoryCode;
  ten_danh_muc: string;
  icon: string;
  thu_tu: number;
  dang_mo: boolean;
  ngay_tao?: string;
}

export interface AdminWardrobeItemRow {
  ma_do: string;
  ma_danh_muc: AdminCategoryCode;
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
  ngay_tao?: string;
}

export interface AdminPlayerRow {
  id: string;
  display_name: string;
  avatar_url: string | null;
  role: 'user' | 'admin';
  total_caught: number;
  updated_at?: string;
}

export interface AdminIdentity {
  user: User;
  profile: AdminPlayerRow;
}

/**
 * Isolated Admin Auth & CRUD Service (`src/admin/AdminService.ts`).
 * Uses secure `/admin`-scoped Cookies (`SameSite=Strict`) and strictly verifies `role === 'admin'`
 * from `public.player_profiles` on every login and page load!
 */
export class AdminService {
  private client: SupabaseClient | null = null;
  public identity: AdminIdentity | null = null;

  constructor() {
    const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
    const anonKey = (
      (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
      (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)
    )?.trim();

    if (url && anonKey) {
      this.client = createClient(url, anonKey, {
        auth: {
          storageKey: 'sc_admin_sess',
          storage: adminCookieStorage,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false
        }
      });
    }
  }

  public isConfigured(): boolean {
    return this.client !== null;
  }

  /**
   * Restores the cookie session and strictly verifies `role === 'admin'` in the DB.
   * Non-admin users are immediately signed out and have their admin cookies wiped.
   */
  public async verifySession(): Promise<{ ok: boolean; error?: string }> {
    if (!this.client) {
      return { ok: false, error: 'Chưa cấu hình VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.' };
    }

    const { data, error } = await this.client.auth.getSession();
    if (error || !data.session?.user) {
      this.identity = null;
      return { ok: false };
    }

    return this.verifyAdminRole(data.session.user);
  }

  public async login(email: string, password: string): Promise<{ ok: boolean; error?: string }> {
    if (!this.client) {
      return { ok: false, error: 'Chưa cấu hình Supabase.' };
    }

    const { data, error } = await this.client.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    if (error || !data.user) {
      return { ok: false, error: error?.message || 'Sai email hoặc mật khẩu.' };
    }

    return this.verifyAdminRole(data.user);
  }

  private async verifyAdminRole(user: User): Promise<{ ok: boolean; error?: string }> {
    if (!this.client) return { ok: false, error: 'Chưa cấu hình Supabase.' };

    const { data: profile, error } = await this.client
      .from('player_profiles')
      .select('id, display_name, avatar_url, role, total_caught, updated_at')
      .eq('id', user.id)
      .maybeSingle();

    if (error) {
      await this.logout();
      return {
        ok: false,
        error: `Lỗi kiểm tra quyền Admin (${error.message}). Hãy chắc chắn đã chạy file supabase/admin_rbac.sql!`
      };
    }

    if (!profile || profile.role !== 'admin') {
      await this.logout();
      return {
        ok: false,
        error: '⛔ Tài khoản này không có quyền Admin (role phải là "admin"). Truy cập bị từ chối!'
      };
    }

    this.identity = {
      user,
      profile: profile as AdminPlayerRow
    };
    return { ok: true };
  }

  public async logout(): Promise<void> {
    this.identity = null;
    if (this.client) {
      await this.client.auth.signOut();
    }
    adminCookieStorage.removeItem('sc_admin_sess');
  }

  // ---- Categories CRUD ----
  public async listCategories(): Promise<AdminCategoryRow[]> {
    if (!this.client) return [];
    const { data, error } = await this.client
      .from('wardrobe_categories')
      .select('*')
      .order('thu_tu', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as AdminCategoryRow[];
  }

  public async updateCategory(row: AdminCategoryRow): Promise<void> {
    if (!this.client) throw new Error('Chưa kết nối Supabase');
    const { error } = await this.client
      .from('wardrobe_categories')
      .update({
        ten_danh_muc: row.ten_danh_muc,
        icon: row.icon,
        thu_tu: row.thu_tu,
        dang_mo: row.dang_mo
      })
      .eq('ma_danh_muc', row.ma_danh_muc);
    if (error) throw new Error(error.message);
  }

  // ---- Wardrobe Child Tables CRUD ----
  public async listWardrobeTable(table: AdminWardrobeTable): Promise<AdminWardrobeItemRow[]> {
    if (!this.client) return [];
    const { data, error } = await this.client
      .from(table)
      .select('*')
      .order('thu_tu', { ascending: true })
      .order('item_index', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as AdminWardrobeItemRow[];
  }

  public async upsertWardrobeItem(
    table: AdminWardrobeTable,
    item: Omit<AdminWardrobeItemRow, 'ngay_tao'>
  ): Promise<void> {
    if (!this.client) throw new Error('Chưa kết nối Supabase');
    const { error } = await this.client.from(table).upsert(item, { onConflict: 'ma_do' });
    if (error) throw new Error(error.message);
  }

  public async deleteWardrobeItem(table: AdminWardrobeTable, maDo: string): Promise<void> {
    if (!this.client) throw new Error('Chưa kết nối Supabase');
    const { error } = await this.client.from(table).delete().eq('ma_do', maDo);
    if (error) throw new Error(error.message);
  }

  public async uploadWardrobeImage(
    category: AdminCategoryCode,
    maDo: string,
    file: File
  ): Promise<string> {
    if (!this.client) throw new Error('Chưa kết nối Supabase');
    const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
    const safeId = maDo.replace(/[^a-zA-Z0-9_-]/g, '_');
    const path = `${category}/${safeId}_${Date.now()}.${ext || 'png'}`;

    const { error: uploadErr } = await this.client.storage
      .from('wardrobe-images')
      .upload(path, file, { upsert: true, contentType: file.type || 'image/png' });
    if (uploadErr) throw new Error(uploadErr.message);

    const { data } = this.client.storage.from('wardrobe-images').getPublicUrl(path);
    return data.publicUrl;
  }

  // ---- Players CRUD ----
  public async listPlayers(): Promise<AdminPlayerRow[]> {
    if (!this.client) return [];
    const { data, error } = await this.client
      .from('player_profiles')
      .select('id, display_name, avatar_url, role, total_caught, updated_at')
      .order('total_caught', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as AdminPlayerRow[];
  }

  public async updatePlayerRoleAndName(
    id: string,
    displayName: string,
    role: 'user' | 'admin'
  ): Promise<void> {
    if (!this.client) throw new Error('Chưa kết nối Supabase');
    const { error } = await this.client
      .from('player_profiles')
      .update({
        display_name: displayName.trim().slice(0, 20),
        role,
        updated_at: new Date().toISOString()
      })
      .eq('id', id);
    if (error) throw new Error(error.message);
  }
}
