export type FarmPenSpecies = 'cow' | 'pig' | 'sheep' | 'hen' | 'capy' | 'bunny' | 'alpaca';
export type FarmCropType = 'pumpkin' | 'cabbage' | 'wheat' | 'berry';
export type FarmCropStage = 'empty' | 'seed' | 'sprout' | 'growing' | 'mature';

export interface FarmCatalogItem {
  ma_muc: string;
  loai: 'pen' | 'crop';
  species_id: string;
  ten: string;
  icon: string;
  mau_nhan: string;
  chieu_rong: number;
  chieu_sau: number;
  so_vat_nuoi_mac_dinh: number;
  thoi_gian_lon_giay: number;
  thu_hoach_xu: number;
  thu_hoach_san_luong: number;
  mo_ta: string | null;
  dang_mo: boolean;
  thu_tu: number;
}

export interface FarmPlacementRecord {
  id: string;
  item_type: 'pen' | 'crop_plot';
  species_id: string;
  label: string;
  accent_color: string;
  x: number;
  z: number;
  rotation_y: number; // radians: 0 (East), PI/2 (North), PI (West), -PI/2 (South)
  width: number;
  depth: number;
  animal_count: number;
  crop_stage: FarmCropStage;
  planted_at: number | null; // epoch ms
  watered: boolean;
  stored: boolean; // true = recalled into Farm Storage, false = placed on 3D map
  updated_at?: string;
}

export interface FarmHarvestBag {
  coins: number;
  totalHarvested: number;
  byCrop: Record<FarmCropType, number>;
}

