export type IcelandRhythm = { beats: number; energy: number }

// Timing comes from the track titles in the playlist video. These are musical
// cues for the animation, with relaxed or half-time nods on faster songs.
const cues = [
  { start: 0, tempo: 70.5, soft: 0.22, full: 0.86, build: 145 }, // Sigur Rós — Hoppípolla
  { start: 268, tempo: 63, soft: 0.20, full: 0.40, build: 85 }, // Axel Flóvent — Moonstone
  { start: 455, tempo: 80, soft: 0.38, full: 0.82, build: 68 }, // Sin Fang — Look At The Light
  { start: 666, tempo: 55, soft: 0.17, full: 0.33, build: 58 }, // JFDR — Undercurrent
  { start: 817, tempo: 82.5, soft: 0.22, full: 0.57, build: 81 }, // Low Roar — Give Up
  { start: 999, tempo: 62.5, soft: 0.30, full: 0.62, build: 91 }, // Seabear — Cold Summer
  { start: 1327, tempo: 55, soft: 0.16, full: 0.50, build: 155 }, // Sigur Rós — All Alright
]
const end = 1689

export function icelandRhythm(time: number): IcelandRhythm {
  const index = Math.max(0, cues.findLastIndex(cue => time >= cue.start))
  const cue = cues[index]!
  const elapsed = Math.max(0, time - cue.start)
  const remaining = (cues[index + 1]?.start ?? end) - time
  const growth = Math.min(1, elapsed / cue.build)
  const fade = Math.max(0, Math.min(1, elapsed / 1.4, remaining / 1.4))
  return {
    beats: elapsed * cue.tempo / 60,
    energy: (cue.soft + (cue.full - cue.soft) * growth * growth * (3 - 2 * growth)) * fade,
  }
}
