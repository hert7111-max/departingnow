import * as THREE from 'three'
import type { MusicPlayback } from './playback'
import type { IcelandRhythm } from './iceland-rhythm'

const material = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true })
const softMaterial = (color: string, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness })
const red = material('#e74940'), darkRed = material('#bd3437'), tire = material('#333f4b')
const cream = material('#fff1d5'), metal = material('#c3cbd0'), skin = softMaterial('#cf956d')
const hair = softMaterial('#654232'), blue = material('#395675')
const white = material('#f7edce'), black = material('#303b38')
const rainwear = material('#d5ee22'), reflectiveTape = material('#a5a9a2'), rainwearHem = material('#777d70')
const olive = softMaterial('#707e4c')
const winterSkin = softMaterial('#d4a07d')
const winterEyeHeight = 1
const jacket = softMaterial('#353e51'), chinos = softMaterial('#cbbb92')
const eyelid = softMaterial('#673c32'), eyeWhite = softMaterial('#fff3de', 0.62)
const iris = softMaterial('#594037', 0.47), pupil = softMaterial('#2b232b', 0.30)
const glint = new THREE.MeshBasicMaterial({ color: '#fff4dd' })
const faceMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })

function roundedMaterial(mat: THREE.Material) {
  return mat instanceof THREE.MeshStandardMaterial && !mat.flatShading
}

function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, mat)
  object.position.set(x, y, z)
  object.castShadow = object.receiveShadow = true
  parent.add(object)
  return object
}
function ball(parent: THREE.Object3D, radius: number, mat: THREE.Material, x: number, y: number, z: number, scale?: [number, number, number]) {
  const rounded = roundedMaterial(mat)
  const object = mesh(parent, new THREE.SphereGeometry(radius, rounded ? 24 : 12, rounded ? 16 : 8), mat, x, y, z)
  if (scale) object.scale.set(...scale)
  return object
}
function tube(parent: THREE.Object3D, a: number[], b: number[], radius: number, mat: THREE.Material) {
  const start = new THREE.Vector3(...a as [number, number, number]), end = new THREE.Vector3(...b as [number, number, number])
  const object = mesh(parent, new THREE.CylinderGeometry(radius, radius, start.distanceTo(end), roundedMaterial(mat) ? 14 : 6), mat)
  object.position.copy(start).add(end).multiplyScalar(0.5)
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize())
  return object
}

function stroke(parent: THREE.Object3D, path: [number, number, number][], radius: number, mat: THREE.Material) {
  const curve = new THREE.CatmullRomCurve3(path.map(point => new THREE.Vector3(...point)))
  return mesh(parent, new THREE.TubeGeometry(curve, 16, radius, 6), mat)
}

function parkFaceMaterial() {
  const mat = faceMaterial.clone()
  mat.onBeforeCompile = shader => {
    shader.uniforms.beardTone = { value: new THREE.Color('#3b2418') }
    shader.vertexShader = 'varying vec3 facePoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nfacePoint = position;')
    shader.fragmentShader = 'varying vec3 facePoint;\nuniform vec3 beardTone;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>', `
        #include <color_fragment>
        // Offset the opening toward the moustache to leave a fuller chin and narrow sides.
        vec2 outer = (facePoint.xy - vec2(0., -.119)) / vec2(.099, .068);
        vec2 inner = (facePoint.xy - vec2(0., -.110)) / vec2(.071, .045);
        float outside = length(outer) - 1.;
        float opening = length(inner) - 1.;
        float outerFade = max(.055, .65 * fwidth(outside));
        float innerFade = max(.038, .65 * fwidth(opening));
        float ring = (1. - smoothstep(-outerFade, outerFade, outside))
                   * smoothstep(-innerFade, innerFade, opening);
        float beard = ring * smoothstep(.015,.065,facePoint.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, beardTone, beard);
      `)
  }
  return mat
}

function sculptFace(seated: boolean, vertexBeard: boolean) {
  const geometry = new THREE.SphereGeometry(0.267, seated ? 48 : 64, seated ? 32 : 44)
  const points = geometry.getAttribute('position')
  const tint = new THREE.Color()
  const base = new THREE.Color(seated ? '#d8a481' : '#d7a17a')
  const cheek = new THREE.Color(seated ? '#d5715e' : '#cb795f')
  const warmth = new THREE.Color(seated ? '#c2896c' : '#b9835e')
  const beard = new THREE.Color('#553139')
  const colors: number[] = []
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i), z = points.getZ(i)
    const front = THREE.MathUtils.smoothstep(z, 0.02, 0.20)
    const cheekArea = Math.exp(-(((Math.abs(x) - 0.145) / 0.058) ** 2 + ((y + 0.058) / 0.05) ** 2))
    const jaw = THREE.MathUtils.smoothstep(-y, 0.09, 0.27)
    const nose = Math.exp(-((x / 0.051) ** 2 + ((y + 0.045) / 0.049) ** 2))
    points.setXYZ(i, x * (1 - jaw * 0.075), y * 1.02, z * 0.91 + front * (cheekArea * 0.014 + nose * 0.026))
    tint.copy(base).lerp(warmth, jaw * 0.34).lerp(cheek, front * (cheekArea * (seated ? 0.88 : 0.60) + nose * 0.23))
    if (vertexBeard) {
      const outline = 1 - (x / 0.105) ** 2 - ((y + 0.121) / 0.079) ** 2
      const moustache = THREE.MathUtils.smoothstep(-0.050 - Math.abs(x) * 0.50 - y, -0.009, 0.010)
      const lips = THREE.MathUtils.smoothstep((x / 0.046) ** 2 + ((y + 0.103) / 0.021) ** 2, 0.60, 1.17)
      const coverage = THREE.MathUtils.smoothstep(outline, -0.04, 0.19) * front
      tint.lerp(beard, coverage * moustache * lips * 0.91)
    }
    colors.push(tint.r, tint.g, tint.b)
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  // Average the duplicated normals at the sphere's UV seam.
  const normals = geometry.getAttribute('normal')
  const columns = geometry.parameters.widthSegments + 1
  const normal = new THREE.Vector3()
  const opposite = new THREE.Vector3()
  for (let i = 0; i < points.count; i += columns) {
    const last = i + columns - 1
    normal.fromBufferAttribute(normals, i).add(opposite.fromBufferAttribute(normals, last)).normalize()
    normals.setXYZ(i, normal.x, normal.y, normal.z)
    normals.setXYZ(last, normal.x, normal.y, normal.z)
  }
  return geometry
}

