// Hand-drawn (canvas) cartoon sprites: the aircraft, clouds and contrail puffs.
import type { AircraftId } from '../types'

function canvas(w: number, h = w) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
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

export function createCloudSprite(): HTMLCanvasElement {
  const c = canvas(128)
  drawCloud(c.getContext('2d')!)
  return c
}

export function createPuffSprite(): HTMLCanvasElement {
  const c = canvas(128)
  drawPuff(c.getContext('2d')!)
  return c
}

/** Same shape filled with a flat colour (used for drop shadows). */
export function silhouette(src: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const c = canvas(src.width, src.height)
  const ctx = c.getContext('2d')!
  ctx.drawImage(src, 0, 0)
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = color
  ctx.fillRect(0, 0, c.width, c.height)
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
