import assert from 'node:assert/strict'
import { test } from 'node:test'
import { icelandRhythm } from '../src/iceland-rhythm.ts'

test('seeking between tracks changes both nod cadence and movement intensity', () => {
  const cadence = (time: number) => icelandRhythm(time + 1).beats - icelandRhythm(time).beats
  assert.ok(cadence(540) > cadence(750))
  assert.ok(icelandRhythm(540).energy > icelandRhythm(750).energy)
})

test('the animation eases through track changes and the end of the compilation', () => {
  assert.ok(icelandRhythm(267.9).energy < 0.1)
  assert.equal(icelandRhythm(268).energy, 0)
  assert.ok(icelandRhythm(275).energy > 0)
  assert.equal(icelandRhythm(1689).energy, 0)
})