function makeWinterCap(head: THREE.Group) {
  const hat = new THREE.Group()
  hat.name = 'winter-cap'
  head.add(hat)
  const crown = mesh(hat, new THREE.SphereGeometry(0.287, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), olive, -0.075, 1.373, -0.012)
  crown.scale.set(1, 0.69, 0.954)
  const band = mesh(hat, new THREE.CylinderGeometry(0.287, 0.286, 0.027, 32), olive, -0.075, 1.368, -0.012)
  band.scale.z = 0.954
  const stitching = softMaterial('#919368')

  // The visor stays attached along the rim and curves down at its sides.
  const visor = new THREE.PlaneGeometry(1, 1, 32, 5)
  const visorPoints = visor.getAttribute('position')
  const uv = visor.getAttribute('uv')
  const visorEdge: [number, number, number][] = []
  function visorPoint(u: number, reach: number): [number, number, number] {
    const arc = Math.cos(u * Math.PI / 2)
    return [
      -0.075 + u * (0.184 + 0.014 * reach),
      1.388 - u * u * 0.027 - reach * (0.017 + 0.005 * u * u),
      0.181 + arc * 0.062 + reach * (0.022 + Math.pow(arc, 0.68) * 0.161),
    ]
  }
  for (let i = 0; i < visorPoints.count; i++) visorPoints.setXYZ(i, ...visorPoint(uv.getX(i) * 2 - 1, uv.getY(i)))
  visor.computeVertexNormals()
  const visorMaterial = olive.clone()
  visorMaterial.side = THREE.DoubleSide
  mesh(hat, visor, visorMaterial).name = 'cap-visor'
  for (let i = 0; i <= 22; i++) visorEdge.push(visorPoint(i / 11 - 1, 1))
  stroke(hat, visorEdge, 0.007, olive)
  stroke(hat, [[-0.075, 1.388, 0.263], [-0.075, 1.481, 0.216], [-0.075, 1.543, 0.126], [-0.075, 1.571, -0.012], [-0.075, 1.542, -0.154]], 0.003, stitching)

  const wrap = new THREE.PlaneGeometry(1, 1, 48, 12)
  const wrapPoints = wrap.getAttribute('position'), wrapUV = wrap.getAttribute('uv')
  // Continuous fabric around the nape, deep on the sides and open at the face.
  function panelPoint(u: number, drop: number): [number, number, number] {
    const angle = 0.73 + (Math.PI * 2 - 1.46) * u
    const fromFront = Math.min(angle, Math.PI * 2 - angle)
    const buckle = THREE.MathUtils.smoothstep(fromFront, 0.73, 1.14)
    const nape = THREE.MathUtils.smoothstep(fromFront, 1.67, 2.7)
    const bottom = 1.360 - buckle * (0.286 - 0.083 * nape)
    const y = THREE.MathUtils.lerp(1.375, bottom, drop)
    const contour = Math.sqrt(Math.max(0.42, 1 - ((y - 1.230) / 0.313) ** 2))
    const lateral = THREE.MathUtils.lerp(0.288, 0.302 * contour + 0.013, drop)
    const depth = THREE.MathUtils.lerp(0.274, 0.254 * contour + 0.019, drop)
    return [-0.075 + Math.sin(angle) * lateral, y, -0.012 + Math.cos(angle) * depth]
  }
  for (let i = 0; i < wrapPoints.count; i++) wrapPoints.setXYZ(i, ...panelPoint(wrapUV.getX(i), wrapUV.getY(i)))
  wrap.computeVertexNormals()
  const panel = olive.clone()
  panel.side = THREE.DoubleSide
  mesh(hat, wrap, panel).name = 'chin-length-earflaps'
  const binding = softMaterial('#929682')
  const hem = Array.from({ length: 29 }, (_, i) => panelPoint(i / 28, 1))
  stroke(hat, hem, 0.008, binding)
}

function makeCyclingHelmet(head: THREE.Group) {
  const helmet = new THREE.Group()
  helmet.name = 'cycling-helmet'
  helmet.position.set(-0.075, 1.363, -0.017)
  head.add(helmet)
  const shell = mesh(helmet, new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), material('#b1b4ae'))
  shell.scale.set(0.306, 0.191, 0.302)
  const rimMaterial = material('#363a35')
  const rim = mesh(helmet, new THREE.CylinderGeometry(0.309, 0.294, 0.041, 24), rimMaterial, 0, -0.009)
  rim.scale.z = 0.984
  ball(helmet, 1, rimMaterial, 0, -0.012, 0.238, [0.255, 0.018, 0.122])
  const vent = material('#30332e')
  vent.side = THREE.DoubleSide
  function ventCutout([a, b, c, d]: [[number, number], [number, number], [number, number], [number, number]]) {
    const geometry = new THREE.PlaneGeometry(1, 1, 5, 6)
    const points = geometry.getAttribute('position'), uv = geometry.getAttribute('uv')
    const lerp = THREE.MathUtils.lerp
    for (let i = 0; i < points.count; i++) {
      const u = uv.getX(i), v = uv.getY(i)
      const x = lerp(lerp(a[0], b[0], u), lerp(d[0], c[0], u), v)
      const z = lerp(lerp(a[1], b[1], u), lerp(d[1], c[1], u), v)
      const curvature = Math.sqrt(1 - (x / 0.306) ** 2 - (z / 0.302) ** 2)
      points.setXYZ(i, x, 0.191 * curvature + 0.003, z)
    }
    geometry.computeVertexNormals()
    const opening = mesh(helmet, geometry, vent)
    opening.castShadow = false
  }
  ventCutout([[-0.035, 0.045], [0.035, 0.045], [0.025, 0.221], [-0.025, 0.221]])
  for (const side of [-1, 1]) {
    ventCutout([[side * 0.087, 0.052], [side * 0.155, 0.072], [side * 0.183, 0.214], [side * 0.090, 0.236]])
    ventCutout([[side * 0.192, -0.13], [side * 0.234, -0.136], [side * 0.273, 0.065], [side * 0.226, 0.125]])
  }

}

