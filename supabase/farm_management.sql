-- ============================================================================
-- Sanctuary Cove Fishing 3D — Quản Lý Nông Trại (`farm_catalog` & `farm_placements`)
-- Lưu trữ Chuồng thú, số lượng Vật nuôi, Luống Đất Trồng, tọa độ X/Z, hướng xoay,
-- trạng thái kho (thu hồi / lấy ra) & mùa vụ trồng trọt — Đồng bộ Realtime với Admin!
-- Chạy 1 lần trong Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

-- 1. Bảng Danh Mục Chuồng Thú & Giống Cây Trồng (`public.farm_catalog`)
create table if not exists public.farm_catalog (
  ma_muc text primary key,
  loai text not null check (loai in ('pen', 'crop')),
  species_id text not null,
  ten text not null,
  icon text not null default '🌾',
  mau_nhan text not null default '#16a34a',
  chieu_rong real not null default 3.85,
  chieu_sau real not null default 3.05,
  so_vat_nuoi_mac_dinh integer not null default 0,
  thoi_gian_lon_giay integer not null default 35,
  thu_hoach_xu integer not null default 35,
  thu_hoach_san_luong integer not null default 6,
  mo_ta text,
  dang_mo boolean not null default true,
  thu_tu integer not null default 0,
  ngay_tao timestamptz not null default now()
);