export const DEFAULT_FARM_CATALOG: FarmCatalogItem[] = [
  // ---- 7 Animal Pen Species ----
  {
    ma_muc: 'CHUONG_BO',
    loai: 'pen',
    species_id: 'cow',
    ten: 'Chuồng Bò Sữa',
    icon: '🐄',
    mau_nhan: '#3b82f6',
    chieu_rong: 11.7,
    chieu_sau: 9.0,
    so_vat_nuoi_mac_dinh: 2,
    thoi_gian_lon_giay: 0,
    thu_hoach_xu: 0,
    thu_hoach_san_luong: 0,
    mo_ta: 'Chuồng bò sữa Holstein kèm máng cỏ chữ X và bể nước đá xanh',
    dang_mo: true,
    thu_tu: 1
  },
  {
    ma_muc: 'CHUONG_HEO',
    loai: 'pen',
    species_id: 'pig',
    ten: 'Chuồng Heo Hồng',
    icon: '🐷',
    mau_nhan: '#ec4899',
    chieu_rong: 11.7,
    chieu_sau: 9.0,
    so_vat_nuoi_mac_dinh: 3,
    thoi_gian_lon_giay: 0,
    thu_hoach_xu: 0,
    thu_hoach_san_luong: 0,
    mo_ta: 'Chuồng heo hồng mochi kèm máng rơm và bể nước mát',
    dang_mo: true,
    thu_tu: 2
  },
  {
    ma_muc: 'CHUONG_CUU',
    loai: 'pen',
    species_id: 'sheep',
    ten: 'Chuồng Cừu Bông',
    icon: '🐑',
    mau_nhan: '#10b981',
    chieu_rong: 11.7,
    chieu_sau: 9.0,
    so_vat_nuoi_mac_dinh: 3,
    thoi_gian_lon_giay: 0,
    thu_hoach_xu: 0,
    thu_hoach_san_luong: 0,
    mo_ta: 'Chuồng cừu lông xù đeo nơ xanh kèm thảm rơm êm ái',
    dang_mo: true,
    thu_tu: 3
  },
  {
    ma_muc: 'CHUONG_GA',
    loai: 'pen',
    species_id: 'hen',
    ten: 'Chuồng Gà Mái & Gà Con',
    icon: '🐔',
    mau_nhan: '#f59e0b',
    chieu_rong: 11.7,
    chieu_sau: 9.0,
    so_vat_nuoi_mac_dinh: 5,
    thoi_gian_lon_giay: 0,
    thu_hoach_xu: 0,
    thu_hoach_san_luong: 0,
    mo_ta: 'Chuồng gà mái trắng & gà con vàng có nhà gỗ sàn cao',
    dang_mo: true,
    thu_tu: 4
  },
  {
    ma_muc: 'CHUONG_CAPY',
    loai: 'pen',
    species_id: 'capy',
    ten: 'Chuồng Capybara',
    icon: '🦫',
    mau_nhan: '#b45309',
    chieu_rong: 10.0,
    chieu_sau: 9.0,
    so_vat_nuoi_mac_dinh: 3,
    thoi_gian_lon_giay: 0,
    thu_hoach_xu: 0,
    thu_hoach_san_luong: 0,
    mo_ta: 'Chuồng Capybara đội quýt có hồ spa đá xanh thư giãn',
    dang_mo: true,
    thu_tu: 5
  },
  {
    ma_muc: 'CHUONG_THO',
    loai: 'pen',
    species_id: 'bunny',
    ten: 'Chuồng Thỏ Trắng',
    icon: '🐰',
    mau_nhan: '#f472b6',
    chieu_rong: 10.0,
    chieu_sau: 9.0,
    so_vat_nuoi_mac_dinh: 4,
    thoi_gian_lon_giay: 0,
    thu_hoach_xu: 0,
    thu_hoach_san_luong: 0,
    mo_ta: 'Chuồng thỏ trắng đeo nơ hồng kèm nhà gỗ xinh xắn',
    dang_mo: true,
    thu_tu: 6
  },
  {
    ma_muc: 'CHUONG_ALPACA',
    loai: 'pen',
    species_id: 'alpaca',
    ten: 'Chuồng Alpaca',
    icon: '🦙',
    mau_nhan: '#8b5cf6',
    chieu_rong: 10.0,
    chieu_sau: 9.0,
    so_vat_nuoi_mac_dinh: 3,
    thoi_gian_lon_giay: 0,
    thu_hoach_xu: 0,
    thu_hoach_san_luong: 0,
    mo_ta: 'Chuồng lạc đà Alpaca quàng khăn len cổ điển',
    dang_mo: true,
    thu_tu: 7
  },
  // ---- 4 Organic Crop Varieties ----
  {
    ma_muc: 'CAY_BINGO',
    loai: 'crop',
    species_id: 'pumpkin',
    ten: 'Bí Ngô Hoàng Kim',
    icon: '🎃',
    mau_nhan: '#ea580c',
    chieu_rong: 3.85,
    chieu_sau: 3.05,
    so_vat_nuoi_mac_dinh: 0,
    thoi_gian_lon_giay: 45,
    thu_hoach_xu: 45,
    thu_hoach_san_luong: 6,
    mo_ta: 'Bí ngô chia múi to tròn, ngọt bùi — thu hoạch thưởng xu cao',
    dang_mo: true,
    thu_tu: 11
  },
  {
    ma_muc: 'CAY_BAPCAI',
    loai: 'crop',
    species_id: 'cabbage',
    ten: 'Bắp Cải & Cà Rốt',
    icon: '🥬',
    mau_nhan: '#16a34a',
    chieu_rong: 3.85,
    chieu_sau: 3.05,
    so_vat_nuoi_mac_dinh: 0,
    thoi_gian_lon_giay: 35,
    thu_hoach_xu: 35,
    thu_hoach_san_luong: 6,
    mo_ta: 'Rau bắp cải xanh giòn xen canh cà rốt hữu cơ tươi ngon',
    dang_mo: true,
    thu_tu: 12
  },
  {
    ma_muc: 'CAY_LUAMI',
    loai: 'crop',
    species_id: 'wheat',
    ten: 'Lúa Mì & Hướng Dương',
    icon: '🌾',
    mau_nhan: '#eab308',
    chieu_rong: 3.85,
    chieu_sau: 3.05,
    so_vat_nuoi_mac_dinh: 0,
    thoi_gian_lon_giay: 30,
    thu_hoach_xu: 30,
    thu_hoach_san_luong: 8,
    mo_ta: 'Lúa mì vàng ươm nhanh chín kèm hoa hướng dương rực rỡ',
    dang_mo: true,
    thu_tu: 13
  },
  {
    ma_muc: 'CAY_DAUTAY',
    loai: 'crop',
    species_id: 'berry',
    ten: 'Dâu Tây Đỏ Mọng',
    icon: '🍓',
    mau_nhan: '#e11d48',
    chieu_rong: 3.85,
    chieu_sau: 3.05,
    so_vat_nuoi_mac_dinh: 0,
    thoi_gian_lon_giay: 40,
    thu_hoach_xu: 50,
    thu_hoach_san_luong: 8,
    mo_ta: 'Bụi dâu tây trĩu quả đỏ mọng thơm ngọt giá trị cao',
    dang_mo: true,
    thu_tu: 14
  }
];