function makeCyclingHair(head: THREE.Group) {
  const shape = new THREE.PlaneGeometry(1, 1, 44, 16)
  const points = shape.getAttribute('position'), uv = shape.getAttribute('uv')
  for (let i = 0; i < points.count; i++) {
    const azimuth = uv.getX(i) * Math.PI * 2
    const fromFront = Math.min(azimuth, Math.PI * 2 - azimuth)
    const temple = THREE.MathUtils.smoothstep(fromFront, 0.50, 1.62)
    const nape = THREE.MathUtils.smoothstep(fromFront, 1.68, 2.46)
    const hairline = 1.13 + 0.49 * temple + 0.71 * nape + Math.cos(azimuth * 9) * 0.026
    const angle = (1 - uv.getY(i)) * hairline
    const width = Math.sin(angle)
    points.setXYZ(i, Math.sin(azimuth) * width * 0.282, Math.cos(angle) * 0.282, Math.cos(azimuth) * width * 0.256)
  }
  shape.computeVertexNormals()
  const blackHair = softMaterial('#261f27')
  blackHair.side = THREE.DoubleSide
  mesh(head, shape, blackHair, -0.075, 1.245, -0.011).name = 'cyclist-hair'
}

function makeCyclingJacket(boy: THREE.Group) {
  const coat = new THREE.Group()
  coat.name = 'reflective-rain-jacket'
  coat.position.set(-0.105, 0.85, 0)
  coat.rotation.z = -0.13
  boy.add(coat)
  const profile = [[0.168, -0.164], [0.173, -0.076], [0.154, -0.029], [0.150, 0.012], [0.147, 0.107], [0.119, 0.160]]
    .map(([radius, y]) => new THREE.Vector2(radius, y))
  for (const [from, to, cloth] of [[0, 2, rainwearHem], [1, 3, rainwear], [2, 4, reflectiveTape], [3, 6, rainwear]] as const) {
    mesh(coat, new THREE.LatheGeometry(profile.slice(from, to), 16), cloth)
  }
  mesh(coat, new THREE.CylinderGeometry(0.112, 0.122, 0.057, 16), rainwear, 0, 0.177)
  const zipper = [[0.174, -0.165, 0], [0.180, -0.081, 0], [0.157, -0.022, 0], [0.153, 0.100, 0], [0.123, 0.164, 0], [0.116, 0.200, 0]] as [number, number, number][]
  stroke(coat, zipper, 0.010, rainwear)
  mesh(coat, new THREE.BoxGeometry(0.009, 0.030, 0.017), black, 0.120, 0.185, 0)
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Vector3(-0.057, 0.950, side * 0.117)
    const elbow = new THREE.Vector3(0.109, 0.821, side * 0.147)
    const wrist = new THREE.Vector3(0.232, 0.752, side * 0.139)
    ball(boy, 0.054, rainwear, shoulder.x, shoulder.y, shoulder.z)
    ball(boy, 0.047, rainwear, elbow.x, elbow.y, elbow.z)
    for (const [a, b, radius] of [[shoulder, elbow, 0.054], [elbow, wrist, 0.042]] as const) {
      const from = a.clone().lerp(b, 0.38), to = a.clone().lerp(b, 0.60)
      tube(boy, a.toArray(), from.toArray(), radius, rainwear)
      tube(boy, from.toArray(), to.toArray(), radius, reflectiveTape)
      tube(boy, to.toArray(), b.toArray(), radius, rainwear)
    }
    ball(boy, 0.038, skin, wrist.x + 0.012, wrist.y, wrist.z)
  }
}

export function makeTravelerEye() {
  const eye = new THREE.Group()
  eye.name = 'eye'
  ball(eye, 0.053, eyeWhite, 0, 0, 0, [0.89, 1.16, 0.30])
  ball(eye, 0.035, iris, 0.012, -0.002, 0.012, [0.87, 1.26, 0.43])
  ball(eye, 0.023, pupil, 0.014, 0.002, 0.024, [0.89, 1.34, 0.30])
  ball(eye, 0.009, glint, 0.009, 0.017, 0.032)
  ball(eye, 0.004, glint, 0.025, -0.011, 0.03)
  stroke(eye, [[-0.044, 0.027, 0.008], [-0.025, 0.050, 0.010], [0.004, 0.057, 0.012], [0.031, 0.045, 0.010], [0.045, 0.023, 0.008]], 0.0047, eyelid)
  eye.traverse(part => { part.castShadow = false; part.receiveShadow = false })
  return eye
}