-- 2. Bảng Bố Trí Chuồng, Vật Nuôi & Đám Đất Trồng trên Nông Trại (`public.farm_placements`)
create table if not exists public.farm_placements (
  id text primary key,
  item_type text not null check (item_type in ('pen', 'crop_plot')),
  species_id text not null default '',
  label text not null,
  accent_color text not null default '#16a34a',
  x real not null default 0,
  z real not null default 0,
  rotation_y real not null default 0,
  width real not null default 3.85,
  depth real not null default 3.05,
  animal_count integer not null default 0,
  crop_stage text not null default 'empty' check (crop_stage in ('empty', 'seed', 'sprout', 'growing', 'mature')),
  planted_at bigint,
  watered boolean not null default false,
  stored boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.farm_catalog enable row level security;
alter table public.farm_placements enable row level security;

grant select on table public.farm_catalog to anon, authenticated;
grant select, insert, update, delete on table public.farm_catalog to authenticated;

grant select, insert, update, delete on table public.farm_placements to anon, authenticated;

-- RLS Policies cho `farm_catalog`
drop policy if exists "Public read farm_catalog" on public.farm_catalog;
create policy "Public read farm_catalog"
  on public.farm_catalog for select
  using (dang_mo = true);

drop policy if exists "Admins full access farm_catalog" on public.farm_catalog;
create policy "Admins full access farm_catalog"
  on public.farm_catalog for all
  using (public.is_admin())
  with check (public.is_admin());

-- RLS Policies cho `farm_placements` (Admin quản lý đầy đủ & Người chơi chỉnh sửa nông trại + trồng/thu hoạch)
drop policy if exists "Public read farm_placements" on public.farm_placements;
create policy "Public read farm_placements"
  on public.farm_placements for select
  using (true);

drop policy if exists "Players and Admins manage farm_placements" on public.farm_placements;
create policy "Players and Admins manage farm_placements"
  on public.farm_placements for all
  using (true)
  with check (true);

-- Bật Realtime replication cho cả 2 bảng (an toàn nếu đã bật trước đó)
do $$
begin
  alter publication supabase_realtime add table public.farm_catalog;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.farm_placements;
exception when duplicate_object then null;
end $$;

-- 3. Seed Danh Mục Chuồng & Giống Cây mặc định
insert into public.farm_catalog
  (ma_muc, loai, species_id, ten, icon, mau_nhan, chieu_rong, chieu_sau, so_vat_nuoi_mac_dinh, thoi_gian_lon_giay, thu_hoach_xu, thu_hoach_san_luong, mo_ta, thu_tu)
values
  ('CHUONG_BO',     'pen',  'cow',     'Chuồng Bò Sữa',         '🐄', '#3b82f6', 11.7, 9.0, 2, 0,  0,  0, 'Chuồng bò sữa Holstein kèm máng cỏ chữ X và bể nước đá xanh', 1),
  ('CHUONG_HEO',    'pen',  'pig',     'Chuồng Heo Hồng',       '🐷', '#ec4899', 11.7, 9.0, 3, 0,  0,  0, 'Chuồng heo hồng mochi kèm máng rơm và bể nước mát', 2),
  ('CHUONG_CUU',    'pen',  'sheep',   'Chuồng Cừu Bông',       '🐑', '#10b981', 11.7, 9.0, 3, 0,  0,  0, 'Chuồng cừu lông xù đeo nơ xanh kèm thảm rơm êm ái', 3),
  ('CHUONG_GA',     'pen',  'hen',     'Chuồng Gà Mái & Gà Con','🐔', '#f59e0b', 11.7, 9.0, 5, 0,  0,  0, 'Chuồng gà mái trắng & gà con vàng có nhà gỗ sàn cao', 4),
  ('CHUONG_CAPY',   'pen',  'capy',    'Chuồng Capybara',       '🦫', '#b45309', 10.0, 9.0, 3, 0,  0,  0, 'Chuồng Capybara đội quýt có hồ spa đá xanh thư giãn', 5),
  ('CHUONG_THO',    'pen',  'bunny',   'Chuồng Thỏ Trắng',      '🐰', '#f472b6', 10.0, 9.0, 4, 0,  0,  0, 'Chuồng thỏ trắng đeo nơ hồng kèm nhà gỗ xinh xắn', 6),
  ('CHUONG_ALPACA', 'pen',  'alpaca',  'Chuồng Alpaca',         '🦙', '#8b5cf6', 10.0, 9.0, 3, 0,  0,  0, 'Chuồng lạc đà Alpaca quàng khăn len cổ điển', 7),
  ('CAY_BINGO',     'crop', 'pumpkin', 'Bí Ngô Hoàng Kim',      '🎃', '#ea580c', 3.85, 3.05, 0, 45, 45, 6, 'Bí ngô chia múi to tròn, ngọt bùi — thu hoạch thưởng xu cao', 11),
  ('CAY_BAPCAI',    'crop', 'cabbage', 'Bắp Cải & Cà Rốt',      '🥬', '#16a34a', 3.85, 3.05, 0, 35, 35, 6, 'Rau bắp cải xanh giòn xen canh cà rốt hữu cơ tươi ngon', 12),
  ('CAY_LUAMI',     'crop', 'wheat',   'Lúa Mì & Hướng Dương',  '🌾', '#eab308', 3.85, 3.05, 0, 30, 30, 8, 'Lúa mì vàng ươm nhanh chín kèm hoa hướng dương rực rỡ', 13),
  ('CAY_DAUTAY',    'crop', 'berry',   'Dâu Tây Đỏ Mọng',       '🍓', '#e11d48', 3.85, 3.05, 0, 40, 50, 8, 'Bụi dâu tây trĩu quả đỏ mọng thơm ngọt giá trị cao', 14)
on conflict (ma_muc) do nothing;

-- 4. Seed 7 Chuồng Thú & 12 Luống Đất Trồng mặc định trên bản đồ Nông Trại
insert into public.farm_placements
  (id, item_type, species_id, label, accent_color, x, z, rotation_y, width, depth, animal_count, crop_stage, planted_at, watered, stored)
values
  ('pen_cow_1',    'pen', 'cow',    '🐄 CHUỒNG BÒ SỮA',   '#3b82f6', -8.65,  9.0, 0,          11.7, 9.0, 2, 'empty', null, false, false),
  ('pen_pig_1',    'pen', 'pig',    '🐷 CHUỒNG HEO',      '#ec4899',  8.65,  9.0, 3.14159265, 11.7, 9.0, 3, 'empty', null, false, false),
  ('pen_sheep_1',  'pen', 'sheep',  '🐑 CHUỒNG CỪU',      '#10b981', -8.65, -3.0, 0,          11.7, 9.0, 3, 'empty', null, false, false),
  ('pen_hen_1',    'pen', 'hen',    '🐔 CHUỒNG GÀ',       '#f59e0b',  8.65, -3.0, 3.14159265, 11.7, 9.0, 5, 'empty', null, false, false),
  ('pen_capy_1',   'pen', 'capy',   '🦫 CHUỒNG CAPYBARA', '#b45309', -22.5,  9.0, 0,          10.0, 9.0, 3, 'empty', null, false, false),
  ('pen_bunny_1',  'pen', 'bunny',  '🐰 CHUỒNG THỎ',      '#f472b6',  22.5,  9.0, 3.14159265, 10.0, 9.0, 4, 'empty', null, false, false),
  ('pen_alpaca_1', 'pen', 'alpaca', '🦙 CHUỒNG ALPACA',   '#8b5cf6',  22.5, -3.0, 3.14159265, 10.0, 9.0, 3, 'empty', null, false, false),
  ('crop_plot_1',  'crop_plot', 'pumpkin', 'Luống #1',  '#ea580c', -10.5, 17.6, 0, 3.85, 3.05, 0, 'mature',  null, false, false),
  ('crop_plot_2',  'crop_plot', 'cabbage', 'Luống #2',  '#16a34a', -15.5, 17.6, 0, 3.85, 3.05, 0, 'mature',  null, false, false),
  ('crop_plot_3',  'crop_plot', 'wheat',   'Luống #3',  '#eab308', -20.5, 17.6, 0, 3.85, 3.05, 0, 'growing', null, true,  false),
  ('crop_plot_4',  'crop_plot', 'berry',   'Luống #4',  '#e11d48', -10.5, 21.6, 0, 3.85, 3.05, 0, 'mature',  null, false, false),
  ('crop_plot_5',  'crop_plot', 'pumpkin', 'Luống #5',  '#ea580c', -15.5, 21.6, 0, 3.85, 3.05, 0, 'sprout',  null, false, false),
  ('crop_plot_6',  'crop_plot', '',        'Luống #6',  '#16a34a', -20.5, 21.6, 0, 3.85, 3.05, 0, 'empty',   null, false, false),
  ('crop_plot_7',  'crop_plot', 'wheat',   'Luống #7',  '#eab308',  10.5, 17.6, 0, 3.85, 3.05, 0, 'mature',  null, false, false),
  ('crop_plot_8',  'crop_plot', 'berry',   'Luống #8',  '#e11d48',  15.5, 17.6, 0, 3.85, 3.05, 0, 'growing', null, true,  false),
  ('crop_plot_9',  'crop_plot', 'pumpkin', 'Luống #9',  '#ea580c',  20.5, 17.6, 0, 3.85, 3.05, 0, 'mature',  null, false, false),
  ('crop_plot_10', 'crop_plot', 'cabbage', 'Luống #10', '#16a34a',  10.5, 21.6, 0, 3.85, 3.05, 0, 'sprout',  null, false, false),
  ('crop_plot_11', 'crop_plot', 'wheat',   'Luống #11', '#eab308',  15.5, 21.6, 0, 3.85, 3.05, 0, 'mature',  null, false, false),
  ('crop_plot_12', 'crop_plot', '',        'Luống #12', '#e11d48',  20.5, 21.6, 0, 3.85, 3.05, 0, 'empty',   null, false, false)
on conflict (id) do nothing;
