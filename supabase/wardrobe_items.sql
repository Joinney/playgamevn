-- ============================================================================
-- Sanctuary Cove Fishing 3D — Hệ Thống Bảng Tủ Đồ Chuẩn Quan Hệ (PK / FK)
-- Gồm:
--   1. public.wardrobe_categories  (Bảng Danh Mục — Khóa chính: ma_danh_muc)
--   2. 7 Bảng Con Riêng Biệt (Khóa chính: ma_do, Khóa ngoại: ma_danh_muc -> wardrobe_categories):
--      - public.wardrobe_tops      (Bảng Áo)
--      - public.wardrobe_bags      (Bảng Túi xách & Balo)
--      - public.wardrobe_hats      (Bảng Mũ)
--      - public.wardrobe_hairs     (Bảng Tóc)
--      - public.wardrobe_eyes      (Bảng Mắt)
--      - public.wardrobe_bottoms   (Bảng Quần)
--      - public.wardrobe_shoes     (Bảng Giày)
--   3. public.player_wardrobe_owned (Tủ đồ người chơi đã sở hữu — FK tới player_profiles & wardrobe_categories)
--   4. public.v_wardrobe_catalog    (View tổng hợp 7 bảng để game tải nhanh trong 1 query)
--
-- Chạy 1 lần trong Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

-- 1. BẢNG DANH MỤC TỦ ĐỒ (PK: ma_danh_muc)
create table if not exists public.wardrobe_categories (
  ma_danh_muc text primary key,
  ten_danh_muc text not null,
  icon text not null default '👕',
  thu_tu integer not null default 0,
  dang_mo boolean not null default true,
  ngay_tao timestamptz not null default now()
);

insert into public.wardrobe_categories (ma_danh_muc, ten_danh_muc, icon, thu_tu) values
  ('top',    'Áo',       '👕', 1),
  ('bag',    'Túi xách', '🎒', 2),
  ('hat',    'Mũ',       '🧢', 3),
  ('hair',   'Tóc',      '💇', 4),
  ('eye',    'Mắt',      '👀', 5),
  ('bottom', 'Quần',     '👖', 6),
  ('shoes',  'Giày',     '👟', 7)
on conflict (ma_danh_muc) do nothing;

-- 2.1. BẢNG ÁO (PK: ma_do, FK: ma_danh_muc -> wardrobe_categories)
create table if not exists public.wardrobe_tops (
  ma_do text primary key,
  ma_danh_muc text not null default 'top'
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
  constraint chk_wardrobe_tops_cat check (ma_danh_muc = 'top')
);

-- 2.2. BẢNG TÚI XÁCH & BALO
create table if not exists public.wardrobe_bags (
  ma_do text primary key,
  ma_danh_muc text not null default 'bag'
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
  constraint chk_wardrobe_bags_cat check (ma_danh_muc = 'bag')
);

-- 2.3. BẢNG MŨ
create table if not exists public.wardrobe_hats (
  ma_do text primary key,
  ma_danh_muc text not null default 'hat'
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
  constraint chk_wardrobe_hats_cat check (ma_danh_muc = 'hat')
);

-- 2.4. BẢNG TÓC
create table if not exists public.wardrobe_hairs (
  ma_do text primary key,
  ma_danh_muc text not null default 'hair'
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
  constraint chk_wardrobe_hairs_cat check (ma_danh_muc = 'hair')
);

-- 2.5. BẢNG MẮT
create table if not exists public.wardrobe_eyes (
  ma_do text primary key,
  ma_danh_muc text not null default 'eye'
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
  constraint chk_wardrobe_eyes_cat check (ma_danh_muc = 'eye')
);

-- 2.6. BẢNG QUẦN
create table if not exists public.wardrobe_bottoms (
  ma_do text primary key,
  ma_danh_muc text not null default 'bottom'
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
  constraint chk_wardrobe_bottoms_cat check (ma_danh_muc = 'bottom')
);

-- 2.7. BẢNG GIÀY
create table if not exists public.wardrobe_shoes (
  ma_do text primary key,
  ma_danh_muc text not null default 'shoes'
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
  constraint chk_wardrobe_shoes_cat check (ma_danh_muc = 'shoes')
);

-- 3. BẢNG TỦ ĐỒ ĐÃ SỞ HỮU CỦA NGƯỜI CHƠI (sẵn sàng cho tính năng Shop / Mở khóa đồ)
create table if not exists public.player_wardrobe_owned (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.player_profiles(id) on delete cascade,
  ma_danh_muc text not null references public.wardrobe_categories(ma_danh_muc) on update cascade on delete restrict,
  ma_do text not null,
  ngay_so_huu timestamptz not null default now(),
  unique (player_id, ma_danh_muc, ma_do)
);