export function makeCyclist() {
  const root = new THREE.Group(), wheels: THREE.Group[] = []
  for (const x of [-0.37, 0.39]) {
    const wheel = new THREE.Group()
    wheel.position.set(x, 0.23, 0)
    root.add(wheel)
    mesh(wheel, new THREE.TorusGeometry(0.197, 0.037, 5, 16), tire)
    mesh(wheel, new THREE.TorusGeometry(0.165, 0.012, 4, 16), cream)
    for (let i = 0; i < 6; i++) {
      const angle = i / 6 * Math.PI
      tube(wheel, [-Math.cos(angle) * 0.16, -Math.sin(angle) * 0.16, 0], [Math.cos(angle) * 0.16, Math.sin(angle) * 0.16, 0], 0.006, metal)
    }
    const hub = mesh(wheel, new THREE.CylinderGeometry(0.028, 0.028, 0.10, 8), metal)
    hub.rotation.x = Math.PI / 2
    wheels.push(wheel)
  }
  const crank = [0, 0.26, 0], back = [-0.37, 0.23, 0], front = [0.39, 0.23, 0]
  const seat = [-0.14, 0.59, 0], stem = [0.25, 0.57, 0]
  for (const [a, b] of [[back, seat], [seat, crank], [crank, back], [seat, stem], [stem, crank], [stem, front]]) tube(root, a!, b!, 0.023, red)
  tube(root, seat, [-0.17, 0.68, 0], 0.019, metal)
  mesh(root, new THREE.BoxGeometry(0.18, 0.045, 0.14), tire, -0.17, 0.68)
  tube(root, stem, [0.24, 0.74, 0], 0.018, metal)
  tube(root, [0.24, 0.74, -0.17], [0.24, 0.74, 0.17], 0.02, darkRed)
  mesh(root, new THREE.BoxGeometry(0.14, 0.14, 0.22), material('#c89b63'), 0.4, 0.65)
  mesh(root, new THREE.BoxGeometry(0.15, 0.025, 0.23), cream, 0.4, 0.72)

  const boy = makeBoy()
  const head = boy.getObjectByName('head')!
  head.rotation.order = 'YXZ'
  head.rotation.y = 0.58
  root.add(boy)
  const legs = [-0.105, 0.115].map(z => {
    const group = new THREE.Group()
    root.add(group)
    return { z, thigh: tube(group, [0, 0, 0], [0, 1, 0], 0.055, blue), shin: tube(group, [0, 0, 0], [0, 1, 0], 0.035, skin), shoe: mesh(group, new THREE.BoxGeometry(0.14, 0.067, 0.10), white), pedal: mesh(group, new THREE.BoxGeometry(0.10, 0.025, 0.09), tire) }
  })
  const up = new THREE.Vector3(0, 1, 0)
  const inverseRide = new THREE.Quaternion(), look = new THREE.Vector3()
  function segment(object: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
    object.position.copy(a).add(b).multiplyScalar(0.5)
    object.scale.y = a.distanceTo(b)
    object.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize())
  }
  function animate(time: number, delta: number, distance: number, pace: number, gaze?: THREE.Vector3) {
    const phase = distance * 2.9
    wheels.forEach(w => { w.rotation.z = -distance / 0.234 })
    boy.position.y = Math.sin(phase * 2) * 0.006 * pace
    let yaw = 0.84 + Math.sin(time * 0.84 - 0.45) * 0.65 + Math.sin(time * 0.39) * 0.19
    let pitch = Math.sin(time * 0.63) * 0.08
    if (gaze) {
      inverseRide.copy(root.quaternion).invert()
      look.copy(gaze).sub(root.position).applyQuaternion(inverseRide).divideScalar(root.scale.x)
        .sub(head.position).sub(boy.position)
      const direction = Math.atan2(look.x, look.z)
      const fromHandlebars = Math.atan2(Math.sin(direction - Math.PI / 2), Math.cos(direction - Math.PI / 2))
      yaw = Math.PI / 2 + THREE.MathUtils.clamp(fromHandlebars, -2.63, 2.63)
      pitch = THREE.MathUtils.clamp(Math.atan2(-look.y, Math.hypot(look.x, look.z)), -0.22, 0.36)
    }
    const settle = 1 - Math.exp(-(gaze ? 6.4 : 2.2) * delta)
    head.rotation.y += Math.atan2(Math.sin(yaw - head.rotation.y), Math.cos(yaw - head.rotation.y)) * settle
    head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, pitch, settle)
    legs.forEach((leg, i) => {
      const a = phase + i * Math.PI
      const foot = new THREE.Vector3(Math.cos(a) * 0.11, 0.31 + Math.sin(a) * 0.11, leg.z)
      const hip = new THREE.Vector3(-0.13, 0.705, leg.z)
      const knee = new THREE.Vector3(0.07 + Math.cos(a) * 0.07, 0.51 + Math.sin(a) * 0.06, leg.z)
      segment(leg.thigh, hip, knee)
      segment(leg.shin, knee, foot)
      leg.shoe.position.copy(foot).add(new THREE.Vector3(0.035, 0.035, 0))
      leg.pedal.position.copy(foot)
    })
  }
  root.scale.setScalar(0.77)
  return { root, animate }
}

function makeBoy(seated = false, park = false) {
  const boy = new THREE.Group()
  if (!seated && !park) {
    makeCyclingJacket(boy)
    mesh(boy, new THREE.BoxGeometry(0.25, 0.115, 0.25), blue, -0.13, 0.69)
  }
  const headRig = new THREE.Group()
  headRig.name = 'head'
  boy.add(headRig)
  mesh(headRig, sculptFace(seated,!seated && !park), park ? parkFaceMaterial() : faceMaterial, -0.075, 1.235, 0).name = 'face'
  const innerEar = softMaterial('#dea58c')
  for (const side of [-1, 1]) {
    const x = -0.075 + side * 0.253
    ball(headRig, 0.055, seated ? winterSkin : skin, x, 1.230, -0.004, [0.78, 1.15, 0.69])
    if (!seated) ball(headRig, 0.027, innerEar, x, 1.233, 0.026, [0.68, 1.1, 0.41])
  }
  if (seated) ball(headRig, 0.265, hair, -0.084, 1.297, -0.034, [1.01, 0.79, 0.89])
  else if (!park) makeCyclingHair(headRig)
  for (const x of [-0.173, 0.004]) {
    const eye = makeTravelerEye()
    eye.position.set(x, seated ? 1.229 : 1.235, 0.228)
    eye.rotation.y = (x + 0.075) * 3.25
    if (seated) eye.scale.set(1, winterEyeHeight, 1)
    headRig.add(eye)
  }
  const mouth = stroke(headRig, [[-0.103, 1.137, 0.228], [-0.077, 1.127, 0.232], [-0.051, 1.135, 0.23]], 0.006, eyelid)
  mouth.name = 'resting-mouth'
  if (seated) {
    makeWinterCap(headRig)
  } else if (park) {
    // A close crop follows the skull down around the temples and the nape.
    const buzz = new THREE.PlaneGeometry(1,1,96,32)
    const vertices = buzz.getAttribute('position'), uv = buzz.getAttribute('uv')
    const grain = new THREE.Color(), colors: number[] = []
    for (let i=0; i<vertices.count; i++) {
      const angle = uv.getX(i)*Math.PI*2
      const side = Math.min(angle,Math.PI*2-angle)
      const hairline = .98 + .12*THREE.MathUtils.smoothstep(side,0,.76)
        + .44*THREE.MathUtils.smoothstep(side,.78,1.05)
        + .23*THREE.MathUtils.smoothstep(side,1.2,1.52)
        + .39*THREE.MathUtils.smoothstep(side,1.6,2.68)
      const polar = (1-uv.getY(i))*hairline, ring = Math.sin(polar)
      vertices.setXYZ(i,.271*ring*Math.sin(angle),.277*Math.cos(polar),.249*ring*Math.cos(angle))
      const stipple = Math.sin(Math.round(ring*Math.cos(angle)*180)*27.3+Math.round(Math.cos(polar)*180)*7.9)
      grain.set('#574b3c').multiplyScalar(.91+.08*stipple+.10*uv.getY(i))
      colors.push(grain.r,grain.g,grain.b)
    }
    buzz.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
    buzz.computeVertexNormals()
    mesh(headRig,buzz,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide}),-.075,1.235,0)
    mesh(headRig, new THREE.TorusGeometry(0.284, 0.020, 8, 36, Math.PI), black, -0.075, 1.247, 0.002)
    for (const side of [-1, 1]) {
      ball(headRig, 0.082, black, -0.075 + side * 0.28, 1.246, 0.006, [0.56, 1.10, 0.90])
      ball(headRig, 0.061, softMaterial('#807768'), -0.075 + side * 0.313, 1.246, 0.006, [0.30, 1.05, 0.92])
    }
  } else makeCyclingHelmet(headRig)
  headRig.children.forEach(child => { child.position.y -= 1.05 })
  headRig.position.y = 1.05
  return boy
}

