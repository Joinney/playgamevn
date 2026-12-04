-- ============================================================================
-- Sanctuary Cove Fishing 3D — Bảng Quản Lý Phương Tiện (`public.vehicles`)
-- Đồng bộ Realtime 100% giữa Admin Dashboard -> Ngăn Kéo Phương Tiện trong Game!
-- Chạy 1 lần trong Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

create table if not exists public.vehicles (
  ma_phuong_tien text primary key,
  loai text not null default 'boat' check (loai in ('boat', 'land')),
  colorway_id text not null default 'classic-cedar',
  ten text not null,
  anh_url text,
  model_url text,
  mau_chinh text default '#c94538',
  mau_phu text default '#f3efe4',
  mau_nhan text default '#1d3342',
  toc_do real not null default 1.0,
  mo_khoa_so_loai integer not null default 0,
  gia integer not null default 0,
  mo_ta text,
  dang_mo boolean not null default true,
  thu_tu integer not null default 0,
  ngay_tao timestamptz not null default now()
);

alter table public.vehicles enable row level security;

grant select on table public.vehicles to anon, authenticated;
grant select, insert, update, delete on table public.vehicles to authenticated;

drop policy if exists "Public read vehicles" on public.vehicles;
create policy "Public read vehicles"
  on public.vehicles for select
  using (dang_mo = true);

drop policy if exists "Admins full access vehicles" on public.vehicles;
create policy "Admins full access vehicles"
  on public.vehicles for all
  using (public.is_admin())
  with check (public.is_admin());

-- Seed danh sách Thuyền mặc định (khớp với SKIFF_COLORWAYS trong game)
insert into public.vehicles (ma_phuong_tien, loai, colorway_id, ten, mau_chinh, mau_phu, mau_nhan, toc_do, mo_khoa_so_loai, gia, mo_ta, thu_tu) values
  ('THUYEN_01', 'boat', 'classic-cedar',      'Thuyền Gỗ Tuyết Tùng',  '#c94538', '#f3efe4', '#1d3342', 1.0, 0,  0,   'Thuyền gỗ tuyết tùng cổ điển sơn đỏ trắng thanh lịch', 1),
  ('THUYEN_02', 'boat', 'sage-pine',          'Thuyền Gỗ Thông Rêu',   '#7a9483', '#f2efe6', '#a3765c', 1.0, 3,  0,   'Thuyền gỗ sơn xanh rêu dịu mắt hòa cùng mặt hồ', 2),
  ('THUYEN_03', 'boat', 'midnight-indigo',    'Thuyền Chàm Đêm',       '#2f4858', '#d9e3ea', '#e6a15c', 1.0, 6,  0,   'Thuyền màu xanh chàm sâu phối viền vàng đồng sang trọng', 3),
  ('THUYEN_04', 'boat', 'sunset-ochre',       'Thuyền Hoàng Hôn',      '#d97b3e', '#fdf3e1', '#3b596a', 1.0, 10, 0,   'Thuyền sắc cam hoàng hôn rực rỡ nổi bật trên hồ', 4),
  ('THUYEN_05', 'boat', 'outboard-motorboat', 'Thuyền Máy Câu Cá',     '#d8dde0', '#2a3238', '#d8633e', 1.5, 0,  0,   'Thuyền máy gắn đuôi tăng tốc nhanh, kèm thùng đá cam & tiếng máy chạy chân thực', 5)
on conflict (ma_phuong_tien) do nothing;
