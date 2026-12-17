import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PlaybackClock } from '../src/playback.ts'

test('media time advances smoothly between iframe samples only while playing', () => {
  const clock = new PlaybackClock()
  clock.update(30, 3600, true, 1000)
  assert.equal(clock.read(1150).time, 30.15)
  clock.update(30.2, 3600, false, 1200)
  assert.equal(clock.read(3200).time, 30.2)
  assert.equal(clock.read(3200).playing, false)
})

test('seeking reanchors the rhythm to the new absolute video position', () => {
  const clock = new PlaybackClock()
  clock.update(10, 600, true, 1000)
  clock.update(400, 600, true, 1200)
  assert.equal(clock.read(1300).time, 400.1)
})

test('a missing player update cannot make the character run indefinitely', () => {
  const clock = new PlaybackClock()
  clock.update(50, 60, true, 1000)
  assert.equal(clock.read(11000).time, 50.6)
  clock.update(60, 60, false, 12000)
  assert.equal(clock.read(15000).time, 60)
  assert.equal(clock.read(15000).playing, false)
})