export type PassengerReaction = 'shoulder' | 'head'

export function makePassenger() {
  const root = new THREE.Group()
  const boy = makeBoy(true)
  root.add(boy)
  const feet: THREE.Mesh[] = []
  const trousers: THREE.Mesh[] = []
  // The short puffer ends above the seated knees.
  const shell = softMaterial('#292b32', 0.68)
  const profile = [[0.684, 0.134], [0.690, 0.166], [0.707, 0.184], [0.745, 0.188],
    [0.787, 0.186], [0.804, 0.178], [0.815, 0.189], [0.857, 0.199],
    [0.906, 0.198], [0.923, 0.189], [0.936, 0.200], [0.964, 0.196],
    [0.995, 0.165], [1.019, 0.112], [1.029, 0.117], [1.080, 0.110], [1.084, 0.099]]
  const torso = mesh(boy, new THREE.LatheGeometry(profile.map(([y,r]) => new THREE.Vector2(r,y)), 36), shell, -0.10, 0, 0.018)
  torso.scale.z = 0.78
  torso.userData.reaction = 'shoulder'
  stroke(boy, profile.map(([y,r]) => [-0.10, y, 0.020 + r * 0.78]), 0.005, black)
  for (const side of [-1, 1]) stroke(boy, [[-0.10 + side * 0.121, 0.732, 0.130],
    [-0.10 + side * 0.145, 0.795, 0.104]], 0.005, black)
  ball(boy, 0.138, chinos, -0.10, 0.678, 0.031, [1.12, 0.60, 0.89])
  for (const x of [-0.21, 0.02]) {
    const bend = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, 0.67, 0.03), new THREE.Vector3(x, 0.635, 0.19),
      new THREE.Vector3(x, 0.595, 0.265), new THREE.Vector3(x, 0.51, 0.29),
      new THREE.Vector3(x, 0.278, 0.31)])
    trousers.push(mesh(boy, new THREE.TubeGeometry(bend, 18, 0.073, 16, false), chinos))
    feet.push(ball(boy, 0.101, jacket, x, 0.243, 0.362, [0.72, 0.48, 1.30]))
  }
  const arms = [-1, 1].map(side => {
    const shoulder = new THREE.Vector3(-0.10 + side * 0.155, 0.978, 0.025)
    const sleeve = ball(boy, 0.079, shell, shoulder.x, shoulder.y, shoulder.z)
    const upper = tube(boy, [0, 0, 0], [0, 1, 0], 0.072, shell)
    sleeve.userData.reaction = upper.userData.reaction = 'shoulder'
    return {
      side, shoulder, sleeve, upper,
      elbow: ball(boy, 0.066, shell, 0, 0, 0),
      forearm: tube(boy, [0, 0, 0], [0, 1, 0], 0.060, shell),
      glove: ball(boy, 0.048, black, 0, 0, 0, [0.87, 1.20, 0.83]),
    }
  })
  const headRig = boy.getObjectByName('head')!
  headRig.userData.reaction = 'head'
  headRig.rotation.order = 'YXZ'
  const eyes = headRig.children.filter(child => child.name === 'eye')
  const browHeight = 0.243
  const brows = [-0.173, 0.004].map(x => {
    const brow = tube(headRig, [x - 0.037, browHeight, 0.226], [x + 0.037, browHeight, 0.226], 0.008, hair)
    brow.name = 'eyebrow'
    return brow
  })
  const mouth = headRig.getObjectByName('resting-mouth')!
  const scowl = new THREE.Group()
  const smile = new THREE.Group()
  headRig.add(scowl, smile)
  stroke(scowl, [[-0.12, 0.075, 0.230], [-0.074, 0.100, 0.250], [-0.029, 0.075, 0.236]], 0.007, eyelid)
  stroke(smile, [[-0.12, 0.093, 0.231], [-0.072, 0.071, 0.249], [-0.027, 0.093, 0.235]], 0.007, eyelid)
  const headphones = new THREE.Group()
  headphones.position.y = -1.05
  headRig.add(headphones)
  const phones = softMaterial('#cfa477', 0.64)
  const pads = softMaterial('#53616b')
  const earcupRing = softMaterial('#937a5b')
  headphones.name = 'headphones'
  mesh(headphones, new THREE.TorusGeometry(0.324, 0.018, 8, 32, Math.PI), pads, -0.075, 1.268, 0.015)
  for (const side of [-1, 1]) {
    const x = -0.075 + side * 0.339
    ball(headphones, 0.094, pads, x, 1.255, 0.025, [0.49, 1.06, 0.98])
    const rim = mesh(headphones, new THREE.TorusGeometry(0.079, 0.006, 6, 28), earcupRing, x + side * 0.039, 1.255, 0.025)
    rim.rotation.y = Math.PI / 2
    ball(headphones, 0.084, phones, x + side * 0.035, 1.255, 0.025, [0.30, 1.01, 0.95])
  }
  const book = new THREE.Group()
  book.name = 'open-book'
  const cover = material('#a05940'), paper = material('#f6e4b8'), ink = material('#a49983')
  let turningPage: THREE.Group | undefined
  for (const side of [-1, 1]) {
    const half = new THREE.Group()
    book.add(half)
    half.rotation.z = side * -0.14
    mesh(half, new THREE.BoxGeometry(0.16, 0.016, 0.22), cover, side * 0.079, 0, 0)
    mesh(half, new THREE.BoxGeometry(0.146, 0.022, 0.202), paper, side * 0.077, 0.018, 0)
    for (let row = 0; row < 4; row++) {
      mesh(half, new THREE.BoxGeometry(0.092 - row % 2 * 0.014, 0.002, 0.004), ink, side * 0.077, 0.030, -0.06 + row * 0.034)
    }
    if (side === 1) {
      turningPage = new THREE.Group()
      half.add(turningPage)
      turningPage.position.y = 0.032
      mesh(turningPage, new THREE.BoxGeometry(0.135, 0.004, 0.19), paper, 0.066, 0, 0)
    }
  }
  const phone = new THREE.Group()
  phone.name = 'phone'
  mesh(phone, new THREE.BoxGeometry(0.117, 0.19, 0.021), black)
  mesh(phone, new THREE.BoxGeometry(0.099, 0.154, 0.004), new THREE.MeshBasicMaterial({ color: '#85c7c6' }), 0, 0.005, 0.013)
  for (let row = 0; row < 3; row++) {
    mesh(phone, new THREE.BoxGeometry(0.061 - row * 0.008, 0.009, 0.003), cream, 0, 0.045 - row * 0.033, 0.017)
  }
  const mug = new THREE.Group()
  mug.name = 'hot-chocolate'
  const enamel = new THREE.MeshStandardMaterial({ color: '#ce674e', side: THREE.DoubleSide, flatShading: true, roughness: 0.55 })
  mesh(mug, new THREE.CylinderGeometry(0.091, 0.074, 0.147, 12, 1, true), enamel)
  mesh(mug, new THREE.CylinderGeometry(0.074, 0.074, 0.013, 12), enamel, 0, -0.070)
  mesh(mug, new THREE.CylinderGeometry(0.085, 0.085, 0.007, 12), material('#60382c'), 0, 0.054)
  mesh(mug, new THREE.TorusGeometry(0.091, 0.008, 5, 12), cream, 0, 0.074).rotation.x = Math.PI / 2
  mesh(mug, new THREE.TorusGeometry(0.045, 0.012, 5, 10), enamel, 0, -0.007, 0.108).rotation.y = Math.PI / 2
  for (const angle of [0, Math.PI / 3, Math.PI * 2 / 3]) {
    mesh(mug, new THREE.BoxGeometry(0.005, 0.052, 0.007), cream, 0.085, -0.009, 0).rotation.x = angle
  }
  const marshmallows = [[0.031, 0.022], [-0.030, -0.016], [0.002, -0.038]] as const
  for (const [x, z] of marshmallows) {
    const marshmallow = mesh(mug, new THREE.BoxGeometry(0.029, 0.021, 0.028), cream, x, 0.063, z)
    marshmallow.rotation.y = x * 13
  }
  const vapor = Array.from({ length: 4 }, () => {
    const steam = new THREE.MeshBasicMaterial({ color: '#fff1dd', transparent: true, depthWrite: false })
    const puff = ball(mug, 0.022, steam, 0, 0.08, 0)
    puff.castShadow = puff.receiveShadow = false
    return puff
  })
  const props = [book, phone, mug]
  props.forEach(prop => { prop.visible = false; boy.add(prop) })

  const up = new THREE.Vector3(0, 1, 0)
  const axis = new THREE.Vector3()
  const wrist = new THREE.Vector3(), elbow = new THREE.Vector3()
  function segment(meshPart: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
    axis.subVectors(b, a)
    meshPart.scale.y = axis.length()
    meshPart.quaternion.setFromUnitVectors(up, axis.normalize())
    meshPart.position.copy(a).lerp(b, 0.5)
  }

  let reaction: PassengerReaction | undefined
  let reactionStart = 0, musicBlend = 0, previousTime = 0
  const ramp = (value: number) => THREE.MathUtils.smoothstep(value, 0, 1)
  return {
    root, head: headRig, shoulder: arms[1]!.sleeve,
    lowerLegs: [...trousers, ...feet],
    protectedParts: [headRig, torso, ...arms.flatMap(arm => [arm.sleeve, arm.upper, arm.elbow, arm.forearm, arm.glove]), ...props],
    react(type: PassengerReaction, time: number) {
      reaction = type
      reactionStart = time
    },
    animate(time: number, music: MusicPlayback, rhythm: IcelandRhythm) {
      const dt = Math.max(0, Math.min(0.05, time - previousTime))
      previousTime = time
      musicBlend = THREE.MathUtils.lerp(musicBlend, music.playing ? 1 : 0, 1 - Math.exp(-dt * 7))
      const phase = rhythm.beats * Math.PI * 2
      const energy = rhythm.energy * musicBlend
      const nod = Math.max(0, Math.sin(phase))
      const age = time - reactionStart
      const friendly = reaction === 'shoulder'
      const angry = reaction === 'head'
      const duration = friendly ? 3.25 : 2.1
      const attention = reaction ? ramp(age / 0.27) * ramp((duration - age) / 0.38) : 0
      if (reaction && age > duration) reaction = undefined
      const wave = friendly ? ramp((age - 0.40) / 0.35) * ramp((1.94 - age) / 0.34) : 0
      const greetingNod = friendly ? ramp((age - 1.72) / 0.20) * ramp((2.95 - age) / 0.25) * Math.sin((age - 1.72) * 12) : 0
      const irritation = angry ? attention : 0
      const cycle = music.time % 39
      const activity = cycle < 14 ? 0 : cycle < 27 ? 1 : 2
      const start = [2, 15.5, 28.5][activity]!
      const finish = [13, 26, 38.2][activity]!
      const engaged = ramp((cycle - start) / 0.8) * ramp((finish - cycle) / 0.8) * musicBlend * (1 - attention)
      const pageFlip = ramp((cycle - 7.7) / 0.5) * ramp((8.7 - cycle) / 0.45)
      // The steaming cup rests in his hand before two short sips.
      let lift = 0, tilt = 0
      if (activity === 2) {
        for (const startSip of [30.7, 34.1]) {
          const sipTime = cycle - startSip
          lift += ramp(sipTime / 0.63) * ramp((2.13 - sipTime) / 0.68)
          tilt += ramp((sipTime - 0.64) / 0.25) * ramp((1.48 - sipTime) / 0.26)
        }
        lift *= engaged
        tilt *= engaged
      }
      props.forEach((prop, i) => {
        const scale = i === activity ? engaged : 0
        prop.visible = scale > 0.03
        prop.scale.setScalar(Math.max(0.001, scale))
      })
      book.position.set(-0.10, 0.73 + engaged * 0.035, 0.37)
      book.rotation.x = 0.12
      if (turningPage) turningPage.rotation.z = pageFlip * 2.32
      phone.position.set(0.01, 0.75 + engaged * 0.085, 0.34)
      phone.rotation.x = -0.62 + Math.sin(cycle * 2.0) * 0.035
      mug.position.set(-0.009 - lift * 0.067, 0.814 + lift * 0.255, 0.438 - lift * 0.135)
      mug.rotation.x = -0.08 * lift - 0.43 * tilt
      vapor.forEach((puff, i) => {
        const life = (time * 0.63 + i / vapor.length) % 1
        puff.position.set(Math.sin(time * 2 + i) * life * 0.032, 0.083 + life * 0.143, -life * 0.019)
        puff.scale.setScalar(0.30 + life * 0.80)
        puff.material.opacity = Math.sin(life * Math.PI) * 0.34 * (1 - lift)
        puff.visible = lift < 0.86
      })

      boy.rotation.z = Math.sin(time * 1.8) * 0.012 + Math.sin(phase * 0.5) * 0.055 * energy * (1 - attention)
      boy.position.y = Math.sin(time * 2.6) * 0.005 + nod * 0.011 * energy
      const reading = activity < 2 ? engaged : 0
      const gaze = -0.49 + Math.sin(phase * 0.5) * 0.052 * energy * (1 - lift) + reading * 0.57 + lift * 0.45
      headRig.rotation.y = THREE.MathUtils.lerp(gaze, 1.22, attention) + Math.sin(age * 30) * irritation * 0.050
      headRig.rotation.x = 0.02 + (nod * 0.18 - 0.05) * energy * (1 - attention) * (1 - lift)
        + reading * 0.29 + greetingNod * 0.16 + irritation * 0.11 + lift * 0.11 - tilt * 0.22
      headRig.rotation.z = Math.sin(phase * 0.5 + 0.5) * 0.07 * energy * (1 - attention) + irritation * 0.09
      const blinkTime = (time + 0.6 + Math.sin(time * 0.32) * 0.52) % 4.4
      const blink = 1 - 0.91 * Math.exp(-(((blinkTime - 0.30) / 0.064) ** 2))
      eyes.forEach(eye => { eye.scale.y = winterEyeHeight * blink * (1 - irritation * 0.48 - tilt * 0.52) })
      brows.forEach((brow, i) => {
        brow.rotation.z = Math.PI / 2 + (i === 0 ? -1 : 1) * irritation * 0.42
        brow.position.y = browHeight - irritation * 0.023
      })
      mouth.visible = attention < 0.48
      smile.visible = friendly && attention >= 0.48
      scowl.visible = angry && attention >= 0.48
      for (const arm of arms) {
        const { side, shoulder } = arm
        wrist.set(-0.10 + side * 0.11, 0.72, 0.265)
        if (activity === 0) {
          wrist.y += engaged * (0.055 + (side === 1 ? pageFlip * 0.09 : 0))
          wrist.z += engaged * (0.098 - (side === 1 ? pageFlip * 0.055 : 0))
          wrist.x -= side === 1 ? engaged * pageFlip * 0.075 : 0
        } else if (side === 1) {
          if (activity === 1) {
            wrist.lerp(phone.position, engaged)
            wrist.x += engaged * 0.050
          } else {
            wrist.x += (mug.position.x + 0.061 - wrist.x) * engaged
            wrist.y += (mug.position.y - 0.039 - wrist.y) * engaged
            wrist.z += (mug.position.z - 0.050 - wrist.z) * engaged
          }
        }
        if (side === 1) {
          const wiggle = Math.sin(age * 17)
          wrist.x = THREE.MathUtils.lerp(wrist.x, 0.22 + wiggle * 0.055, wave)
          wrist.y = THREE.MathUtils.lerp(wrist.y, 1.22, wave)
          wrist.z = THREE.MathUtils.lerp(wrist.z, 0.44 + wiggle * 0.047, wave)
        }
        wrist.z += irritation * 0.065
        elbow.copy(shoulder).lerp(wrist, 0.46)
        elbow.x += side * 0.071
        elbow.y -= 0.062 + wave * 0.028
        elbow.z -= 0.027
        segment(arm.upper, shoulder, elbow)
        segment(arm.forearm, elbow, wrist)
        arm.elbow.position.copy(elbow)
        arm.glove.position.copy(wrist)
        arm.glove.rotation.z = side === 1 ? wave * Math.sin(age * 17) * 0.44 : 0
      }
      feet.forEach((foot, i) => { foot.rotation.x = Math.max(0, Math.sin(phase + i * Math.PI)) * -0.24 * energy })
      return angry ? ramp((age - 0.12) / 0.2) * ramp((2.03 - age) / 0.3) : 0
    },
  }
}

