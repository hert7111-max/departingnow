export type Spectrum = { bass: number; mid: number; treble: number }

export function createTabSpectrum(onStop: () => void) {
  let stream: MediaStream | undefined
  let context: AudioContext | undefined
  let analyser: AnalyserNode | undefined
  let bins: Float32Array<ArrayBuffer> | undefined
  let generation = 0

  function stop() {
    generation++
    stream?.getTracks().forEach(track => track.stop())
    void context?.close().catch(() => {})
    stream = context = analyser = bins = undefined
    onStop()
  }

  async function start() {
    if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('Tab audio sharing is unavailable in this browser.')
    const token = ++generation
    const options = {
      video: { displaySurface: 'browser' },
      audio: { suppressLocalAudioPlayback: false, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      preferCurrentTab: true, selfBrowserSurface: 'include',
      systemAudio: 'exclude', monitorTypeSurfaces: 'exclude', surfaceSwitching: 'exclude',
    }
    const capture = await navigator.mediaDevices.getDisplayMedia(options)
    if (token !== generation) {
      capture.getTracks().forEach(track => track.stop())
      return false
    }
    stream = capture
    const videoTrack = capture.getVideoTracks()[0]
    const audioTrack = capture.getAudioTracks()[0]
    try {
      if (videoTrack?.getSettings().displaySurface !== 'browser' || !audioTrack) {
        throw new Error('Choose this browser tab and turn on Share tab audio.')
      }
      context = new AudioContext()
      await context.resume()
      if (token !== generation) return false
      if (audioTrack.readyState !== 'live' || videoTrack.readyState !== 'live') throw new Error('Tab audio sharing ended.')
      analyser = context.createAnalyser()
      analyser.fftSize = 4096
      analyser.smoothingTimeConstant = 0.76
      bins = new Float32Array(analyser.frequencyBinCount)
      // The browser plays the tab normally. This graph only reads frequency bins.
      context.createMediaStreamSource(new MediaStream([audioTrack])).connect(analyser)
      for (const track of capture.getTracks()) track.addEventListener('ended', stop, { once: true })
      return true
    } catch (error) {
      if (token !== generation) return false
      stop()
      throw error
    }
  }

  function read(): Spectrum | undefined {
    if (!context || !analyser || !bins) return
    analyser.getFloatFrequencyData(bins)
    const hzPerBin = context.sampleRate / analyser.fftSize
    function level(low: number, high: number, scale: number) {
      const first = Math.ceil(low / hzPerBin)
      const last = Math.min(bins!.length, Math.ceil(high / hzPerBin))
      let power = 0, peak = 0
      for (let i = first; i < last; i++) {
        const bin = 10 ** (bins![i]! / 10)
        power += bin
        peak = Math.max(peak, bin)
      }
      const average = power / Math.max(1, last - first)
      return Math.min(1, Math.sqrt(average) * scale + Math.sqrt(peak) * 6)
    }
    return { bass: level(35, 180, 9), mid: level(180, 2000, 16), treble: level(2000, 9000, 32) }
  }

  return { start, stop, read }
}
