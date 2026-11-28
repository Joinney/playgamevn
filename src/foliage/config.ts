// Copyright (c) 2026 koerye — Non-Commercial Software License (see ./LICENSE)
export interface Palette {
  light: string
  middle: string
  shade: string
  wood: string
}

export interface TreeMassConfig {
  schemaVersion: 1
  preset: 'painterly_conifer'
  seed: number
  totalHeight: number
  crownStart: number
  crownHeight: number
  maxCrownRadius: number
  tierCount: number
  massesPerTier: number
  tierOverlap: number
  asymmetry: number
  droop: number
  macroLobeWidth: number
  macroEnabled: boolean
  mesoEnabled: boolean
  microEnabled: boolean
  palette: Palette
}
