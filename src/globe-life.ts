import * as THREE from 'three'
import { geographic, isLand, RADIUS } from './earth'
import { makeGlobeLandmarks } from './globe-landmarks'

const Y = new THREE.Vector3(0, 1, 0)
const material = (color: string) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.92 })
const faceted = new THREE.IcosahedronGeometry(1, 0)
const crownGeometry = new THREE.IcosahedronGeometry(1, 1)
const stalkGeometry = new THREE.CylinderGeometry(0.72, 1, 1, 6)
const coneGeometry = new THREE.ConeGeometry(1, 1, 7)

function plantLife(parent: THREE.Object3D, keepClear: readonly THREE.Vector3[]) {
  const garden = new THREE.Group()
  garden.name = 'terrestrial-plants'
  parent.add(garden)
  let seed = 50947
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const patches = [
    { lat: 49, lon: 18, spread: 19, trees: 12, flowers: 14, kind: 'pine' },
    { lat: 41, lon: 4, spread: 10, trees: 6, flowers: 9, kind: 'broadleaf' },
    { lat: 56, lon: 80, spread: 27, trees: 14, flowers: 7, kind: 'pine' },
    { lat: 34, lon: 113, spread: 19, trees: 10, flowers: 13, kind: 'blossom' },
    { lat: 12, lon: 75, spread: 12, trees: 7, flowers: 7, kind: 'palm' },
    { lat: -2, lon: 25, spread: 23, trees: 14, flowers: 14, kind: 'acacia' },
    { lat: -18, lon: 31, spread: 12, trees: 8, flowers: 10, kind: 'broadleaf' },
    { lat: -25, lon: 138, spread: 15, trees: 0, flowers: 9, kind: 'acacia' },
    { lat: 46, lon: -110, spread: 27, trees: 17, flowers: 14, kind: 'pine' },
    { lat: 31, lon: -93, spread: 16, trees: 8, flowers: 9, kind: 'broadleaf' },
    { lat: -10, lon: -60, spread: 17, trees: 13, flowers: 12, kind: 'palm' },
    { lat: -29, lon: -59, spread: 14, trees: 9, flowers: 9, kind: 'blossom' },
  ]
  const batches = new Map<THREE.BufferGeometry, { color: THREE.Color; matrix: THREE.Matrix4 }[]>()
  const occupied: THREE.Vector3[] = []
  const base = new THREE.Object3D(), piece = new THREE.Object3D(), pose = new THREE.Matrix4()
  const out = new THREE.Vector3()
  function add(geometry: THREE.BufferGeometry, color: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) {
    piece.position.set(x, y, z)
    piece.scale.set(sx, sy, sz)
    piece.rotation.set(rx, ry, rz)
    piece.updateMatrix()
    let batch = batches.get(geometry)
    if (!batch) batches.set(geometry, batch = [])
    batch.push({ color: new THREE.Color(color), matrix: pose.clone().multiply(piece.matrix) })
  }
  function plant(kind: string, index: number) {
    const greens = ['#71b638', '#96cb36', '#46a553', '#b1cf4a']
    const leaf = greens[index % greens.length]!
    if (kind === 'flowers') {
      const petals = ['#ff92af', '#ffdc46', '#93cfff', '#fff9eb'][index % 4]!
      add(stalkGeometry, '#5e8a49', 0, 0.030, 0, 0.008, 0.066, 0.008)
      add(faceted, '#76a854', 0.019, 0.037, 0, 0.026, 0.009, 0.009, 0, 0, 0.28)
      add(faceted, '#e8a750', 0, 0.070, 0, 0.016, 0.013, 0.016)
      const petalCount = index % 3 === 0 ? 8 : 5
      for (let i = 0; i < petalCount; i++) {
        const angle = i * Math.PI * 2 / petalCount
        add(crownGeometry, petals, Math.sin(angle) * 0.021, 0.070, Math.cos(angle) * 0.021, petalCount === 8 ? 0.012 : 0.018, 0.011, 0.023, 0, angle)
      }
      return
    }
    if (kind === 'pine') {
      add(stalkGeometry, '#846342', 0, 0.061, 0, 0.020, 0.137, 0.020)
      add(coneGeometry, '#408851', 0, 0.142, 0, 0.100, 0.144, 0.100)
      add(coneGeometry, leaf, 0, 0.207, 0, 0.076, 0.144, 0.076, 0, 0.2)
      return
    }
    if (kind === 'palm') {
      add(stalkGeometry, '#a78051', 0.020, 0.104, 0, 0.019, 0.221, 0.020, 0, 0, -0.18)
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3
        add(faceted, i % 2 ? '#679b48' : '#3e9a62', 0.043 + Math.sin(angle) * 0.046, 0.219, Math.cos(angle) * 0.046,
          0.029, 0.018, 0.093, -0.32, angle)
      }
      return
    }
    if (kind === 'broadleaf' && index % 3 === 0) {
      add(stalkGeometry, '#976838', 0, 0.08, 0, 0.021, 0.17, 0.021)
      add(crownGeometry, leaf, 0, 0.195, 0, 0.069, 0.132, 0.072)
      return
    }
    const blossom = kind === 'blossom'
    const wide = kind === 'acacia'
    add(stalkGeometry, '#8c6547', 0, 0.075, 0, 0.019, 0.162, 0.019)
    add(stalkGeometry, '#946e4b', -0.036, 0.120, 0, 0.012, 0.105, 0.012, 0, 0, 0.62)
    add(crownGeometry, blossom ? '#d792b4' : leaf, 0.029, 0.190, 0.006, wide ? 0.119 : 0.089, wide ? 0.049 : 0.083, 0.078, 0, 0.35)
    add(crownGeometry, blossom ? '#f4bbd0' : '#92c949', -0.053, 0.171, 0.028, 0.071, 0.054, 0.059)
    if (!wide) add(crownGeometry, blossom ? '#e8a9c2' : leaf, 0.015, 0.228, -0.036, 0.072, 0.052, 0.059)
  }

  for (const patch of patches) {
    for (const [kind, count] of [[patch.kind, patch.trees], ['flowers', patch.flowers]] as const) {
      let planted = 0
      for (let attempt = 0; planted < count && attempt < count * 9; attempt++) {
        const angle = random() * Math.PI * 2, range = Math.sqrt(random()) * patch.spread
        const lat = patch.lat + Math.sin(angle) * range * 0.6
        const lon = patch.lon + Math.cos(angle) * range
        if (!isLand(lat, lon) || !isLand(lat + 1.25, lon) || !isLand(lat - 1.25, lon)
          || !isLand(lat, lon - 1.25) || !isLand(lat, lon + 1.25)) continue
        const radial = geographic(lat, lon, 1)
        if (keepClear.some(pin => pin.dot(radial) > 0.9957)) continue
        if (occupied.some(other => other.dot(radial) > 0.9989)) continue
        occupied.push(radial)
        base.position.copy(radial).multiplyScalar(RADIUS + 0.015)
        base.quaternion.setFromUnitVectors(Y, radial)
        base.rotateY(random() * Math.PI * 2)
        const scale = kind === 'flowers' ? 0.96 + random() * 1.1 : 0.68 + random() ** 2 * 1.20
        base.scale.setScalar(scale)
        base.updateMatrix()
        pose.copy(base.matrix)
        plant(kind, occupied.length)
        if (kind === 'flowers') {
          out.set(0.075, 0, 0.031)
          pose.multiply(new THREE.Matrix4().makeTranslation(out.x, out.y, out.z))
          plant(kind, occupied.length + 1)
        }
        planted++
      }
    }
  }
  const surfaces = material('#ffffff')
  for (const [geometry, poses] of batches) {
    const batch = new THREE.InstancedMesh(geometry, surfaces, poses.length)
    poses.forEach(({ matrix, color }, index) => {
      batch.setMatrixAt(index, matrix)
      batch.setColorAt(index, color)
    })
    batch.castShadow = batch.receiveShadow = true
    batch.computeBoundingSphere()
    garden.add(batch)
  }
}

