import type { HandLandmarker } from '@mediapipe/tasks-vision'

export type Landmark = { x: number; y: number; z?: number }
type PointerActions = {
  move: (x: number, y: number, pressed: boolean, time: number) => void
  down: (x: number, y: number, time: number) => void
  up: (x: number, y: number, time: number) => void
  aperture?: (ratio: number, time: number) => void
  cancel: () => void
  visible: (visible: boolean) => void
}

/** Camera-independent gesture state with separate close and release thresholds. */
export class HandPointer {
  x = 0.5
  y = 0.5
  pressed = false
  visible = false
  private lastSeen = -Infinity
  private lastTime = 0
  private closedFrames = 0
  private openFrames = 0
  private closedAt = 0
  private openedAt = 0
  private armed = false

  constructor(privateActions: PointerActions) { this.actions = privateActions }
  private actions: PointerActions

  update(points: Landmark[], timestamp: number) {
    if (points.length < 21) return this.lost(timestamp)
    const tip = points[8]!, thumb = points[4]!, wrist = points[0]!, middle = points[9]!
    const distance = (a: Landmark, b: Landmark) => Math.hypot((a.x - b.x) * 4 / 3, a.y - b.y)
    const ratio = distance(tip, thumb) / Math.max(0.04, distance(wrist, middle))
    // The cursor follows the space between both fingertips, not either finger.
    const anchorX = (tip.x + thumb.x) / 2
    const anchorY = (tip.y + thumb.y) / 2
    const tx = Math.max(0, Math.min(1, (1 - anchorX - 0.08) / 0.84))
    const ty = Math.max(0, Math.min(1, (anchorY - 0.06) / 0.80))
    const alpha = 1 - Math.exp(-Math.min(100, timestamp - this.lastTime) / 1000 * 20)
    this.x = this.visible ? this.x + (tx - this.x) * alpha : tx
    this.y = this.visible ? this.y + (ty - this.y) * alpha : ty
    this.lastSeen = this.lastTime = timestamp
    if (!this.visible) { this.visible = true; this.actions.visible(true) }
    this.actions.aperture?.(ratio,timestamp)
    if (ratio > 0.45) {
      this.armed = true
      if (!this.openFrames) this.openedAt = timestamp
      this.openFrames++
      this.closedFrames = 0
      if (this.pressed && this.openFrames >= 2) {
        this.pressed = false
        this.actions.up(this.x, this.y, this.openedAt)
      }
      // Pause dragging during release confirmation as the fingers open.
      if (this.pressed) return
    } else if (ratio < 0.34) {
      if (!this.closedFrames) this.closedAt = timestamp
      this.closedFrames++
      this.openFrames = 0
      if (this.armed && !this.pressed && this.closedFrames >= 2) {
        this.pressed = true
        this.armed = false
        this.actions.down(this.x, this.y, this.closedAt)
      }
    } else { this.closedFrames = this.openFrames = 0 }
    this.actions.move(this.x, this.y, this.pressed, timestamp)
  }

  lost(timestamp: number) {
    if (timestamp - this.lastSeen > 220) this.reset()
  }

  reset() {
    if (this.pressed || this.visible) this.actions.cancel()
    this.pressed = this.visible = this.armed = false
    this.closedFrames = this.openFrames = 0
    this.actions.visible(false)
  }
}