// Front and back share the same shoulder surface. Only the exposed part above
// each cut edge uses skin, so the chest cannot intersect the jersey.
function parkSinglet(torso: THREE.Group) {
  const ivory = softMaterial('#f4ebd5')
  ivory.side = THREE.DoubleSide
  const binding = softMaterial('#d9d2c3')
  const shoulderSkin = skin.clone()
  shoulderSkin.side = THREE.DoubleSide
  const neckEnd = .54, armStart = .68
  function cut(u: number, front: boolean) {
    const lateral = Math.abs(u)
    const neck = 1-THREE.MathUtils.smoothstep(lateral,front ? .20 : .08,neckEnd)
    const arm = THREE.MathUtils.smoothstep(lateral,armStart,1)
    return 1-(front ? .37 : .23)*neck-.58*arm
  }
  function surface(u: number, v: number, side: number): THREE.Vector3 {
    const angle = u*Math.PI/2
    const shoulder = Math.max(0,(v-.48)/.52)*Math.PI/2
    const width = THREE.MathUtils.lerp(.185,.166,v)
    return new THREE.Vector3(
      width*Math.sin(angle),
      .003+.18*Math.min(v/.48,1)+(.188-.028*u*u)*Math.sin(shoulder),
      side*.14*Math.cos(angle)*Math.cos(shoulder),
    )
  }
  for (const side of [-1,1]) {
    for (const cloth of [true,false]) {
      const panel = new THREE.PlaneGeometry(1,1,100,28)
      const uv = panel.getAttribute('uv'), positions = panel.getAttribute('position')
      for (let i=0;i<positions.count;i++) {
        const u = uv.getX(i)*2-1, t = uv.getY(i), edge = cut(u,side===1)
        const v = cloth ? t*edge : THREE.MathUtils.lerp(edge,1,t)
        const point = surface(u,v,side)
        positions.setXYZ(i,point.x,point.y,point.z)
      }
      panel.computeVertexNormals()
      mesh(torso,panel,cloth ? ivory : shoulderSkin)
    }
  }
  function rib(from: number, to: number) {
    const loop: THREE.Vector3[] = []
    for (const side of [1,-1]) {
      for (let i=0;i<40;i++) {
        const u = THREE.MathUtils.lerp(from,to,side===1 ? i/40 : 1-i/40)
        loop.push(surface(u,cut(u,side===1),side))
      }
    }
    mesh(torso,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop,true),96,.0055,8,true),binding)
  }
  rib(-neckEnd,neckEnd)
  rib(-1,-armStart)
  rib(armStart,1)
}

