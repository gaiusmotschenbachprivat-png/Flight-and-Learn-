// AircraftModel: procedurally built, type-specific airliner (fuselage, swept wings, engines,
// tail, winglets, landing gear, navigation lights). Unit length 1 along +Z (nose forward),
// +Y up, origin at the bottom of the landing gear so it can rest exactly on the ground.
import * as THREE from 'three'
import type { AircraftSpec } from '../data/aircraft'

const WHITE = new THREE.Color('#f4f7fb')
const BELLY = new THREE.Color('#c9d2de')
const NAVY = new THREE.Color('#0d1d3f')
const ACCENT = new THREE.Color('#3d8bff')
const WINDOW = new THREE.Color('#1b2436')

export interface AircraftModelHandle {
  group: THREE.Group
  setGear: (down: boolean) => void
  update: (timeS: number, night: number) => void
  dispose: () => void
}

function wingGeometry(semiSpan: number, rootChord: number, tipChord: number, sweepDeg: number, thickness: number, side: 1 | -1) {
  const sweep = Math.tan((sweepDeg * Math.PI) / 180)
  const s = new THREE.Shape()
  // planform in (x = spanwise, y = chordwise, forward positive)
  s.moveTo(0, 0)
  s.lineTo(side * semiSpan, -semiSpan * sweep)
  s.lineTo(side * semiSpan, -semiSpan * sweep - tipChord)
  s.lineTo(0, -rootChord)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.4,
    bevelSize: thickness * 0.35,
    bevelSegments: 2,
  })
  // lay flat: shape y → model z (forward), extrusion z → model y (up)
  g.rotateX(Math.PI / 2) // shape y (forward) → +z, extrusion → −y
  g.translate(0, thickness / 2, 0)
  return g
}

