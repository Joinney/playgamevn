-- ============================================================================
-- Sanctuary Cove Fishing 3D — Tách riêng 2 danh mục:
--   1. `head_accessory` (Phụ kiện đầu: Tai nghe chụp tai...) -> `public.wardrobe_head_accessories`
--   2. `face_accessory` (Phụ kiện mặt: Khẩu trang...)        -> `public.wardrobe_face_accessories`
-- + Seed 2 kiểu tóc nữ mới TOC_07 & TOC_08
-- Chạy 1 lần trong Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

-- 1. Thêm 2 danh mục riêng biệt vào `public.wardrobe_categories`
insert into public.wardrobe_categories (ma_danh_muc, ten_danh_muc, icon, thu_tu, dang_mo) values
  ('head_accessory', 'Phụ kiện đầu', '🎧', 6, true),
  ('face_accessory', 'Phụ kiện mặt', '😷', 7, true)
on conflict (ma_danh_muc) do update
  set ten_danh_muc = excluded.ten_danh_muc,
      icon = excluded.icon,
      thu_tu = excluded.thu_tu,
      dang_mo = true;

-- Ẩn danh mục gộp cũ `accessory` nếu trước đó từng tạo
update public.wardrobe_categories set dang_mo = false where ma_danh_muc = 'accessory';
update public.wardrobe_categories set thu_tu = 8 where ma_danh_muc = 'bottom';
update public.wardrobe_categories set thu_tu = 9 where ma_danh_muc = 'shoes';

-- 2.1. Tạo bảng con `public.wardrobe_head_accessories` (Phụ kiện đầu)
create table if not exists public.wardrobe_head_accessories (
  ma_do text primary key,
  ma_danh_muc text not null default 'head_accessory'
    references public.wardrobe_categories(ma_danh_muc) on update cascade on delete restrict,
  item_index integer not null,
  ten text not null,
  anh_url text,
  model_url text,
  mau_chinh text,
  mau_phu text,
  gia integer not null default 0,
  mo_ta text,
  dang_mo boolean not null default true,
  thu_tu integer not null default 0,
  ngay_tao timestamptz not null default now(),
  constraint chk_wardrobe_head_acc_cat check (ma_danh_muc = 'head_accessory')
);

-- 2.2. Tạo bảng con `public.wardrobe_face_accessories` (Phụ kiện mặt)
create table if not exists public.wardrobe_face_accessories (
  ma_do text primary key,
  ma_danh_muc text not null default 'face_accessory'
    references public.wardrobe_categories(ma_danh_muc) on update cascade on delete restrict,
  item_index integer not null,
  ten text not null,
  anh_url text,
  model_url text,
  mau_chinh text,
  mau_phu text,
  gia integer not null default 0,
  mo_ta text,
  dang_mo boolean not null default true,
  thu_tu integer not null default 0,
  ngay_tao timestamptz not null default now(),
  constraint chk_wardrobe_face_acc_cat check (ma_danh_muc = 'face_accessory')
);

-- 3. RLS & cấp quyền đọc/CRUD (khớp chuẩn admin_rbac.sql)
alter table public.wardrobe_head_accessories enable row level security;
alter table public.wardrobe_face_accessories enable row level security;

grant select on table
  public.wardrobe_head_accessories,
  public.wardrobe_face_accessories
to anon, authenticated;

grant select, insert, update, delete on table
  public.wardrobe_head_accessories,
  public.wardrobe_face_accessories
to authenticated;

drop policy if exists "Public read wardrobe_head_accessories" on public.wardrobe_head_accessories;
create policy "Public read wardrobe_head_accessories"
  on public.wardrobe_head_accessories for select
  using (dang_mo = true);

drop policy if exists "Admins full access wardrobe_head_accessories" on public.wardrobe_head_accessories;
create policy "Admins full access wardrobe_head_accessories"
  on public.wardrobe_head_accessories for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Public read wardrobe_face_accessories" on public.wardrobe_face_accessories;
create policy "Public read wardrobe_face_accessories"
  on public.wardrobe_face_accessories for select
  using (dang_mo = true);

drop policy if exists "Admins full access wardrobe_face_accessories" on public.wardrobe_face_accessories;
create policy "Admins full access wardrobe_face_accessories"
  on public.wardrobe_face_accessories for all
  using (public.is_admin())
  with check (public.is_admin());

