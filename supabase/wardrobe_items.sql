-- ============================================================================
-- Sanctuary Cove Fishing 3D — Bảng Tủ Đồ Riêng (`public.wardrobe_items`)
-- Chạy file này trong Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Khi muốn thêm/sửa/ẩn đồ mới: chỉ cần chỉnh trực tiếp trong Table Editor -> wardrobe_items!
-- ============================================================================

create table if not exists public.wardrobe_items (
  id text primary key,
  category text not null check (category in ('top', 'bag', 'hat', 'hair', 'eye', 'bottom', 'shoes')),
  item_index integer not null,
  name text not null,
  swatch_color text,
  accent_color text,
  asset_url text,
  price integer not null default 0,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_wardrobe_items_category_sort
  on public.wardrobe_items (category, sort_order, item_index);

alter table public.wardrobe_items enable row level security;

grant usage on schema public to anon, authenticated;
grant select on table public.wardrobe_items to anon, authenticated;

drop policy if exists "Wardrobe catalog is publicly readable" on public.wardrobe_items;
create policy "Wardrobe catalog is publicly readable"
  on public.wardrobe_items for select
  using (is_active = true);

-- Seed toàn bộ 46 món đồ hiện có (7 danh mục: Áo, Túi xách, Mũ, Tóc, Mắt, Quần, Giày)
insert into public.wardrobe_items (id, category, item_index, name, swatch_color, accent_color, sort_order) values
  -- 1. ÁO (top)
  ('top-0-vdt-white',       'top',    0, 'Áo Khoác VDT Trắng',      '#f1f5f9', '#22b8aa', 0),
  ('top-1-track-cream',     'top',    1, 'Áo Khoác Đỏ Cổ Trắng',    '#dc2626', '#f8fafc', 1),
  ('top-2-hoodie-orange',   'top',    2, 'Áo Hoodie Cam Năng Động', '#f97316', '#ea580c', 2),
  ('top-3-sage-camp',       'top',    3, 'Áo Sơ Mi Rêu Dã Ngoại',   '#4d7c5f', '#334155', 3),
  ('top-4-sunset-stripe',   'top',    4, 'Áo Thun Sọc Hoàng Hôn',   '#0ea5e9', '#f59e0b', 4),
  ('top-5-brick-wind',      'top',    5, 'Áo Gió Đỏ Gạch',          '#b91c1c', '#1e293b', 5),

  -- 2. TÚI XÁCH & BALO (bag)
  ('bag-0-vdt-red',         'bag',    0, 'Túi Đeo Chéo VDT Đỏ',     '#dc2626', '#b8a286', 0),
  ('bag-1-none',            'bag',    1, 'Không Đeo Túi',           '#94a3b8', '#64748b', 1),
  ('bag-2-black-cross',     'bag',    2, 'Túi Đeo Chéo Đen',        '#1f252b', '#11161a', 2),
  ('bag-3-red-sport',       'bag',    3, 'Balo Thể Thao Đỏ',        '#d63636', '#9e1c1c', 3),
  ('bag-4-grey-sling',      'bag',    4, 'Túi Đeo Chéo Xám',        '#78716c', '#57534e', 4),
  ('bag-5-white-draw',      'bag',    5, 'Balo Trắng Dây Rút',      '#f1f5f9', '#cbd5e1', 5),
  ('bag-6-slate-hobo',      'bag',    6, 'Túi Vải Xanh Than',       '#4b616b', '#33464f', 6),
  ('bag-7-forest-pack',     'bag',    7, 'Balo Dã Ngoại Xanh Rêu',  '#3d6e4c', '#8a5a36', 7),
  ('bag-8-black-gold',      'bag',    8, 'Balo Câu Cá Đen Vàng',    '#232830', '#3a414d', 8),
  ('bag-9-ocean-pack',      'bag',    9, 'Balo Thám Hiểm Xanh Biển','#266da8', '#1b4e7a', 9),

  -- 3. MŨ (hat)
  ('hat-0-red-cap',         'hat',    0, 'Mũ Lưỡi Trai Đỏ Ngược',   '#dc2626', '#991b1b', 0),
  ('hat-1-none',            'hat',    1, 'Không Đội Mũ',            '#94a3b8', '#64748b', 1),
  ('hat-2-black-cap',       'hat',    2, 'Mũ Lưỡi Trai Đen Ngược',  '#252a32', '#111318', 2),
  ('hat-3-navy-cap',        'hat',    3, 'Mũ Lưỡi Trai Xanh Navy',  '#244785', '#152b54', 3),
  ('hat-4-bucket-hat',      'hat',    4, 'Nón Tai Bèo Câu Cá',      '#d8c39e', '#3b6e52', 4),

  -- 4. TÓC (hair)
  ('hair-0-twin-buns',      'hair',   0, 'Tóc Búi Đôi Năng Động',   '#1f2428', '#18181b', 0),
  ('hair-1-short-pixie',    'hair',   1, 'Tóc Ngắn Xoăn Nhẹ',       '#5c3a21', '#3b2414', 1),
  ('hair-2-street-cap',     'hair',   2, 'Tóc Streetwear Cá Tính',  '#27272a', '#18181b', 2),
  ('hair-3-winter-beanie',  'hair',   3, 'Tóc Len Mùa Đông',        '#7c4a2d', '#4a2c1a', 3),
  ('hair-4-rounded-bob',    'hair',   4, 'Tóc Bob Ngang Vai',       '#d97706', '#92400e', 4),
  ('hair-5-dj-headphones',  'hair',   5, 'Tóc Kèm Tai Nghe Trắng',  '#334155', '#e2e8f0', 5),
  ('hair-6-classic-black',  'hair',   6, 'Tóc Đen Cần Thủ',         '#181c20', '#0f172a', 6),

  -- 5. MẮT (eye)
  ('eye-0-espresso',        'eye',    0, 'Nâu Đen Tự Nhiên',        '#3b2014', '#0f172a', 0),
  ('eye-1-ocean',           'eye',    1, 'Xanh Đại Dương',          '#1d6fa5', '#0f172a', 1),
  ('eye-2-emerald',         'eye',    2, 'Xanh Ngọc Lục Bảo',       '#1f8a5b', '#0f172a', 2),
  ('eye-3-amber',           'eye',    3, 'Hổ Phách Vàng',           '#c97818', '#0f172a', 3),
  ('eye-4-violet',          'eye',    4, 'Tím Hoàng Hôn',           '#7c48c4', '#0f172a', 4),
  ('eye-5-ruby',            'eye',    5, 'Đỏ Ruby Anime',           '#cc243c', '#0f172a', 5),

  -- 6. QUẦN (bottom)
  ('bottom-0-cargo-olive',  'bottom', 0, 'Quần Short Xanh Biển',    '#2a607a', '#1e293b', 0),
  ('bottom-1-baggy-indigo', 'bottom', 1, 'Quần Jean Rộng Indigo',   '#3b5240', '#1e293b', 1),
  ('bottom-2-joggers',      'bottom', 2, 'Quần Jogger Xám Đen',     '#1e293b', '#0f172a', 2),
  ('bottom-3-brick-shorts', 'bottom', 3, 'Quần Short Đỏ Gạch',      '#854d0e', '#1e293b', 3),
  ('bottom-4-chinos',       'bottom', 4, 'Quần Kaki Cát Nhạt',      '#475569', '#1e293b', 4),
  ('bottom-5-culottes',     'bottom', 5, 'Quần Ống Rộng Xám Xanh',  '#991b1b', '#1e293b', 5),

  -- 7. GIÀY (shoes)
  ('shoes-0-skate-teal',    'shoes',  0, 'Giày Sneaker Trắng Đỏ',   '#e2e8f0', '#ef4444', 0),
  ('shoes-1-retro-red',     'shoes',  1, 'Giày Cổ Cao Đỏ Retro',    '#ef4444', '#ffffff', 1),
  ('shoes-2-stealth-black', 'shoes',  2, 'Giày Đen Tối Giản',       '#1e293b', '#94a3b8', 2),
  ('shoes-3-yellow-street', 'shoes',  3, 'Giày Cổ Cao Vàng Phố',    '#eab308', '#1e293b', 3),
  ('shoes-4-hiking-boots',  'shoes',  4, 'Ủng Dã Ngoại Nâu',        '#92400e', '#f59e0b', 4),
  ('shoes-5-mint-runners',  'shoes',  5, 'Giày Chạy Bộ Bạc Hà',     '#22c55e', '#ffffff', 5)
on conflict (id) do nothing;
