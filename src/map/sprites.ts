// Hand-drawn (canvas) cartoon sprites: nature decorations, clouds, contrail puffs and the aircraft.
import type { AircraftId } from '../types'

export const ATLAS_COLS = 4
export const ATLAS_ROWS = 2
export const SPRITE = { tree: 0, pine: 1, palm: 2, mountain: 3, snowMountain: 4, cactus: 5, cloud: 6, puff: 7 } as const

const CELL = 128
const OUTLINE = '#2c4a3a'

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  ctx.fillStyle = 'rgba(20,40,30,0.22)'
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
}

function stroke(ctx: CanvasRenderingContext2D, color = OUTLINE, w = 5) {
  ctx.lineWidth = w
  ctx.strokeStyle = color
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.stroke()
}

function drawTree(ctx: CanvasRenderingContext2D) {
  shadow(ctx, 64, 118, 30, 7)
  ctx.fillStyle = '#9a6b45'
  ctx.beginPath()
  ctx.roundRect(57, 78, 14, 40, 5)
  ctx.fill()
  stroke(ctx, '#5b3d28', 4)
  ctx.fillStyle = '#56b865'
  ctx.beginPath()
  ctx.arc(64, 56, 34, 0, Math.PI * 2)
  ctx.fill()
  stroke(ctx)
  ctx.fillStyle = '#7ed086'
  ctx.beginPath()
  ctx.arc(54, 46, 14, 0, Math.PI * 2)
  ctx.fill()
}

function drawPine(ctx: CanvasRenderingContext2D) {
  shadow(ctx, 64, 118, 26, 6)
  ctx.fillStyle = '#8a5f3d'
  ctx.fillRect(58, 96, 12, 22)
  const layers = [
    [64, 14, 26, 50],
    [64, 34, 34, 74],
    [64, 56, 42, 100],
  ]
  for (const [cx, top, half, bottom] of layers.reverse()) {
    ctx.fillStyle = '#3e9a63'
    ctx.beginPath()
    ctx.moveTo(cx, top)
    ctx.lineTo(cx + half, bottom)
    ctx.lineTo(cx - half, bottom)
    ctx.closePath()
    ctx.fill()
    stroke(ctx)
  }
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  ctx.beginPath()
  ctx.moveTo(64, 18)
  ctx.lineTo(52, 46)
  ctx.lineTo(62, 44)
  ctx.closePath()
  ctx.fill()
}

function drawPalm(ctx: CanvasRenderingContext2D) {
  shadow(ctx, 60, 118, 26, 6)
  ctx.strokeStyle = '#a77449'
  ctx.lineWidth = 11
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(56, 116)
  ctx.quadraticCurveTo(52, 70, 68, 42)
  ctx.stroke()
  const leaf = (a: number) => {
    ctx.save()
    ctx.translate(68, 40)
    ctx.rotate(a)
    ctx.fillStyle = '#4fb36a'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(22, -16, 46, 4)
    ctx.quadraticCurveTo(22, -2, 0, 0)
    ctx.fill()
    stroke(ctx, OUTLINE, 3.5)
    ctx.restore()
  }
  for (const a of [-2.9, -2.2, -1.2, -0.3, 0.5]) leaf(a)
  ctx.fillStyle = '#7a5332'
  ctx.beginPath()
  ctx.arc(66, 44, 5, 0, Math.PI * 2)
  ctx.fill()
}

function drawMountain(ctx: CanvasRenderingContext2D, snowy: boolean) {
  shadow(ctx, 64, 118, 52, 8)
  // back peak
  ctx.fillStyle = snowy ? '#a9b3c4' : '#b59a80'
  ctx.beginPath()
  ctx.moveTo(84, 40)
  ctx.lineTo(124, 116)
  ctx.lineTo(50, 116)
  ctx.closePath()
  ctx.fill()
  stroke(ctx, '#5a4a40', 4)
  // main peak
  ctx.fillStyle = snowy ? '#c3cbd8' : '#cbb091'
  ctx.beginPath()
  ctx.moveTo(52, 16)
  ctx.lineTo(102, 116)
  ctx.lineTo(4, 116)
  ctx.closePath()
  ctx.fill()
  stroke(ctx, '#5a4a40', 5)
  // shaded flank
  ctx.fillStyle = 'rgba(70,50,40,0.18)'
  ctx.beginPath()
  ctx.moveTo(52, 16)
  ctx.lineTo(102, 116)
  ctx.lineTo(62, 116)
  ctx.closePath()
  ctx.fill()
  // snow cap
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  const cap = snowy ? 0.62 : 0.34
  const y = 16 + 100 * cap
  const half = (50 * (y - 16)) / 100
  ctx.moveTo(52, 16)
  ctx.lineTo(52 + half, y)
  ctx.lineTo(52 + half * 0.45, y - 8)
  ctx.lineTo(52, y + 2)
  ctx.lineTo(52 - half * 0.5, y - 9)
  ctx.lineTo(52 - half, y)
  ctx.closePath()
  ctx.fill()
  stroke(ctx, '#5a4a40', 3)
}

