import * as THREE from 'three'
import type { Spectrum } from './tab-spectrum'

export function makeWinterLandscape(scene: THREE.Scene) {
  const landscape = new THREE.Group()
  landscape.name = 'winter-landscape'
  scene.add(landscape)
  let seed = 814
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const layers: { group: THREE.Group; width: number; speed: number }[] = []
  function loop(tile: THREE.Group, width: number, speed: number, radius = 1) {
    const group = new THREE.Group()
    for (let index = -radius; index <= radius; index++) {
      const copy = tile.clone()
      copy.position.x = index * width
      group.add(copy)
    }
    landscape.add(group)
    layers.push({ group, width, speed })
  }

  // Sample the sky along each world-space view ray. The bus can turn or tilt
  // without looking past the edge of a distant backdrop.
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: {
      drift: { value: 0 },
      auroraFlow: { value: 0 },
      bands: { value: new THREE.Vector3() },
    },
    vertexShader: `
      varying vec3 worldRay;
      void main() {
        vec3 ray = vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.);
        worldRay = vec3(dot(viewMatrix[0].xyz, ray), dot(viewMatrix[1].xyz, ray), dot(viewMatrix[2].xyz, ray));
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
    fragmentShader: `
      varying vec3 worldRay;
      uniform float drift;
      uniform float auroraFlow;
      uniform vec3 bands;
      float rand(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.-2.*f);
        return mix(mix(rand(i),rand(i+vec2(1,0)),f.x),mix(rand(i+vec2(0,1)),rand(i+1.),f.x),f.y);
      }
      // A warped field of folds with independently changing height, opacity,
      // and feathering. The brightest knots leave long, diffuse tails.
      vec3 emission(float x, float above, float seed, float reach) {
        float time = auroraFlow;
        float wind = x + above * (.12 + noise(vec2(x*.035, seed))*.45);
        wind += (noise(vec2(x*.029, seed + time*.16)) - .5)*11.;
        float broad = noise(vec2(wind*.048, seed + time*.095));
        float filament = noise(vec2(wind*.29, seed*3. + time*.12 + above*.022));
        float hair = noise(vec2(wind*.93, seed*8. + time*.10 + above*.029));
        float thickness = mix(1.2,7.4,broad*broad) * reach;
        float foot = smoothstep(-thickness*1.7, thickness*.62, above);
        float core = exp(-pow(abs(above - thickness*.40)/(thickness+.72), 1.37));
        float height = (7. + broad*17. + filament*7. + bands.x*8.)*reach;
        float tail = foot * exp(-max(0.,above)/height);
        float torn = mix(.36,1.,noise(vec2(wind*.116 + time*.20, above*.10 + seed)));
        float shafts = .27+filament*filament*.71+hair*(.11+bands.z*.12);
        float light = (.15+pow(broad,1.33)*.79) * (core*(.22+.45*filament) + tail*shafts*torn);
        vec3 mint = mix(vec3(.035,.66,.47),vec3(.29,1.,.70),filament*filament);
        vec3 blue = mix(vec3(.055,.34,.54),vec3(.28,.37,.70),bands.z*.60+broad*.32);
        return mix(mint, blue, smoothstep(-2., height, above)) * light;
      }
      vec3 aurora(vec2 p) {
        const float driftRate = .72;
        float x = p.x + auroraFlow * driftRate;
        float warp = (noise(vec2(x*.027, auroraFlow*.115))-.5)*5.2
                   + (noise(vec2(x*.074 + 6., auroraFlow*.16))-.5)*2.7;
        // One long sweep climbs on the right. Two short folds peel away
        // and fade, with different widths and slopes.
        float sweep = 27. + 10.*smoothstep(-68.,54.,x) + 28.*smoothstep(9.,115.,x) + 61.*smoothstep(63.,169.,x)
                    - 14.*smoothstep(-177.,-89.,x) + 10.*smoothstep(-83.,-29.,x) + warp;
        float arc = smoothstep(-219.,-119.,x) * (1.-smoothstep(132.,214.,x));
        float sweptLight = .89 + .24*smoothstep(-72.,26.,x);
        vec3 glow = emission(x, p.y-sweep, 3.17, 1.10) * arc * sweptLight * 1.84;

        float curl = 16. + 27.*smoothstep(-8.,77.,x) - 10.*smoothstep(-70.,-29.,x)
                   + 14.*smoothstep(59.,142.,x) + warp*.57;
        float curlFade = smoothstep(-107.,-44.,x) * (1.-smoothstep(35.,117.,x));
        glow += emission(x+28., p.y-curl, 8.91, .68) * curlFade * .78;

        float brokenVeil = 40. + 20.*smoothstep(-141.,-59.,x) - 27.*smoothstep(-70.,24.,x) + warp*.77;
        float veilFade = smoothstep(-201.,-126.,x) * (1.-smoothstep(-71.,-18.,x));
        glow += emission(x-17., p.y-brokenVeil, 12.77, 1.35) * veilFade * .51;
        return glow * (.92 + bands.y*.49);
      }
      float starField(vec2 p, float density, float threshold) {
        vec2 cell = floor(p*density);
        vec2 center = vec2(rand(cell+17.2),rand(cell+45.6))*.68+.16;
        float dist = length(fract(p*density)-center);
        float size = mix(.038,.10,rand(cell+87.));
        return (1.-smoothstep(size*.32,size*1.55,dist)) * smoothstep(threshold,1.,rand(cell+9.4));
      }
      void main() {
        vec2 p = cameraPosition.xy + worldRay.xy * ((cameraPosition.z + 157.) / max(.14,-worldRay.z));
        float h = clamp((p.y + 10.) / 65.,0.,1.);
        vec3 color = mix(vec3(.35,.45,.56),vec3(.025,.082,.17),pow(h,.71));
        float sunset = exp(-length((p-vec2(18.,0.))/vec2(101.,12.))*1.15);
        color = mix(color,vec3(.61,.45,.48),sunset*.51);
        float stars = starField(p+34.7,.53,.74) * .56 + starField(p,1.37,.86)*.43;
        color += vec3(.62,.79,1.) * stars * smoothstep(10.,47.,p.y);
        color += aurora(p);

        vec2 cloud = vec2((p.x-drift*.57)*.024,p.y*.14);
        float n = noise(cloud)*.62+noise(cloud*2.2)*.26+noise(cloud*4.7)*.12;
        float cover = smoothstep(.46,.77,n)*smoothstep(-4.,18.,p.y);
        vec3 cloudColor = mix(vec3(.17,.23,.34),vec3(.49,.39,.46),sunset*.65);
        color = mix(color,cloudColor,cover*.62);
        float grit = rand(floor(p*8.))*.010;
        gl_FragColor = vec4(color + grit,1.);
      }`,
    depthWrite: false,
    depthTest: false,
  }))
  sky.name = 'winter-sky'
  sky.frustumCulled = false
  sky.renderOrder = -100
  landscape.add(sky)

  const snow = new THREE.Color('#c9d9e7')
  const paleSnow = new THREE.Color('#ecedf2')
  const stone = new THREE.Color('#677a92')
  const shadow = new THREE.Color('#637e9c')
  const ice = new THREE.Color('#89b4c8')
  function terrain(width: number, xSteps: number, zSteps: number, vertex: (x: number, row: number) => THREE.Vector3, color: (p: THREE.Vector3, normal: THREE.Vector3) => THREE.Color) {
    const positions: number[] = [], colors: number[] = []
    const normal = new THREE.Vector3(), edge = new THREE.Vector3(), center = new THREE.Vector3()
    const point = (column: number, row: number) => vertex(width * (column / xSteps - 0.5), row / zSteps)
    function triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) {
      normal.subVectors(b, a).cross(edge.subVectors(c, a)).normalize()
      center.copy(a).add(b).add(c).multiplyScalar(1 / 3)
      const tone = color(center, normal)
      for (const point of [a, b, c]) {
        positions.push(point.x, point.y, point.z)
        colors.push(tone.r, tone.g, tone.b)
      }
    }
    for (let x = 0; x < xSteps; x++) for (let z = 0; z < zSteps; z++) {
      const a = point(x, z), b = point(x + 1, z), c = point(x, z + 1), d = point(x + 1, z + 1)
      if ((x + z) % 2) { triangle(a, b, c); triangle(b, d, c) }
      else { triangle(a, d, c); triangle(a, b, d) }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geometry.computeVertexNormals()
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, side: THREE.DoubleSide })
    const group = new THREE.Group()
    group.add(new THREE.Mesh(geometry, mat))
    return group
  }

  function ridge(width: number, near: number, height: number, palette: THREE.Color, speed: number) {
    const tile = terrain(width, 78, 10, (x, row) => {
      const t = x / width * Math.PI * 2
      const brokenPeaks = 0.48 + 0.19 * Math.sin(t * 3 + 1.1) + 0.17 * Math.cos(t * 5 - 0.8)
        + 0.09 * Math.sin(t * 13) + 0.055 * Math.sin(t * 27)
      const profile = Math.pow(Math.sin(row * Math.PI), 1.15) * (0.95 + 0.06 * Math.sin(t * 11 + row * 17))
      const facets = Math.sin(t * 32 + row * 6) * Math.sin(row * 19) * 0.28
      return new THREE.Vector3(x, -6 + height * brokenPeaks * profile + facets, near - row * 23 - Math.sin(t * 7) * Math.sin(row * Math.PI) * 1.5)
    }, (p, n) => {
      const t = p.x / width * Math.PI * 2
      const erosion = Math.sin(t * 24 + p.z * 0.72) + 0.7 * Math.cos(t * 43 - p.z * 0.21)
      const snowLine = THREE.MathUtils.smoothstep(p.y + erosion * 1.45 + Math.abs(n.y) * 1.6, -2.8, 4.7)
      return palette.clone().lerp(shadow, 0.22 + (1 - Math.abs(n.y)) * 0.28)
        .lerp(paleSnow, snowLine * 0.87).multiplyScalar(0.84 + random() * 0.30)
    })
    loop(tile, width, speed, 2)
  }
  // The valley rolls under the ridges all the way out to the distant horizon.
  const basinWidth = 275
  const basin = terrain(basinWidth, 84, 25, (x, row) => {
    const t = x / basinWidth * Math.PI * 2
    const elevation = -4.72 + Math.sin(t * 11 + row * 17) * 0.15 + Math.sin(t * 23 - row * 9) * 0.12
    return new THREE.Vector3(x, elevation, -45 - row * 155)
  }, (point) => {
    const fade = THREE.MathUtils.smoothstep(-point.z, 56, 185)
    return snow.clone().lerp(shadow, 0.20 + fade * 0.37).multiplyScalar(0.88 + random() * 0.17)
  })
  loop(basin, basinWidth, 1.55, 2)
  ridge(290, -163, 19, new THREE.Color('#849cb7'), 0.66)
  ridge(246, -112, 25, new THREE.Color('#8a9aba'), 1.05)
  ridge(184, -78, 22, new THREE.Color('#7589a7'), 1.55)
  ridge(132, -48, 14, stone, 2.15)

  const valley = terrain(120, 83, 33, (x, row) => {
    const t = x / 120 * Math.PI * 2
    const z = -2.9 - row * 60
    const banks = Math.exp(-Math.pow((row - 0.29 - Math.sin(t * 3) * 0.066) / 0.09, 2))
    const y = -4.15 - banks * 0.34 + Math.sin(t * 5 + row * 13) * 0.21 + Math.sin(t * 18 - row * 38) * 0.13
    return new THREE.Vector3(x, y, z)
  }, (p) => {
    const t = p.x / 120 * Math.PI * 2
    const river = Math.abs((-p.z - 2.9) / 60 - 0.29 - Math.sin(t * 3) * 0.066)
    if (river < 0.053) return ice.clone().lerp(shadow, random() * 0.52).multiplyScalar(0.83 + random() * 0.26)
    return snow.clone().lerp(stone, random() < 0.12 ? 0.31 : random() * 0.12).multiplyScalar(0.92 + random() * 0.16)
  })
  loop(valley, 120, 3.3)

  const town = new THREE.Group()
  const houseCount = 96
  const dummy = new THREE.Object3D()
  const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 1 }), houseCount)
  const roofs = new THREE.InstancedMesh(new THREE.ConeGeometry(0.75, 0.43, 4), new THREE.MeshStandardMaterial({ color: '#c7d6e3', flatShading: true }), houseCount)
  const windows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffc781', toneMapped: false }), houseCount * 3)
  const houseColors = ['#556e7d', '#7f767d', '#956765', '#5e8188', '#aaa6a0'].map(color => new THREE.Color(color))
  function instance(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw = 0) {
    dummy.position.set(x, y, z)
    dummy.rotation.y = yaw
    dummy.scale.set(sx, sy, sz)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
  }
  for (let i = 0; i < houseCount; i++) {
    const cluster = i % 4
    const x = -46 + cluster * 29 + (random() - 0.5) * 23
    const z = -27 - Math.floor(i / 28) * 4 - random() * 2.7
    const w = 0.45 + random() * 0.72, h = 0.42 + random() * 0.59, d = 0.58 + random() * 0.51
    const y = -4.05
    instance(walls, i, x, y + h / 2, z, w, h, d)
    walls.setColorAt(i, houseColors[i % houseColors.length]!)
    instance(roofs, i, x, y + h + 0.067, z, w * 1.08, 0.67, d * 1.08, Math.PI / 4)
    for (let j = 0; j < 3; j++) {
      instance(windows, i * 3 + j, x + (j - 1) * w * 0.27, y + h * 0.61, z + d / 2 + 0.007, w * 0.13, h * 0.23, 1)
      windows.setColorAt(i * 3 + j, new THREE.Color(random() > 0.21 ? '#fff2bb' : '#385272'))
    }
  }
  town.add(walls, roofs, windows)

  const glow = document.createElement('canvas')
  glow.width = glow.height = 32
  const ctx = glow.getContext('2d')!
  const halo = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
  halo.addColorStop(0, '#fff1b7')
  halo.addColorStop(0.15, '#ffc67e80')
  halo.addColorStop(1, '#eda75f00')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, 32, 32)
  const lamp = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glow), transparent: true, depthWrite: false, fog: false, toneMapped: false })
  const poles = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#536778' }), 27)
  for (let i = 0; i < 27; i++) {
    const x = -52 + i * 4
    const z = -26 + Math.sin(i * 0.4) * 1.8
    const light = new THREE.Sprite(lamp)
    light.position.set(x, -3.28, z)
    light.scale.setScalar(0.65)
    town.add(light)
    instance(poles, i, x, -3.71, z, 0.033, 0.85, 0.033)
  }
  town.add(poles)
  loop(town, 120, 3.3)

  const shrubs = new THREE.Group()
  const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ flatShading: true }), 108)
  const rockColors = ['#718291', '#acb9c5', '#899b9e', '#7e8497'].map(color => new THREE.Color(color))
  for (let i = 0; i < rocks.count; i++) {
    const x = (random() - 0.5) * 63, z = -4 - random() * 7
    const scale = 0.08 + random() * 0.45
    instance(rocks, i, x, -3.96, z, scale * 1.65, scale * 0.6, scale, random() * Math.PI)
    rocks.setColorAt(i, rockColors[i % rockColors.length]!)
  }
  shrubs.add(rocks)
  loop(shrubs, 64, 4.15)

  const roadside = new THREE.Group()
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#839398', roughness: 1 }), 8)
  const reflectors = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#e4b974' }), 8)
  for (let i = 0; i < 8; i++) {
    const x = -28 + i * 8
    instance(posts, i, x, -2.9, -5.2, 0.09, 2.45, 0.09)
    instance(reflectors, i, x, -1.74, -5.15, 0.12, 0.13, 0.02)
  }
  roadside.add(posts, reflectors)
  loop(roadside, 64, 4.35)

  function snowTexture(crystal: boolean) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const paint = canvas.getContext('2d')!
    const halo = paint.createRadialGradient(32, 32, 1, 32, 32, 31)
    halo.addColorStop(0, crystal ? '#ffffffb5' : '#ffffff')
    halo.addColorStop(0.30, crystal ? '#ffffff56' : '#f6fbffe0')
    halo.addColorStop(1, '#eaf4ff00')
    paint.fillStyle = halo
    paint.fillRect(0, 0, 64, 64)
    if (crystal) {
      paint.translate(32, 32)
      paint.lineCap = 'round'
      paint.strokeStyle = '#f6fbffc9'
      paint.lineWidth = 2.5
      for (let arm = 0; arm < 6; arm++) {
        paint.beginPath()
        paint.moveTo(0, 0)
        paint.lineTo(0, -24)
        paint.moveTo(-6, -17)
        paint.lineTo(0, -11)
        paint.lineTo(6, -17)
        paint.stroke()
        paint.rotate(Math.PI / 3)
      }
    }
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    return texture
  }
  const crystalFlake = snowTexture(true)
  const softFlake = snowTexture(false)
  const renderSize = new THREE.Vector2()
  const flakeLayers = [
    { count: 108, range: 44, near: -1.4, depth: 7.6, size: 0.16, opacity: 0.76, fall: 0.27, texture: crystalFlake },
    { count: 183, range: 69, near: -8, depth: 15, size: 0.135, opacity: 0.74, fall: 0.22, texture: softFlake },
    { count: 270, range: 116, near: -20, depth: 30, size: 0.108, opacity: 0.53, fall: 0.17, texture: softFlake },
  ].map(layer => {
    const flakes = new Float32Array(layer.count * 3)
    const variation = new Float32Array(layer.count)
    const styles = new Float32Array(layer.count * 3)
    for (let i = 0; i < layer.count; i++) {
      const index = i * 3
      flakes[index] = (random() - 0.5) * layer.range
      flakes[index + 1] = random() * 17 - 4.6
      flakes[index + 2] = layer.near - random() * layer.depth
      variation[i] = random()
      styles[index] = 0.61 + random() * 1.08
      styles[index + 1] = 0.35 + random() * 0.65
      styles[index + 2] = random() * 6.283
    }
    const geometry = new THREE.BufferGeometry()
    const position = new THREE.BufferAttribute(flakes, 3).setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('position', position)
    geometry.setAttribute('style', new THREE.BufferAttribute(styles, 3))
    const uniforms = {
      flakeMap: { value: layer.texture },
      diameter: { value: layer.size },
      opacity: { value: layer.opacity },
      range: { value: layer.range },
      pixelHeight: { value: 1 },
      snowfallTime: { value: 0 },
    }
    const snowfall = new THREE.Points(geometry, new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: `
        attribute vec3 style;
        uniform float diameter, opacity, range, pixelHeight, snowfallTime;
        varying float flakeAlpha, angle;
        void main() {
          vec4 point = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * point;
          gl_PointSize = max(1., diameter * style.x * pixelHeight * projectionMatrix[1][1] * .5 / -point.z);
          float verticalFade = smoothstep(-4.6,-2.6,position.y) * (1.-smoothstep(10.8,12.4,position.y));
          float horizontalFade = 1.-smoothstep(range*.44,range*.5,abs(position.x));
          flakeAlpha = opacity * style.y * verticalFade * horizontalFade;
          angle = style.z + snowfallTime * (.20 + .29*sin(style.z));
        }`,
      fragmentShader: `
        uniform sampler2D flakeMap;
        varying float flakeAlpha, angle;
        void main() {
          float s = sin(angle), c = cos(angle);
          vec2 uv = mat2(c,-s,s,c) * (gl_PointCoord-.5) + .5;
          vec4 flake = texture2D(flakeMap, uv);
          gl_FragColor = vec4(flake.rgb, flake.a * flakeAlpha);
          #include <colorspace_fragment>
        }`,
    }))
    snowfall.name = 'snowfall'
    snowfall.frustumCulled = false
    snowfall.onBeforeRender = renderer => {
      uniforms.pixelHeight.value = renderer.getDrawingBufferSize(renderSize).y
    }
    landscape.add(snowfall)
    return { ...layer, flakes, variation, position, uniforms }
  })

  let travelTime = 0
  return {
    advance(dt: number, spectrum: Spectrum) {
      travelTime += dt
      for (const { group, width, speed } of layers) group.position.x = (travelTime * speed) % width
      sky.material.uniforms.drift!.value = travelTime * 0.52
      sky.material.uniforms.auroraFlow!.value += dt * (0.23 + spectrum.bass * 0.75 + spectrum.mid * 0.38)
      const bands = sky.material.uniforms.bands!.value as THREE.Vector3
      const blend = 1 - Math.exp(-dt * 5)
      bands.x += (spectrum.bass - bands.x) * blend
      bands.y += (spectrum.mid - bands.y) * blend
      bands.z += (spectrum.treble - bands.z) * blend
      for (const { flakes, variation, fall, range, position, uniforms } of flakeLayers) {
        uniforms.snowfallTime.value = travelTime
        for (let i = 0; i < variation.length; i++) {
          const index = i * 3
          const seed = variation[i]!
          const sway = Math.sin(travelTime * (0.63 + seed * 0.66) + seed * 21)
          flakes[index]! += dt * (0.40 + seed * 0.45 + sway * 0.41)
          flakes[index + 1]! -= dt * fall * (0.68 + seed * 0.87 + sway * 0.12)
          if (flakes[index]! > range / 2) flakes[index] = -range / 2
          if (flakes[index + 1]! < -4.6) flakes[index + 1] = 12.4
        }
        position.needsUpdate = true
      }
    },
  }
}
