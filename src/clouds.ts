import * as THREE from 'three'
import { geographic, RADIUS } from './earth'

const noiseGLSL = `float hash(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float noise3(vec3 p) {
        vec3 i = floor(p), t = fract(p);
        t = t*t*(3.0-2.0*t);
        vec3 e = vec3(1.0, 0.0, 0.0);
        return mix(mix(mix(hash(i), hash(i+e.xyy), t.x),
                       mix(hash(i+e.yxy), hash(i+e.xxy), t.x), t.y),
                   mix(mix(hash(i+e.yyx), hash(i+e.xyx), t.x),
                       mix(hash(i+e.yxx), hash(i+1.0), t.x), t.y), t.z);
      }`

// Each lobe has its own center and three radii, including depth for side views.
type CloudLobe = readonly [x: number, y: number, z: number, width: number, height: number, depth: number]
const formations: readonly (readonly CloudLobe[])[] = [
  // Towering cumulus with a small, detached lower shelf.
  [[0, 0.1, 0, 0.73, 0.47, 0.58], [-0.19, 0.66, 0, 0.49, 0.62, 0.47],
    [0.36, 0.42, -0.16, 0.46, 0.47, 0.47], [-0.67, -0.04, 0.15, 0.40, 0.23, 0.33],
    [0.54, -0.65, 0.23, 0.36, 0.16, 0.22]],
  // A wind-stretched bank thinning into a trailing wisp.
  [[-0.94, 0.18, 0, 0.56, 0.48, 0.49], [-0.43, 0.16, -0.09, 0.64, 0.37, 0.48],
    [0.23, 0.07, 0.16, 0.62, 0.26, 0.37], [0.86, 0.01, 0.14, 0.55, 0.15, 0.29],
    [1.48, -0.09, 0.29, 0.31, 0.09, 0.19]],
  // Three small islands, open sky between them.
  [[-1.1, 0.36, -0.1, 0.44, 0.24, 0.33], [-0.87, 0.48, -0.15, 0.27, 0.24, 0.28],
    [0.15, -0.1, 0.31, 0.51, 0.30, 0.39], [0.49, 0.03, 0.18, 0.32, 0.33, 0.29],
    [1.35, 0.38, -0.27, 0.28, 0.15, 0.20]],
  // Two separate thin decks at different heights.
  [[-0.66, -0.16, 0.15, 0.82, 0.16, 0.39], [0.44, -0.12, 0.22, 0.73, 0.19, 0.39],
    [0.72, 0.45, -0.27, 0.59, 0.16, 0.33], [0.03, 0.51, -0.27, 0.42, 0.20, 0.30]],
  // Twin peaks curling up on either side of a shallow saddle.
  [[-0.76, 0.33, -0.14, 0.42, 0.53, 0.40], [-0.39, 0.03, 0, 0.56, 0.30, 0.46],
    [0.32, 0.08, 0.19, 0.55, 0.34, 0.44], [0.72, 0.51, 0.23, 0.42, 0.63, 0.38]],
  // Compact round head with lobes bulging toward and away from the camera.
  [[0, 0.18, 0, 0.80, 0.59, 0.68], [-0.51, 0.09, 0.30, 0.43, 0.34, 0.42],
    [0.50, 0.05, -0.37, 0.47, 0.40, 0.44], [0.16, 0.53, -0.19, 0.48, 0.40, 0.44]],
]