function drawCactus(ctx: CanvasRenderingContext2D) {
  shadow(ctx, 64, 118, 22, 5)
  ctx.fillStyle = '#5fb56c'
  const part = (x: number, y: number, w: number, h: number) => {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, w / 2)
    ctx.fill()
    stroke(ctx, OUTLINE, 4)
  }
  part(32, 52, 14, 34)
  part(82, 40, 14, 34)
  ctx.fillStyle = '#5fb56c'
  ctx.fillRect(40, 76, 20, 10)
  ctx.fillRect(70, 64, 18, 10)
  part(54, 22, 20, 96)
  ctx.fillStyle = 'rgba(255,255,255,0.25)'
  ctx.fillRect(58, 30, 4, 70)
}

function drawCloud(ctx: CanvasRenderingContext2D) {
  const blobs: [number, number, number][] = [
    [36, 76, 24],
    [60, 60, 30],
    [88, 70, 24],
    [104, 82, 16],
    [22, 88, 14],
  ]
  ctx.fillStyle = '#dbe7f3'
  for (const [x, y, r] of blobs) {
    ctx.beginPath()
    ctx.arc(x, y + 6, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#ffffff'
  for (const [x, y, r] of blobs) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillRect(22, 78, 84, 18)
}

function drawPuff(ctx: CanvasRenderingContext2D) {
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 60)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.55, 'rgba(255,255,255,0.75)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
}

export function createAtlas(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = CELL * ATLAS_COLS
  c.height = CELL * ATLAS_ROWS
  const ctx = c.getContext('2d')!
  const draws = [drawTree, drawPine, drawPalm, (x: CanvasRenderingContext2D) => drawMountain(x, false), (x: CanvasRenderingContext2D) => drawMountain(x, true), drawCactus, drawCloud, drawPuff]
  draws.forEach((fn, i) => {
    ctx.save()
    ctx.translate((i % ATLAS_COLS) * CELL, Math.floor(i / ATLAS_COLS) * CELL)
    ctx.beginPath()
    ctx.rect(0, 0, CELL, CELL)
    ctx.clip()
    fn(ctx)
    ctx.restore()
  })
  return c
}

/** Cartoon airliner seen from above, nose pointing up (towards -y in canvas = north). */
export function createPlaneSprite(id: AircraftId): HTMLCanvasElement {
  const S = 256
  const c = document.createElement('canvas')
  c.width = S
  c.height = S
  const ctx = c.getContext('2d')!
  const four = id === 'A380'
  const wide = id === 'A350' || id === 'A380' || id === 'B777' || id === 'B787'
  const span = wide ? 112 : 100
  const ol = '#1d2b4a'
  ctx.translate(S / 2, S / 2)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  const path = (pts: [number, number][]) => {
    ctx.beginPath()
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.closePath()
  }
  const fillStroke = (fill: string, w = 6) => {
    ctx.fillStyle = fill
    ctx.fill()
    ctx.lineWidth = w
    ctx.strokeStyle = ol
    ctx.stroke()
  }

  // wings (swept)
  for (const sx of [-1, 1]) {
    path([
      [sx * 10, -6],
      [sx * span, 30],
      [sx * span, 42],
      [sx * 12, 26],
    ])
    fillStroke('#dfe8f6')
    // engines
    const engines = four ? [0.38, 0.7] : [0.42]
    for (const e of engines) {
      const ex = sx * span * e
      const ey = -6 + (30 + 6) * e + 2
      ctx.beginPath()
      ctx.roundRect(ex - 8, ey - 14, 16, 26, 7)
      fillStroke('#8fa3c4', 4.5)
    }
  }
  // horizontal stabiliser
  for (const sx of [-1, 1]) {
    path([
      [sx * 6, 78],
      [sx * 40, 100],
      [sx * 40, 108],
      [sx * 6, 98],
    ])
    fillStroke('#dfe8f6', 5)
  }
  // fuselage
  ctx.beginPath()
  ctx.moveTo(0, -112)
  ctx.bezierCurveTo(16, -108, 17, -80, 17, -60)
  ctx.lineTo(16, 86)
  ctx.quadraticCurveTo(12, 112, 0, 116)
  ctx.quadraticCurveTo(-12, 112, -16, 86)
  ctx.lineTo(-17, -60)
  ctx.bezierCurveTo(-17, -80, -16, -108, 0, -112)
  fillStroke('#ffffff', 6)
  // cockpit windows
  ctx.fillStyle = '#2b4a7a'
  ctx.beginPath()
  ctx.moveTo(-10, -86)
  ctx.quadraticCurveTo(0, -96, 10, -86)
  ctx.lineTo(9, -80)
  ctx.quadraticCurveTo(0, -86, -9, -80)
  ctx.closePath()
  ctx.fill()
  // livery stripe + tail
  ctx.fillStyle = '#3b8cff'
  ctx.beginPath()
  ctx.roundRect(-4, -60, 8, 132, 4)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(-4, 84)
  ctx.lineTo(4, 84)
  ctx.lineTo(3, 114)
  ctx.lineTo(-3, 114)
  ctx.closePath()
  ctx.fillStyle = '#ff7a59'
  ctx.fill()
  // highlight
  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.beginPath()
  ctx.ellipse(-8, -40, 3, 30, 0, 0, Math.PI * 2)
  ctx.fill()
  return c
}
