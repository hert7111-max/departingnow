import { createMusicQueue, type QueueVideo } from './music-queue'
import { PlaybackClock } from './playback'
import { createTabSpectrum } from './tab-spectrum'

const VIDEO_ID = '8FvSARZSo4U'
const VIDEO_URL = `https://www.youtube.com/watch?v=${VIDEO_ID}`
type PlayerEvent = { target: YouTubePlayer; data: number }
type YouTubePlayer = {
  loadVideoById(options: {videoId: string; startSeconds: number}): void
  playVideo(): void; pauseVideo(): void; destroy(): void
  getCurrentTime(): number; getDuration(): number; getPlayerState(): number
  seekTo(time: number, allowSeekAhead: boolean): void
  mute(): void; unMute(): void; isMuted(): boolean
  getIframe(): HTMLIFrameElement
}
type YouTubeAPI = { Player: new (element: HTMLElement, options: {
  width: number; height: number; videoId: string
  playerVars: Record<string, string | number>
  events: { onReady: (event: PlayerEvent) => void; onStateChange: (event: PlayerEvent) => void; onError: (event: PlayerEvent) => void; onAutoplayBlocked: () => void }
}) => YouTubePlayer }
declare global { interface Window { YT?: YouTubeAPI; onYouTubeIframeAPIReady?: () => void } }

let apiPromise: Promise<YouTubeAPI> | undefined
function loadAPI() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (apiPromise) return apiPromise
  apiPromise = new Promise<YouTubeAPI>((resolve, reject) => {
    const script = document.createElement('script')
    const previous = window.onYouTubeIframeAPIReady
    const timeout = window.setTimeout(() => fail(), 20000)
    function fail() {
      clearTimeout(timeout)
      script.remove()
      window.onYouTubeIframeAPIReady = previous
      reject(new Error('YouTube could not connect'))
    }
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeout)
      previous?.()
      if (window.YT?.Player) resolve(window.YT)
      else fail()
    }
    script.src = 'https://www.youtube.com/iframe_api'
    script.async = true
    script.onerror = fail
    document.head.append(script)
  }).catch(error => { apiPromise = undefined; throw error })
  return apiPromise
}

const playIcon = '<svg viewBox="0 0 24 24"><path d="m8 5 11 7-11 7Z" fill="currentColor" stroke="none"/></svg>'
const pauseIcon = '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="4"/></svg>'
function formatTime(seconds: number) {
  const value = Math.max(0, Math.floor(seconds || 0))
  const hours = Math.floor(value / 3600), minutes = Math.floor(value % 3600 / 60), rest = `${value % 60}`.padStart(2, '0')
  return hours ? `${hours}:${`${minutes}`.padStart(2, '0')}:${rest}` : `${minutes}:${rest}`
}

