-- ============================================================================
-- Sanctuary Cove Fishing 3D — Thêm danh mục Phụ Kiện Đầu - Mặt (Tai Nghe & Khẩu Trang)
-- + Seed 2 kiểu tóc mới TOC_07 & TOC_08
-- Chạy 1 lần trong Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

-- 1. Thêm danh mục `accessory` (Phụ kiện đầu - mặt) vào bảng wardrobe_categories
insert into public.wardrobe_categories (ma_danh_muc, ten_danh_muc, icon, thu_tu, dang_mo)
values ('accessory', 'Phụ kiện đầu - mặt', '🎧', 6, true)
on conflict (ma_danh_muc) do update
  set ten_danh_muc = excluded.ten_danh_muc,
      icon = excluded.icon,
      dang_mo = true;

-- 2. Tạo bảng con `public.wardrobe_accessories`
create table if not exists public.wardrobe_accessories (
  ma_do text primary key,
  ma_danh_muc text not null default 'accessory'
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
  constraint chk_wardrobe_accessories_cat check (ma_danh_muc = 'accessory')
);

-- 3. RLS & cấp quyền đọc/CRUD (khớp chuẩn admin_rbac.sql)
alter table public.wardrobe_accessories enable row level security;

grant select on table public.wardrobe_accessories to anon, authenticated;
grant select, insert, update, delete on table public.wardrobe_accessories to authenticated;

drop policy if exists "Public read wardrobe_accessories" on public.wardrobe_accessories;
create policy "Public read wardrobe_accessories"
  on public.wardrobe_accessories for select
  using (dang_mo = true);

drop policy if exists "Admins full access wardrobe_accessories" on public.wardrobe_accessories;
create policy "Admins full access wardrobe_accessories"
  on public.wardrobe_accessories for all
  using (public.is_admin())
  with check (public.is_admin());

-- 4. Cập nhật view tổng hợp `public.v_wardrobe_catalog` bổ sung `wardrobe_accessories`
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
  select ma_do, ma_danh_muc, item_index, ten, anh_url, model_url, mau_chinh, mau_phu, gia, mo_ta, dang_mo, thu_tu from public.wardrobe_accessories where dang_mo = true
  union all
  select ma_do, ma_danh_muc, item_index, ten, anh_url, model_url, mau_chinh, mau_phu, gia, mo_ta, dang_mo, thu_tu from public.wardrobe_bottoms where dang_mo = true
  union all
  select ma_do, ma_danh_muc, item_index, ten, anh_url, model_url, mau_chinh, mau_phu, gia, mo_ta, dang_mo, thu_tu from public.wardrobe_shoes where dang_mo = true;

grant select on public.v_wardrobe_catalog to anon, authenticated;

-- 5. Seed dữ liệu Phụ kiện đầu - mặt (Tai nghe & Khẩu trang đã tách riêng từ tóc)
insert into public.wardrobe_accessories (ma_do, item_index, ten, mau_chinh, mau_phu, mo_ta, thu_tu) values
  ('PK_00', 0, 'Không Đeo Phụ Kiện',      '#94a3b8', '#64748b', 'Tháo toàn bộ tai nghe và khẩu trang', 0),
  ('PK_01', 1, 'Tai Nghe Chụp Tai Trắng', '#f8fafc', '#cbd5e1', 'Tai nghe chụp tai trắng phối được với mọi kiểu tóc', 1),
  ('PK_02', 2, 'Khẩu Trang Trắng',        '#f8fafc', '#94a3b8', 'Khẩu trang trắng ôm gọn mặt phối được với mọi kiểu tóc', 2),
  ('PK_03', 3, 'Tai Nghe + Khẩu Trang',   '#f1f5f9', '#64748b', 'Đeo kết hợp cả tai nghe trắng và khẩu trang trắng', 3)
on conflict (ma_do) do nothing;

-- 6. Seed thêm 2 kiểu tóc nữ mới (TOC_07 & TOC_08) vào wardrobe_hairs nếu chưa có
insert into public.wardrobe_hairs (ma_do, item_index, ten, mau_chinh, mau_phu, mo_ta, thu_tu) values
  ('TOC_07', 7, 'Tóc Dài Uốn Sóng Nâu',        '#6b442a', '#4a2c1a', 'Tóc dài nữ uốn sóng màu nâu hạt dẻ có hiệu ứng gió', 7),
  ('TOC_08', 8, 'Tóc Đuôi Ngựa Cao Sóng Nâu',  '#7a4d32', '#8e3338', 'Tóc đuôi ngựa cao uốn sóng kèm dây cột đỏ đô', 8)
on conflict (ma_do) do nothing;