export function createAircraftModel(spec: AircraftSpec): AircraftModelHandle {
  const group = new THREE.Group()
  group.name = `aircraft-${spec.id}`
  const L = 1
  const R = spec.model.fuselageRadius
  const ySquash = spec.model.doubleDeck ? 1.32 : 1
  const span = spec.wingspanM / spec.lengthM
  const semi = span / 2
  const gearH = R * 1.15
  const disposables: { dispose: () => void }[] = []

  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.38 })
  const wingMat = new THREE.MeshStandardMaterial({ color: '#d6dde7', metalness: 0.5, roughness: 0.35 })
  const tailMat = new THREE.MeshStandardMaterial({ color: NAVY, metalness: 0.35, roughness: 0.4 })
  const accentMat = new THREE.MeshStandardMaterial({ color: ACCENT, metalness: 0.3, roughness: 0.35, emissive: ACCENT, emissiveIntensity: 0.15 })
  const engineMat = new THREE.MeshStandardMaterial({ color: '#e7ecf3', metalness: 0.55, roughness: 0.3 })
  const darkMat = new THREE.MeshStandardMaterial({ color: '#0b0f18', metalness: 0.2, roughness: 0.6 })
  const gearMat = new THREE.MeshStandardMaterial({ color: '#9aa4b2', metalness: 0.7, roughness: 0.35 })
  disposables.push(skin, wingMat, tailMat, accentMat, engineMat, darkMat, gearMat)

  // ---- Fuselage (lathe profile: radius vs. station) ----
  const prof: [number, number][] = [
    [0.5, 0],
    [0.497, 0.22],
    [0.49, 0.45],
    [0.478, 0.66],
    [0.46, 0.82],
    [0.435, 0.93],
    [0.4, 0.99],
    [0.36, 1],
    [-0.22, 1],
    [-0.3, 0.92],
    [-0.38, 0.72],
    [-0.44, 0.5],
    [-0.49, 0.22],
    [-0.5, 0.06],
  ]
  const lathePts = prof.map(([z, r]) => new THREE.Vector2(r * R, z * L)).reverse() // tail → nose (outward normals)
  const fus = new THREE.LatheGeometry(lathePts, 40)
  fus.rotateX(Math.PI / 2) // lathe axis (y) → z; nose towards +z
  const pos = fus.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i)
    let y = pos.getY(i) * ySquash
    const x = pos.getX(i)
    // tail cone sweeps upward, nose slightly droops
    if (z < -0.22) y += ((-0.22 - z) / 0.28) * R * 0.55
    if (z > 0.42) y -= ((z - 0.42) / 0.08) * R * 0.12
    pos.setXYZ(i, x, y, z)
  }
  fus.computeVertexNormals()
  const colors = new Float32Array(pos.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const ny = y / (R * ySquash)
    c.copy(ny < -0.35 ? BELLY : WHITE)
    // cheatline
    if (ny > -0.32 && ny < -0.2 && z < 0.4) c.copy(ACCENT)
    // cabin window band (both sides)
    const winY = spec.model.doubleDeck ? [0.08, 0.2, 0.52, 0.62] : [0.12, 0.24]
    const side = Math.abs(x) > R * 0.55
    if (side && z < 0.36 && z > -0.3) {
      for (let k = 0; k < winY.length; k += 2) if (ny > winY[k] && ny < winY[k + 1]) c.copy(WINDOW)
    }
    // cockpit windshield
    if (z > 0.425 && z < 0.462 && ny > 0.25) c.copy(WINDOW)
    // tail cone navy
    if (z < -0.36) c.copy(NAVY)
    colors[i * 3] = c.r
    colors[i * 3 + 1] = c.g
    colors[i * 3 + 2] = c.b
  }
  fus.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const fuselage = new THREE.Mesh(fus, skin)
  fuselage.position.y = gearH + R * ySquash
  group.add(fuselage)
  disposables.push(fus)
  const body = fuselage.position.y

  // ---- Wings ----
  const rootChord = spec.model.doubleDeck ? 0.25 : 0.19
  const tipChord = rootChord * 0.22
  const wingZ = spec.model.doubleDeck ? 0.12 : 0.1
  const wingY = body - R * ySquash * 0.55
  const thick = R * 0.16
  const dihedral = (5.5 * Math.PI) / 180
  const wingPivots: THREE.Group[] = []
  for (const side of [1, -1] as const) {
    const pivot = new THREE.Group()
    pivot.position.set(0, wingY, wingZ)
    pivot.rotation.z = side * dihedral
    const wg = wingGeometry(semi, rootChord, tipChord, spec.model.sweepDeg, thick, side)
    disposables.push(wg)
    pivot.add(new THREE.Mesh(wg, wingMat))
    // winglets / sharklets
    const sweep = Math.tan((spec.model.sweepDeg * Math.PI) / 180)
    if (spec.model.winglet !== 'raked') {
      const h = spec.model.winglet === 'blended' ? 0.035 : spec.model.winglet === 'split' ? 0.05 : 0.045
      const ws = new THREE.Shape()
      ws.moveTo(0, 0)
      ws.lineTo(tipChord * 0.9, 0)
      ws.lineTo(tipChord * 0.85 + h * 0.6, h)
      ws.lineTo(tipChord * 0.55 + h * 0.6, h)
      ws.closePath()
      const wlg = new THREE.ExtrudeGeometry(ws, { depth: thick * 0.6, bevelEnabled: false })
      wlg.rotateY(Math.PI / 2)
      disposables.push(wlg)
      const wl = new THREE.Mesh(wlg, tailMat)
      wl.position.set(side * semi - thick * 0.3, thick * 0.3, -semi * sweep - tipChord * 0.05)
      wl.rotation.z = -side * 0.12
      pivot.add(wl)
    }
    // engines
    const engineStations = spec.engines === 4 ? [0.34, 0.66] : [0.34]
    const nacR = spec.engines === 4 ? R * 0.42 : R * 0.55
    const nacL = spec.engines === 4 ? 0.085 : 0.1
    for (const st of engineStations) {
      const ex = side * semi * st
      const ez = -semi * st * sweep + nacL * 0.55
      const nac = new THREE.CylinderGeometry(nacR, nacR * 0.78, nacL, 28, 1, false)
      nac.rotateX(Math.PI / 2)
      disposables.push(nac)
      const nacelle = new THREE.Mesh(nac, engineMat)
      nacelle.position.set(ex, -nacR * 1.15, ez)
      pivot.add(nacelle)
      const inlet = new THREE.CircleGeometry(nacR * 0.9, 28)
      disposables.push(inlet)
      const fan = new THREE.Mesh(inlet, darkMat)
      fan.position.set(ex, -nacR * 1.15, ez + nacL / 2 + 0.0005)
      pivot.add(fan)
      const lip = new THREE.TorusGeometry(nacR * 0.95, nacR * 0.08, 8, 28)
      disposables.push(lip)
      const lipM = new THREE.Mesh(lip, accentMat)
      lipM.position.copy(fan.position)
      pivot.add(lipM)
      const pyl = new THREE.BoxGeometry(thick * 0.6, nacR * 0.9, nacL * 0.7)
      disposables.push(pyl)
      const pylon = new THREE.Mesh(pyl, wingMat)
      pylon.position.set(ex, -nacR * 0.45, ez - nacL * 0.15)
      pivot.add(pylon)
    }
    group.add(pivot)
    wingPivots.push(pivot)
  }

  // ---- Horizontal stabiliser ----
  const hSemi = semi * 0.34
  for (const side of [1, -1] as const) {
    const hg = wingGeometry(hSemi, 0.085, 0.03, spec.model.sweepDeg + 5, thick * 0.7, side)
    disposables.push(hg)
    const h = new THREE.Mesh(hg, wingMat)
    h.position.set(0, body + R * 0.25, -0.39)
    h.rotation.z = side * 0.09
    group.add(h)
  }

  // ---- Vertical fin ----
  const finH = spec.model.doubleDeck ? 0.19 : 0.17
  const finSweep = Math.tan((40 * Math.PI) / 180)
  const fs = new THREE.Shape()
  fs.moveTo(0, 0)
  fs.lineTo(-finH * finSweep, finH)
  fs.lineTo(-finH * finSweep - 0.045, finH)
  fs.lineTo(-0.15, 0)
  fs.closePath()
  const fg = new THREE.ExtrudeGeometry(fs, { depth: thick * 0.8, bevelEnabled: true, bevelThickness: thick * 0.2, bevelSize: thick * 0.2, bevelSegments: 1 })
  fg.rotateY(-Math.PI / 2)
  fg.translate(thick * 0.4, 0, 0)
  disposables.push(fg)
  const fin = new THREE.Mesh(fg, tailMat)
  fin.position.set(0, body + R * ySquash * 0.7, -0.3)
  group.add(fin)
  // accent stripe on the fin
  const stripe = new THREE.Shape()
  stripe.moveTo(-finH * 0.35 * finSweep, finH * 0.35)
  stripe.lineTo(-finH * 0.62 * finSweep, finH * 0.62)
  stripe.lineTo(-finH * 0.62 * finSweep - 0.03, finH * 0.62)
  stripe.lineTo(-finH * 0.35 * finSweep - 0.05, finH * 0.35)
  stripe.closePath()
  const sg = new THREE.ExtrudeGeometry(stripe, { depth: thick * 1.05, bevelEnabled: false })
  sg.rotateY(-Math.PI / 2)
  sg.translate(thick * 0.52, 0, 0)
  disposables.push(sg)
  const stripeM = new THREE.Mesh(sg, accentMat)
  stripeM.position.copy(fin.position)
  group.add(stripeM)

  // ---- Landing gear ----
  const gear = new THREE.Group()
  const wheelR = gearH * 0.28
  const wheel = new THREE.CylinderGeometry(wheelR, wheelR, wheelR * 0.9, 16)
  wheel.rotateZ(Math.PI / 2)
  const strut = new THREE.CylinderGeometry(wheelR * 0.18, wheelR * 0.18, gearH, 8)
  disposables.push(wheel, strut)
  const addLeg = (x: number, z: number, wheels: number) => {
    const s = new THREE.Mesh(strut, gearMat)
    s.position.set(x, gearH / 2 + wheelR, z)
    gear.add(s)
    for (let i = 0; i < wheels; i++) {
      const w = new THREE.Mesh(wheel, darkMat)
      w.position.set(x + (i % 2 ? 1 : -1) * wheelR * 0.6, wheelR, z + (Math.floor(i / 2) - (wheels > 2 ? 0.5 : 0)) * wheelR * 2.2)
      gear.add(w)
    }
  }
  addLeg(0, 0.4, 2)
  const mainX = R * 0.75
  const mainWheels = spec.engines === 4 || spec.mtowT > 250 ? 4 : 2
  addLeg(mainX, wingZ - rootChord * 0.6, mainWheels)
  addLeg(-mainX, wingZ - rootChord * 0.6, mainWheels)
  if (spec.engines === 4) {
    addLeg(R * 0.3, wingZ - rootChord * 0.45, 4)
    addLeg(-R * 0.3, wingZ - rootChord * 0.45, 4)
  }
  group.add(gear)

  // ---- Navigation lights (port red, starboard green, white tail, flashing strobes & beacon) ----
  const sweep = Math.tan((spec.model.sweepDeg * Math.PI) / 180)
  const lightGeo = new THREE.SphereGeometry(R * 0.12, 10, 8)
  disposables.push(lightGeo)
  const mk = (color: string) => {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, toneMapped: false })
    disposables.push(m)
    return new THREE.Mesh(lightGeo, m)
  }
  const tipZ = wingZ - semi * sweep - tipChord * 0.5
  const tipY = wingY + Math.sin(dihedral) * semi
  const port = mk('#ff3b3b')
  port.position.set(semi, tipY, tipZ)
  const stbd = mk('#30ff7a')
  stbd.position.set(-semi, tipY, tipZ)
  const strobeL = mk('#ffffff')
  strobeL.position.set(semi, tipY, tipZ - 0.01)
  const strobeR = mk('#ffffff')
  strobeR.position.set(-semi, tipY, tipZ - 0.01)
  const beacon = mk('#ff2020')
  beacon.position.set(0, body + R * ySquash + R * 0.1, 0.02)
  const tailLight = mk('#ffffff')
  tailLight.position.set(0, body + R * 0.4, -0.5)
  group.add(port, stbd, strobeL, strobeR, beacon, tailLight)

  // glow halos (additive sprites) – visible at night
  const haloTex = (() => {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 64
    const g = cv.getContext('2d')!
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    grd.addColorStop(0, 'rgba(255,255,255,1)')
    grd.addColorStop(0.25, 'rgba(255,255,255,0.45)')
    grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd
    g.fillRect(0, 0, 64, 64)
    const t = new THREE.CanvasTexture(cv)
    disposables.push(t)
    return t
  })()
  const halos: { sprite: THREE.Sprite; base: number; kind: 'steady' | 'strobe' | 'beacon' }[] = []
  const addHalo = (m: THREE.Mesh, color: string, size: number, kind: 'steady' | 'strobe' | 'beacon') => {
    const mat = new THREE.SpriteMaterial({ map: haloTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })
    disposables.push(mat)
    const sp = new THREE.Sprite(mat)
    sp.scale.setScalar(size)
    sp.position.copy(m.position)
    group.add(sp)
    halos.push({ sprite: sp, base: size, kind })
  }
  addHalo(port, '#ff4040', R * 1.6, 'steady')
  addHalo(stbd, '#40ff80', R * 1.6, 'steady')
  addHalo(tailLight, '#ffffff', R * 1.2, 'steady')
  addHalo(strobeL, '#ffffff', R * 3.2, 'strobe')
  addHalo(strobeR, '#ffffff', R * 3.2, 'strobe')
  addHalo(beacon, '#ff3030', R * 2.2, 'beacon')

  // landing lights (forward-facing cones of light under the wing roots)
  const landingLights: THREE.Sprite[] = []
  for (const side of [1, -1]) {
    const mat = new THREE.SpriteMaterial({ map: haloTex, color: '#fff6dc', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })
    disposables.push(mat)
    const sp = new THREE.Sprite(mat)
    sp.position.set(side * R * 1.6, wingY, wingZ + 0.02)
    sp.scale.setScalar(R * 2.4)
    group.add(sp)
    landingLights.push(sp)
  }

  let gearDown = true
  return {
    group,
    setGear(down: boolean) {
      if (down === gearDown) return
      gearDown = down
      gear.visible = down
    },
    update(timeS: number, night: number) {
      const strobe = timeS % 1.2 < 0.06 || (timeS % 1.2 > 0.16 && timeS % 1.2 < 0.22)
      const beaconOn = timeS % 1.0 < 0.12
      const vis = 0.25 + night * 0.75
      for (const h of halos) {
        const on = h.kind === 'steady' || (h.kind === 'strobe' ? strobe : beaconOn)
        h.sprite.visible = on
        h.sprite.material.opacity = vis
        h.sprite.scale.setScalar(h.base * (0.7 + night * 0.6))
      }
      strobeL.visible = strobeR.visible = strobe
      beacon.visible = beaconOn
      for (const l of landingLights) {
        l.visible = gearDown
        l.material.opacity = 0.2 + night * 0.8
      }
    },
    dispose() {
      disposables.forEach((d) => d.dispose())
    },
  }
}
