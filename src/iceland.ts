import * as THREE from 'three'
import { makePassenger } from './character'
import type { PassengerReaction } from './character'
import { makeWinterLandscape } from './iceland-landscape'
import { icelandRhythm } from './iceland-rhythm'
import type { MusicPlayback } from './playback'
import type { Spectrum } from './tab-spectrum'

const matte = (color: string) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.08, flatShading: true, roughness: 1 })
function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
function box(parent: THREE.Object3D, size: number[], material: THREE.Material, x: number, y: number, z: number) {
  return add(parent, new THREE.BoxGeometry(...size as [number, number, number]), material, x, y, z)
}
function roundedRect(width: number, height: number, radius: number) {
  const s = new THREE.Shape(), x = -width / 2, y = -height / 2
  s.moveTo(x + radius, y)
  s.lineTo(x + width - radius, y)
  s.quadraticCurveTo(x + width, y, x + width, y + radius)
  s.lineTo(x + width, y + height - radius)
  s.quadraticCurveTo(x + width, y + height, x + width - radius, y + height)
  s.lineTo(x + radius, y + height)
  s.quadraticCurveTo(x, y + height, x, y + height - radius)
  s.lineTo(x, y + radius)
  s.quadraticCurveTo(x, y, x + radius, y)
  return s
}

function backrestParts(seat: THREE.Object3D) {
  return seat.children.filter((part): part is THREE.Mesh =>
    part instanceof THREE.Mesh && ['backrest', 'seat-handle', 'seat-trim'].includes(part.name))
}

function visitSeatVertices(parts: THREE.Mesh[], visit: (vertex: THREE.Vector3) => void) {
  const vertex = new THREE.Vector3()
  for (const part of parts) {
    part.updateMatrix()
    const positions = part.geometry.getAttribute('position')
    for (let i = 0; i < positions.count; i++) visit(vertex.fromBufferAttribute(positions, i).applyMatrix4(part.matrix))
  }
}

function placeOnCushion(seat: THREE.Object3D, prop: THREE.Object3D) {
  const cushion = new THREE.Box3()
  const back = new THREE.Box3()
  visitSeatVertices([seat.getObjectByName('seat-pad') as THREE.Mesh], vertex => cushion.expandByPoint(vertex))
  visitSeatVertices(backrestParts(seat), vertex => back.expandByPoint(vertex))
  const footprint = new THREE.Box3().setFromObject(prop, true)
  const size = footprint.getSize(new THREE.Vector3())
  const center = footprint.getCenter(new THREE.Vector3())
  const rear = Math.max(cushion.min.z, back.max.z) + 0.034
  const front = cushion.max.z - 0.026
  const scale = Math.min(1, (cushion.max.x - cushion.min.x - 0.050) / size.x, (front - rear) / size.z)
  prop.scale.setScalar(scale)
  prop.position.set(
    (cushion.min.x + cushion.max.x) / 2 - center.x * scale,
    cushion.max.y + 0.002 - footprint.min.y * scale,
    (rear + front) / 2 - center.z * scale,
  )
  seat.add(prop)
}

function makeScarfClearance(seat: THREE.Object3D) {
  // Project the solid seat pieces onto the plane of the drape, in seat coordinates.
  const points: THREE.Vector2[] = []
  visitSeatVertices(backrestParts(seat), vertex => points.push(new THREE.Vector2(vertex.z, vertex.y)))
  points.sort((a, b) => a.x - b.x || a.y - b.y)
  function hullSide(vertices: THREE.Vector2[]) {
    const side: THREE.Vector2[] = []
    for (const point of vertices) {
      while (side.length >= 2) {
        const a = side[side.length - 2]!, b = side[side.length - 1]!
        if ((b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x) > 1e-9) break
        side.pop()
      }
      side.push(point)
    }
    side.pop()
    return side
  }
  const hull = [...hullSide(points), ...hullSide(points.reverse())]
  const inside = new THREE.Vector2(-0.42, 1.24)
  const edges = hull.map((point, i) => {
    const edge = hull[(i + 1) % hull.length]!.clone().sub(point)
    return { edge, clearance: edge.cross(inside.clone().sub(point)) + 0.023 * edge.length() }
  })
  const direction = new THREE.Vector2()
  return (point: THREE.Vector3) => {
    // Move inward folds out to the padded silhouette while keeping loose folds intact.
    direction.set(point.z - inside.x, point.y - inside.y).normalize()
    let distance = Infinity
    for (const { edge, clearance } of edges) {
      const approach = -edge.cross(direction)
      if (approach > 0) distance = Math.min(distance, clearance / approach)
    }
    if (distance > Math.hypot(point.z - inside.x, point.y - inside.y)) {
      point.z = inside.x + direction.x * distance
      point.y = inside.y + direction.y * distance
    }
    return point
  }
}

