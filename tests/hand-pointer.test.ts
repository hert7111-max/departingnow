import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HandPointer } from '../src/hand-tracking.ts'

function landmarks(pinching: boolean, x = 0.5, y = 0.3) {
  const points = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }))
  points[0] = { x: 0.5, y: 0.8 }
  points[9] = { x: 0.5, y: 0.6 }
  const halfGap = pinching ? 0.01 : 0.08
  points[8] = { x: x + halfGap, y }
  points[4] = { x: x - halfGap, y }
  return points
}

function setup() {
  const events: string[] = []
  const pointer = new HandPointer({ move() {}, down() { events.push('down') }, up() { events.push('up') }, cancel() { events.push('cancel') }, visible() {} })
  return { pointer, events }
}

test('a hand entering already pinched cannot accidentally activate a destination', () => {
  const { pointer, events } = setup()
  for (let i = 0; i < 8; i++) pointer.update(landmarks(true), i * 50)
  assert.equal(pointer.visible, true)
  assert.equal(pointer.pressed, false)
  assert.deepEqual(events, [])
})

test('pinch and release each fire once, after two stable observations', () => {
  const { pointer, events } = setup()
  pointer.update(landmarks(false), 100)
  pointer.update(landmarks(true), 150)
  assert.deepEqual(events, [])
  pointer.update(landmarks(true), 200)
  pointer.update(landmarks(true), 250)
  assert.equal(pointer.pressed, true)
  pointer.update(landmarks(false), 300)
  assert.deepEqual(events, ['down'])
  pointer.update(landmarks(false), 350)
  pointer.update(landmarks(false), 400)
  assert.deepEqual(events, ['down', 'up'])
})

test('gesture timing uses the first close and release frames without dragging during release confirmation', () => {
  const events: [string, number][] = []
  const pointer = new HandPointer({
    move(_x, _y, pressed, time) { if (pressed) events.push(['move', time]) },
    down(_x, _y, time) { events.push(['down', time]) },
    up(_x, _y, time) { events.push(['up', time]) },
    cancel() {}, visible() {},
  })
  pointer.update(landmarks(false), 50)
  pointer.update(landmarks(true), 100)
  pointer.update(landmarks(true), 150)
  pointer.update(landmarks(true), 365)
  pointer.update(landmarks(false), 410)
  pointer.update(landmarks(false), 460)
  assert.deepEqual(events, [['down', 100], ['move', 150], ['move', 365], ['up', 410]])
})

test('tracking loss cancels a grab instead of clicking the hovered destination', () => {
  const { pointer, events } = setup()
  pointer.update(landmarks(false), 100)
  pointer.update(landmarks(true), 150)
  pointer.update(landmarks(true), 200)
  pointer.lost(300)
  assert.equal(pointer.pressed, true)
  pointer.lost(450)
  assert.equal(pointer.pressed, false)
  assert.equal(pointer.visible, false)
  assert.deepEqual(events, ['down', 'cancel'])
  pointer.update(landmarks(true), 500)
  pointer.update(landmarks(true), 550)
  assert.deepEqual(events, ['down', 'cancel'])
})

test('the midpoint cursor mirrors the camera, smooths movement, and stays on screen', () => {
  const { pointer } = setup()
  pointer.update(landmarks(false, 0.2), 100)
  const initial = pointer.x
  assert.ok(initial > 0.8)
  pointer.update(landmarks(false, 0.8), 150)
  assert.ok(pointer.x < initial && pointer.x > 0.14)
  for (let i = 0; i < 20; i++) pointer.update(landmarks(false, -0.3, 1.2), 200 + i * 50)
  assert.ok(pointer.x <= 1 && pointer.x >= 0)
  assert.ok(pointer.y <= 1 && pointer.y >= 0)
})

test('the anchor depends on both fingers, including thumb-only movement', () => {
  const { pointer } = setup()
  const points = landmarks(false)
  pointer.update(points, 100)
  assert.ok(Math.abs(pointer.x - 0.5) < 0.0001)
  points[4]!.x -= 0.2
  for (let i = 0; i < 15; i++) pointer.update(points, 150 + i * 50)
  const expected = (1 - 0.4 - 0.08) / 0.84
  assert.ok(Math.abs(pointer.x - expected) < 0.001)
})

test('closing both fingers around a stationary midpoint keeps the click anchored', () => {
  const clicks: number[][] = []
  const pointer = new HandPointer({ move() {}, down(x, y) { clicks.push([x, y]) }, up() {}, cancel() {}, visible() {} })
  pointer.update(landmarks(false, 0.4, 0.4), 100)
  const anchor = [pointer.x, pointer.y]
  pointer.update(landmarks(true, 0.4, 0.4), 150)
  pointer.update(landmarks(true, 0.4, 0.4), 200)
  assert.equal(clicks.length, 1)
  assert.ok(Math.abs(clicks[0]![0]! - anchor[0]!) < 0.00001)
  assert.ok(Math.abs(clicks[0]![1]! - anchor[1]!) < 0.00001)
})

test('a short occlusion does not drop a grab, and reset clears hover state', () => {
  const { pointer, events } = setup()
  pointer.update(landmarks(false), 100)
  pointer.lost(180)
  assert.equal(pointer.visible, true)
  pointer.reset()
  assert.equal(pointer.visible, false)
  assert.deepEqual(events, ['cancel'])
})