-- 4. RLS & CẤP QUYỀN ĐỌC (GRANT) CHO TẤT CẢ CÁC BẢNG
alter table public.wardrobe_categories enable row level security;
alter table public.wardrobe_tops       enable row level security;
alter table public.wardrobe_bags       enable row level security;
alter table public.wardrobe_hats       enable row level security;
alter table public.wardrobe_hairs      enable row level security;
alter table public.wardrobe_eyes       enable row level security;
alter table public.wardrobe_bottoms    enable row level security;
alter table public.wardrobe_shoes      enable row level security;
alter table public.player_wardrobe_owned enable row level security;

grant usage on schema public to anon, authenticated;
grant select on table
  public.wardrobe_categories,
  public.wardrobe_tops,
  public.wardrobe_bags,
  public.wardrobe_hats,
  public.wardrobe_hairs,
  public.wardrobe_eyes,
  public.wardrobe_bottoms,
  public.wardrobe_shoes
to anon, authenticated;

grant select, insert on table public.player_wardrobe_owned to authenticated;

drop policy if exists "Public read wardrobe_categories" on public.wardrobe_categories;
create policy "Public read wardrobe_categories" on public.wardrobe_categories for select using (dang_mo = true);

drop policy if exists "Public read wardrobe_tops" on public.wardrobe_tops;
create policy "Public read wardrobe_tops" on public.wardrobe_tops for select using (dang_mo = true);

drop policy if exists "Public read wardrobe_bags" on public.wardrobe_bags;
create policy "Public read wardrobe_bags" on public.wardrobe_bags for select using (dang_mo = true);

drop policy if exists "Public read wardrobe_hats" on public.wardrobe_hats;
create policy "Public read wardrobe_hats" on public.wardrobe_hats for select using (dang_mo = true);

drop policy if exists "Public read wardrobe_hairs" on public.wardrobe_hairs;
create policy "Public read wardrobe_hairs" on public.wardrobe_hairs for select using (dang_mo = true);

drop policy if exists "Public read wardrobe_eyes" on public.wardrobe_eyes;
create policy "Public read wardrobe_eyes" on public.wardrobe_eyes for select using (dang_mo = true);

drop policy if exists "Public read wardrobe_bottoms" on public.wardrobe_bottoms;
create policy "Public read wardrobe_bottoms" on public.wardrobe_bottoms for select using (dang_mo = true);

drop policy if exists "Public read wardrobe_shoes" on public.wardrobe_shoes;
create policy "Public read wardrobe_shoes" on public.wardrobe_shoes for select using (dang_mo = true);

drop policy if exists "Users read own wardrobe_owned" on public.player_wardrobe_owned;
create policy "Users read own wardrobe_owned" on public.player_wardrobe_owned
  for select using (auth.uid() = player_id);

drop policy if exists "Users insert own wardrobe_owned" on public.player_wardrobe_owned;
create policy "Users insert own wardrobe_owned" on public.player_wardrobe_owned
  for insert with check (auth.uid() = player_id);

-- 5. VIEW TỔNG HỢP 7 BẢNG (game gọi 1 query duy nhất lấy đủ 7 bảng con)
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
  select ma_do, ma_danh_muc, item_index, ten, anh_url, model_url, mau_chinh, mau_phu, gia, mo_ta, dang_mo, thu_tu from public.wardrobe_bottoms where dang_mo = true
  union all
  select ma_do, ma_danh_muc, item_index, ten, anh_url, model_url, mau_chinh, mau_phu, gia, mo_ta, dang_mo, thu_tu from public.wardrobe_shoes where dang_mo = true;

grant select on public.v_wardrobe_catalog to anon, authenticated;

