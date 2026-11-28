// Copyright (c) 2026 koerye — Non-Commercial Software License (see ../LICENSE)
export interface AtlasRegion {
  id: string
  x: number
  y: number
  w: number
  h: number
  padding: number
  slot: number
  anchorX?: number
  anchorY?: number
  weight?: number
  role?: 'canopy' | 'accent'
}
