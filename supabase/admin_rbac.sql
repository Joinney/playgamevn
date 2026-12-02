-- ============================================================================
-- Sanctuary Cove Fishing 3D — Phân Quyền Admin (RBAC) & Bảo Mật RLS
-- Chạy file này 1 lần trong Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

-- 1. Thêm cột `role` ('user' | 'admin') vào bảng player_profiles
alter table public.player_profiles
  add column if not exists role text not null default 'user';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'chk_player_profiles_role'
  ) then
    alter table public.player_profiles
      add constraint chk_player_profiles_role check (role in ('user', 'admin'));
  end if;
end $$;

-- 2. Hàm kiểm tra quyền Admin an toàn (SECURITY DEFINER để tránh đệ quy RLS)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.player_profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

grant execute on function public.is_admin() to anon, authenticated;

-- 3. Trigger CHẶN người dùng thường tự sửa cột `role` thành 'admin' qua API!
create or replace function public.prevent_role_self_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Cho phép SQL Editor / service_role (auth.uid() is null) hoặc Admin hiện tại đổi role
  if new.role is distinct from old.role then
    if auth.uid() is not null and not public.is_admin() then
      raise exception 'Không có quyền thay đổi vai trò (role) tài khoản!';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_role_self_escalation on public.player_profiles;
create trigger trg_prevent_role_self_escalation
  before update on public.player_profiles
  for each row
  execute function public.prevent_role_self_escalation();

-- 4. Policy cho phép Admin quản lý toàn bộ player_profiles
drop policy if exists "Admins can update any profile" on public.player_profiles;
create policy "Admins can update any profile"
  on public.player_profiles for update
  using (public.is_admin())
  with check (public.is_admin());

-- 5. Cấp quyền CRUD (SELECT, INSERT, UPDATE, DELETE) trên 8 bảng Tủ Đồ cho role `authenticated`
--    (RLS bên dưới đảm bảo CHỈ `public.is_admin()` mới được thêm / sửa / xóa / xem đồ đang ẩn!)
grant select, insert, update, delete on table
  public.wardrobe_categories,
  public.wardrobe_tops,
  public.wardrobe_bags,
  public.wardrobe_hats,
  public.wardrobe_hairs,
  public.wardrobe_eyes,
  public.wardrobe_bottoms,
  public.wardrobe_shoes
to authenticated;

-- Policies Admin FULL CRUD cho từng bảng
drop policy if exists "Admin full access wardrobe_categories" on public.wardrobe_categories;
create policy "Admin full access wardrobe_categories"
  on public.wardrobe_categories for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin full access wardrobe_tops" on public.wardrobe_tops;
create policy "Admin full access wardrobe_tops"
  on public.wardrobe_tops for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin full access wardrobe_bags" on public.wardrobe_bags;
create policy "Admin full access wardrobe_bags"
  on public.wardrobe_bags for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin full access wardrobe_hats" on public.wardrobe_hats;
create policy "Admin full access wardrobe_hats"
  on public.wardrobe_hats for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin full access wardrobe_hairs" on public.wardrobe_hairs;
create policy "Admin full access wardrobe_hairs"
  on public.wardrobe_hairs for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin full access wardrobe_eyes" on public.wardrobe_eyes;
create policy "Admin full access wardrobe_eyes"
  on public.wardrobe_eyes for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin full access wardrobe_bottoms" on public.wardrobe_bottoms;
create policy "Admin full access wardrobe_bottoms"
  on public.wardrobe_bottoms for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin full access wardrobe_shoes" on public.wardrobe_shoes;
create policy "Admin full access wardrobe_shoes"
  on public.wardrobe_shoes for all
  using (public.is_admin()) with check (public.is_admin());

-- 6. Storage bucket cho ảnh món đồ Tủ Đồ (chỉ Admin được upload/sửa/xóa, mọi người được xem)
insert into storage.buckets (id, name, public)
values ('wardrobe-images', 'wardrobe-images', true)
on conflict (id) do nothing;

drop policy if exists "Wardrobe images are publicly readable" on storage.objects;
create policy "Wardrobe images are publicly readable"
  on storage.objects for select
  using (bucket_id = 'wardrobe-images');

drop policy if exists "Admins can upload wardrobe images" on storage.objects;
create policy "Admins can upload wardrobe images"
  on storage.objects for insert
  with check (bucket_id = 'wardrobe-images' and public.is_admin());

drop policy if exists "Admins can update wardrobe images" on storage.objects;
create policy "Admins can update wardrobe images"
  on storage.objects for update
  using (bucket_id = 'wardrobe-images' and public.is_admin());

drop policy if exists "Admins can delete wardrobe images" on storage.objects;
create policy "Admins can delete wardrobe images"
  on storage.objects for delete
  using (bucket_id = 'wardrobe-images' and public.is_admin());

-- 7. CẤP QUYỀN ADMIN CHO TÀI KHOẢN CHỦ (đổi email nếu bạn muốn cấp cho tài khoản khác)
update public.player_profiles
set role = 'admin'
where id = (
  select id from auth.users where email = 'voduyduydlk@gmail.com' limit 1
);