-- 6. SEED DỮ LIỆU MẪU CHO CẢ 7 BẢNG
insert into public.wardrobe_tops (ma_do, item_index, ten, mau_chinh, mau_phu, mo_ta, thu_tu) values
  ('AO_00', 0, 'Áo Khoác VDT Trắng',      '#f1f5f9', '#22b8aa', 'Áo khoác trắng viền xanh ngọc đặc trưng', 0),
  ('AO_01', 1, 'Áo Khoác Đỏ Cổ Trắng',    '#dc2626', '#f8fafc', 'Áo khoác đỏ tươi phối cổ trắng', 1),
  ('AO_02', 2, 'Áo Hoodie Cam Năng Động', '#f97316', '#ea580c', 'Áo hoodie cam có mũ trùm sau gáy', 2),
  ('AO_03', 3, 'Áo Sơ Mi Rêu Dã Ngoại',   '#4d7c5f', '#334155', 'Áo sơ mi xanh rêu phong cách câu cá', 3),
  ('AO_04', 4, 'Áo Thun Sọc Hoàng Hôn',   '#0ea5e9', '#f59e0b', 'Áo thun trẻ trung sắc màu mùa hè', 4),
  ('AO_05', 5, 'Áo Gió Đỏ Gạch',          '#b91c1c', '#1e293b', 'Áo gió chống nước dã ngoại', 5)
on conflict (ma_do) do nothing;

insert into public.wardrobe_bags (ma_do, item_index, ten, mau_chinh, mau_phu, mo_ta, thu_tu) values
  ('TUI_00', 0, 'Túi Đeo Chéo VDT Đỏ',     '#dc2626', '#b8a286', 'Túi đeo chéo vải canvas đỏ khóa bạc', 0),
  ('TUI_01', 1, 'Không Đeo Túi',           '#94a3b8', '#64748b', 'Tháo toàn bộ túi và balo', 1),
  ('TUI_02', 2, 'Túi Đeo Chéo Đen',        '#1f252b', '#11161a', 'Túi đeo chéo đen tối giản', 2),
  ('TUI_03', 3, 'Balo Thể Thao Đỏ',        '#d63636', '#9e1c1c', 'Balo thể thao đỏ sọc trắng năng động', 3),
  ('TUI_04', 4, 'Túi Đeo Chéo Xám',        '#78716c', '#57534e', 'Túi đeo chéo gọn nhẹ màu xám đá', 4),
  ('TUI_05', 5, 'Balo Trắng Dây Rút',      '#f1f5f9', '#cbd5e1', 'Balo vải trắng dây rút phong cách đường phố', 5),
  ('TUI_06', 6, 'Túi Vải Xanh Than',       '#4b616b', '#33464f', 'Túi vải mềm màu xanh than', 6),
  ('TUI_07', 7, 'Balo Dã Ngoại Xanh Rêu',  '#3d6e4c', '#8a5a36', 'Balo dã ngoại đựng đồ câu cá', 7),
  ('TUI_08', 8, 'Balo Câu Cá Đen Vàng',    '#232830', '#3a414d', 'Balo cần thủ đen phối khóa vàng', 8),
  ('TUI_09', 9, 'Balo Thám Hiểm Xanh Biển','#266da8', '#1b4e7a', 'Balo thám hiểm chống thấm xanh biển', 9)
on conflict (ma_do) do nothing;

insert into public.wardrobe_hats (ma_do, item_index, ten, mau_chinh, mau_phu, mo_ta, thu_tu) values
  ('MU_00', 0, 'Mũ Lưỡi Trai Đỏ Ngược',   '#dc2626', '#991b1b', 'Mũ lưỡi trai đỏ đội ngược cá tính', 0),
  ('MU_01', 1, 'Không Đội Mũ',            '#94a3b8', '#64748b', 'Để tóc tự nhiên không đội mũ', 1),
  ('MU_02', 2, 'Mũ Lưỡi Trai Đen Ngược',  '#252a32', '#111318', 'Mũ lưỡi trai đen bóng đội ngược', 2),
  ('MU_03', 3, 'Mũ Lưỡi Trai Xanh Navy',  '#244785', '#152b54', 'Mũ lưỡi trai xanh navy cổ điển', 3),
  ('MU_04', 4, 'Nón Tai Bèo Câu Cá',      '#d8c39e', '#3b6e52', 'Nón tai bèo che nắng chuyên dụng câu cá', 4)
on conflict (ma_do) do nothing;

