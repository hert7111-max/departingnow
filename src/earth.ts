import * as THREE from 'three'
import land from './data/land'

export const RADIUS = 2.65

export function geographic(latitude: number, longitude: number, radius = RADIUS) {
  const lat = THREE.MathUtils.degToRad(latitude), lon = THREE.MathUtils.degToRad(longitude)
  return new THREE.Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)).multiplyScalar(radius)
}

const regions = land.map(rings => {
  const points = rings[0]!
  return { rings, minX: Math.min(...points.map(p => p[0]!)), maxX: Math.max(...points.map(p => p[0]!)), minY: Math.min(...points.map(p => p[1]!)), maxY: Math.max(...points.map(p => p[1]!)) }
})

function insideRing(x: number, y: number, points: number[][]) {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i]!, b = points[j]!
    if ((a[1]! > y) !== (b[1]! > y) && x < (b[0]! - a[0]!) * (y - a[1]!) / (b[1]! - a[1]!) + a[0]!) inside = !inside
  }
  return inside
}

export function isLand(lat: number, lon: number) {
  // Keep Bali legible at this deliberately chunky resolution.
  if (((lat + 8.4) / 1.1) ** 2 + ((lon - 115.15) / 1.25) ** 2 < 1) return true
  return regions.some(r => lon >= r.minX && lon <= r.maxX && lat >= r.minY && lat <= r.maxY && insideRing(lon, lat, r.rings[0]!) && !r.rings.slice(1).some(hole => insideRing(lon, lat, hole)))
}

export function makeEarth() {
  const geometry = new THREE.IcosahedronGeometry(RADIUS, 48)
  const positions = geometry.getAttribute('position'), colors: number[] = [], water: number[] = []
  const center = new THREE.Vector3(), p = new THREE.Vector3()
  const ocean = new THREE.Color('#21b9cb'), grass = new THREE.Color('#9bc83f')
  const sand = new THREE.Color('#ced476'), snow = new THREE.Color('#e0ecdd')
  for (let i = 0; i < positions.count; i += 3) {
    center.set(0, 0, 0)
    for (let j = 0; j < 3; j++) center.add(p.fromBufferAttribute(positions, i + j))
    center.normalize()
    const lat = THREE.MathUtils.radToDeg(Math.asin(center.y)), lon = THREE.MathUtils.radToDeg(Math.atan2(center.x, center.z))
    const onLand = isLand(lat, lon)
    const noise = Math.sin(center.x * 413.7 + center.y * 831.1 + center.z * 271.9) * 43758.5453
    const desert = onLand && lat > 13 && lat < 31 && lon > -18 && lon < 56
    const polar = lat < -73 || (onLand && lat > 71)
    const color = (polar ? snow : desert ? sand : onLand ? grass : ocean).clone().multiplyScalar(0.95 + 0.1 * Math.sin(center.x * 9 + center.z * 4) * Math.cos(center.y * 12) + (noise - Math.floor(noise)) * 0.055)
    for (let j = 0; j < 3; j++) {
      p.fromBufferAttribute(positions, i + j).normalize()
      const vertexLat = THREE.MathUtils.radToDeg(Math.asin(p.y)), vertexLon = THREE.MathUtils.radToDeg(Math.atan2(p.x, p.z))
      const elevation = isLand(vertexLat, vertexLon) ? 0.024 + 0.009 * Math.sin(p.x * 43) * Math.cos(p.z * 39) : 0
      p.multiplyScalar(RADIUS + elevation)
      positions.setXYZ(i + j, p.x, p.y, p.z)
      water.push(onLand || polar ? 0 : 1)
      colors.push(color.r, color.g, color.b)
    }
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('waterMask', new THREE.Float32BufferAttribute(water, 1))
  geometry.computeVertexNormals()
  const surface = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 })
  // Sample the ripples in globe-local coordinates so they wrap continuously across the ocean.
  surface.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float waterMask; varying float vWater; varying vec3 vTerrain;\n' + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vWater = waterMask; vTerrain = position;')
    shader.fragmentShader = 'varying float vWater; varying vec3 vTerrain;\n' + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 p = vTerrain;
      float swell = sin(p.y * 12.0 + 1.7 * sin(p.x * 2.4 + p.z * 1.8));
      float openWater = smoothstep(0.35, 0.86, sin(p.x * 4.1 - p.z * 2.7) * cos(p.y * 2.6));
      float highlight = smoothstep(0.73, 0.98, swell) * openWater;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.28, 0.75, 0.71), highlight * vWater * 0.19);
    `)
  }
  const mesh = new THREE.Mesh(geometry, surface)
  mesh.receiveShadow = mesh.castShadow = true
  return mesh
}