/** Official YouTube playback. The native player remains visible while audible. */
export function createTravelAudio() {
  const root = document.createElement('section')
  root.className = 'soundtrack'
  root.hidden = true
  root.setAttribute('aria-label', 'Iceland YouTube soundtrack')
  root.innerHTML = `
    <div class="soundtrack-bar">
      <button type="button" class="soundtrack-grip" data-music-drag aria-label="Move playlist bar" title="Drag or pinch and hold to move"><svg viewBox="0 0 20 24" aria-hidden="true"><path d="M7 5h.01M13 5h.01M7 12h.01M13 12h.01M7 19h.01M13 19h.01" stroke-width="3"/></svg></button>
      <button class="soundtrack-play" aria-label="Play Iceland playlist" aria-pressed="false">${playIcon}</button>
      <div class="soundtrack-name"><button class="video-title" aria-expanded="false" aria-label="Show playlist video">Iceland playlist</button><a href="${VIDEO_URL}" target="_blank" rel="noopener" title="Open the original playlist on YouTube">YouTube <svg viewBox="0 0 18 12" aria-hidden="true"><rect width="18" height="12" rx="3" fill="currentColor"/><path d="m7 3 5 3-5 3Z" fill="#344b51"/></svg></a></div>
      <div class="soundtrack-timeline"><button class="soundtrack-seek" role="slider" data-music-seek aria-label="Playback position" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0" aria-valuetext="0:00"><span class="seek-track"><span class="seek-fill"></span></span></button><span class="soundtrack-time">0:00 / —:—</span></div>
      <button class="soundtrack-video" aria-label="Expand video" aria-expanded="false"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="14" height="14"/><path d="m17 10 4-3v10l-4-3"/></svg></button>
      <button class="soundtrack-mute" aria-label="Mute playlist" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4ZM17 8c3 2 3 6 0 8M20 5c5 4 5 10 0 14"/></svg></button>
      <button class="soundtrack-spectrum" type="button" aria-label="Enable live aurora audio" aria-pressed="false" title="Use this tab’s audio to animate the aurora"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v4M8 6v12M12 3v18M16 6v12M21 10v4"/></svg></button>
      <button class="soundtrack-close" aria-label="Stop playlist and close player" hidden><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
    </div>
    <p class="spectrum-status soundtrack-status" role="status" hidden></p>
    <p class="soundtrack-status" role="status" aria-live="polite" hidden></p>`
  const panel = document.createElement('div')
  panel.className = 'youtube-window'
  panel.hidden = true
  panel.innerHTML = '<button class="video-grip" data-music-drag aria-label="Move video window">···</button><div class="video-screen"><div class="video-mount"></div></div>'
  document.querySelector('#app')!.append(root, panel)
  const play = root.querySelector<HTMLButtonElement>('.soundtrack-play')!
  const seek = root.querySelector<HTMLButtonElement>('.soundtrack-seek')!
  const fill = root.querySelector<HTMLElement>('.seek-fill')!
  const time = root.querySelector<HTMLElement>('.soundtrack-time')!
  const mute = root.querySelector<HTMLButtonElement>('.soundtrack-mute')!
  const close = root.querySelector<HTMLButtonElement>('.soundtrack-close')!
  const grip = root.querySelector<HTMLButtonElement>('.soundtrack-grip')!
  const bar = root.querySelector<HTMLDivElement>('.soundtrack-bar')!
  const status = root.querySelector<HTMLParagraphElement>('.soundtrack-status:not(.spectrum-status)')!
  const spectrumStatus = root.querySelector<HTMLParagraphElement>('.spectrum-status')!
  const spectrumButton = root.querySelector<HTMLButtonElement>('.soundtrack-spectrum')!
  let spectrumActive = false
  const spectrum = createTabSpectrum(() => setSpectrumActive(false))
  function setSpectrumActive(value: boolean) {
    spectrumActive = value
    spectrumButton.setAttribute('aria-pressed', String(value))
    spectrumButton.setAttribute('aria-label', value ? 'Disable live aurora audio' : 'Enable live aurora audio')
  }
  function spectrumMessage(message = '') {
    spectrumStatus.textContent = message
    spectrumStatus.hidden = !message
  }
  spectrumButton.addEventListener('click', async event => {
    spectrumMessage()
    if (spectrumActive) { spectrum.stop(); return }
    if (!event.isTrusted) {
      spectrumMessage('Press this control with a mouse, touch, or keyboard to open the browser’s audio picker.')
      return
    }
    spectrumButton.disabled = true
    spectrumMessage('Choose this tab and enable Share tab audio.')
    try {
      setSpectrumActive(await spectrum.start())
      spectrumMessage()
    } catch (error) {
      if (active) {
        spectrumMessage(error instanceof DOMException
          ? 'Tab audio was not shared. The aurora follows the playlist rhythm.'
          : (error instanceof Error ? error.message : 'Tab audio is unavailable.'))
      }
    } finally { spectrumButton.disabled = false }
  })
  window.addEventListener('pagehide', spectrum.stop)
  const clock = new PlaybackClock()
  let player: YouTubePlayer | undefined
  let initializing: Promise<void> | undefined
  let active = false, ready = false, wanted = false, playing = false, disposed = false
  let generation = 0, lastPosition = 0, muted = false
  let dragOffset: { x: number; y: number } | undefined
  let position: { x: number; y: number } | undefined
  let pointerId: number | undefined

  let destination = 'Iceland'
  let videoOpen = false
  const videoToggle = root.querySelector<HTMLButtonElement>('.soundtrack-video')!
  videoToggle.addEventListener('click', () => {
    if (!videoOpen) { showPanel(true); return }
    const expanded = panel.classList.toggle('is-expanded')
    videoToggle.setAttribute('aria-expanded', String(expanded))
    videoToggle.setAttribute('aria-label', expanded ? 'Collapse video' : 'Expand video')
  })
  const titleButton = root.querySelector<HTMLButtonElement>('.video-title')!
  titleButton.onclick = () => showPanel(!videoOpen)
  const videoGrip = panel.querySelector<HTMLButtonElement>('.video-grip')!
  let draggingVideo = false
  let videoPosition: {x: number; y: number} | undefined
  const observer = new ResizeObserver(() => { if (!panel.hidden) placeVideo() })
  observer.observe(panel)
  let requestedVideo: QueueVideo | undefined
  let originalPosition = 0
  let switchingVideo = false
  const library = createMusicQueue(root, video => { void playSelection(video) })
  async function playSelection(video: QueueVideo | undefined) {
    if (!active || disposed) return
    if (!requestedVideo && video) originalPosition = ready ? player?.getCurrentTime() || 0 : 0
    requestedVideo = video
    switchingVideo = true
    wanted = true
    playing = false
    sample(false)
    updateControls()
    await initialize()
    if (!active || !ready || !player) { switchingVideo = false; return }
    wanted = true
    player.loadVideoById({ videoId: requestedVideo?.id ?? VIDEO_ID, startSeconds: requestedVideo ? 0 : originalPosition })
  }
  function placeVideo() {
    const right = Math.max(0, innerWidth - panel.offsetWidth - 12)
    const bottom = Math.max(0, innerHeight - panel.offsetHeight - 12)
    panel.style.left = Math.max(0, Math.min(right, videoPosition?.x ?? right)) + 'px'
    panel.style.top = Math.max(0, Math.min(bottom, videoPosition?.y ?? bottom)) + 'px'
  }
  function moveTo(x: number, y: number) {
    const margin = 8
    position = {
      x: Math.max(margin, Math.min(x, innerWidth - root.offsetWidth - margin)),
      y: Math.max(margin, Math.min(y, innerHeight - bar.offsetHeight - margin)),
    }
    root.classList.add('is-positioned')
    Object.assign(root.style, { left: `${position.x}px`, top: `${position.y}px`, right: 'auto', bottom: 'auto', transform: 'none' })
  }

  function resize() {
    if (!active) return
    if (!panel.hidden) placeVideo()
    if (position) moveTo(position.x, position.y)
  }

  function startDrag(x: number, y: number) {
    if (!active || dragOffset) return false
    draggingVideo = !!document.elementFromPoint(x,y)?.closest('.video-grip')
    const rect = (draggingVideo ? panel : bar).getBoundingClientRect()
    dragOffset = { x: x - rect.left, y: y - rect.top }
    root.classList.add('is-dragging')
    return true
  }

  function drag(x: number, y: number) {
    if (!dragOffset) return
    if (draggingVideo) { videoPosition = {x: x - dragOffset.x, y: y - dragOffset.y}; placeVideo() }
    else moveTo(x - dragOffset.x, y - dragOffset.y)
  }

  function endDrag() {
    dragOffset = undefined
    root.classList.remove('is-dragging')
  }

  const dragHandles: HTMLElement[] = [bar, videoGrip]
  for (const handle of dragHandles) {
    handle.addEventListener('pointerdown', event => {
      const control = (event.target as Element).closest('button, a')
      if (event.button !== 0 || dragOffset || (control && control !== grip && control !== videoGrip)) return
      pointerId = event.pointerId
      handle.setPointerCapture(pointerId)
      startDrag(event.clientX, event.clientY)
      event.preventDefault()
    })
    handle.addEventListener('pointermove', event => {
      if (event.pointerId === pointerId) drag(event.clientX, event.clientY)
    })
    handle.addEventListener('lostpointercapture', event => {
      if (event.pointerId !== pointerId) return
      pointerId = undefined
      endDrag()
    })
  }
  grip.addEventListener('keydown', event => {
    const directions: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const direction = directions[event.key]
    if (!direction) return
    event.preventDefault()
    const rect = bar.getBoundingClientRect()
    moveTo(rect.left + direction[0] * 24, rect.top + direction[1] * 24)
  })
  window.addEventListener('resize', resize)

  function message(text = '') { status.textContent = text; status.hidden = !text }
  function showPanel(value: boolean) {
    videoOpen = active && value
    panel.hidden = !active
    panel.classList.toggle('is-parked', !videoOpen)
    panel.inert = !videoOpen
    titleButton.setAttribute('aria-expanded', String(videoOpen))
    titleButton.setAttribute('aria-label', videoOpen ? 'Hide playlist video' : 'Show playlist video')
    if (videoOpen) placeVideo()
  }
  function sample(isPlaying = playing) {
    const duration = ready ? player?.getDuration() || 0 : 0
    lastPosition = ready ? player?.getCurrentTime() || 0 : lastPosition
    clock.update(lastPosition, duration, isPlaying && active && !muted, performance.now())
    seek.setAttribute('aria-valuemax', `${Math.floor(duration)}`)
    seek.setAttribute('aria-valuenow', `${Math.floor(lastPosition)}`)
    seek.setAttribute('aria-valuetext', `${formatTime(lastPosition)} of ${formatTime(duration)}`)
    fill.style.width = `${duration > 0 ? lastPosition / duration * 100 : 0}%`
    time.textContent = `${formatTime(lastPosition)} / ${duration > 0 ? formatTime(duration) : '—:—'}`
  }
  function updateControls() {
    const pausing = wanted || playing
    close.hidden = !pausing
    play.innerHTML = pausing ? pauseIcon : playIcon
    play.setAttribute('aria-label', `${pausing ? 'Pause' : 'Play'} ${destination} playlist`)
    play.setAttribute('aria-pressed', `${playing}`)
    root.classList.toggle('is-playing', playing && !muted)
    mute.setAttribute('aria-pressed', `${muted}`)
    mute.setAttribute('aria-label', muted ? 'Unmute playlist' : 'Mute playlist')
    mute.classList.toggle('is-muted', muted)
  }
  function pause() {
    wanted = playing = false
    if (ready) player?.pauseVideo()
    sample(false)
    updateControls()
    message()
  }
  function blocked() {
    if (!active || !wanted) return
    playing = false
    sample(false)
    message('Open the video using the playlist title, then click Play to enable sound.')
    updateControls()
  }
  async function initialize() {
    if (ready || disposed) return
    if (initializing) return initializing
    const token = ++generation
    initializing = (async () => {
      if (!/^https?:$/.test(location.protocol)) throw new Error('Open this page on localhost or HTTPS to play YouTube.')
      const api = await loadAPI()
      if (disposed || token !== generation) return
      const mount = document.createElement('div')
      panel.querySelector('.video-mount')!.replaceChildren(mount)
      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error('YouTube did not respond. Please try Play again.')), 20000)
        player = new api.Player(mount, {
          width: 240, height: 200, videoId: requestedVideo?.id ?? VIDEO_ID,
          playerVars: { controls: 0, playsinline: 1, autoplay: 0, rel: 0, origin: location.origin },
          events: {
            onReady(event) {
              clearTimeout(timeout)
              if (disposed || token !== generation) { event.target.destroy(); resolve(); return }
              ready = true
              const iframe = event.target.getIframe()
              iframe.title = destination + ' music playlist on YouTube'
              iframe.referrerPolicy = 'strict-origin-when-cross-origin'
              sample(false)
              if (wanted && active) event.target.playVideo()
              resolve()
            },
            onStateChange(event) {
              if (disposed || token !== generation) return
              if (!active || !wanted) {
                playing = false
                if (event.data === 1) event.target.pauseVideo()
                sample(false)
                updateControls()
                return
              }
              if (switchingVideo && event.data === 2) return
              if (event.data === 1) switchingVideo = false
              if (event.data === 0 && library.next()) return
              playing = event.data === 1
              if (playing) message()
              if (event.data === 2 || event.data === 0) {
                wanted = false
                          }
              sample()
              updateControls()
            },
            onError(event) {
              clearTimeout(timeout)
              wanted = playing = false
              sample(false)
              updateControls()
              message(event.data === 153 ? 'YouTube needs a localhost or HTTPS page. You can also open it on YouTube.' : 'This video cannot play here. Open the playlist on YouTube.')
              if (!ready) reject(new Error('YouTube player is unavailable. Use the YouTube link.'))
            },
            onAutoplayBlocked: blocked,
          },
        })
      })
    })().catch(error => {
      ready = false
      wanted = playing = false
      player?.destroy()
      player = undefined
      sample(false)
      updateControls()
        if (active) message(error instanceof Error ? error.message : 'Could not load YouTube. Try Play again.')
    }).finally(() => { initializing = undefined; root.removeAttribute('aria-busy') })
    return initializing
  }
  function toggle() {
    if (!active || disposed) return
    if (wanted || playing) { pause(); return }
    wanted = true
    message(ready ? '' : 'Connecting to YouTube…')
    updateControls()
    if (ready) player?.playVideo()
    else { root.setAttribute('aria-busy', 'true'); void initialize() }
  }
  function seekTo(seconds: number) {
    if (!ready || !player) return
    const duration = player.getDuration()
    if (duration <= 0) return
    player.seekTo(Math.max(0, Math.min(duration, seconds)), true)
    sample()
  }
  function seekAt(clientX: number) {
    const rect = seek.getBoundingClientRect()
    seekTo((Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))) * (player?.getDuration() || 0))
  }
  play.addEventListener('click', toggle)
  close.addEventListener('click', () => { pause(); showPanel(false) })
  mute.addEventListener('click', () => {
    if (!ready || !player) return
    muted = !player.isMuted()
    if (muted) player.mute(); else player.unMute()
    sample()
    updateControls()
  })
  seek.addEventListener('click', event => { if (event.detail) seekAt(event.clientX) })
  seek.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    seekTo(event.key === 'Home' ? 0 : event.key === 'End' ? player?.getDuration() || 0 : lastPosition + (event.key === 'ArrowRight' ? 10 : -10))
  })
  const timer = window.setInterval(() => { if (ready && active) sample() }, 200)
  const onVisibility = () => { if (document.hidden) pause() }
  document.addEventListener('visibilitychange', onVisibility)
  return {
    toggle,
    seekAt,
    startDrag,
    drag,
    endDrag,
    setActive(value: boolean, place = 'Iceland') {
      destination = place
      titleButton.textContent = place + ' playlist'
      root.setAttribute('aria-label', place + ' YouTube soundtrack')
      root.querySelector('.queue-original')!.textContent = 'Return to ' + place + ' playlist'
      if (ready) player!.getIframe().title = place + ' music playlist on YouTube'
      updateControls()
      active = value
      library.setActive(value)
      root.hidden = !value
      showPanel(false)
      if (!value) { endDrag(); pause(); spectrum.stop(); spectrumMessage() }
      // Cue while silent so a subsequent gesture can immediately start playback.
      else {
        resize()
        if (/^https?:$/.test(location.protocol)) void initialize()
      }
    },
    getPlayback() { return clock.read(performance.now()) },
    getSpectrum: spectrum.read,
    dispose() {
      disposed = true
      generation++
      pause()
      spectrum.stop()
      window.removeEventListener('pagehide', spectrum.stop)
      clearInterval(timer)
      player?.destroy()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('resize', resize)
      observer.disconnect()
      library.dispose()
      root.remove()
      panel.remove()
    },
  }
}
