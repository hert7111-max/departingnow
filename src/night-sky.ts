import * as THREE from 'three'

function makePanorama() {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  const context = canvas.getContext('2d')!
  const dust = document.createElement('canvas')
  dust.width = 512
  dust.height = 256
  const painter = dust.getContext('2d')!
  const pixels = painter.createImageData(dust.width, dust.height)
  const mix = THREE.MathUtils.lerp
  const spine = (u: number) => 0.50 + 0.115 * Math.sin(u * Math.PI * 2 + 0.8) + 0.035 * Math.cos(u * Math.PI * 4)
  function noise(u: number, y: number, period: number) {
    const x = u * period
    const column = Math.floor(x), row = Math.floor(y)
    const fx = x - column, fy = y - row
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
    const hash = (a: number, b: number) => {
      const n = Math.sin((a % period) * 127.1 + b * 311.7) * 43758.5453
      return n - Math.floor(n)
    }
    return mix(mix(hash(column, row), hash(column + 1, row), sx), mix(hash(column, row + 1), hash(column + 1, row + 1), sx), sy)
  }
  for (let row = 0; row < dust.height; row++) for (let column = 0; column < dust.width; column++) {
    const u = column / dust.width, v = row / dust.height
    const mist = Math.exp(-(((v - spine(u)) / 0.15) ** 2))
    const strands = noise(u, v * 19, 25) * 0.55 + noise(u, v * 50, 70) * 0.30 + noise(u, v * 117, 141) * 0.15
    const core = Math.exp(-(((v - spine(u)) / 0.05) ** 2)) * Math.max(0, strands - 0.24)
    const warm = 0.5 + Math.sin(u * Math.PI * 4 + 1.9) * 0.5
    const index = (row * dust.width + column) * 4
    pixels.data[index] = 6 + mist * (7 + strands * 21) + core * (80 + warm * 53)
    pixels.data[index + 1] = 10 + mist * (10 + strands * 22) + core * (73 - warm * 25)
    pixels.data[index + 2] = 28 + mist * (14 + strands * 32) + core * 108
    pixels.data[index + 3] = 255
  }
  painter.putImageData(pixels, 0, 0)
  context.drawImage(dust, 0, 0, canvas.width, canvas.height)
  let seed = 1291
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < 3200; i++) {
    const u = random()
    const v = i < 1610 ? spine(u) + (random() + random() - 1) * 0.17 : random()
    const light = random()
    const radius = light > 0.98 ? 1.32 : light > 0.78 ? 0.94 : 0.57
    context.fillStyle = random() < 0.74 ? '#c7ddff' : '#e3caff'
    context.globalAlpha = 0.16 + light * 0.51
    context.fillRect(Math.round(u * canvas.width), Math.round(v * canvas.height), radius, radius)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  return texture
}

function starShape(points: number) {
  const shape = new THREE.Shape()
  const corners = Array.from({ length: points * 2 }, (_, i) => {
    const angle = Math.PI / 2 + i * Math.PI / points
    const radius = i % 2 ? (points === 4 ? 0.37 : 0.53) : 1
    return new THREE.Vector2(radius * Math.cos(angle), radius * Math.sin(angle))
  })
  for (let i = 0; i < corners.length; i++) {
    const at = corners[i]!, before = at.clone().lerp(corners[(i + corners.length - 1) % corners.length]!, 0.19)
    const after = at.clone().lerp(corners[(i + 1) % corners.length]!, 0.19)
    if (i === 0) shape.moveTo(before.x, before.y)
    else shape.lineTo(before.x, before.y)
    shape.quadraticCurveTo(at.x, at.y, after.x, after.y)
  }
  shape.closePath()
  return new THREE.ExtrudeGeometry(shape, { depth: 0.32, bevelSize: 0.13, bevelThickness: 0.13, bevelSegments: 1, curveSegments: 2 })
    .translate(0, 0, -0.16)
}