insert into public.wardrobe_hairs (ma_do, item_index, ten, mau_chinh, mau_phu, mo_ta, thu_tu) values
  ('TOC_00', 0, 'Tóc Búi Đôi Năng Động',   '#1f2428', '#18181b', 'Kiểu tóc búi hai bên cá tính', 0),
  ('TOC_01', 1, 'Tóc Ngắn Xoăn Nhẹ',       '#5c3a21', '#3b2414', 'Tóc ngắn nâu hạt dẻ bồng bềnh', 1),
  ('TOC_02', 2, 'Tóc Streetwear Cá Tính',  '#27272a', '#18181b', 'Tóc phong cách đường phố hiện đại', 2),
  ('TOC_03', 3, 'Tóc Len Mùa Đông',        '#7c4a2d', '#4a2c1a', 'Tóc ấm áp phối phong cách mùa đông', 3),
  ('TOC_04', 4, 'Tóc Bob Ngang Vai',       '#d97706', '#92400e', 'Tóc bob uốn cúp thanh lịch', 4),
  ('TOC_05', 5, 'Tóc Kèm Tai Nghe Trắng',  '#334155', '#e2e8f0', 'Tóc đen kèm tai nghe chụp tai màu trắng', 5),
  ('TOC_06', 6, 'Tóc Đen Cần Thủ',         '#181c20', '#0f172a', 'Kiểu tóc đen mặc định của cần thủ', 6)
on conflict (ma_do) do nothing;

insert into public.wardrobe_eyes (ma_do, item_index, ten, mau_chinh, mau_phu, mo_ta, thu_tu) values
  ('MAT_00', 0, 'Nâu Đen Tự Nhiên',        '#3b2014', '#0f172a', 'Màu mắt nâu trầm ấm áp', 0),
  ('MAT_01', 1, 'Xanh Đại Dương',          '#1d6fa5', '#0f172a', 'Ánh mắt xanh trong như mặt hồ', 1),
  ('MAT_02', 2, 'Xanh Ngọc Lục Bảo',       '#1f8a5b', '#0f172a', 'Màu mắt xanh ngọc nổi bật', 2),
  ('MAT_03', 3, 'Hổ Phách Vàng',           '#c97818', '#0f172a', 'Màu mắt hổ phách ánh vàng', 3),
  ('MAT_04', 4, 'Tím Hoàng Hôn',           '#7c48c4', '#0f172a', 'Màu mắt tím huyền ảo', 4),
  ('MAT_05', 5, 'Đỏ Ruby Anime',           '#cc243c', '#0f172a', 'Màu mắt đỏ ruby cực ngầu', 5)
on conflict (ma_do) do nothing;

insert into public.wardrobe_bottoms (ma_do, item_index, ten, mau_chinh, mau_phu, mo_ta, thu_tu) values
  ('QUAN_00', 0, 'Quần Short Xanh Biển',    '#2a607a', '#1e293b', 'Quần short vải thoải mái dã ngoại', 0),
  ('QUAN_01', 1, 'Quần Jean Rộng Indigo',   '#3b5240', '#1e293b', 'Quần jean ống rộng màu chàm', 1),
  ('QUAN_02', 2, 'Quần Jogger Xám Đen',     '#1e293b', '#0f172a', 'Quần jogger thể thao năng động', 2),
  ('QUAN_03', 3, 'Quần Short Đỏ Gạch',      '#854d0e', '#1e293b', 'Quần short rộng cá tính', 3),
  ('QUAN_04', 4, 'Quần Kaki Cát Nhạt',      '#475569', '#1e293b', 'Quần kaki xắn gấu màu cát', 4),
  ('QUAN_05', 5, 'Quần Ống Rộng Xám Xanh',  '#991b1b', '#1e293b', 'Quần ống rộng thoáng mát', 5)
on conflict (ma_do) do nothing;

insert into public.wardrobe_shoes (ma_do, item_index, ten, mau_chinh, mau_phu, mo_ta, thu_tu) values
  ('GIAY_00', 0, 'Giày Sneaker Trắng Đỏ',   '#e2e8f0', '#ef4444', 'Giày thể thao trắng phối dây đỏ', 0),
  ('GIAY_01', 1, 'Giày Cổ Cao Đỏ Retro',    '#ef4444', '#ffffff', 'Giày cổ cao đỏ phong cách retro', 1),
  ('GIAY_02', 2, 'Giày Đen Tối Giản',       '#1e293b', '#94a3b8', 'Giày thể thao đen cổ thấp', 2),
  ('GIAY_03', 3, 'Giày Cổ Cao Vàng Phố',    '#eab308', '#1e293b', 'Giày cổ cao vàng nổi bật', 3),
  ('GIAY_04', 4, 'Ủng Dã Ngoại Nâu',        '#92400e', '#f59e0b', 'Ủng chống trượt đi rừng và suối', 4),
  ('GIAY_05', 5, 'Giày Chạy Bộ Bạc Hà',     '#22c55e', '#ffffff', 'Giày chạy bộ nhẹ màu xanh bạc hà', 5)
on conflict (ma_do) do nothing;