export function createDefaultFarmPlacements(): FarmPlacementRecord[] {
  const now = Date.now();
  const pens: FarmPlacementRecord[] = [
    {
      id: 'pen_cow_1',
      item_type: 'pen',
      species_id: 'cow',
      label: '🐄 CHUỒNG BÒ SỮA',
      accent_color: '#3b82f6',
      x: -8.65,
      z: 9.0,
      rotation_y: 0, // gate faces East (+X) toward central avenue
      width: 11.7,
      depth: 9.0,
      animal_count: 2,
      crop_stage: 'empty',
      planted_at: null,
      watered: false,
      stored: false
    },
    {
      id: 'pen_pig_1',
      item_type: 'pen',
      species_id: 'pig',
      label: '🐷 CHUỒNG HEO',
      accent_color: '#ec4899',
      x: 8.65,
      z: 9.0,
      rotation_y: Math.PI, // gate faces West (-X) toward central avenue
      width: 11.7,
      depth: 9.0,
      animal_count: 3,
      crop_stage: 'empty',
      planted_at: null,
      watered: false,
      stored: false
    },
    {
      id: 'pen_sheep_1',
      item_type: 'pen',
      species_id: 'sheep',
      label: '🐑 CHUỒNG CỪU',
      accent_color: '#10b981',
      x: -8.65,
      z: -3.0,
      rotation_y: 0,
      width: 11.7,
      depth: 9.0,
      animal_count: 3,
      crop_stage: 'empty',
      planted_at: null,
      watered: false,
      stored: false
    },
    {
      id: 'pen_hen_1',
      item_type: 'pen',
      species_id: 'hen',
      label: '🐔 CHUỒNG GÀ',
      accent_color: '#f59e0b',
      x: 8.65,
      z: -3.0,
      rotation_y: Math.PI,
      width: 11.7,
      depth: 9.0,
      animal_count: 5,
      crop_stage: 'empty',
      planted_at: null,
      watered: false,
      stored: false
    },
    {
      id: 'pen_capy_1',
      item_type: 'pen',
      species_id: 'capy',
      label: '🦫 CHUỒNG CAPYBARA',
      accent_color: '#b45309',
      x: -22.5,
      z: 9.0,
      rotation_y: 0,
      width: 10.0,
      depth: 9.0,
      animal_count: 3,
      crop_stage: 'empty',
      planted_at: null,
      watered: false,
      stored: false
    },
    {
      id: 'pen_bunny_1',
      item_type: 'pen',
      species_id: 'bunny',
      label: '🐰 CHUỒNG THỎ',
      accent_color: '#f472b6',
      x: 22.5,
      z: 9.0,
      rotation_y: Math.PI,
      width: 10.0,
      depth: 9.0,
      animal_count: 4,
      crop_stage: 'empty',
      planted_at: null,
      watered: false,
      stored: false
    },
    {
      id: 'pen_alpaca_1',
      item_type: 'pen',
      species_id: 'alpaca',
      label: '🦙 CHUỒNG ALPACA',
      accent_color: '#8b5cf6',
      x: 22.5,
      z: -3.0,
      rotation_y: Math.PI,
      width: 10.0,
      depth: 9.0,
      animal_count: 3,
      crop_stage: 'empty',
      planted_at: null,
      watered: false,
      stored: false
    }
  ];

  // 12 raised organic crop beds (varied realistic starting stages: ripe, growing, sprout, empty!)
  const cropCoords: [number, number, FarmCropType, FarmCropStage, number][] = [
    [-10.5, 17.6, 'pumpkin', 'mature', 60_000],
    [-15.5, 17.6, 'cabbage', 'mature', 60_000],
    [-20.5, 17.6, 'wheat',   'growing', 21_000],
    [-10.5, 21.6, 'berry',   'mature', 60_000],
    [-15.5, 21.6, 'pumpkin', 'sprout', 14_000],
    [-20.5, 21.6, 'cabbage', 'empty', 0],
    [10.5,  17.6, 'wheat',   'mature', 60_000],
    [15.5,  17.6, 'berry',   'growing', 26_000],
    [20.5,  17.6, 'pumpkin', 'mature', 60_000],
    [10.5,  21.6, 'cabbage', 'sprout', 12_000],
    [15.5,  21.6, 'wheat',   'mature', 60_000],
    [20.5,  21.6, 'berry',   'empty', 0]
  ];

  const crops: FarmPlacementRecord[] = cropCoords.map(([x, z, species, stage, elapsedMs], i) => {
    const meta = DEFAULT_FARM_CATALOG.find((c) => c.loai === 'crop' && c.species_id === species);
    return {
      id: `crop_plot_${i + 1}`,
      item_type: 'crop_plot',
      species_id: stage === 'empty' ? '' : species,
      label: `Luống #${i + 1}`,
      accent_color: meta?.mau_nhan ?? '#16a34a',
      x,
      z,
      rotation_y: 0,
      width: 3.85,
      depth: 3.05,
      animal_count: 0,
      crop_stage: stage,
      planted_at: stage === 'empty' ? null : now - elapsedMs,
      watered: stage === 'growing',
      stored: false
    };
  });

  return [...pens, ...crops];
}

