import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { geographic, RADIUS } from './earth'

type Point = [number, number, number]

const stone = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide })
const windows = new THREE.MeshBasicMaterial({ vertexColors: true })
const upward = new THREE.Vector3(0, 1, 0)

function buildModel(name: string, design: (model: ReturnType<typeof pieces>) => void) {
  const model = pieces()
  design(model)
  const group = new THREE.Group()
  group.name = name
  for (const [parts, material] of [[model.solid, stone], [model.glazed, windows]] as const) {
    if (!parts.length) continue
    const merged = mergeGeometries(parts)!
    const mesh = new THREE.Mesh(merged, material)
    mesh.receiveShadow = material === stone
    group.add(mesh)
    parts.forEach(geometry => geometry.dispose())
  }
  return group
}

function pieces() {
  const solid: THREE.BufferGeometry[] = [], glazed: THREE.BufferGeometry[] = []
  const direction = new THREE.Vector3(), middle = new THREE.Vector3()
  const color = new THREE.Color()

  function add(geometry: THREE.BufferGeometry, tint: string, position: Point, rotation?: THREE.Quaternion, light = false) {
    const mesh = geometry.index ? geometry.toNonIndexed() : geometry
    if (mesh !== geometry) geometry.dispose()
    mesh.deleteAttribute('uv')
    if (rotation) mesh.applyQuaternion(rotation)
    mesh.translate(...position)
    color.set(tint)
    const surface = new Float32Array(mesh.getAttribute('position').count * 3)
    for (let i = 0; i < surface.length; i += 3) {
      surface[i] = color.r
      surface[i + 1] = color.g
      surface[i + 2] = color.b
    }
    mesh.setAttribute('color', new THREE.BufferAttribute(surface, 3))
    const collection = light ? glazed : solid
    collection.push(mesh)
  }

  function box(size: Point, position: Point, color: string, light = false) {
    add(new THREE.BoxGeometry(...size), color, position, undefined, light)
  }

  function cylinder(top: number, bottom: number, height: number, position: Point, color: string, sides = 8) {
    const rotation = sides === 4 ? new THREE.Quaternion().setFromAxisAngle(upward, Math.PI / 4) : undefined
    add(new THREE.CylinderGeometry(top, bottom, height, sides), color, position, rotation)
  }

  function beam(from: Point, to: Point, thickness: number, color: string) {
    direction.set(...to).sub(middle.set(...from))
    const length = direction.length()
    const rotation = new THREE.Quaternion().setFromUnitVectors(upward, direction.normalize())
    middle.set(...from).lerp(new THREE.Vector3(...to), 0.5)
    add(new THREE.BoxGeometry(thickness, length, thickness), color, middle.toArray(), rotation)
  }

  function gable(w: number, h: number, depth: number, at: Point, color: string) {
    const section = new THREE.Shape()
    section.moveTo(-w / 2, 0)
    section.lineTo(w / 2, 0)
    section.lineTo(0, h)
    section.closePath()
    const geometry = new THREE.ExtrudeGeometry(section, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2)
    add(geometry, color, at)
  }

  function frontWindows(x: number, y: number, z: number, width: number, rows: number, columns: number, tint: string, spacing = 0.036) {
    for (let floor = 0; floor < rows; floor++) for (let col = 0; col < columns; col++) {
      const windowX = x + (col - (columns - 1) / 2) * width / columns
      box([width / columns * 0.49, 0.013, 0.004], [windowX, y + floor * spacing, z], tint, true)
    }
  }

  function house(x: number, z: number, w: number, h: number, d: number, wall: string, roof: string) {
    box([w, h, d], [x, h / 2 + 0.018, z], wall)
    gable(w * 1.16, w * 0.35, d * 1.13, [x, h + 0.018, z], roof)
    frontWindows(x, h * 0.63 + 0.018, z + d / 2 + 0.002, w * 0.76, 1, 2, '#ffe29f')
  }

  return { add, box, cylinder, beam, gable, frontWindows, house, solid, glazed }
}

type Model = ReturnType<typeof pieces>

