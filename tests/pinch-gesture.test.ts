import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HAND_ANCHOR_RADIUS, PinchGesture } from '../src/pinch-gesture.ts'

const press = { target: 'Iceland', x: 120, y: 260, time: 100, canRotate: true }

test('a short pinch selects its original target with room for normal hand movement', () => {
  const gesture = new PinchGesture<string>()
  gesture.start(press)
  assert.equal(gesture.move(press.x + HAND_ANCHOR_RADIUS - 3, press.y, 235), false)
  assert.deepEqual(gesture.release(350), press)
  assert.equal(gesture.release(360), undefined)
})

test('holding on the globe starts a drag, and release cannot trigger a click', () => {
  const gesture = new PinchGesture<string>()
  gesture.start(press)
  assert.equal(gesture.move(press.x, press.y, 400), false)
  assert.equal(gesture.move(press.x, press.y, 430), true)
  assert.equal(gesture.move(press.x + 80, press.y, 560), true)
  assert.equal(gesture.release(600), undefined)
})

test('a long pinch on a control cannot rotate or click', () => {
  const gesture = new PinchGesture<string>()
  gesture.start({ ...press, target: 'camera', canRotate: false })
  assert.equal(gesture.move(press.x, press.y, 580), false)
  assert.equal(gesture.release(600), undefined)
})

test('a quick sweep or cancellation does not trigger a click', () => {
  const gesture = new PinchGesture<string>()
  gesture.start(press)
  gesture.move(press.x + 40, press.y, 235)
  assert.equal(gesture.release(260), undefined)
  gesture.start(press)
  gesture.reset()
  assert.equal(gesture.release(250), undefined)
})