export function getCropMeta(
  speciesId: string,
  catalog: FarmCatalogItem[] = DEFAULT_FARM_CATALOG
): FarmCatalogItem {
  return (
    catalog.find((c) => c.loai === 'crop' && c.species_id === speciesId) ??
    DEFAULT_FARM_CATALOG.find((c) => c.loai === 'crop' && c.species_id === speciesId) ??
    DEFAULT_FARM_CATALOG.find((c) => c.loai === 'crop')!
  );
}

export function getPenMeta(
  speciesId: string,
  catalog: FarmCatalogItem[] = DEFAULT_FARM_CATALOG
): FarmCatalogItem {
  return (
    catalog.find((c) => c.loai === 'pen' && c.species_id === speciesId) ??
    DEFAULT_FARM_CATALOG.find((c) => c.loai === 'pen' && c.species_id === speciesId) ??
    DEFAULT_FARM_CATALOG[0]
  );
}

/**
 * Evaluates live growth stage, progress (0..1), and remaining seconds for a crop plot.
 * Watered crops grow 2x faster!
 */
export function computeCropGrowth(
  rec: FarmPlacementRecord,
  catalog: FarmCatalogItem[],
  nowMs = Date.now()
): { stage: FarmCropStage; progress: number; remainingSec: number } {
  if (rec.crop_stage === 'empty' || !rec.species_id) {
    return { stage: 'empty', progress: 0, remainingSec: 0 };
  }
  if (rec.crop_stage === 'mature') {
    return { stage: 'mature', progress: 1, remainingSec: 0 };
  }
  const meta = getCropMeta(rec.species_id, catalog);
  const baseSec = Math.max(8, meta.thoi_gian_lon_giay || 35);
  const effectiveSec = rec.watered ? baseSec * 0.5 : baseSec;
  const plantedAt = rec.planted_at ?? nowMs;
  const elapsedSec = Math.max(0, (nowMs - plantedAt) / 1000);
  const progress = Math.min(1, elapsedSec / effectiveSec);
  const remainingSec = Math.max(0, Math.ceil(effectiveSec - elapsedSec));

  let stage: FarmCropStage = 'seed';
  if (progress >= 1) stage = 'mature';
  else if (progress >= 0.62) stage = 'growing';
  else if (progress >= 0.25) stage = 'sprout';

  return { stage, progress, remainingSec };
}

export function normalizeAngleDeg(rad: number): number {
  const deg = Math.round(((rad * 180) / Math.PI) % 360);
  return ((deg % 360) + 360) % 360;
}

export function formatCardinalDirection(rad: number): string {
  const deg = normalizeAngleDeg(rad);
  if (deg >= 315 || deg < 45) return 'Đông (0°)';
  if (deg >= 45 && deg < 135) return 'Bắc (90°)';
  if (deg >= 135 && deg < 225) return 'Tây (180°)';
  return 'Nam (270°)';
}