function london(model: Model) {
  const { add, beam, box, cylinder, frontWindows } = model
  box([0.40, 0.028, 0.24], [0, 0.014, -0.020], '#a3a28f')
  box([0.242, 0.120, 0.126], [-0.072, 0.075, -0.046], '#b79c70')
  box([0.254, 0.022, 0.132], [-0.072, 0.141, -0.046], '#8c8066')
  frontWindows(-0.072, 0.056, 0.020, 0.207, 2, 6, '#fbe1a9')
  for (const x of [-0.173, -0.087, 0.028]) {
    cylinder(0.002, 0.029, 0.044, [x, 0.174, 0.011], '#7d7761', 4)
  }
  const x = 0.102, z = 0.045
  box([0.097, 0.292, 0.096], [x, 0.160, z], '#c4a478')
  box([0.112, 0.074, 0.112], [x, 0.329, z], '#a48b6a')
  box([0.100, 0.039, 0.097], [x, 0.385, z], '#b69c70')
  cylinder(0.006, 0.066, 0.090, [x, 0.443, z], '#5b6261', 4)
  cylinder(0.002, 0.008, 0.050, [x, 0.511, z], '#d6af63', 6)
  frontWindows(x, 0.143, z + 0.050, 0.054, 4, 1, '#e8c693')
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2
    const centre: Point = [x + Math.sin(angle) * 0.057, 0.330, z + Math.cos(angle) * 0.057]
    const turn = new THREE.Quaternion().setFromAxisAngle(upward, angle)
    add(new THREE.CircleGeometry(0.028, 12), '#fef0c8', centre, turn, true)
    beam(centre, [centre[0], centre[1] + 0.017, centre[2] + Math.cos(angle) * 0.002], 0.004, '#504b41')
    beam(centre, [centre[0] + Math.cos(angle) * 0.011, centre[1] - 0.007, centre[2] - Math.sin(angle) * 0.011], 0.004, '#504b41')
  }
}

function lisbon({ box, house }: Model) {
  box([0.38, 0.028, 0.24], [0, 0.013, 0.023], '#cab79b')
  house(-0.118, 0.064, 0.094, 0.123, 0.100, '#f0bf6e', '#b86d59')
  house(-0.014, 0.104, 0.077, 0.084, 0.088, '#f2dfbb', '#ab6655')
  house(0.078, 0.024, 0.109, 0.161, 0.119, '#94b9ba', '#bb6d52')
  house(0.160, -0.059, 0.065, 0.088, 0.085, '#d5a898', '#9f5861')
  house(-0.046, -0.076, 0.126, 0.188, 0.099, '#ddd0af', '#c78263')
}

function oval(model: Model, at: Point, radii: Point, tint: string, tilt = 0) {
  model.add(new THREE.SphereGeometry(1, 12, 8).scale(...radii).rotateZ(tilt), tint, at)
}

function joint(parent: THREE.Group, center: Point, name: string, design: (m: Model) => void) {
  const part = buildModel(name, design)
  const pivot = new THREE.Group()
  pivot.position.set(...center)
  part.position.copy(pivot.position).negate()
  pivot.add(part)
  parent.add(pivot)
  return pivot
}

function koala() {
  const bark = '#977653', fur = '#a9adb9', cream = '#f3e3d6'
  const group = new THREE.Group()
  group.name = 'Sleeping koala'
  const tree = buildModel('Koala tree', m => {
    m.beam([0, 0, 0], [0.07, 0.48, -0.035], 0.063, bark)
    m.beam([0.023, 0.18, -0.012], [-0.174, 0.129, 0.025], 0.041, bark)
    m.beam([0.048, 0.32, -0.020], [0.186, 0.43, -0.095], 0.035, bark)
    for (const [x, y, z] of [[0.074, 0.50, -0.064], [0.182, 0.45, -0.093], [0.018, 0.46, -0.138]]) {
      oval(m, [x, y, z], [0.095, 0.060, 0.077], x > 0.1 ? '#89ad78' : '#658f6c')
    }
  })
  tree.scale.setScalar(0.6)
  group.add(tree)
  // The fork carries the hips. Keep the gripping paws fixed while the chest moves.
  const grip = new THREE.Group()
  grip.scale.copy(tree.scale)
  group.add(grip)
  grip.add(buildModel('Koala paws around trunk', m => {
    for (const z of [-0.054, 0.055]) {
      m.beam([-0.089, 0.212, z + 0.036], [0.026, 0.176, z - 0.009], 0.032, fur)
      oval(m, [0.040, 0.175, z - 0.01], [0.041, 0.031, 0.028], fur)
      m.beam([-0.077, 0.284, z + 0.039], [0.057, 0.301, z - 0.019], 0.028, fur)
      oval(m, [0.067, 0.302, z - 0.019], [0.037, 0.03, 0.029], fur)
    }
  }))
  const sleeper = buildModel('Curled sleeping koala', m => {
    oval(m, [0, 0, 0], [0.093, 0.105, 0.085], fur, -0.22)
    oval(m, [0.042, 0, 0.048], [0.056, 0.075, 0.041], cream)
  })
  sleeper.position.set(-0.091, 0.243, 0.035)
  grip.add(sleeper)
  const head = buildModel('Koala face', m => {
    oval(m, [0, 0, 0], [0.123, 0.106, 0.094], fur)
    for (const side of [-1, 1]) {
      oval(m, [side * 0.118, 0.047, 0], [0.061, 0.060, 0.042], fur)
      oval(m, [side * 0.123, 0.048, 0.031], [0.042, 0.041, 0.017], cream)
      oval(m, [side * 0.072, -0.022, 0.072], [0.023, 0.012, 0.013], '#dbaca8')
      oval(m, [side * 0.024, -0.031, 0.082], [0.035, 0.024, 0.018], cream)
      const x = side * 0.053
      m.beam([x - 0.019, 0.019, 0.084], [x, 0.011, 0.089], 0.009, '#463f46')
      m.beam([x, 0.011, 0.089], [x + 0.018, 0.019, 0.084], 0.009, '#463f46')
    }
    oval(m, [0, -0.006, 0.099], [0.022, 0.030, 0.017], '#403a41')
  })
  head.position.set(-0.012, 0.125, 0.032)
  head.rotation.set(-1.04, 0, -0.22)
  sleeper.add(head)
  function animate(time: number) {
    const breath = Math.sin(time * 1.6)
    sleeper.scale.set(1 + breath * 0.015, 1 + breath * 0.027, 1 + breath * 0.025)
  }
  return { group, animate }
}