export function createHandTracking(actions: Omit<PointerActions, 'visible'>) {
  const badge = document.createElement('aside')
  badge.className = 'hand-guide'
  badge.setAttribute('aria-label', 'Hand tracking controls')
  badge.innerHTML = `
    <div class="guide-heading"><span class="hand-icon"><svg viewBox="0 0 24 24" fill="none"><path d="M8 12V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v8c0 4-2 6-6 6h-1c-3 0-5-2-7-4l-3-4a1.5 1.5 0 0 1 2-2l3 3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span><strong>Travel with your hands</strong><span class="camera-led"></span></div>
    <p class="guide-copy">Pinch &amp; release quickly to click.<br>Hold a pinch &amp; move to turn.</p>
    <p class="guide-status" role="status" aria-live="polite">Your video stays private. Only a cursor appears.</p>
    <button class="camera-toggle" type="button"><svg viewBox="0 0 20 20" fill="none"><rect x="2" y="5" width="11" height="10" rx="2"/><path d="m13 8 5-3v10l-5-3Z"/></svg><span>Enable camera</span></button>`
  document.querySelector('#app')!.append(badge)
  const button = badge.querySelector<HTMLButtonElement>('.camera-toggle')!
  const buttonText = button.querySelector('span')!
  const status = badge.querySelector<HTMLParagraphElement>('.guide-status')!
  const guide = badge.querySelector<HTMLParagraphElement>('.guide-copy')!
  const globeGuide = guide.innerHTML
  let visiting = false
  const cursor = document.createElement('div')
  cursor.className = 'hand-cursor'
  cursor.hidden = true
  cursor.setAttribute('aria-hidden', 'true')
  cursor.innerHTML = '<span class="cursor-halo"></span><svg viewBox="0 0 30 38"><path d="M3 3v27l7-7 6 12 5-3-6-11 10-1Z" fill="#fff8e8" stroke="#586d72" stroke-width="1.8" stroke-linejoin="round"/></svg>'
  document.body.append(cursor)
  let stream: MediaStream | undefined
  let model: HandLandmarker | undefined
  let enabled = false, busy = false, disposed = false, generation = 0, raf = 0
  let lastFrame = -1, lastInference = 0, lastHandSeen = 0
  const video = document.createElement('video') // Deliberately never attached to the DOM.
  video.muted = true
  video.playsInline = true
  const pointer = new HandPointer({
    ...actions,
    move(x, y, pressed, time) {
      cursor.style.transform = `translate3d(${x * innerWidth}px,${y * innerHeight}px,0)`
      cursor.classList.toggle('is-pinching', pressed)
      actions.move(x, y, pressed, time)
    },
    visible(visible) {
      cursor.hidden = !visible
      document.body.classList.toggle('hand-present', visible)
      badge.classList.toggle('has-hand', visible)
    },
  })

  function stop() {
    generation++
    enabled = false
    cancelAnimationFrame(raf)
    pointer.reset()
    video.pause()
    stream?.getTracks().forEach(track => track.stop())
    stream = undefined
    video.srcObject = null
    badge.classList.remove('is-active', 'has-hand')
    buttonText.textContent = 'Enable camera'
    button.setAttribute('aria-label', 'Enable camera')
    status.textContent = 'Your video stays private. Only a cursor appears.'
  }

  function loop(timestamp: number) {
    if (!enabled || disposed) return
    raf = requestAnimationFrame(loop)
    if (document.hidden) { pointer.reset(); return }
    if (!model || video.readyState < 2 || timestamp - lastInference < 32 || video.currentTime === lastFrame) return
    lastInference = timestamp
    lastFrame = video.currentTime
    try {
      const result = model.detectForVideo(video, timestamp)
      const landmarks = result.landmarks[0]
      if (landmarks) {
        pointer.update(landmarks, timestamp)
        lastHandSeen = timestamp
        const message = pointer.pressed
          ? (visiting ? 'Pinching · release to click again' : 'Pinching · hold & move to turn')
          : (visiting ? 'Anchor found · pinch to click at your cursor' : 'Anchor found · pinch & release to click')
        if (status.textContent !== message) status.textContent = message
      } else {
        pointer.lost(timestamp)
        if (timestamp - lastHandSeen > 600) status.textContent = 'Raise one hand in front of your camera.'
      }
    } catch {
      stop()
      status.textContent = 'Tracking paused. Enable your camera to try again.'
    }
  }

  async function start() {
    if (busy || enabled || disposed) return
    busy = true
    const token = ++generation
    button.disabled = true
    badge.classList.add('is-loading')
    buttonText.textContent = 'Connecting…'
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('secure-context')
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } }, audio: false })
      if (disposed || token !== generation) { stream.getTracks().forEach(t => t.stop()); return }
      stream.getVideoTracks()[0]?.addEventListener('ended', () => { stop(); status.textContent = 'Camera disconnected. Connect it and try again.' }, { once: true })
      video.srcObject = stream
      await video.play()
      buttonText.textContent = 'Loading hand tracking…'
      if (!model) {
        const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
        const base = new URL(`${import.meta.env.BASE_URL}handtracking/`, document.baseURI).href
        const files = await FilesetResolver.forVisionTasks(`${base}wasm`)
        const options = { runningMode: 'VIDEO' as const, numHands: 1, minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.6, minTrackingConfidence: 0.6 }
        try {
          model = await HandLandmarker.createFromOptions(files, { ...options, baseOptions: { modelAssetPath: `${base}hand_landmarker.task`, delegate: 'GPU' } })
        } catch {
          model = await HandLandmarker.createFromOptions(files, { ...options, baseOptions: { modelAssetPath: `${base}hand_landmarker.task`, delegate: 'CPU' } })
        }
      }
      if (disposed || token !== generation) { model?.close(); model = undefined; return }
      enabled = true
      lastFrame = -1
      lastInference = 0
      badge.classList.add('is-active')
      buttonText.textContent = 'Turn camera off'
      button.setAttribute('aria-label', 'Turn camera off')
      status.textContent = 'Raise one hand in front of your camera.'
      raf = requestAnimationFrame(loop)
    } catch (error) {
      stop()
      const name = error instanceof Error ? error.name : ''
      const message = error instanceof Error ? error.message : ''
      status.textContent = name === 'NotAllowedError' ? 'Camera blocked. Allow camera access, then retry.'
        : name === 'NotFoundError' ? 'No camera found. Connect a camera, then retry.'
        : name === 'NotReadableError' ? 'Camera is busy. Close other camera apps and retry.'
        : message === 'secure-context' ? 'Camera access needs HTTPS or localhost.'
        : 'Could not start tracking. Please try again.'
    } finally {
      busy = false
      button.disabled = false
      badge.classList.remove('is-loading')
    }
  }
  button.addEventListener('click', () => { if (enabled) stop(); else void start() })
  const dispose = () => { disposed = true; stop(); model?.close(); model = undefined }
  window.addEventListener('pagehide', dispose)
  window.addEventListener('pageshow', () => { disposed = false })
  return {
    pointer, cursor, badge, stop, dispose,
    setJourneyMode(value: boolean, park = false, dahab = false, mongolia = false) {
      visiting = value
      guide.innerHTML = mongolia ? 'Click, pinch or use WASD to walk.<br>Middle-click, tap yourself or press Space to sit.<br>Stay still for a little company.' : dahab ? 'Click or use WASD to walk. Drag to look.<br>Click a chair or cushion to sit.<br>Space to jump. Wheel click to rest. Scroll to zoom.' : park ? 'Click or lightly pinch to walk. Drag to explore.<br>Scroll to zoom, or pinch and spread wide.<br>Arrow keys to walk. Space or double-tap to lie down.' : value ? 'Pinch &amp; drag the scene to look around.<br>Pinch his shoulder to say hello.' : globeGuide
    },
  }
}