export function makeIcelandScene() {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#607792')
  scene.fog = new THREE.FogExp2('#a1b4c8', 0.008)
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 220)
  camera.position.set(0, 0.35, 10)
  camera.lookAt(0, 0.35, -20)
  scene.add(new THREE.HemisphereLight('#ccdff4', '#556672', 1.65))
  const moon = new THREE.DirectionalLight('#f4d7c6', 1.65)
  moon.position.set(12, 9, 1)
  scene.add(moon)
  const lamp = new THREE.PointLight('#ffdb9a', 21, 13, 2)
  lamp.position.set(-3, 3.0, 3)
  lamp.castShadow = true
  lamp.shadow.mapSize.set(512, 512)
  lamp.shadow.normalBias = 0.025
  scene.add(lamp)
  const bounce = new THREE.PointLight('#e9bd84', 8, 14, 2)
  bounce.position.set(4, 2.8, 4)
  scene.add(bounce)
  const faceLight = new THREE.PointLight('#ffdfb5', 18, 11, 2)
  faceLight.position.set(2.5, 1.8, 4.8)
  scene.add(faceLight)
  const landscape = makeWinterLandscape(scene)

  // All exterior geometry is behind the real window opening, so the bus masks it.
  const bus = new THREE.Group()
  scene.add(bus)
  const wall = matte('#648c9d'), panel = matte('#7598aa'), trim = matte('#3d5f78'), rubber = matte('#30495d')
  const brass = matte('#d9ae69'), fabric = matte('#e8f2ff'), seatEdge = matte('#3b5571')
  box(bus, [30, 4.8, 0.6], wall, 0, -3.65, -0.1)
  box(bus, [30, 3.0, 0.7], wall, 0, 4.8, -0.1)
  for (const side of [-1, 1]) {
    box(bus, [3.4, 7.5, 0.7], wall, side * 13, 0, -0.1)
    box(bus, [0.32, 7.5, 10.5], wall, side * 14.62, 0, 4.70)
    const edge = roundedRect(4.74, 4.9, 0.38)
    edge.holes.push(new THREE.Path(roundedRect(4.22, 4.3, 0.26).getPoints()))
    const frame = add(bus, new THREE.ExtrudeGeometry(edge, { depth: 0.17, bevelEnabled: true, bevelSize: 0.045, bevelThickness: 0.04, bevelSegments: 1, curveSegments: 5 }), trim, side * 9.42, 0.97, 0.12)
    frame.castShadow = false
    box(bus, [0.32, 4.7, 0.36], wall, side * 7.03, 0.95, 0.1)
    box(bus, [4.65, 0.10, 0.3], brass, side * 9.42, -1.44, 0.32)
  }
  const outer = roundedRect(14.1, 4.9, 0.45)
  const inner = roundedRect(13.5, 4.3, 0.33)
  outer.holes.push(new THREE.Path(inner.getPoints()))
  const frame = add(bus, new THREE.ExtrudeGeometry(outer, { depth: 0.16, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: 0.065, bevelThickness: 0.05, curveSegments: 5 }), trim, 0, 0.97, 0.12)
  frame.castShadow = false
  box(bus, [13.35, 0.10, 0.3], brass, 0, -1.44, 0.32)
  box(bus, [13.3, 0.16, 0.5], panel, 0, -1.58, 0.32)
  box(bus, [0.11, 4.33, 0.2], rubber, -2.15, 0.97, 0.16)
  box(bus, [0.06, 4.33, 0.06], brass, -2.15, 0.97, 0.29)
  box(bus, [14, 0.13, 0.26], brass, 0, 3.48, 0.22)
  box(bus, [28, 0.10, 10.5], panel, 0, 3.82, 4.6)
  box(bus, [24, 0.08, 0.22], rubber, 0, 3.53, 1.28)
  for (const x of [-10.1, -4.9, 0.3, 5.5, 10.7]) {
    box(bus, [1.72, 0.04, 0.22], new THREE.MeshBasicMaterial({ color: '#e1cf9b' }), x, 3.53, 1.43)
  }
  for (let i = 0; i < 16; i++) box(bus, [0.33, 0.018, 0.16], trim, -6.6 + i * 0.87, 3.66, 0.6)
  const rail = new THREE.CylinderGeometry(0.05, 0.05, 23.4, 8)
  add(bus, rail, brass, 0, 3.20, 1.05).rotation.z = Math.PI / 2
  for (const x of [-10.65, -5.8, 0.65, 6, 10.65]) add(bus, new THREE.CylinderGeometry(0.046, 0.046, 0.52, 8), brass, x, 3.46, 1.05)
  // Soft interior reflections and a thin blue frost line, no camera image.
  const glass = new THREE.MeshBasicMaterial({ color: '#d0dfeb', transparent: true, opacity: 0.035, depthWrite: false })
  add(bus, new THREE.PlaneGeometry(12.75, 4.2), glass, 0, 0.97, -0.1)
  const reflection = new THREE.MeshBasicMaterial({ color: '#e6e7cf', transparent: true, opacity: 0.045, depthWrite: false })
  for (const x of [-4.9, 4.6]) {
    const streak = add(bus, new THREE.PlaneGeometry(0.20, 3.2), reflection, x, 1.0, 0)
    streak.rotation.z = -0.28
  }
  const frost = new THREE.MeshBasicMaterial({ color: '#c1d7e3', transparent: true, opacity: 0.17, depthWrite: false })
  box(bus, [12.6, 0.08, 0.01], frost, 0, -1.13, 0.12)
  box(bus, [13, 0.05, 0.03], brass, 0, -2.0, 0.26)
  for (let i = 0; i < 22; i++) add(bus, new THREE.SphereGeometry(0.025, 6, 4), brass, -6.3 + i * 0.6, -1.83, 0.27)
  box(bus, [0.9, 0.055, 0.3], new THREE.MeshBasicMaterial({ color: '#ffe1a2' }), -3.4, 3.70, 1.2)
  const floor = box(bus, [30, 0.2, 12], matte('#405d6b'), 0, -2.80, 4.1)
  floor.receiveShadow = true
  box(bus, [26, 0.018, 2.3], matte('#4f7183'), 0, -2.693, 3.53)
  for (const z of [2.38, 4.68]) box(bus, [26, 0.018, 0.021], matte('#7d99a3'), 0, -2.682, z)

  const seatPattern = document.createElement('canvas')
  seatPattern.width = seatPattern.height = 64
  const cloth = seatPattern.getContext('2d')!
  cloth.fillStyle = '#396b9e'
  cloth.fillRect(0, 0, 64, 64)
  for (let row = 0; row < 8; row++) for (let column = 0; column < 8; column++) {
    const x = column * 8 + (row % 2) * 3, y = row * 8
    cloth.fillStyle = (row + column) % 3 ? '#79a8ca' : '#acc6df'
    cloth.fillRect(x, y, 3, 1)
    cloth.fillRect(x + 1, y + 1, 1, 2)
  }
  const upholstery = new THREE.CanvasTexture(seatPattern)
  upholstery.colorSpace = THREE.SRGBColorSpace
  upholstery.magFilter = THREE.NearestFilter
  fabric.map = upholstery
  fabric.emissiveMap = upholstery
  const backShape = new THREE.ExtrudeGeometry(roundedRect(0.99, 1.74, 0.22), { depth: 0.13, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.033, bevelSegments: 1, curveSegments: 5 })
  function makeSeat() {
    const seat = new THREE.Group()
    const back = add(seat, backShape, seatEdge, 0, 0.83, -0.43)
    back.rotation.x = -0.16
    const cushion = box(seat, [0.86, 1.40, 0.075], fabric, 0, 0.77, -0.24)
    cushion.rotation.x = -0.16
    back.name = cushion.name = 'backrest'
    box(seat, [0.89, 0.19, 0.98], seatEdge, 0, -0.10, 0.12).name = 'seat-base'
    box(seat, [0.84, 0.12, 0.9], fabric, 0, 0.01, 0.12).name = 'seat-pad'
    box(seat, [0.23, 1.15, 0.33], trim, 0, -0.66, -0.1)
    box(seat, [0.39, 0.08, 0.52], rubber, 0, -1.21, -0.08)
    const handle = add(seat, new THREE.TorusGeometry(0.23, 0.039, 5, 12, Math.PI), trim, 0, 1.59, -0.56)
    handle.scale.y = 0.53
    handle.name = 'seat-handle'
    box(seat, [0.41, 0.08, 0.025], panel, 0, 0.84, -0.49).name = 'seat-trim'
    return seat
  }
  const seating = new THREE.Group()
  seating.name = 'passenger-seats'
  bus.add(seating)
  for (const x of [-4.0, -1.48, 1.04, 3.56, 6.08, -6.52, 8.60, -9.04, 11.12]) {
    for (const z of [0.81, 1.91]) {
      const seat = makeSeat()
      seat.rotation.y = -Math.PI / 2
      seat.position.set(x, -1.53, z)
      seating.add(seat)
    }
  }
  const mutedLeather = matte('#65433e'), canvasBag = matte('#c07753'), oliveBag = matte('#788450')
  const buckle = matte('#d3b483'), coatCloth = matte('#a87891'), suitcaseShell = matte('#a89a76')
  function pack(color: THREE.Material) {
    const bag = new THREE.Group()
    const shell = new THREE.ExtrudeGeometry(roundedRect(0.65, 0.81, 0.19), { depth: 0.18, bevelEnabled: true, bevelSize: 0.048, bevelThickness: 0.045, bevelSegments: 1, curveSegments: 4 })
    add(bag, shell, color, 0, 0.41, -0.12)
    add(bag, new THREE.ExtrudeGeometry(roundedRect(0.47, 0.31, 0.09), { depth: 0.05, bevelEnabled: false, curveSegments: 4 }), color, 0, 0.28, 0.10)
    box(bag, [0.43, 0.021, 0.025], buckle, 0, 0.405, 0.156)
    for (const x of [-0.20, 0.20]) {
      box(bag, [0.052, 0.54, 0.041], mutedLeather, x, 0.44, 0.165)
      box(bag, [0.07, 0.055, 0.042], buckle, x, 0.35, 0.18)
    }
    const handle = add(bag, new THREE.TorusGeometry(0.125, 0.023, 5, 10, Math.PI), mutedLeather, 0, 0.795, -0.01)
    handle.scale.y = 0.58
    const tag = box(bag, [0.13, 0.10, 0.016], buckle, 0.085, 0.52, 0.13)
    tag.rotation.z = -0.15
    return bag
  }
  for (const [index, color, angle] of [[3, canvasBag, 0.56], [8, oliveBag, -0.23]] as const) {
    const bag = pack(color)
    bag.name = 'backpack'
    bag.rotation.set(-0.12, angle, 0.05)
    placeOnCushion(seating.children[index]!, bag)
  }
  const suitcase = new THREE.Group()
  suitcase.name = 'suitcase'
  const suitcaseShape = new THREE.ExtrudeGeometry(roundedRect(0.77, 0.56, 0.10), { depth: 0.33, bevelEnabled: true, bevelSize: 0.04, bevelSegments: 1, curveSegments: 4 })
  add(suitcase, suitcaseShape, suitcaseShell, 0, 0.33, -0.15)
  for (const x of [-0.26, 0.26]) {
    box(suitcase, [0.06, 0.51, 0.027], mutedLeather, x, 0.34, 0.21)
    box(suitcase, [0.081, 0.064, 0.028], buckle, x, 0.47, 0.224)
  }
  add(suitcase, new THREE.TorusGeometry(0.14, 0.029, 5, 10, Math.PI), mutedLeather, 0, 0.62, 0.01)
  suitcase.rotation.y = -0.57
  placeOnCushion(seating.children[7]!, suitcase)

  const coat = new THREE.Group()
  coat.name = 'coat'
  const fold = new THREE.IcosahedronGeometry(1, 2)
  add(coat, fold, coatCloth, 0.03, 0.13, 0.10).scale.set(0.37, 0.14, 0.39)
  add(coat, fold, coatCloth, 0.10, 0.31, -0.16).scale.set(0.32, 0.33, 0.12)
  add(coat, fold, coatCloth, 0.29, 0.04, 0.40).scale.set(0.14, 0.12, 0.28)
  const trimFold = add(coat, fold, matte('#c697a0'), -0.07, 0.24, 0.21)
  trimFold.scale.set(0.25, 0.05, 0.15)
  trimFold.rotation.y = 0.58
  coat.rotation.y = 0.16
  placeOnCushion(seating.children[6]!, coat)

  // One continuous strip curls over the headrest and hangs down both faces.
  const scarf = new THREE.Group()
  scarf.name = 'checkered-scarf'
  const plaid = document.createElement('canvas')
  plaid.width = plaid.height = 96
  const weave = plaid.getContext('2d')!
  weave.fillStyle = '#b15a50'
  weave.fillRect(0, 0, 96, 96)
  weave.fillStyle = '#315867b5'
  weave.fillRect(17, 0, 31, 96)
  weave.fillRect(0, 17, 96, 31)
  weave.fillStyle = '#ebc593'
  for (const offset of [5, 53, 56, 84]) {
    weave.fillRect(offset, 0, 2, 96)
    weave.fillRect(0, offset, 96, 2)
  }
  weave.fillStyle = '#f7d8ad15'
  for (let thread = 0; thread < 96; thread += 3) weave.fillRect(0, thread, 96, 1)
  const plaidTexture = new THREE.CanvasTexture(plaid)
  plaidTexture.colorSpace = THREE.SRGBColorSpace
  plaidTexture.wrapS = plaidTexture.wrapT = THREE.RepeatWrapping
  plaidTexture.magFilter = THREE.NearestFilter
  const plaidMaterial = matte('#ffffff')
  plaidMaterial.map = plaidMaterial.emissiveMap = plaidTexture
  plaidMaterial.side = THREE.DoubleSide
  const drape = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.055, 1.09, -0.67),
    new THREE.Vector3(0.035, 1.52, -0.65),
    new THREE.Vector3(0.020, 1.74, -0.55),
    new THREE.Vector3(0.030, 1.64, -0.32),
    new THREE.Vector3(0.071, 1.30, -0.26),
    new THREE.Vector3(0.130, 0.73, -0.16),
  ])
  const scarfSeat = seating.children[5]!
  const clearBackrest = makeScarfClearance(scarfSeat)
  function scarfPoint(center: THREE.Vector3, u: number, t: number) {
    const ripple = Math.sin(u * Math.PI * 4 + t * 5)
    return clearBackrest(new THREE.Vector3(center.x + (u - 0.5) * 0.48, center.y + ripple * 0.020, center.z + ripple * 0.034))
  }
  const widthSteps = 8, lengthSteps = 48
  const clothPosition: number[] = [], clothUv: number[] = [], clothIndex: number[] = []
  for (let row = 0; row <= lengthSteps; row++) {
    const t = row / lengthSteps
    const center = drape.getPointAt(t)
    for (let column = 0; column <= widthSteps; column++) {
      const u = column / widthSteps
      const point = scarfPoint(center, u, t)
      clothPosition.push(point.x, point.y, point.z)
      clothUv.push(u * 1.65, t * 5.2)
      if (row && column) {
        const d = row * (widthSteps + 1) + column, c = d - 1, b = d - widthSteps - 1, a = b - 1
        clothIndex.push(a, b, c, b, d, c)
      }
    }
  }
  const clothGeometry = new THREE.BufferGeometry()
  clothGeometry.setAttribute('position', new THREE.Float32BufferAttribute(clothPosition, 3))
  clothGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(clothUv, 2))
  clothGeometry.setIndex(clothIndex)
  clothGeometry.computeVertexNormals()
  add(scarf, clothGeometry, plaidMaterial, 0, 0, 0)
  const fringe = [matte('#edc9a2'), matte('#ad655a'), matte('#4d7280')]
  const up = new THREE.Vector3(0, 1, 0)
  for (const t of [0, 1]) {
    const hem = drape.getPointAt(t)
    for (let i = 0; i < 14; i++) {
      const u = i / 13
      const top = scarfPoint(hem, u, t)
      const tip = clearBackrest(top.clone().add(new THREE.Vector3((u - 0.5) * 0.032, -0.085 - (i % 4) * 0.013, 0)))
      const thread = top.clone().sub(tip)
      const middle = top.lerp(tip, 0.5)
      const tassel = add(scarf, new THREE.CylinderGeometry(0.006, 0.004, thread.length(), 4), fringe[i % 3]!, middle.x, middle.y, middle.z)
      tassel.quaternion.setFromUnitVectors(up, thread.normalize())
    }
  }
  scarfSeat.add(scarf)
  const windowSeat = seating.children[4]!
  for (const part of windowSeat.children) {
    if (part.name !== 'seat-pad' && part.name !== 'seat-base') continue
    // Extend the seat pan under the hips while leaving the backrest fixed.
    part.position.z += 0.105
    part.scale.z = 1.25
  }
  const passenger = makePassenger()
  passenger.root.name = 'passenger'
  passenger.root.rotation.y = -Math.PI / 2
  passenger.root.scale.setScalar(1.89)
  const seatedX = 0.64
  passenger.root.position.set(seatedX, -2.615, 1.08)
  bus.add(passenger.root)
  bus.updateMatrixWorld(true)
  const rear = new THREE.Box3()
  const front = new THREE.Box3()
  for (const row of [4, 5]) {
    for (const part of backrestParts(seating.children[row]!)) rear.expandByObject(part, true)
  }
  for (const row of [2, 3]) {
    for (const part of backrestParts(seating.children[row]!)) front.expandByObject(part, true)
  }
  const occupiedSpace = new THREE.Box3()
  function keepSeatClear() {
    passenger.root.position.x = seatedX
    passenger.root.position.z = 1.08
    passenger.root.updateWorldMatrix(true, true)
    occupiedSpace.makeEmpty()
    for (const part of passenger.protectedParts) {
      if (part.visible) occupiedSpace.expandByObject(part, true)
    }
    const clearance = 0.035
    const forwardLimit = front.max.x + clearance - occupiedSpace.min.x
    const rearLimit = rear.min.x - clearance - occupiedSpace.max.x
    const slide = Math.min(rearLimit, Math.max(forwardLimit, 0))
    // Keep the animated trouser legs and shoes inside the cabin, clear of the window sill.
    const legs = new THREE.Box3()
    for (const part of passenger.lowerLegs) legs.expandByObject(part, true)
    passenger.root.position.z += Math.max(0, 0.57 - legs.min.z)
    if (slide !== 0) {
      passenger.root.position.x += slide
      passenger.root.updateWorldMatrix(false, true)
    }
  }
  const ray = new THREE.Raycaster()
  const rayPoint = new THREE.Vector2()
  function pickReaction(x: number, y: number): PassengerReaction | undefined {
    ray.setFromCamera(rayPoint.set(x * 2 - 1, 1 - y * 2), camera)
    for (const hit of ray.intersectObjects([seating, passenger.root], true)) {
      let object: THREE.Object3D | null = hit.object
      let reaction: PassengerReaction | undefined
      let visible = true
      while (object && object !== bus) {
        if (!object.visible) { visible = false; break }
        reaction ??= object.userData.reaction as PassengerReaction | undefined
        object = object.parent
      }
      if (!visible) continue
      return reaction
    }
  }

  const bubble = document.createElement('span')
  bubble.className = 'passenger-bubble'
  bubble.textContent = '#$%#^!'
  bubble.hidden = true
  bubble.setAttribute('role', 'status')
  document.querySelector('#app')!.append(bubble)
  const bubblePoint = new THREE.Vector3()
  let viewportWidth = 1, viewportHeight = 1
  function showBubble(strength: number) {
    bubble.hidden = strength <= 0.01
    if (bubble.hidden) return
    bubblePoint.set(-0.06, 0.58, 0.09)
    passenger.head.localToWorld(bubblePoint)
    bubblePoint.project(camera)
    const x = THREE.MathUtils.clamp((bubblePoint.x * 0.5 + 0.5) * viewportWidth, 58, viewportWidth - 58)
    const y = (0.5 - bubblePoint.y * 0.5) * viewportHeight
    bubble.style.transform = `translate3d(${x}px,${Math.max(50, y)}px,0) translate(-52%,-100%) scale(${0.84 + strength * 0.16})`
    bubble.style.opacity = String(strength)
  }

  const notes = new THREE.Group()
  notes.name = 'music-notes'
  bus.add(notes)
  const noteMaterial = new THREE.MeshBasicMaterial({ color: '#f2dcaa', transparent: true, opacity: 0.65 })
  for (let i = 0; i < 3; i++) {
    const note = new THREE.Group()
    const dot = add(note, new THREE.SphereGeometry(0.043, 6, 4), noteMaterial, 0, 0, 0)
    dot.scale.set(1.2, 0.7, 0.5)
    box(note, [0.018, 0.17, 0.014], noteMaterial, 0.042, 0.08, 0)
    const flag = box(note, [0.07, 0.022, 0.014], noteMaterial, 0.07, 0.15, 0)
    flag.rotation.z = -0.3
    notes.add(note)
  }
  notes.position.set(0.10, 0.42, 0.92)
  const view = new THREE.Vector2()
  const aim = new THREE.Vector2()
  const focus = new THREE.Vector3()
  let portrait = false
  function placeCamera(time: number) {
    camera.position.set((portrait ? 0.20 : -0.6) + view.x * (portrait ? 3.0 : 3.85), 0.49 + view.y * 0.64, (portrait ? 7.5 : 7.9) + Math.abs(view.x) * 0.14)
    focus.set((portrait ? 0.34 : 0.45) + view.x * (portrait ? 2.35 : 2.5), 0.12 + view.y * 1.26, 0)
    camera.lookAt(focus)
    camera.rotateZ(Math.sin(time * 0.7) * 0.0018)
    camera.updateMatrixWorld(true)
  }
  function resize(width: number, height: number) {
    viewportWidth = width
    viewportHeight = height
    camera.aspect = width / height
    portrait = camera.aspect < 0.77
    camera.fov = portrait ? 65 : 53
    camera.updateProjectionMatrix()
    placeCamera(0)
  }
  let previousTime = 0
  return {
    scene, camera, resize, pickReaction, react: passenger.react,
    moveView(dx: number, dy: number) {
      aim.x = THREE.MathUtils.clamp(aim.x - dx / (viewportWidth * 0.43), -1, 1)
      aim.y = THREE.MathUtils.clamp(aim.y + dy / (viewportHeight * 0.56), -1, 1)
    },
    resetView() { aim.set(0, 0) },
    hideBubble() { bubble.hidden = true },
    animate(time: number, music: MusicPlayback, liveSpectrum?: Spectrum) {
      const dt = Math.max(0, Math.min(0.05, time - previousTime))
      previousTime = time
      const rhythm = icelandRhythm(music.time)
      const irritation = passenger.animate(time, music, rhythm)
      notes.visible = music.playing && irritation < 0.1
      bus.position.y = Math.sin(time * 6.1) * 0.007 + Math.sin(time * 2.7) * 0.006
      view.lerp(aim, 1 - Math.exp(-dt * 13))
      placeCamera(time)
      const beat = 0.47 + Math.pow(Math.max(0, Math.sin(rhythm.beats * Math.PI * 2)), 2) * 0.53
      const fallback = { bass: beat * rhythm.energy, mid: rhythm.energy * 0.58, treble: rhythm.energy * (0.25 + beat * 0.30) }
      landscape.advance(dt, music.playing ? (liveSpectrum ?? fallback) : { bass: 0, mid: 0, treble: 0 })
      keepSeatClear()
      showBubble(irritation)
      notes.children.forEach((note, i) => {
        const phase = (rhythm.beats / 4 + i / 3) % 1
        note.position.set(phase * -0.47 - i * 0.06, phase * 0.68, 0)
        note.scale.setScalar(Math.sin(phase * Math.PI) * (0.45 + 0.35 * rhythm.energy))
        note.rotation.z = Math.sin(time + i) * 0.13
      })
    },
  }
}