function puffin() {
  const ink = '#323745', ivory = '#fff3df'
  const group = buildModel('Atlantic puffin', m => {
    for (const z of [-0.035, 0.035]) oval(m, [0.027, 0.043, z], [0.047, 0.013, 0.023], '#e88938')
    oval(m, [0, 0.129, 0], [0.080, 0.105, 0.071], ink, -0.17)
    oval(m, [0.040, 0.131, 0], [0.057, 0.088, 0.065], ivory)
    for (const sign of [-1, 1]) {
      oval(m, [-0.030, 0.139, sign * 0.053], [0.049, 0.079, 0.022], ink, -0.47)
    }
  })
  const head = joint(group, [0.027, 0.203, 0], 'Puffin head', m => {
    oval(m, [0.027, 0.234, 0], [0.080, 0.077, 0.073], ink)
    for (const sign of [-1, 1]) {
      oval(m, [0.044, 0.232, sign * 0.041], [0.059, 0.053, 0.038], ivory)
      oval(m, [0.054, 0.242, sign * 0.078], [0.010, 0.012, 0.005], ink)
    }
    oval(m, [0.105, 0.224, 0], [0.044, 0.038, 0.033], '#eea23e')
    oval(m, [0.132, 0.221, 0], [0.030, 0.028, 0.022], '#e8673f')
  })
  function animate(time: number) {
    head.rotation.y = Math.sin(time * 1.36) * 0.65
    head.rotation.z = Math.sin(time * 2.1) * 0.105
  }
  return { group, animate }
}

function herd(name: string, camel: boolean) {
  const group = new THREE.Group()
  group.name = name
  const necks: THREE.Group[] = []
  const count = camel ? 2 : 3
  for (let i = 0; i < count; i++) {
    const coat = camel ? ['#ce9458', '#e3b97c'][i]! : ['#995b40', '#ce996e', '#695044'][i]!
    const dark = camel ? '#906545' : '#423739'
    const animal = buildModel(camel ? 'dromedary' : 'horse', m => {
      oval(m, [0, 0.151, 0], [0.112, 0.064, 0.052], coat)
      for (const x of [-0.070, 0.067]) for (const z of [-0.03, 0.03]) {
        const foot = x + Math.sign(z) * 0.014
        m.beam([x, 0.15, z], [foot, 0.022, z], 0.021, coat)
        oval(m, [foot + 0.005, 0.019, z], [0.017, 0.012, 0.013], dark)
      }
      if (camel) oval(m, [-0.015, 0.199, 0], [0.048, 0.065, 0.044], coat)
      oval(m, [-0.108, 0.122, 0], [0.015, 0.058, 0.014], dark, -0.27)
    })
    const neck = joint(animal, [0.060, 0.164, 0], 'Neck and head', m => {
      const crown = camel ? 0.285 : 0.265
      oval(m, [0.09, 0.211, 0], [0.033, camel ? 0.104 : 0.077, 0.032], coat, -0.48)
      oval(m, [0.144, crown, 0], [0.049, 0.029, 0.030], coat, -0.19)
      oval(m, [0.173, crown - 0.014, 0], [0.023, 0.020, 0.026], camel ? '#c8976e' : coat)
      for (const sign of [-1, 1]) {
        oval(m, [0.126, crown + 0.029, sign * 0.019], [0.012, camel ? 0.015 : 0.025, 0.009], coat)
        oval(m, [0.149, crown + 0.004, sign * 0.029], [0.006, 0.006, 0.004], dark)
      }
      if (!camel) oval(m, [0.065, 0.217, 0], [0.018, 0.070, 0.033], dark, -0.47)
    })
    necks.push(neck)
    animal.position.set((i - (count - 1) / 2) * 0.17, 0, i % 2 ? -0.088 : 0.084)
    animal.rotation.y = i % 2 ? -0.63 : 0.25
    animal.scale.setScalar(i === 1 ? 0.78 : 1)
    group.add(animal)
  }
  function animate(time: number) {
    necks.forEach((neck, i) => {
      const phase = time * (camel ? 0.85 : 0.65) + i * 2.4
      neck.rotation.y = Math.sin(phase) * (camel ? 0.36 : 0.12)
      neck.rotation.z = camel ? Math.sin(phase * 1.7) * 0.23 : -1.18 * (0.5 + 0.5 * Math.sin(phase)) ** 2
    })
  }
  return { group, animate }
}