export function makeParkWalker() {
  const root = new THREE.Group(), torso = new THREE.Group(), upper = makeBoy(false,true)
  const khaki = softMaterial('#83805b')
  root.add(torso); torso.add(upper)
  const head = upper.getObjectByName('head')!
  upper.position.set(.075,-.67,0)
  head.scale.set(1.22,1.12,1.16)
  head.position.x = .075*.22
  ball(torso,.081,skin,0,.366,0,[.84,.95,.81])
  parkSinglet(torso)
  ball(root,.16,khaki,0,.006,0,[1.05,.61,.85])
  const limbs = [-1,1].map(side => {
    const arm = new THREE.Group(), leg = new THREE.Group(), knee = new THREE.Group(), ankle = new THREE.Group()
    torso.add(arm); root.add(leg); leg.add(knee); knee.add(ankle)
    arm.position.set(side*.154,.306,0)
    leg.position.set(side*.087,0,0)
    knee.position.y=-.196
    ankle.position.y=-.164
    ball(arm,.054,skin,side*.014,-.09,0,[1,2.32,.99])
    ball(arm,.064,skin,side*.024,-.215,.006,[.94,1.05,.9])
    const shorts = mesh(leg,new THREE.CylinderGeometry(.086,.093,.177,20),khaki,0,-.077,0)
    shorts.scale.z=1.06
    ball(knee,.057,skin,0,-.064,0,[.97,1.9,.94])
    ball(ankle,.081,black,0,-.032,.035,[.88,.22,1.43])
    ball(ankle,.069,skin,0,-.013,.039,[.92,.35,1.42])
    ball(ankle,.073,black,0,.002,.047,[.95,.32,.72])
    return { arm, leg, knee, ankle, side }
  })
  const eyes=head.children.filter(part=>part.name==='eye')
  const lids=eyes.map(eye=>{
    const lid=stroke(head,[[-.041,.006,0],[-.021,-.006,.005],[0,-.009,.008],[.021,-.006,.005],[.041,.006,0]],.006,eyelid)
    lid.position.copy(eye.position);lid.position.z+=.017;lid.rotation.copy(eye.rotation)
    return lid
  })
  return {root, pose(phase: number, walking: boolean, music: boolean, time: number, rest: number, bench=0) {
    const ramp = (a: number,b: number) => THREE.MathUtils.smoothstep(rest,a,b)
    const squat = ramp(0,.30), sit = ramp(.24,.48), recline = ramp(.55,.98)
    // First lower the hips over planted sandals, then sit with knees up.
    // Let the heels slide forward as the back and head settle onto the lawn.
    const shin = .85*squat-.40*sit-1.64*recline
    const footPitch = -.85*recline
    const sinFoot = Math.sin(footPitch), cosFoot = Math.cos(footPitch)
    const soleClearance = .032*cosFoot+.035*sinFoot+Math.hypot(.018*cosFoot,.116*sinFoot)
    const standingHip = .050+.196*Math.cos(1.12*squat)+.164*Math.cos(.85*squat)
    root.position.y = THREE.MathUtils.lerp(standingHip,.116,sit)
    const thigh = -Math.acos(THREE.MathUtils.clamp((root.position.y-soleClearance-.164*Math.cos(shin))/.196,-1,1))
    root.position.z = .196*Math.sin(thigh)+.164*Math.sin(shin)*(1-recline)
    torso.rotation.x = .30*squat-.38*sit-1.38*recline
    torso.position.y = .086*recline
    const chair=THREE.MathUtils.smoothstep(bench,0,1)
    root.position.z=THREE.MathUtils.lerp(root.position.z,-.30,chair)
    root.position.y=THREE.MathUtils.lerp(root.position.y,.455,chair)
    head.rotation.x = -.10+.26*recline+(music ? .055*Math.sin(time*3.9) : 0)
    eyes.forEach(eye=>{eye.visible=rest<.79})
    lids.forEach(lid=>{lid.visible=rest>=.79})
    for (const {arm,leg,knee,ankle,side} of limbs) {
      const swing = walking ? side*Math.sin(phase)*.42 : 0
      leg.rotation.x = thigh+swing
      knee.rotation.x = shin-thigh + Math.max(0,swing)*.38
      leg.rotation.x=THREE.MathUtils.lerp(leg.rotation.x,-1.53,chair)
      knee.rotation.x=THREE.MathUtils.lerp(knee.rotation.x,1.55,chair)
      ankle.rotation.x = (footPitch-shin-swing*.5)*(1-chair)
      arm.rotation.x = -swing*.8-.72*squat+1.04*sit-.32*recline
      arm.rotation.z = side*(.16+.2*sit+.15*recline)
    }
  }}
}