type Point = [number, number, number]
function part(parent: THREE.Object3D, geometry: THREE.BufferGeometry, surface: THREE.Material, point: Point, scale: Point) {
  const object = new THREE.Mesh(geometry, surface)
  object.position.set(...point)
  object.scale.set(...scale)
  parent.add(object)
  return object
}

function panel(parent: THREE.Object3D, points: Point[], color: string) {
  const geometry = new THREE.BufferGeometry()
  const positions: number[] = []
  for (let i = 1; i < points.length - 1; i++) positions.push(...points[0]!, ...points[i]!, ...points[i + 1]!)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  const surface = material(color)
  surface.side = THREE.DoubleSide
  const object = new THREE.Mesh(geometry, surface)
  parent.add(object)
  return object
}

function dolphin() {
  const root = new THREE.Group()
  root.name = 'dolphin'
  const blue = material('#5faeca'), pale = material('#c6e6df'), eye = material('#1c2d43')
  part(root, crownGeometry, blue, [0, 0.018, 0], [0.087, 0.078, 0.205])
  part(root, faceted, pale, [0, -0.025, 0.051], [0.074, 0.041, 0.155])
  part(root, crownGeometry, blue, [0, 0.021, 0.114], [0.084, 0.067, 0.116])
  part(root, faceted, blue, [0, 0.001, 0.235], [0.045, 0.024, 0.067])
  part(root, faceted, blue, [0, -0.012, -0.167], [0.040, 0.038, 0.134])
  panel(root, [[0, 0.066, 0.066], [0, 0.175, -0.038], [0, 0.111, -0.092], [0, 0.052, -0.107]], '#468ba6')
  for (const sign of [-1, 1]) {
    part(root, faceted, eye, [sign * 0.076, 0.036, 0.148], [0.015, 0.016, 0.014])
    panel(root, [[sign * 0.048, -0.014, 0.082], [sign * 0.150, -0.057, -0.041], [sign * 0.093, -0.054, -0.089], [sign * 0.038, -0.024, -0.038]], '#4b99b7')
  }
  const tail = new THREE.Group()
  tail.position.set(0, -0.017, -0.247)
  root.add(tail)
  panel(tail, [[0, 0, 0.025], [0.127, 0.032, -0.060], [0.024, 0.001, -0.076], [0, 0, -0.051], [-0.024, 0.001, -0.076], [-0.127, 0.032, -0.060]],
    '#60b5cd')
  return { root, tail }
}

