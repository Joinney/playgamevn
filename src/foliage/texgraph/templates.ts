// Copyright (c) 2026 koerye — Non-Commercial Software License (see ../LICENSE)
// Runtime high-key tint-ready painterly Oak Rosette & Moss Bark textures for foliage-mass-prototype.
import {
  CanvasTexture,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from 'three'
import { dilateAlphaCanvas } from '../broadleaf/leaf-material'
import { rng } from '../shape'
import mossBarkUrl from '../textures/painterly_moss_bark.png'

const loader = new TextureLoader()

let cachedMossBark: Texture | undefined
export function makePainterlyMossBarkTexture(_size = 512): Texture {
  if (!cachedMossBark) {
    const tex = loader.load(mossBarkUrl, loaded => {
      loaded.needsUpdate = true
    })
    tex.name = 'painterly_moss_bark'
    tex.colorSpace = SRGBColorSpace
    tex.minFilter = LinearMipmapLinearFilter
    tex.wrapS = RepeatWrapping
    tex.wrapT = RepeatWrapping
    tex.anisotropy = 4
    cachedMossBark = tex
  }
  return cachedMossBark
}

export function makePainterlyDriftwoodBarkTexture(_size = 512): Texture {
  return makePainterlyMossBarkTexture(_size)
}

function drawOakRosette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  seed: number,
) {
  const rand = rng(seed)
  const leaves = 11
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < leaves; i++) {
      const a = (i / leaves) * Math.PI * 2 + pass * 0.28 + (rand() - 0.5) * 0.22
      const rDist = radius * (pass === 0 ? 0.34 : 0.16) * (0.85 + rand() * 0.3)
      const lx = cx + Math.cos(a) * rDist
      const ly = cy + Math.sin(a) * rDist
      const len = radius * (pass === 0 ? 0.64 : 0.54) * (0.9 + rand() * 0.2)
      const wid = len * 0.48

      ctx.save()
      ctx.translate(lx, ly)
      ctx.rotate(a + Math.PI * 0.5)

      // High-key neutral-warm ivory-sage gradient so TreeSpec tintInner/tintOuter dyes cleanly!
      const g = ctx.createLinearGradient(0, 0, 0, -len)
      if (pass === 0) {
        g.addColorStop(0, '#9ab39e')
        g.addColorStop(0.55, '#d6e4d2')
        g.addColorStop(1, '#f4f9ea')
      } else {
        g.addColorStop(0, '#c2d4c2')
        g.addColorStop(0.5, '#eef6e6')
        g.addColorStop(1, '#fffff6')
      }
      ctx.fillStyle = g

      // Scalloped 5-lobe painterly oak leaf silhouette
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.bezierCurveTo(wid * 0.55, -len * 0.14, wid * 0.92, -len * 0.28, wid * 0.62, -len * 0.42)
      ctx.bezierCurveTo(wid * 1.05, -len * 0.54, wid * 0.96, -len * 0.76, wid * 0.48, -len * 0.82)
      ctx.bezierCurveTo(wid * 0.42, -len * 0.98, wid * 0.14, -len * 1.04, 0, -len)
      ctx.bezierCurveTo(-wid * 0.14, -len * 1.04, -wid * 0.42, -len * 0.98, -wid * 0.48, -len * 0.82)
      ctx.bezierCurveTo(-wid * 0.96, -len * 0.76, -wid * 1.05, -len * 0.54, -wid * 0.62, -len * 0.42)
      ctx.bezierCurveTo(-wid * 0.92, -len * 0.28, -wid * 0.55, -len * 0.14, 0, 0)
      ctx.closePath()
      ctx.fill()

      ctx.strokeStyle = 'rgba(255, 255, 248, 0.45)'
      ctx.lineWidth = Math.max(1.2, radius * 0.014)
      ctx.beginPath()
      ctx.moveTo(0, -len * 0.08)
      ctx.lineTo(0, -len * 0.86)
      ctx.stroke()

      ctx.restore()
    }
  }
}

let cachedOakCard: Texture | undefined
export function makeOakLeafCardTexture(resolution = 512): Texture {
  if (!cachedOakCard) {
    const canvas = document.createElement('canvas')
    canvas.width = resolution
    canvas.height = resolution
    const ctx = canvas.getContext('2d')!
    drawOakRosette(ctx, resolution * 0.5, resolution * 0.52, resolution * 0.44, 7103)
    dilateAlphaCanvas(canvas, 6)
    const tex = new CanvasTexture(canvas)
    tex.name = 'oak_painterly_cluster'
    tex.colorSpace = SRGBColorSpace
    tex.anisotropy = 4
    cachedOakCard = tex
  }
  return cachedOakCard
}

let cachedOakAtlas: Texture | undefined
export function makeOakLeafAtlasTexture(resolution = 512): Texture {
  if (!cachedOakAtlas) {
    const canvas = document.createElement('canvas')
    canvas.width = resolution
    canvas.height = resolution
    const ctx = canvas.getContext('2d')!
    const half = resolution * 0.5
    drawOakRosette(ctx, half * 0.5, half * 0.52, half * 0.43, 8101)
    drawOakRosette(ctx, half * 1.5, half * 0.52, half * 0.42, 8209)
    drawOakRosette(ctx, half * 0.5, half * 1.52, half * 0.41, 8317)
    drawOakRosette(ctx, half * 1.5, half * 1.52, half * 0.40, 8423)
    dilateAlphaCanvas(canvas, 6)
    const tex = new CanvasTexture(canvas)
    tex.name = 'oak_painterly_atlas2x2'
    tex.colorSpace = SRGBColorSpace
    tex.anisotropy = 4
    cachedOakAtlas = tex
  }
  return cachedOakAtlas
}