export function makeDaySky(scene: THREE.Scene, globe: THREE.Object3D) {
  const skyShape = new THREE.SphereGeometry(58, 48, 32)
  const dome = new THREE.Mesh(skyShape, new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: {
      low: { value: new THREE.Color('#94c9db') },
      middle: { value: new THREE.Color('#488fc2') },
      high: { value: new THREE.Color('#234f91') },
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 low, middle, high;
      varying vec3 direction;
      ${noiseGLSL}
      void main() {
        vec3 d = normalize(direction);
        float h = d.y + 0.045 * d.x;
        vec3 sky = mix(low, middle, smoothstep(-0.43, 0.06, h));
        sky = mix(sky, high, smoothstep(-0.04, 0.46, h));
        vec3 wind = d * vec3(5.0, 18.0, 5.0);
        wind.y += 1.8 * noise3(d * 4.0);
        float veil = noise3(wind)*0.60 + noise3(wind*2.1)*0.28 + noise3(wind*4.3)*0.12;
        sky = mix(sky, low, smoothstep(0.48, 0.78, veil)*0.26);
        gl_FragColor = vec4(sky, 1.0);
        #include <colorspace_fragment>
      }`,
  }))
  dome.renderOrder = -10
  scene.add(dome)
  // Evenly scatter pinpricks on the dome, with a slight irregularity in longitude.
  const glints = new THREE.BufferGeometry()
  const glintPositions: number[] = []
  for (let i = 0; i < 540; i++) {
    const y = 1 - (i + 0.5) * 2 / 540
    const angle = i * 2.39996 + 0.12 * Math.sin(i * 27.13)
    const r = 55 * Math.sqrt(1 - y * y)
    glintPositions.push(r * Math.cos(angle), 55 * y, r * Math.sin(angle))
  }
  glints.setAttribute('position', new THREE.Float32BufferAttribute(glintPositions, 3))
  const motes = new THREE.Points(glints, new THREE.PointsMaterial({
    color: '#d7e9f6', size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0.34,
    toneMapped: false, depthWrite: false,
  }))
  motes.renderOrder = -9
  dome.add(motes)

  const puff = new THREE.SphereGeometry(1, 24, 16)
  const surface = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      shadowTint: {value: new THREE.Color()},
      sunTint: {value: new THREE.Color()},
    },
    vertexShader: `
      varying vec3 fiberPos;
      varying vec3 viewNormal;
      varying vec3 viewPoint;
      ${noiseGLSL}
      void main() {
        vec3 seed = fract(instanceMatrix[3].xyz * 1.39) * 12.0;
        fiberPos = position + seed;
        float lump = noise3(fiberPos * 3.8) + 0.35 * noise3(fiberPos * 9.0);
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(position * (0.94 + lump * 0.13), 1.0);
        mat3 basis = mat3(instanceMatrix);
        vec3 axisScale = vec3(dot(basis[0],basis[0]), dot(basis[1],basis[1]), dot(basis[2],basis[2]));
        viewNormal = normalMatrix * basis * (normal / axisScale);
        viewPoint = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 fiberPos;
      varying vec3 viewNormal;
      varying vec3 viewPoint;
      uniform vec3 shadowTint, sunTint;
      ${noiseGLSL}
      void main() {
        vec3 n = normalize(viewNormal);
        float nap = noise3(fiberPos * 10.0) * 0.60 + noise3(fiberPos * 26.0) * 0.40;
        float facing = max(0.0, dot(n, normalize(viewPoint)));
        float edge = smoothstep(0.02, 0.42, facing + (nap - 0.5) * 0.38);
        float light = smoothstep(-0.95, 0.9, dot(n, vec3(-0.38,0.76,0.52)) + (nap - 0.5) * 0.46);
        vec3 cotton = mix(shadowTint, sunTint, light) * (0.91 + nap * 0.18);
        gl_FragColor = vec4(cotton, edge);
        if (edge < 0.035) discard;
        #include <colorspace_fragment>
      }`,
  })
  const pose = new THREE.Object3D(), cluster = new THREE.Object3D()
  let seed = 939127
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  function globeClouds(count: number) {
    const matrices: THREE.Matrix4[] = []
    for (let i = 0; i < count; i++) {
      const lat = Math.asin(1 - 2 * (i + 0.5) / count) * 180 / Math.PI
      const normal = geographic(lat, i * 137.51 + 19 + random() * 9, 1)
      const scale = 0.17 + random() * 0.21
      const altitude = 0.16 + scale * 0.66 + random() * 0.09
      cluster.position.copy(normal).multiplyScalar(RADIUS + altitude)
      cluster.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, normal)
      cluster.rotateY(random() * Math.PI * 2)
      cluster.scale.setScalar(scale)
      cluster.updateMatrix()
      const form = formations[(i * 5 + 2) % formations.length]!
      const mirror = random() < 0.5 ? -1 : 1
      const stretch = 0.82 + random() * 0.40, rise = 0.82 + random() * 0.36
      for (const [x, y, z, width, height, depth] of form) {
        const cx = mirror * x * stretch, cy = y * rise
        const size = 0.89 + random() * 0.23
        function addLobe(px: number, py: number, pz: number, r: number) {
          pose.position.set(px, py, pz)
          pose.rotation.set(0, (random() - 0.5) * 0.40, (random() - 0.5) * 0.18)
          pose.scale.set(width * stretch * r, height * rise * r, depth * r)
          pose.updateMatrix()
          matrices.push(new THREE.Matrix4().multiplyMatrices(cluster.matrix, pose.matrix))
        }
        addLobe(cx, cy, z, size)
        // Overlapping smaller tufts break up smooth rims without filling the gaps between banks.
        const angle = random() * Math.PI * 2
        for (let tuft = 0; tuft < 2; tuft++) {
          const a = angle + tuft * 2.7
          addLobe(cx + Math.cos(a) * width * 0.68, cy + Math.sin(a) * height * 0.65,
            z + (random() - 0.5) * depth * 1.18, size * (0.32 + random() * 0.23))
        }
      }
    }
    const bank = new THREE.InstancedMesh(puff, surface, matrices.length)
    matrices.forEach((matrix, index) => bank.setMatrixAt(index, matrix))
    globe.add(bank)
    return bank
  }
  const near = globeClouds(16)
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  return {
    setDaylight(daytime: boolean) {
      dome.visible = daytime
      surface.uniforms.shadowTint!.value.set(daytime ? '#abc0d8' : '#474869')
      surface.uniforms.sunTint!.value.set(daytime ? '#f7e7eb' : '#a6aacd')
    },
    animate(time: number, camera: THREE.Camera) {
      dome.position.copy(camera.position)
      const t = reducedMotion.matches ? 0 : time
      near.rotation.y = t * 0.013
    },
  }
}