function airplane() {
  const root = new THREE.Group()
  root.name = 'airplane'
  const ivory = material('#fcf3db'), mint = material('#7acccb'), amber = material('#f3a187'), glass = material('#3b627b')
  part(root, crownGeometry, ivory, [0, 0, 0], [0.058, 0.057, 0.248])
  part(root, faceted, glass, [0, 0.031, 0.135], [0.041, 0.034, 0.063])
  part(root, faceted, ivory, [0, -0.002, -0.182], [0.038, 0.036, 0.095])
  for (const sign of [-1, 1]) {
    panel(root, [[0, -0.008, 0.105], [sign * 0.239, -0.018, -0.065], [sign * 0.222, -0.018, -0.102], [0, -0.009, -0.082]], '#a9ded4')
    panel(root, [[0, 0.020, -0.140], [sign * 0.124, 0.032, -0.220], [sign * 0.099, 0.027, -0.245], [0, 0.023, -0.227]], '#c4e1dd')
    part(root, faceted, mint, [sign * 0.099, -0.027, 0.010], [0.023, 0.022, 0.073])
    part(root, faceted, amber, [sign * 0.219, -0.015, -0.075], [0.025, 0.010, 0.019])
  }
  panel(root, [[0, 0.020, -0.128], [0, 0.132, -0.202], [0, 0.121, -0.238], [0, 0.015, -0.240]], '#ee9a80')
  return root
}

