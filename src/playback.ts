export type MusicPlayback = { playing: boolean; time: number; duration: number }

/** Smooth the iframe's sampled media clock, stopping immediately on pause/buffer. */
export class PlaybackClock {
  private sample: MusicPlayback = { playing: false, time: 0, duration: 0 }
  private sampledAt = 0

  update(time: number, duration: number, playing: boolean, now: number) {
    this.sample = { time: Number.isFinite(time) ? Math.max(0, time) : 0, duration: Number.isFinite(duration) ? Math.max(0, duration) : 0, playing }
    this.sampledAt = now
  }

  read(now: number): MusicPlayback {
    const elapsed = this.sample.playing ? Math.max(0, Math.min(0.6, (now - this.sampledAt) / 1000)) : 0
    const time = this.sample.time + elapsed
    return { ...this.sample, time: this.sample.duration > 0 ? Math.min(this.sample.duration, time) : time }
  }
}