-- 4. Cập nhật view tổng hợp `public.v_wardrobe_catalog` cho 9 bảng con
create or replace view public.v_wardrobe_catalog
with (security_invoker = true) as
  select ma_do, ma_danh_muc, item_index, ten, anh_url, model_url, mau_chinh, mau_phu, gia, mo_ta, dang_mo, thu_tu from public.wardrobe_tops where dang_mo = true
  union all
  select ma_do, ma_danh_muc, item_index, ten, anh_url, model_url, mau_chinh, mau_phu, gia, mo_ta, dang_mo, thu_tu from public.wardrobe_bags where dang_mo = true
  union all
  select ma_do, ma_danh_muc, item_index, ten, anh_url, model_url, mau_chinh, mau_phu, gia, mo_ta, dang_mo, thu_tu from public.wardrobe_hats where dang_mo = true
  union all
  select ma_do, ma_danh_muc, item_index, ten, anh_url, model_url, mau_chinh, mau_phu, gia, mo_ta, dang_mo, thu_tu from public.wardrobe_hairs where dang_mo = true
  union all
  select ma_do, ma_danh_muc, item_index, ten, anh_url, model_url, mau_chinh, mau_phu, gia, mo_ta, dang_mo, thu_tu from public.wardrobe_eyes where dang_mo = true
  union all
  select ma_do, ma_danh_muc, item_index, ten, anh_url, model_url, mau_chinh, mau_phu, gia, mo_ta, dang_mo, thu_tu from public.wardrobe_head_accessories where dang_mo = true
  union all
  select ma_do, ma_danh_muc, item_index, ten, anh_url, model_url, mau_chinh, mau_phu, gia, mo_ta, dang_mo, thu_tu from public.wardrobe_face_accessories where dang_mo = true
  union all
  select ma_do, ma_danh_muc, item_index, ten, anh_url, model_url, mau_chinh, mau_phu, gia, mo_ta, dang_mo, thu_tu from public.wardrobe_bottoms where dang_mo = true
  union all
  select ma_do, ma_danh_muc, item_index, ten, anh_url, model_url, mau_chinh, mau_phu, gia, mo_ta, dang_mo, thu_tu from public.wardrobe_shoes where dang_mo = true;

grant select on public.v_wardrobe_catalog to anon, authenticated;

-- 5. Seed Phụ kiện đầu (`PKD`) & Phụ kiện mặt (`PKM`)
insert into public.wardrobe_head_accessories (ma_do, item_index, ten, mau_chinh, mau_phu, mo_ta, thu_tu) values
  ('PKD_00', 0, 'Không Đeo Phụ Kiện Đầu', '#94a3b8', '#64748b', 'Tháo toàn bộ phụ kiện đầu', 0),
  ('PKD_01', 1, 'Tai Nghe Chụp Tai Trắng','#f8fafc', '#cbd5e1', 'Tai nghe chụp tai trắng phối được với mọi kiểu tóc', 1)
on conflict (ma_do) do nothing;

insert into public.wardrobe_face_accessories (ma_do, item_index, ten, mau_chinh, mau_phu, mo_ta, thu_tu) values
  ('PKM_00', 0, 'Không Đeo Phụ Kiện Mặt', '#94a3b8', '#64748b', 'Tháo toàn bộ phụ kiện mặt', 0),
  ('PKM_01', 1, 'Khẩu Trang Trắng',       '#f8fafc', '#94a3b8', 'Khẩu trang trắng ôm gọn mặt phối được với mọi kiểu tóc', 1)
on conflict (ma_do) do nothing;

-- 6. Seed thêm 2 kiểu tóc nữ mới (TOC_07 & TOC_08) vào wardrobe_hairs nếu chưa có
insert into public.wardrobe_hairs (ma_do, item_index, ten, mau_chinh, mau_phu, mo_ta, thu_tu) values
  ('TOC_07', 7, 'Tóc Dài Uốn Sóng Nâu',       '#6b442a', '#4a2c1a', 'Tóc dài nữ uốn sóng màu nâu hạt dẻ có hiệu ứng gió', 7),
  ('TOC_08', 8, 'Tóc Đuôi Ngựa Cao Sóng Nâu', '#7a4d32', '#8e3338', 'Tóc đuôi ngựa cao uốn sóng kèm dây cột đỏ đô', 8)
on conflict (ma_do) do nothing;