export function makeGlobeLife(globe: THREE.Object3D, keepClear: readonly THREE.Vector3[]) {
  const landmarks = makeGlobeLandmarks(globe)
  plantLife(globe, [...keepClear, ...landmarks.anchors])
  const actors = new THREE.Group()
  actors.name = 'globe-wildlife-and-aircraft'
  globe.add(actors)
  const pose = new THREE.Matrix4(), radial = new THREE.Vector3(), forward = new THREE.Vector3(), side = new THREE.Vector3()
  type Track = { from: THREE.Vector3; tangent: THREE.Vector3; arc: number }
  function track(start: [number, number], finish: [number, number]): Track {
    const from = geographic(...start, 1), to = geographic(...finish, 1)
    const arc = from.angleTo(to)
    return { from, tangent: to.clone().addScaledVector(from, -to.dot(from)).normalize(), arc }
  }
  function positionOn(path: Track, progress: number, point: THREE.Vector3) {
    const angle = path.arc * progress
    return point.copy(path.from).multiplyScalar(Math.cos(angle)).addScaledVector(path.tangent, Math.sin(angle))
  }
  function place(root: THREE.Group, path: Track, progress: number, altitude: number) {
    positionOn(path, progress, radial)
    positionOn(path, progress + 0.005, forward)
    forward.addScaledVector(radial, -forward.dot(radial)).normalize()
    side.crossVectors(radial, forward).normalize()
    root.position.copy(radial).multiplyScalar(altitude)
    root.quaternion.setFromRotationMatrix(pose.makeBasis(side, radial, forward))
  }
  const routes = [
    { from: [-10, -18], to: [0, -29], start: 0.5, repeat: 9.5 },
    { from: [-15, 68], to: [-5, 75], start: 2.8, repeat: 10.8 },
    { from: [18, -55], to: [9, -47], start: 2.2, repeat: 10.4 },
    { from: [4, -139], to: [16, -150], start: 0.65, repeat: 9 },
    { from: [-16, 167], to: [-4, 174], start: 1.4, repeat: 10.2 },
    { from: [31, 166], to: [22, 153], start: 3.2, repeat: 11.5 },
  ] as const
  const rippleGeometry = new THREE.RingGeometry(0.60, 0.83, 17)
  rippleGeometry.rotateX(-Math.PI / 2)
  const dolphins = routes.map(route => {
    const model = dolphin()
    const path = track([...route.from], [...route.to])
    const ripples = [0, 1].map(point => {
      const ripple = new THREE.Mesh(rippleGeometry, new THREE.MeshBasicMaterial({
        color: '#c5f0ed', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
      }))
      positionOn(path, point, radial)
      ripple.position.copy(radial).multiplyScalar(RADIUS + 0.012)
      ripple.quaternion.setFromUnitVectors(Y, radial)
      actors.add(ripple)
      return ripple
    })
    actors.add(model.root)
    return { model, path, ripples, start: route.start, repeat: route.repeat }
  })
  const flights = [
    { from: [37, -52], to: [38, 88], start: 0.85, repeat: 12.7 },
    { from: [-26, 112], to: [15, 176], start: 2.4, repeat: 12.3 },
    { from: [-14, -128], to: [41, -65], start: 1.45, repeat: 11.9 },
    { from: [-38, -25], to: [-46, 72], start: 4.7, repeat: 13.3 },
  ] as const
  const planes = flights.map(route => {
    const root = airplane(), path = track([...route.from], [...route.to])
    actors.add(root)
    const positions = new Float32Array(33)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const material = new THREE.LineBasicMaterial({ color: '#c6ddf9', transparent: true, depthWrite: false })
    const trail = new THREE.Line(geometry, material)
    trail.frustumCulled = false
    actors.add(trail)
    return { root, path, trail, start: route.start, repeat: route.repeat }
  })
  const reduction = matchMedia('(prefers-reduced-motion: reduce)')
  const tailPoint = new THREE.Vector3()
  function animate(time: number) {
    landmarks.animate(reduction.matches ? 0 : time)
    for (const { model, path, ripples, start, repeat } of dolphins) {
      const progress = ((time - start) % repeat) / 2.15
      model.root.visible = !reduction.matches && progress >= 0 && progress < 1
      if (model.root.visible) {
        const lift = Math.sin(Math.PI * progress)
        place(model.root, path, progress, RADIUS - 0.111 + lift * 0.264)
        model.root.rotateX(-Math.cos(Math.PI * progress) * 0.53)
        model.root.rotateZ(Math.sin(progress * Math.PI * 2) * 0.15)
        model.tail.rotation.x = Math.sin(progress * Math.PI * 5) * 0.32
      }
      ripples.forEach((ripple, i) => {
        const wake = (progress - (i ? 0.85 : 0.02)) / 0.41
        ripple.visible = !reduction.matches && wake >= 0 && wake < 1
        if (!ripple.visible) return
        ripple.material.opacity = Math.sin(wake * Math.PI) * 0.60
        ripple.scale.setScalar(0.066 + wake * 0.12)
      })
    }
    for (const { root, path, trail, start, repeat } of planes) {
      const progress = ((time - start) % repeat) / 3.65
      root.visible = trail.visible = !reduction.matches && progress >= 0 && progress < 1
      if (!root.visible) continue
      const envelope = THREE.MathUtils.smoothstep(progress, 0, 0.12) * (1 - THREE.MathUtils.smoothstep(progress, 0.89, 1))
      const altitude = RADIUS + 0.75
      place(root, path, progress, altitude)
      root.rotateZ(Math.sin(progress * Math.PI * 1.5) * 0.30)
      root.scale.setScalar(Math.max(0.01, envelope))
      const positions = trail.geometry.getAttribute('position')
      for (let i = 0; i < positions.count; i++) {
        const t = progress - (positions.count - i) / positions.count * (0.23 * envelope + 0.03)
        positionOn(path, t, tailPoint).multiplyScalar(altitude - 0.014)
        positions.setXYZ(i, tailPoint.x, tailPoint.y, tailPoint.z)
      }
      positions.needsUpdate = true
      trail.material.opacity = envelope * 0.42
    }
  }
  return { animate }
}
