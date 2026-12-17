export type QueueVideo = { id: string; title: string }
export function videoIdFromInput(input: string) {
  if (/^[\w-]{11}$/.test(input)) return input
  try {
    const url = new URL(input)
    if (url.hostname === 'youtu.be') return url.pathname.slice(1).match(/^[\w-]{11}$/)?.[0]
    if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'].includes(url.hostname)) return
    const id = url.searchParams.get('v') ?? url.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})(?:\/|$)/)?.[1]
    return id && /^[\w-]{11}$/.test(id) ? id : undefined
  } catch { return }
}

export function createMusicQueue(host: HTMLElement, onPlay: (video: QueueVideo | undefined) => void) {
  const section = document.createElement('section')
  section.className = 'music-library'
  section.hidden = true
  section.setAttribute('aria-label', 'Search and queue')
  section.innerHTML = `
    <div class="library-heading"><strong>SEARCH / QUEUE</strong><button type="button" aria-label="Close search">×</button></div>
    <form class="library-search"><input aria-label="Search YouTube or paste a video link" placeholder="Search YouTube or paste a video URL" required maxlength="300"><button type="submit">Search</button></form>
    <p class="library-status" role="status"></p>
    <div class="library-results"></div>
    <div class="library-heading"><strong>UP NEXT</strong><button type="button" class="queue-next">Play next</button></div>
    <ol class="library-queue"></ol>
    <button type="button" class="queue-original">Return to Iceland playlist</button>`
  host.append(section)
  const launch = document.createElement('button')
  launch.className = 'library-launch'
  launch.type = 'button'
  launch.textContent = '⌕  SEARCH + QUEUE'
  launch.setAttribute('aria-expanded', 'false')
  host.append(launch)
  const form = section.querySelector<HTMLFormElement>('form')!
  const input = form.querySelector('input')!
  const status = section.querySelector<HTMLElement>('.library-status')!
  const results = section.querySelector<HTMLElement>('.library-results')!
  const list = section.querySelector<HTMLOListElement>('ol')!
  const nextButton = section.querySelector<HTMLButtonElement>('.queue-next')!
  const waiting: QueueVideo[] = []
  let request: AbortController | undefined
  let active = false
  function show(value: boolean) {
    section.hidden = !value
    launch.setAttribute('aria-expanded', String(value))
    if (value) {
      const rect = host.getBoundingClientRect()
      section.style.position = 'fixed'
      section.style.right = 'auto'
      section.style.marginTop = '0'
      section.style.left = Math.max(8, Math.min(rect.left, innerWidth - section.offsetWidth - 8)) + 'px'
      section.style.top = Math.max(8, Math.min(rect.bottom + 40, innerHeight - section.offsetHeight - 8)) + 'px'
      input.focus()
    }
  }
  launch.onclick = () => show(!!section.hidden)
  section.querySelector<HTMLButtonElement>('.library-heading button')!.onclick = () => show(false)
  section.addEventListener('keydown', event => {
    if (event.key === 'Escape') { show(false); launch.focus() }
  })
  function button(label: string, action: () => void) {
    const element = document.createElement('button')
    element.type = 'button'
    element.textContent = label
    element.onclick = action
    return element
  }
  function render() {
    list.replaceChildren()
    nextButton.disabled = !waiting.length
    if (!waiting.length) {
      const empty = document.createElement('li')
      empty.textContent = 'Your queue is empty.'
      list.append(empty)
    }
    waiting.forEach((video, index) => {
      const row = document.createElement('li'), title = document.createElement('span')
      title.textContent = video.title
      row.append(title, button('Play', () => {
        waiting.splice(index, 1)
        render()
        onPlay(video)
      }), button('↑', () => {
        if (!index) return
        waiting.splice(index, 1)
        waiting.splice(index - 1, 0, video)
        render()
      }), button('×', () => { waiting.splice(index, 1); render() }))
      row.querySelectorAll('button')[1]!.setAttribute('aria-label', 'Move up ' + video.title)
      row.querySelectorAll('button')[2]!.setAttribute('aria-label', 'Remove ' + video.title)
      list.append(row)
    })
  }
  function next() {
    const video = waiting.shift()
    if (!video) return false
    render()
    onPlay(video)
    return true
  }
  nextButton.onclick = () => { next() }
  section.querySelector<HTMLButtonElement>('.queue-original')!.onclick = () => {
    onPlay(undefined)
  }
  function result(video: QueueVideo) {
    const row = document.createElement('div')
    row.className = 'library-result'
    const image = document.createElement('img')
    image.src = 'https://i.ytimg.com/vi/' + video.id + '/default.jpg'
    image.alt = ''
    image.loading = 'lazy'
    const title = document.createElement('span')
    title.textContent = video.title
    row.append(image, title, button('+ Queue', () => {
      waiting.push(video)
      render()
      status.textContent = 'Added to queue.'
    }))
    results.append(row)
  }
  form.onsubmit = async event => {
    event.preventDefault()
    request?.abort()
    const controller = new AbortController()
    request = controller
    results.replaceChildren()
    const query = input.value.trim()
    if (!query) return
    const id = videoIdFromInput(query)
    if (id) {
      result({ id, title: 'YouTube · ' + id })
      status.textContent = 'Video ready to add.'
      return
    }
    const key = (import.meta as ImportMeta & { env: Record<string, string> }).env.VITE_YOUTUBE_API_KEY
    if (!key) {
      status.textContent = 'Keyword search needs a YouTube API key. Paste a YouTube video URL to add it now.'
      return
    }
    status.textContent = 'Searching YouTube…'
    try {
      const params = new URLSearchParams({ key, part: 'snippet', q: query, type: 'video', videoEmbeddable: 'true', maxResults: '8' })
      const response = await fetch('https://www.googleapis.com/youtube/v3/search?' + params, {signal: controller.signal})
      if (!response.ok) throw new Error(response.status === 403 ? 'Search quota or API access is unavailable.' : 'YouTube search could not connect.')
      const data = await response.json() as {items?: {id: {videoId: string}; snippet: {title: string}}[]}
      if (controller.signal.aborted || !active) return
      for (const item of data.items ?? []) {
        const decoded = new DOMParser().parseFromString(item.snippet.title, 'text/html').documentElement.textContent ?? item.snippet.title
        result({id: item.id.videoId, title: decoded})
      }
      status.textContent = data.items?.length ? 'Select a video to add to your queue.' : 'No videos found.'
    } catch (error) {
      if (!controller.signal.aborted) status.textContent = error instanceof Error ? error.message : 'Search unavailable. Try again.'
    }
  }
  render()
  return {
    next,
    setActive(value: boolean) {
      active = value
      if (!value) { request?.abort(); show(false) }
    },
    dispose() { request?.abort(); section.remove(); launch.remove() },
  }
}