function runningMonkey() {
  const fur = '#925e40', pale = '#e7be91'
  const body = buildModel('Balinese macaque', m => {
    oval(m, [0, 0.116, 0], [0.067, 0.044, 0.043], fur, 0.19)
    oval(m, [0.054, 0.177, 0], [0.052, 0.055, 0.047], fur)
    oval(m, [0.081, 0.168, 0], [0.041, 0.035, 0.039], pale)
    for (const s of [-1, 1]) {
      oval(m, [0.034, 0.182, s * 0.047], [0.018, 0.021, 0.010], pale)
      oval(m, [0.091, 0.185, s * 0.031], [0.006, 0.007, 0.005], '#3e3331')
    }
    const tail: Point[] = [[-0.048, 0.123, 0], [-0.106, 0.142, -0.008], [-0.149, 0.195, 0], [-0.193, 0.215, 0.020], [-0.221, 0.197, 0.032]]
    for (let n = 1; n < tail.length; n++) m.beam(tail[n-1]!, tail[n]!, 0.018 - n * 0.002, fur)
  })
  const legs: { leg: THREE.Group; phase: number }[] = []
  for (const front of [-1, 1]) for (const side of [-1, 1]) {
    const leg = buildModel('limb', m => {
      m.beam([0, 0, 0], [-0.015 * front, -0.042, 0], 0.021, fur)
      m.beam([-0.015 * front, -0.042, 0], [0.007, -0.087, 0], 0.016, fur)
      oval(m, [0.013, -0.088, 0], [0.015, 0.008, 0.010], pale)
    })
    leg.position.set(front * 0.040, 0.097, side * 0.031)
    body.add(leg)
    legs.push({leg, phase: front * side})
  }
  function animate(time: number) {
    const t = time * 1.65, stride = time * 10
    body.position.set(0.105 * Math.sin(t), 0.010 + 0.017 * Math.abs(Math.sin(stride)), 0.071 * Math.cos(t))
    body.rotation.y = Math.atan2(0.071 * Math.sin(t), 0.105 * Math.cos(t))
    for (const { leg, phase } of legs) leg.rotation.z = phase * Math.sin(stride) * 0.68
  }
  return { body, animate }
}

export function makeGlobeLandmarks(globe: THREE.Object3D) {
  const neighborhoods = new THREE.Group()
  neighborhoods.name = 'miniature-landmarks'
  globe.add(neighborhoods)
  const monkey = runningMonkey()
  const sleeper = koala(), bird = puffin()
  const camels = herd('Dahab camels', true), horses = herd('Mongolian horses', false)
  const sites = [
    { lat: -25.27, lon: 133.77, turn: Math.PI, scale: 2.05, group: sleeper.group },
    { lat: 51.50, lon: -0.12, turn: -0.32, group: buildModel('Elizabeth Tower', london) },
    { lat: 38.72, lon: -9.14, turn: 0.20, group: buildModel('Lisbon', lisbon) },
    { lat: 64.96, lon: -19.02, turn: 0.55, scale: 1.9, group: bird.group },
    { lat: 28.49, lon: 34.50, turn: -0.42, scale: 1.65, group: camels.group },
    { lat: -8.41, lon: 115.19, turn: 0.28, scale: 1.8, group: new THREE.Group().add(monkey.body) },
    { lat: 46.86, lon: 103.84, turn: -0.27, scale: 1.65, group: horses.group },
  ]
  const basis = new THREE.Matrix4(), forward = new THREE.Vector3(), side = new THREE.Vector3()
  const anchors = sites.map(site => {
    const normal = geographic(site.lat, site.lon, 1)
    forward.copy(upward).addScaledVector(normal, -normal.y).normalize()
    if (site.lat > 0) forward.negate()
    forward.applyAxisAngle(normal, site.turn)
    side.crossVectors(normal, forward).normalize()
    const group = site.group
    group.scale.setScalar(site.scale ?? 1)
    group.position.copy(normal).multiplyScalar(RADIUS - 0.008)
    group.quaternion.setFromRotationMatrix(basis.makeBasis(side, normal, forward))
    neighborhoods.add(group)
    return normal
  })
  const animals = [sleeper, bird, camels, horses, monkey]
  return { anchors, animate(time: number) { for (const animal of animals) animal.animate(time) } }
}