export function makeNightSky(scene: THREE.Object3D) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(54, 48, 30), new THREE.MeshBasicMaterial({
    map: makePanorama(), side: THREE.BackSide, depthWrite: false, toneMapped: false,
  }))
  sky.name = 'panoramic-night-sky'
  sky.renderOrder = -10
  sky.rotation.z = -0.20
  scene.add(sky)

  const starGroup = new THREE.Group()
  starGroup.name = 'dimensional-stars'
  scene.add(starGroup)
  const sparkle = starShape(4), star = starShape(5)
  const face = new THREE.MeshStandardMaterial({ emissive: '#5f6489', emissiveIntensity: 0.44, roughness: 0.65 })
  const edge = new THREE.MeshStandardMaterial({ color: '#9698bb', emissive: '#565786', emissiveIntensity: 0.26, roughness: 0.74 })
  const colors = ['#ffe19d', '#c9bcff', '#b5eeff', '#f5bfdf'].map(color => new THREE.Color(color))
  const transform = new THREE.Object3D()
  const stars = [sparkle, star].map((geometry, kind) => {
    const count = kind ? 52 : 88
    const batch = new THREE.InstancedMesh(geometry, [face, edge], count)
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    batch.frustumCulled = false
    starGroup.add(batch)
    const poses = Array.from({ length: count }, (_, i) => {
      const vertical = 1 - 2 * (i + 0.5) / count
      const azimuth = i * Math.PI * (3 - Math.sqrt(5)) + kind * 0.71
      const ring = Math.sqrt(1 - vertical * vertical)
      const radius = 17 + (i * 7 % 11) * 0.58
      const position = new THREE.Vector3(Math.cos(azimuth) * ring, vertical, Math.sin(azimuth) * ring).multiplyScalar(radius)
      const scale = (kind ? 0.202 : 0.101) + (i * 7 % 15) * 0.009
      batch.setColorAt(i, colors[i % colors.length]!)
      return { position, scale, phase: i * 1.29 + kind * 2 }
    })
    return { batch, poses }
  })
  const meteors = [
    { start: [7.8, 5.2, -16], end: [2.1, 2.9, -16], phase: 0.85, repeat: 11.7 },
    { start: [-16, 4.4, 5.9], end: [-16, 2.1, 0.8], phase: 4.4, repeat: 15.1 },
    { start: [-7.7, 4.7, 15], end: [-1.9, 3.2, 15], phase: 6.8, repeat: 13.2 },
    { start: [17, 4.0, -5.8], end: [17, 1.9, -1.4], phase: 2.7, repeat: 14.9 },
  ].map(pass => {
    const geometry = new THREE.BufferGeometry()
    const points = new Float32Array(12)
    const brightness = new THREE.Float32BufferAttribute([0.06, 0.05, 0.12, 0.16, 0.21, 0.45, 0.49, 0.65, 0.95, 1, 0.96, 0.86], 3)
    geometry.setAttribute('position', new THREE.BufferAttribute(points, 3))
    geometry.setAttribute('color', brightness)
    const material = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false })
    const trail = new THREE.Line(geometry, material)
    trail.frustumCulled = false
    const head = new THREE.Mesh(sparkle, new THREE.MeshBasicMaterial({ color: '#f7f8ff', transparent: true, depthWrite: false, toneMapped: false }))
    const group = new THREE.Group()
    group.add(head, trail)
    scene.add(group)
    return { ...pass, from: new THREE.Vector3(...pass.start), to: new THREE.Vector3(...pass.end), group, head, trail }
  })
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const point = new THREE.Vector3(), tail = new THREE.Vector3()
  let lastDrift = -1

  function animate(time: number, camera: THREE.PerspectiveCamera) {
    sky.position.copy(camera.position)
    const drift = reducedMotion.matches ? 0 : time
    if (drift !== lastDrift) for (const { batch, poses } of stars) {
      poses.forEach(({ position, scale, phase }, index) => {
        transform.position.copy(position)
        transform.lookAt(0, 0, 0)
        transform.rotateX(0.28 + Math.sin(drift * 0.68 + phase) * 0.34)
        transform.rotateY(Math.cos(drift * 0.74 + phase) * 0.55)
        transform.rotateZ(Math.sin(phase) * 0.42)
        transform.scale.setScalar(scale)
        transform.updateMatrix()
        batch.setMatrixAt(index, transform.matrix)
      })
      batch.instanceMatrix.needsUpdate = true
    }
    lastDrift = drift
    for (const meteor of meteors) {
      const progress = ((time - meteor.phase) % meteor.repeat) / 1.05
      meteor.group.visible = !reducedMotion.matches && time >= meteor.phase && progress < 1
      if (!meteor.group.visible) continue
      const fade = Math.sin(progress * Math.PI)
      point.copy(meteor.from).lerp(meteor.to, progress)
      tail.copy(meteor.to).sub(meteor.from).multiplyScalar(0.36 * fade)
      meteor.head.position.copy(point)
      meteor.head.lookAt(camera.position)
      meteor.head.scale.setScalar(0.075 * fade)
      meteor.head.material.opacity = fade
      const points = meteor.trail.geometry.getAttribute('position')
      for (let i = 0; i < points.count; i++) {
        const amount = 1 - i / (points.count - 1)
        points.setXYZ(i, point.x - tail.x * amount, point.y - tail.y * amount, point.z - tail.z * amount)
      }
      points.needsUpdate = true
      meteor.trail.material.opacity = fade * 0.9
    }
  }
  return { animate }
}
