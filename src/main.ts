import { makeMongolia } from './mongolia'
import './style.css'
import * as THREE from 'three'
import { makeEarth, geographic, RADIUS } from './earth'
import { makeCyclist } from './character'
import { makeCyclistNavigation } from './cyclist-navigation'
import { makeDaySky } from './clouds'
import { makeNightSky } from './night-sky'
import { makeGlobeLife } from './globe-life'
import { makeDestinationBadges } from './destination-badges'
import { HAND_ANCHOR_RADIUS, PinchGesture } from './pinch-gesture'
import { makeDahab } from './dahab'
import { makeAustralia } from './australia'
import { makeIcelandScene } from './iceland'
import { createHandTracking } from './hand-tracking'
import { createTravelAudio } from './audio'
import type { PassengerReaction } from './character'

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <canvas id="world" aria-label="드래그로 회전하고 휠 또는 두 손가락으로 확대하는 여행 지구본" tabindex="0"></canvas>
  <div id="destinations"></div>
  <div class="grain" aria-hidden="true"></div>
  <div class="journey-controls" hidden>
    <button id="back-to-world" aria-label="Return to globe"><svg viewBox="0 0 24 24"><path d="m9 5-7 7 7 7M2 12h19"/></svg></button>
  </div>
  <div class="scene-transition" aria-hidden="true"></div>
  <div class="view-controls">
    <button id="zoom-in" aria-label="확대"><svg viewBox="0 0 20 20"><path d="M10 4v12M4 10h12"/></svg></button><span></span>
    <button id="zoom-out" aria-label="축소"><svg viewBox="0 0 20 20"><path d="M4 10h12"/></svg></button>
  </div>`

const canvas = document.querySelector<HTMLCanvasElement>('#world')!
type CabinPress = { pointerId: number; reaction?: PassengerReaction; x: number; y: number; moved: boolean }
let cabinPress: CabinPress | undefined
let handDraggingCabin = false
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' })
renderer.setPixelRatio(1)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.87
renderer.setClearColor(0x000000, 0)
const scene = new THREE.Scene()
const destinationBadges = makeDestinationBadges()
const cyclistLayer = 1
const iceland = makeIcelandScene()
const audio = createTravelAudio()
let australia: ReturnType<typeof makeAustralia> | undefined
let dahab: ReturnType<typeof makeDahab> | undefined
let mongolia: ReturnType<typeof makeMongolia> | undefined
let route: 'globe' | 'iceland' | 'australia' | 'dahab' | 'mongolia' = 'globe'
const camera = new THREE.PerspectiveCamera(37, 1, 0.1, 85)
const orbitCenter = new THREE.Vector3(0, 0.28, 0)
let orbitYaw = 0, orbitPitch = 0, orbitDistance = 12.2
function positionCamera() {
  const horizontal = Math.cos(orbitPitch) * orbitDistance
  camera.position.set(-Math.sin(orbitYaw) * horizontal, Math.sin(orbitPitch) * orbitDistance + 0.07, Math.cos(orbitYaw) * horizontal)
    .add(orbitCenter)
  camera.lookAt(orbitCenter)
  camera.updateMatrixWorld(true)
}
function moveOrbit(yaw: number, pitch: number) {
  orbitYaw = (orbitYaw + yaw) % (Math.PI * 2)
  orbitPitch = THREE.MathUtils.clamp(orbitPitch + pitch, -1.1, 1.1)
}
const ambient = new THREE.HemisphereLight('#cadcff', '#7576a1', 1.85)
scene.add(ambient)
const sunlight = new THREE.DirectionalLight('#fff1df', 2.65)
sunlight.position.set(-4, 7, 7)
sunlight.castShadow = true
sunlight.shadow.mapSize.set(1024, 1024)
sunlight.shadow.camera.left = sunlight.shadow.camera.bottom = -4
sunlight.shadow.camera.right = sunlight.shadow.camera.top = 4
sunlight.shadow.normalBias = 0.025
sunlight.shadow.bias = -0.0004
sunlight.shadow.camera.near = 1
sunlight.shadow.camera.far = 20
sunlight.shadow.radius = 3
scene.add(sunlight)
const fill = new THREE.DirectionalLight('#a9bfff', 1.25)
fill.position.set(5, 0, -4)
scene.add(fill)

const night = new THREE.Group()
scene.add(night)
const sky = makeNightSky(night)
const orientation = new THREE.Group()
orientation.rotation.z = -0.12
scene.add(orientation)
const globe = new THREE.Group()
globe.rotation.y = -0.68
orientation.add(globe)
const earth = makeEarth()
globe.add(earth)
const day = makeDaySky(scene, globe)
let nextClockCheck = 0, daytime = false

const haloCanvas = document.createElement('canvas')
haloCanvas.width = haloCanvas.height = 128
const haloContext = haloCanvas.getContext('2d')!
const haloGradient = haloContext.createRadialGradient(64, 64, 44, 64, 64, 64)
haloGradient.addColorStop(0, 'rgba(151,182,255,0.56)')
haloGradient.addColorStop(0.47, 'rgba(98,128,255,0.26)')
haloGradient.addColorStop(1, 'rgba(98,128,255,0)')
haloContext.fillStyle = haloGradient
haloContext.fillRect(0, 0, 128, 128)
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(haloCanvas), depthWrite: false, opacity: 0.50 }))
halo.scale.setScalar(8.2)
halo.position.z = -0.6
scene.add(halo)

const cyclist = makeCyclist()
cyclist.root.traverse(object => object.layers.enable(cyclistLayer))
for (const light of [ambient, sunlight, fill]) light.layers.enable(cyclistLayer)
globe.add(cyclist.root)
const ride = makeCyclistNavigation(new THREE.Vector3(0.212, 0.961, 0.143), new THREE.Vector3(1, 0, 0))
const rideRadius = RADIUS + 0.025
const side = new THREE.Vector3()
const riderMatrix = new THREE.Matrix4()
const gazePoint = new THREE.Vector3()
let selectedDestination = -1, lookUntil = 0, lookAtViewerUntil = 0, departAt = Infinity

const destinations = [
  { name: 'Iceland', lat: 64.96, lon: -19.02, color: '#859dfa', offset: -0.40 },
  { name: 'United Kingdom', lat: 54.2, lon: -2.7, color: '#b997f9', offset: 0.29 },
  { name: 'Bali', lat: -8.41, lon: 115.19, color: '#83c7fb', offset: 0.61 },
  { name: 'Australia', lat: -25.27, lon: 133.77, color: '#b69af0', offset: -0.70 },
  { name: 'Mongolia', lat: 46.86, lon: 103.84, color: '#8eaaf9', offset: -0.68 },
  { name: 'Portugal', lat: 39.55, lon: -8.05, color: '#9eb0fb', offset: -0.28 },
  { name: 'Dahab', lat: 28.49, lon: 34.50, color: '#a8a1fa', offset: 0.57 },
]
const pinProfile = [[0, 0], [0.035, 0.06], [0.105, 0.16], [0.145, 0.25], [0.147, 0.32], [0.115, 0.395], [0.06, 0.435], [0, 0.45]].map(([x, y]) => new THREE.Vector2(x, y))
const pinGeometry = new THREE.LatheGeometry(pinProfile, 10)
const pinThread = new THREE.LineBasicMaterial({ color: '#d5dff2', transparent: true, opacity: 0.42, depthWrite: false })
const labelLayer = document.querySelector<HTMLDivElement>('#destinations')!
let labelHover = -1
const pins = destinations.map((destination, index) => {
  const group = new THREE.Group()
  const radial = geographic(destination.lat, destination.lon, 1)
  const drop = new THREE.Mesh(pinGeometry, new THREE.MeshStandardMaterial({ color: destination.color, roughness: 0.85, flatShading: true }))
  drop.castShadow = true
  group.add(drop)
  const center = new THREE.Mesh(new THREE.CircleGeometry(0.063, 12), new THREE.MeshBasicMaterial({ color: '#fff4d5', side: THREE.DoubleSide }))
  center.position.set(0, 0.286, 0.146)
  group.add(center)
  globe.add(group)
  const anchor = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.085, 16), new THREE.MeshBasicMaterial({ color: '#fcf0c8', side: THREE.DoubleSide, transparent: true, opacity: 0.70, depthWrite: false }))
  anchor.position.copy(radial).multiplyScalar(RADIUS + 0.045)
  anchor.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), radial)
  globe.add(anchor)
  const offset = destination.offset ?? 0
  let thread: THREE.Line | undefined
  if (offset) {
    const points = new THREE.Float32BufferAttribute([
      anchor.position.x, anchor.position.y, anchor.position.z,
      anchor.position.x, anchor.position.y, anchor.position.z,
    ], 3)
    thread = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', points), pinThread)
    thread.frustumCulled = false
    globe.add(thread)
  }
  const label = document.createElement('button')
  label.className = 'destination'
  label.textContent = destination.name
  label.setAttribute('aria-label', destination.name)
  label.dataset.destination = `${index}`
  labelLayer.append(label)
  label.addEventListener('pointerenter', () => { labelHover = index })
  label.addEventListener('pointerleave', () => { labelHover = -1 })
  label.addEventListener('focus', () => { labelHover = index })
  label.addEventListener('blur', () => { labelHover = -1 })
  label.addEventListener('click', event => { if (event.detail === 0) openDestination(index) })
  const pin = { group, radial, drop, label, badge: destinationBadges.attach(label), index, anchor, offset, thread,
    scale: 1, pulse: 0, screen: new THREE.Vector3(), badgeScreen: new THREE.Vector3(), visible: false, active: false, selected: false }
  return pin
})
const pinMeshes = pins.map(pin => pin.drop)
const globeLife = makeGlobeLife(globe, pins.map(pin => pin.radial))

const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2(10, 10)
const localCamera = new THREE.Vector3(), facing = new THREE.Vector3(), right = new THREE.Vector3()
const cameraRight = new THREE.Vector3(), globeRotation = new THREE.Quaternion()
const world = new THREE.Vector3(), labelPoint = new THREE.Vector3(), toPoint = new THREE.Vector3()
const pinMatrix = new THREE.Matrix4()
const riderScreen = new THREE.Vector3()
const riderBox = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
const surface = new THREE.Sphere(new THREE.Vector3(), RADIUS)
const drivePoint = new THREE.Vector3()
const rayPointer = new THREE.Vector2()
type GlobeTarget = 'cyclist' | 'surface'
let width = innerWidth, height = innerHeight
let zoom = 1, targetZoom = 1
let dragging = false, dragDistance = 0, lastX = 0, lastY = 0
let velocityX = 0, velocityY = 0, lastInteraction = -100
let elapsed = 0, lastTime = performance.now(), hovered = -1, pinchDistance = 0
let nativePressedTarget: GlobeTarget | number | undefined
let handDragging = false, handX = 0, handY = 0
let handDraggingMusic = false
let handHover: HTMLButtonElement | null = null
const globePinch = new PinchGesture<HTMLButtonElement | GlobeTarget>()
const pointers = new Map<number, THREE.Vector2>()

function resize() {
  width = innerWidth
  height = innerHeight
  camera.aspect = width / height
  orbitDistance = 12.2 * Math.max(1, 0.86 / camera.aspect)
  positionCamera()
  camera.updateProjectionMatrix()
  const resolution = route === 'dahab' || route === 'mongolia' ? Math.min(1.5,devicePixelRatio,2048/width) : Math.min(1, Math.max(0.72, 1000 / width))
  renderer.setSize(Math.round(width * resolution), Math.round(height * resolution), false)
  destinationBadges.resize(width, height)
  iceland.resize(width, height)
  australia?.resize(width,height)
  dahab?.resize(width,height)
  mongolia?.resize(width,height)
}
resize()
window.addEventListener('resize', resize)
function interact() {
  lastInteraction = elapsed
  document.body.classList.add('has-interacted')
}
function setZoom(value: number) {
  targetZoom = THREE.MathUtils.clamp(value, 0.91, 1.13)
  interact()
}
document.querySelector('#zoom-in')!.addEventListener('click', () => setZoom(targetZoom + 0.055))
document.querySelector('#zoom-out')!.addEventListener('click', () => setZoom(targetZoom - 0.055))
canvas.addEventListener('wheel', event => {
  event.preventDefault()
  if (route === 'dahab') {dahab?.zoom(event.deltaY);return}
  if (route === 'australia') {
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1)
    australia?.zoomBy(Math.exp(-THREE.MathUtils.clamp(pixels,-300,300)*.0018),event.clientX/width,event.clientY/height)
  } else if (route === 'globe') setZoom(targetZoom - event.deltaY * 0.00045)
}, { passive: false })
let parkPress: {id:number; x:number; y:number; moved:boolean} | undefined
// A small release walks. A wider opening or a held pinch followed by a spread zooms.
let parkSpread: { started: number; x: number; y: number; widest: number; zooming: boolean; lastGrowth: number } | undefined
let parkTapTimer: number | undefined
let lastParkTap = -Infinity, tapX=0,tapY=0
function parkRelease(x:number,y:number) {
  if(australia?.greet(x/width,y/height)){lastParkTap=-Infinity;return}
  const now=performance.now()
  if(now-lastParkTap<420 && Math.hypot(x-tapX,y-tapY)<26) {
    australia?.rest();lastParkTap=-Infinity
  } else {
    australia?.go(x/width,y/height);lastParkTap=now;tapX=x;tapY=y
  }
}
function parkMove(x:number,y:number){
  if(!parkPress) return
  const dx=x-parkPress.x,dy=y-parkPress.y
  if(!parkPress.moved && Math.hypot(dx,dy)<(parkPress.id===-1 ? 24 : 5)) return
  parkSpread=undefined
  parkPress.moved=true;australia?.pan(dx,dy)
  parkPress.x=x;parkPress.y=y
}
function beginPointer(event: PointerEvent) {
  if(route==='mongolia' && event.button===0){
    canvas.focus({preventScroll:true})
    mongolia?.go(event.clientX/width,event.clientY/height)
    return
  }
  if (route === 'australia' && event.button === 0) {
    canvas.focus({preventScroll:true})
    parkPress={id:event.pointerId,x:event.clientX,y:event.clientY,moved:false}
    canvas.setPointerCapture(event.pointerId)
    return
  }
  if ((route === 'iceland' || route === 'dahab') && event.button === 0) {
    if (cabinPress || handDraggingCabin) return
    const reaction = route === 'dahab' ? undefined : iceland.pickReaction(event.clientX / width, event.clientY / height)
    cabinPress = { pointerId: event.pointerId, reaction, x: event.clientX, y: event.clientY, moved: false }
    canvas.setPointerCapture(event.pointerId)
    return
  }
  if (route !== 'globe' || event.button !== 0) return
  nativePressedTarget = pointers.size ? undefined : nativeTargetAt(event.clientX, event.clientY)
  canvas.setPointerCapture(event.pointerId)
  pointers.set(event.pointerId, new THREE.Vector2(event.clientX, event.clientY))
  dragging = true
  dragDistance = 0
  lastX = event.clientX
  lastY = event.clientY
  velocityX = velocityY = 0
  if (pointers.size === 2) {
    const values = [...pointers.values()]
    pinchDistance = values[0]!.distanceTo(values[1]!)
  }
  interact()
  canvas.classList.add('is-dragging')
}
canvas.addEventListener('mousedown',event=>{
  if((route==='dahab'||route==='mongolia') && event.button===1){
    event.preventDefault()
    if(route==='mongolia')mongolia?.relax()
    else dahab?.relax()
  }
})
canvas.addEventListener('auxclick',event=>{
  if((route==='dahab'||route==='mongolia') && event.button===1)event.preventDefault()
})
canvas.addEventListener('pointerdown', beginPointer)
labelLayer.addEventListener('pointerdown', event => {
  if ((event.target as Element).closest('.destination')) beginPointer(event)
})
canvas.addEventListener('pointermove', event => {
  if(route==='australia' && parkPress?.id===event.pointerId){parkMove(event.clientX,event.clientY);return}

  if (route === 'iceland' || route === 'dahab') {
    const press = cabinPress
    if (press?.pointerId === event.pointerId) {
      const dx = event.clientX - press.x, dy = event.clientY - press.y
      if (!press.moved && Math.hypot(dx, dy) < 5) return
      press.moved = true
      press.x = event.clientX
      press.y = event.clientY
      if (!press.reaction) {
        if(route==='dahab') dahab?.moveView(dx,dy)
        else iceland.moveView(dx, dy)
        canvas.classList.add('is-cabin-dragging')
      }
      return
    }
    if (route==='iceland' && !handTracking.pointer.visible) canvas.classList.toggle('is-passenger-target', !!iceland.pickReaction(event.clientX / width, event.clientY / height))
    return
  }
  if (route !== 'globe' || (handTracking.pointer.visible && !pointers.has(event.pointerId))) return
  pointer.set(event.clientX / width * 2 - 1, -(event.clientY / height) * 2 + 1)
  if (!pointers.has(event.pointerId)) return
  pointers.set(event.pointerId, new THREE.Vector2(event.clientX, event.clientY))
  if (pointers.size === 2) {
    const values = [...pointers.values()]
    const distance = values[0]!.distanceTo(values[1]!)
    if (pinchDistance > 0) setZoom(targetZoom * distance / pinchDistance)
    pinchDistance = distance
  } else {
    const dx = event.clientX - lastX, dy = event.clientY - lastY
    dragDistance += Math.abs(dx) + Math.abs(dy)
    lastX = event.clientX
    lastY = event.clientY
    if (dragDistance < 8) return
    velocityX = dx * 0.004
    velocityY = dy * 0.003
    moveOrbit(velocityX, velocityY)
  }
  lastX = event.clientX
  lastY = event.clientY
  interact()
})
function release(event: PointerEvent, cancelled = false) {
  if(route==='australia'){
    if(parkPress?.id===event.pointerId){
      if(!cancelled && !parkPress.moved) parkRelease(event.clientX,event.clientY)
      parkPress=undefined
    }
    return
  }
  if (route === 'iceland' || route === 'dahab') {
    if (cabinPress?.pointerId !== event.pointerId) return
    if(route==='dahab' && !cancelled && !cabinPress.moved) dahab?.walkTo(event.clientX/width,event.clientY/height)
    if (!cancelled && !cabinPress.moved && cabinPress.reaction
      && iceland.pickReaction(event.clientX / width, event.clientY / height) === cabinPress.reaction) {
      iceland.react(cabinPress.reaction, elapsed)
    }
    cabinPress = undefined
    canvas.classList.remove('is-cabin-dragging')
    return
  }
  const target = nativePressedTarget
  if (!cancelled && dragDistance < 8 && target !== undefined && pointers.size === 1 && pointers.has(event.pointerId)
    && nativeTargetAt(event.clientX, event.clientY) === target) {
    if (typeof target === 'number') openDestination(target)
    else activateGlobe(target, event.clientX, event.clientY)
  }
  nativePressedTarget = undefined
  pointers.delete(event.pointerId)
  pinchDistance = 0
  const remaining = [...pointers.values()][0]
  if (remaining) { lastX = remaining.x; lastY = remaining.y }
  dragging = pointers.size > 0
  if (!dragging) canvas.classList.remove('is-dragging')
}
canvas.addEventListener('pointerup', release)
canvas.addEventListener('pointercancel', event => release(event, true))
canvas.addEventListener('lostpointercapture', event => {
  if (cabinPress?.pointerId === event.pointerId || pointers.has(event.pointerId)) release(event, true)
})
canvas.addEventListener('pointerleave', () => {
  pointer.set(10, 10)
  canvas.classList.remove('is-passenger-target')
})
canvas.addEventListener('keydown', event => {
  if (event.key === 'Escape') { selectedDestination = -1; departAt = Infinity; location.hash = ''; return }
  if (route === 'dahab') return
  if (route === 'iceland') {
    if (event.key === 'Enter' && !event.repeat) iceland.react(event.shiftKey ? 'head' : 'shoulder', elapsed)
    else if (event.key === 'Home') iceland.resetView()
    else if (event.key === 'ArrowLeft') iceland.moveView(40, 0)
    else if (event.key === 'ArrowRight') iceland.moveView(-40, 0)
    else if (event.key === 'ArrowUp') iceland.moveView(0, 40)
    else if (event.key === 'ArrowDown') iceland.moveView(0, -40)
    else return
    event.preventDefault()
    return
  }
  if (route !== 'globe') return
  if (event.key === 'Enter' && !event.repeat) { event.preventDefault(); greetViewer(); return }
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-'].includes(event.key)) event.preventDefault()
  if (event.key === 'ArrowLeft') moveOrbit(-0.12, 0)
  if (event.key === 'ArrowRight') moveOrbit(0.12, 0)
  if (event.key === 'ArrowUp') moveOrbit(0, -0.1)
  if (event.key === 'ArrowDown') moveOrbit(0, 0.1)
  if (event.key === '+' || event.key === '=') setZoom(targetZoom + 0.05)
  if (event.key === '-') setZoom(targetZoom - 0.05)
  interact()
})

// Hide labels when their ray reaches the globe before reaching the pin.
function visibleFromCamera(point: THREE.Vector3) {
  toPoint.copy(point).sub(camera.position)
  const distance = toPoint.length()
  toPoint.divideScalar(distance)
  const b = camera.position.dot(toPoint)
  const discriminant = b * b - (camera.position.lengthSq() - (RADIUS + 0.035) ** 2)
  return discriminant < 0 || -b - Math.sqrt(discriminant) > distance - 0.025
}

function pointRay(x: number, y: number) {
  raycaster.setFromCamera(rayPointer.set(x / width * 2 - 1, 1 - y / height * 2), camera)
  return raycaster.ray
}

function pickCyclist(x: number, y: number) {
  if (x < riderBox.left || x > riderBox.right || y < riderBox.top || y > riderBox.bottom) return false
  pointRay(x, y)
  const hit = raycaster.intersectObject(cyclist.root, true)[0]
  if (!hit || !visibleFromCamera(hit.point)) return false
  const pin = raycaster.intersectObjects(pinMeshes, false)[0]
  return !pin || hit.distance <= pin.distance
}

function nativeTargetAt(x: number, y: number): GlobeTarget | number {
  if (pickCyclist(x, y)) return 'cyclist'
  const badge = document.elementFromPoint(x, y)?.closest<HTMLButtonElement>('.destination')
  if (badge?.dataset.destination !== undefined) return Number(badge.dataset.destination)
  const pin = pickPin(x, y)
  return pin >= 0 ? pin : 'surface'
}

function greetViewer() {
  lookAtViewerUntil = elapsed + 2.3
  interact()
}

function activateGlobe(target: GlobeTarget, x: number, y: number) {
  if (target === 'cyclist') { greetViewer(); return }
  const ray = pointRay(x, y)
  if (!ray.intersectSphere(surface, drivePoint)) ray.closestPointToPoint(surface.center, drivePoint)
  globe.worldToLocal(drivePoint)
  ride.driveTo(drivePoint)
  interact()
}

function pickPin(x: number, y: number, tolerance = 22) {
  if (route !== 'globe') return -1
  pointRay(x, y)
  const hit = raycaster.intersectObjects(pinMeshes, false)[0]
  if (hit && visibleFromCamera(hit.point)) {
    const exact = pins.findIndex(pin => pin.drop === hit.object && pin.visible)
    if (exact >= 0) return exact
  }
  let nearest = -1, radius = tolerance
  for (const pin of pins) {
    if (!pin.visible) continue
    const distance = Math.hypot(x - (pin.screen.x * 0.5 + 0.5) * width, y - (0.5 - pin.screen.y * 0.5) * height)
    if (distance < radius) { nearest = pin.index; radius = distance }
  }
  return nearest
}

function targetAt(x: number, y: number): HTMLButtonElement | null {
  const element = document.elementFromPoint(x, y)
  const button = element?.closest<HTMLButtonElement>('button')
  if (button && !button.disabled && !button.hidden) return button
  if (route !== 'globe' || element !== canvas) return null
  const index = pickPin(x, y, HAND_ANCHOR_RADIUS + 4)
  if (index >= 0) return pins[index]!.label
  let nearby: HTMLButtonElement | null = null, tolerance = HAND_ANCHOR_RADIUS
  for (const { label } of pins) {
    if (label.hidden) continue
    const rect = label.getBoundingClientRect()
    const distance = Math.hypot(Math.max(rect.left - x, 0, x - rect.right), Math.max(rect.top - y, 0, y - rect.bottom))
    if (distance < tolerance) { nearby = label; tolerance = distance }
  }
  return nearby
}

function clearHandPress() {
  window.clearTimeout(parkTapTimer)
  parkSpread=undefined
  if(parkPress?.id===-1) parkPress=undefined
  globePinch.reset()
  handTracking.cursor.classList.remove('is-grabbing')
  handDragging = false
  if (handDraggingCabin) canvas.classList.remove('is-cabin-dragging')
  handDraggingCabin = false
  if (handDraggingMusic) audio.endDrag()
  handDraggingMusic = false
  handHover?.classList.remove('hand-hover')
  handHover = null
  labelHover = -1
  pointer.set(10, 10)
  canvas.classList.remove('is-dragging')
  handTracking.cursor.classList.remove('has-passenger-target')
}

const handTracking = createHandTracking({
  aperture(ratio, time) {
    const spread = parkSpread
    if (!spread) return
    if (spread.zooming && (ratio < .34 || time-spread.lastGrowth > 600)) {
      parkSpread = undefined
      return
    }
    const threshold = time-spread.started >= 280 && parkPress?.id===-1 ? .46 : .94
    if ((!spread.zooming && ratio < threshold) || ratio <= spread.widest+.018) return
    window.clearTimeout(parkTapTimer)
    spread.zooming = true
    spread.lastGrowth = time
    australia?.zoomBy(Math.exp((Math.min(ratio,1.65)-spread.widest)*.92),spread.x,spread.y)
    spread.widest = Math.min(ratio,1.65)
  },
  move(nx, ny, pressed, time) {
    const x = nx * width, y = ny * height
    if(pressed && parkPress?.id===-1){if(!parkSpread?.zooming) parkMove(x,y);return}
    if (pressed && handDraggingMusic) {
      audio.drag(x, y)
      return
    }
    if (pressed && handDraggingCabin) {
      if(route==='dahab') dahab?.moveView(x-handX,y-handY)
      else iceland.moveView(x - handX, y - handY)
      handX = x
      handY = y
      return
    }
    pointer.set(nx * 2 - 1, 1 - ny * 2)
    const element = document.elementFromPoint(x, y)
    const overCyclist = route === 'globe' && (element === canvas || !!element?.closest('.destination')) && pickCyclist(x, y)
    const target = overCyclist ? null : targetAt(x, y)
    handTracking.cursor.classList.toggle('has-passenger-target', overCyclist || (route === 'iceland'
      && element === canvas && !!iceland.pickReaction(nx, ny)))
    handHover?.classList.remove('hand-hover')
    handHover = target
    handHover?.classList.add('hand-hover')
    labelHover = target?.dataset.destination !== undefined ? Number(target.dataset.destination) : -1
    if (pressed && handDragging) {
      moveOrbit((x - handX) * 0.006, (y - handY) * 0.004)
    } else if (pressed && globePinch.move(x, y, time)) {
      handDragging = true
      canvas.classList.add('is-dragging')
      handTracking.cursor.classList.add('is-grabbing')
    }
    handX = x
    handY = y
    if (route === 'globe') interact()
  },
  down(nx, ny, time) {
    handX = nx * width
    handY = ny * height
    const target = targetAt(handX, handY)
    const element = document.elementFromPoint(handX, handY)
    velocityX = velocityY = 0
    handTracking.cursor.classList.add('is-pinching')
    interact()
    if (route === 'globe') {
      const canRotate = element === canvas || !!element?.closest('.destination')
      const overCyclist = canRotate && pickCyclist(handX, handY)
      const action = overCyclist ? 'cyclist' : target ?? (canRotate ? 'surface' : null)
      if (action) globePinch.start({ target: action, x: handX, y: handY, time, canRotate })
      return
    }
    if(route==='mongolia' && element===canvas){mongolia?.go(nx,ny);return}
    if (route === 'australia' && element === canvas) {
      window.clearTimeout(parkTapTimer)
      parkPress={id:-1,x:handX,y:handY,moved:false}
      parkSpread={started:time,x:nx,y:ny,widest:.40,zooming:false,lastGrowth:time}
      return
    }
    const musicGrip = target?.hasAttribute('data-music-drag') || (!target && !!element?.closest('.soundtrack-bar') && !element.closest('a'))
    if (musicGrip) {
      handDraggingMusic = audio.startDrag(handX, handY)
    }
    else if (target?.hasAttribute('data-music-seek')) audio.seekAt(handX)
    else target?.click()
    if(route==='dahab' && element===canvas && !cabinPress) handDraggingCabin=true
    if (route === 'iceland' && element === canvas && !cabinPress) {
      const reaction = iceland.pickReaction(nx, ny)
      if (reaction) iceland.react(reaction, elapsed)
      else {
        handDraggingCabin = true
        canvas.classList.add('is-cabin-dragging')
      }
    }
  },
  up(_x, _y, time) {
    if(parkPress?.id===-1){
      if(!parkPress.moved && !parkSpread?.zooming) {
        const {x,y} = parkPress
        // A wider opening can follow the release confirmation by a few camera frames.
        parkTapTimer = window.setTimeout(() => {parkSpread=undefined; parkRelease(x,y)},155)
      }
      parkPress=undefined
    }
    const click = globePinch.release(time)
    if (click) {
      const { target, x, y } = click
      if (typeof target === 'string') activateGlobe(target, x, y)
      else if (!target.disabled && !target.hidden) target.click()
    }
    handDragging = false
    if (handDraggingCabin) canvas.classList.remove('is-cabin-dragging')
    handDraggingCabin = false
    if (handDraggingMusic) audio.endDrag()
    handDraggingMusic = false
    handTracking.cursor.classList.remove('is-pinching', 'is-grabbing')
    canvas.classList.remove('is-dragging')
  },
  cancel() { clearHandPress(); handTracking.cursor.classList.remove('is-pinching') },
})

function openDestination(index: number) {
  pins[index]!.pulse = 1
  ride.driveTo(pins[index]!.radial)
  lookAtViewerUntil = 0
  selectedDestination = index
  lookUntil = elapsed + 2.9
  departAt = ['Iceland','Australia','Dahab','Mongolia'].includes(destinations[index]!.name) ? elapsed + 0.78 : Infinity
  interact()
}

function applyRoute() {
  const path = location.hash.split('?')[0]!.replace(/\/$/, '')
  route = path === '#/mongolia' ? 'mongolia' : path === '#/dahab' ? 'dahab' : path === '#/australia' ? 'australia' : path === '#/iceland' ? 'iceland' : 'globe'
  if(route==='dahab') dahab ??= makeDahab()
  dahab?.stop()
  if(route==='mongolia') mongolia ??= makeMongolia()
  mongolia?.stop()
  if(dahab || mongolia) resize()
  parkPress=undefined;lastParkTap=-Infinity
  australia?.stop()
  australia?.ambience(false)
  if (route === 'australia') {
    australia ??= makeAustralia()
    australia.ambience(true)
    australia.resize(width,height)
    australia.animate(0,elapsed,false)
  }
  clearHandPress()
  selectedDestination = -1
  lookAtViewerUntil = 0
  departAt = Infinity
  dragging = false
  pointers.clear()
  velocityX = velocityY = 0
  const visiting = route !== 'globe'
  handTracking.setJourneyMode(visiting, route === 'australia', route === 'dahab', route === 'mongolia')
  if (cabinPress && canvas.hasPointerCapture(cabinPress.pointerId)) canvas.releasePointerCapture(cabinPress.pointerId)
  cabinPress = undefined
  canvas.classList.remove('is-passenger-target', 'is-cabin-dragging')
  if (route !== 'iceland') iceland.hideBubble()
  document.body.classList.toggle('is-iceland', visiting)
  document.body.classList.toggle('is-dahab', route === 'dahab')
  labelLayer.hidden = visiting
  document.querySelector<HTMLElement>('.view-controls')!.hidden = visiting
  document.querySelector<HTMLElement>('.journey-controls')!.hidden = !visiting
  document.body.classList.toggle('is-mongolia',route==='mongolia')
  const place = route==='mongolia' ? 'Mongolia' : route==='dahab' ? 'Dahab' : route==='australia' ? 'Australia' : 'Iceland'
  document.title = visiting ? place+' · Little Blue World' : 'Little Blue World'
  canvas.style.imageRendering=route==='dahab' || route==='mongolia' ? 'auto' : ''
  canvas.setAttribute('aria-label', route==='mongolia' ? '몽골 초원. 방향키나 클릭으로 걷고 휠 버튼이나 스페이스바로 의자를 펴고 앉습니다.' : route === 'dahab' ? '다합 해변 카페. 클릭이나 방향키로 걷고 스페이스바로 점프합니다. 휠 클릭으로 앉거나 눕습니다. 드래그로 둘러보고 스크롤로 확대합니다. Home으로 시점을 초기화합니다.' : route === 'australia' ? '호주 공원. 클릭, 손가락 집기 또는 방향키로 걷습니다.' : visiting ? '아이슬란드 버스. 빈 공간을 끌거나 방향키로 둘러보고 Home으로 시점을 되돌립니다. 소년의 어깨나 머리를 클릭하거나 Enter 또는 Shift+Enter로 반응을 봅니다.' : '드래그하거나 방향키를 눌러 우주에서 지구본 주변을 둘러봅니다. 클릭한 방향으로 자전거가 움직입니다. 캐릭터를 클릭하거나 Enter를 누르면 이쪽을 바라봅니다.')
  audio.setActive(visiting, place)
  const transition = document.querySelector<HTMLElement>('.scene-transition')!
  transition.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 650, easing: 'ease-out' })
}
window.addEventListener('hashchange', applyRoute)
document.querySelector('#back-to-world')!.addEventListener('click', () => { location.hash = '' })
document.addEventListener('keydown', event => { if (event.key === 'Escape' && route !== 'globe') location.hash = '' })
window.addEventListener('keydown',event=>{
  if ((event.target instanceof Element && event.target.closest('input,textarea,select,button,a,[contenteditable="true"],[role="slider"]'))) return
  if(route==='mongolia'){
    if(event.code==='Space'){if(!event.repeat)mongolia?.relax()}
    else if(/^(Arrow(Left|Right|Up|Down)|Key[WASD])$/.test(event.code))mongolia?.keys.add(event.code)
    else return
    event.preventDefault()
    return
  }
  if(route==='dahab'){
    if(event.code==='Home')dahab?.resetView()
    else if(event.code==='Space'){if(!event.repeat)dahab?.jump()}
    else if(/^(Arrow(Left|Right|Up|Down)|Key[WASD])$/.test(event.code))dahab?.keys.add(event.code)
    else return
    event.preventDefault()
    return
  }
  if(route!=='australia')return
  const debugQuery=new URLSearchParams(location.search).get('waterDebug') ?? new URLSearchParams(location.hash.split('?')[1]).get('waterDebug')
  if(debugQuery==='1' && /^[0-5]$/.test(event.key)){
    australia?.setWaterLayer(Number(event.key))
    return
  }
  if (event.code === 'Space') {
    event.preventDefault()
    if (!event.repeat) australia?.rest()
    return
  }
  if (!event.key.startsWith('Arrow')) return
  event.preventDefault()
  australia?.keys.add(event.key)
})
window.addEventListener('keyup',event=>{australia?.keys.delete(event.key);dahab?.keys.delete(event.code);mongolia?.keys.delete(event.code)})
window.addEventListener('blur',()=>{australia?.stop();dahab?.stop();mongolia?.stop()})
applyRoute()

type BadgeBox = { x: number; y: number; w: number; h: number }

function badgePosition(preferredX: number, preferredY: number, w: number, h: number, boxes: BadgeBox[], guide: DOMRect) {
  const left = w / 2 + 12, right = width - left
  const bottom = height - h - 14
  let result = { x: THREE.MathUtils.clamp(preferredX, left, right), y: THREE.MathUtils.clamp(preferredY, 12, bottom) }
  let best = Infinity
  // Try the closest open vertical slots before shifting a badge away from its pin.
  for (const offset of [0, -0.58, 0.58, -1.10, 1.10]) {
    const x = THREE.MathUtils.clamp(preferredX + w * offset, left, right)
    const guideOverlaps = x + w / 2 + 8 > guide.left && x - w / 2 - 8 < guide.right
    const top = guideOverlaps ? guide.bottom + 9 : 12
    const nearby = boxes.filter(box => Math.abs(x - box.x) < (w + box.w) / 2 + 8)
    const candidates = [preferredY, ...nearby.flatMap(box => [box.y - h - 9, box.y + box.h + 9])]
    for (const candidate of candidates) {
      const y = THREE.MathUtils.clamp(candidate, top, bottom)
      if (y < top || nearby.some(box => y < box.y + box.h + 8 && y + h + 8 > box.y)) continue
      const score = (x - preferredX) ** 2 * 1.8 + (y - preferredY) ** 2
      if (score < best) { result = { x, y }; best = score }
    }
  }
  return result
}

function animate(now: number) {
  requestAnimationFrame(animate)
  const dt = THREE.MathUtils.clamp((now - lastTime) / 1000, 0, 0.05)
  lastTime = now
  elapsed += dt
  if(route==='mongolia' && mongolia){
    renderer.toneMappingExposure=1
    mongolia.animate(elapsed,dt)
    renderer.render(mongolia.scene,mongolia.camera)
    return
  }
  if(route==='dahab' && dahab){
    renderer.toneMappingExposure=1
    dahab.animate(elapsed,dt)
    renderer.render(dahab.scene,dahab.camera)
    return
  }
  if (route === 'australia' && australia) {
    renderer.toneMappingExposure = 0.98
    australia.animate(dt, elapsed, audio.getPlayback().playing)
    renderer.render(australia.scene, australia.camera)
    return
  }
  if (route === 'iceland') {
    renderer.toneMappingExposure = 0.93
    const music = audio.getPlayback()
    iceland.animate(elapsed, music, music.playing ? audio.getSpectrum() : undefined)
    renderer.render(iceland.scene, iceland.camera)
    return
  }
  renderer.toneMappingExposure = 0.87
  const damping = 1 - Math.exp(-dt * 9)
  if (!dragging && !handDragging) {
    moveOrbit(velocityX * dt * 50, velocityY * dt * 50)
    velocityX *= Math.exp(-dt * 6)
    velocityY *= Math.exp(-dt * 6)
    if (elapsed - lastInteraction > 2 && labelHover < 0 && hovered < 0) globe.rotation.y += dt * 0.038
  }
  zoom = THREE.MathUtils.lerp(zoom, targetZoom, damping)
  camera.zoom = zoom
  camera.updateProjectionMatrix()
  positionCamera()
  if (elapsed >= departAt) { departAt = Infinity; location.hash = '/'+destinations[selectedDestination]!.name.toLowerCase() }
  if (now >= nextClockCheck) {
    const hour = new Date().getHours()
    daytime = hour >= 6 && hour < 18
    day.setDaylight(daytime)
    night.visible = halo.visible = !daytime
    ambient.color.set(daytime ? '#fff8e5' : '#cadcff')
    ambient.groundColor.set(daytime ? '#9eb598' : '#7576a1')
    nextClockCheck = now + 1000
  }
  day.animate(elapsed, camera)
  if (!daytime) sky.animate(elapsed, camera)
  globeLife.animate(elapsed)
  const pace = ride.advance(dt)
  side.crossVectors(ride.heading, ride.normal).normalize()
  riderMatrix.makeBasis(ride.heading, ride.normal, side)
  cyclist.root.position.copy(ride.normal).multiplyScalar(rideRadius)
  cyclist.root.quaternion.setFromRotationMatrix(riderMatrix)
  const looking = selectedDestination >= 0 && elapsed < lookUntil
  const greeting = elapsed < lookAtViewerUntil
  if (greeting) globe.worldToLocal(gazePoint.copy(camera.position))
  else if (looking) gazePoint.copy(pins[selectedDestination]!.radial).multiplyScalar(RADIUS + 0.25)
  cyclist.animate(elapsed, dt, ride.distance * rideRadius / cyclist.root.scale.x, pace, greeting || looking ? gazePoint : undefined)
  globe.updateWorldMatrix(true, true)
  localCamera.copy(camera.position)
  globe.worldToLocal(localCamera)
  globe.getWorldQuaternion(globeRotation).invert()
  cameraRight.setFromMatrixColumn(camera.matrixWorld, 0).applyQuaternion(globeRotation)
  pins.forEach(pin => {
    const bob = Math.sin(elapsed * 1.65 + pin.index * 1.4) * 0.035
    // Float the marker beside the miniature and keep its ground anchor at the actual destination.
    pin.group.position.copy(pin.radial).multiplyScalar(RADIUS + 0.13 + bob).addScaledVector(cameraRight, pin.offset)
    facing.copy(localCamera).sub(pin.group.position)
    facing.addScaledVector(pin.radial, -facing.dot(pin.radial)).normalize()
    right.crossVectors(pin.radial, facing).normalize()
    pinMatrix.makeBasis(right, pin.radial, facing)
    pin.group.quaternion.setFromRotationMatrix(pinMatrix)
    pin.selected = looking && pin.index === selectedDestination
    pin.active = pin.index === hovered || pin.index === labelHover || pin.selected || document.activeElement === pin.label
    pin.pulse = Math.max(0, pin.pulse - dt * 1.8)
    pin.scale = THREE.MathUtils.lerp(pin.scale, pin.active ? 1.24 : 1, damping)
    pin.group.scale.setScalar(pin.scale + Math.sin(pin.pulse * Math.PI) * 0.16)
    pin.anchor.scale.setScalar(1 + Math.sin(elapsed * 2 + pin.index) * 0.12)
    pin.group.updateWorldMatrix(true, false)
    world.set(0, 0.29, 0).applyMatrix4(pin.group.matrixWorld)
    labelPoint.set(0, 0.52, 0).applyMatrix4(pin.group.matrixWorld)
    pin.visible = visibleFromCamera(world) && visibleFromCamera(labelPoint)
    pin.screen.copy(world).project(camera)
    pin.badgeScreen.copy(pin.radial).multiplyScalar(RADIUS + 0.42).addScaledVector(cameraRight, pin.offset)
      .applyMatrix4(globe.matrixWorld).project(camera)
    if (pin.thread) {
      pin.thread.visible = pin.visible
      const points = pin.thread.geometry.getAttribute('position')
      points.setXYZ(1, pin.group.position.x, pin.group.position.y, pin.group.position.z)
      points.needsUpdate = true
    }
    pin.label.hidden = !pin.visible || pin.screen.z > 1
    if (pin.label.hidden) pin.badge.hide()
    pin.label.style.zIndex = `${Math.round(100 - pin.screen.z * 50)}`
  })
  riderBox.left = riderBox.top = Infinity
  riderBox.right = riderBox.bottom = -Infinity
  for (const x of [-0.68, 0.68]) for (const y of [-0.02, 1.68]) for (const z of [-0.44, 0.44]) {
    riderScreen.set(x, y, z).applyMatrix4(cyclist.root.matrixWorld).project(camera)
    const sx = (riderScreen.x * 0.5 + 0.5) * width, sy = (-riderScreen.y * 0.5 + 0.5) * height
    riderBox.left = Math.min(riderBox.left, sx)
    riderBox.right = Math.max(riderBox.right, sx)
    riderBox.top = Math.min(riderBox.top, sy)
    riderBox.bottom = Math.max(riderBox.bottom, sy)
  }
  const labels = pins.filter(p => !p.label.hidden).sort((a, b) => b.badgeScreen.y - a.badgeScreen.y)
  const guide = handTracking.badge.getBoundingClientRect()
  const boxes: BadgeBox[] = []
  let cyclistCrossesBadge = false
  labels.forEach(pin => {
    const w = pin.label.offsetWidth, h = pin.label.offsetHeight
    const preferredX = (pin.badgeScreen.x * 0.5 + 0.5) * width
    const preferredY = (-pin.badgeScreen.y * 0.5 + 0.5) * height - h - (width < 600 ? 17 : 23)
    const { x, y } = badgePosition(preferredX, preferredY, w, h, boxes, guide)
    pin.label.style.left = `${x}px`
    pin.label.style.top = `${y}px`
    pin.badge.place(x, y, w, h, Number(pin.label.style.zIndex), pin.active, pin.selected)
    if (x + w / 2 + 4 > riderBox.left && x - w / 2 - 4 < riderBox.right
      && y + h + 10 > riderBox.top && y - 4 < riderBox.bottom) cyclistCrossesBadge = true
    boxes.push({ x, y, w, h })
  })
  scene.updateMatrixWorld()
  hovered = -1
  let overCyclist = false
  if (!dragging && pointer.x < 2) {
    const x = (pointer.x * 0.5 + 0.5) * width, y = (0.5 - pointer.y * 0.5) * height
    overCyclist = pickCyclist(x, y)
    if (!overCyclist) hovered = pickPin(x, y)
  }
  canvas.classList.toggle('is-hovering', overCyclist || hovered >= 0)
  renderer.render(scene, camera)
  if (labels.length) {
    const autoClear = renderer.autoClear, updateShadows = renderer.shadowMap.autoUpdate
    renderer.autoClear = false
    renderer.shadowMap.autoUpdate = false
    destinationBadges.draw(renderer)
    if (cyclistCrossesBadge) {
      // The original depth buffer still hides parts of the cyclist behind the Earth.
      const layers = camera.layers.mask
      camera.layers.set(cyclistLayer)
      renderer.render(scene, camera)
      camera.layers.mask = layers
    }
    renderer.shadowMap.autoUpdate = updateShadows
    renderer.autoClear = autoClear
  }
}
requestAnimationFrame(animate)
document.addEventListener('visibilitychange', () => { lastTime = performance.now() })
