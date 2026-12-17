import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { makeCyclistNavigation } from '../src/cyclist-navigation.ts'

const start = new Vector3(0, 1, 0)
const forward = new Vector3(1, 0, 0)

test('the bike waits until directed and stops when it arrives', () => {
  const ride = makeCyclistNavigation(start, forward)
  const target = new Vector3(0.4, 0.5, 0.8).normalize()
  for (let frame = 0; frame < 90; frame++) assert.equal(ride.advance(1 / 60), 0)
  assert.equal(ride.distance, 0)
  ride.driveTo(target)
  for (let frame = 0; frame < 540; frame++) ride.advance(1 / 60)
  assert.ok(ride.normal.distanceTo(target) < 1e-7)
  assert.ok(ride.distance > 0)
  assert.equal(ride.advance(1 / 60), 0)
})

test('retargeting turns on the surface without teleporting or tilting into the globe', () => {
  const ride = makeCyclistNavigation(start, forward)
  ride.driveTo(new Vector3(1, 0, 0))
  for (let frame = 0; frame < 60; frame++) ride.advance(1 / 60)
  const target = new Vector3(-0.35, -0.2, -0.9).normalize()
  const before = ride.normal.clone()
  ride.driveTo(target)
  const last = before.clone()
  for (let frame = 0; frame < 690; frame++) {
    ride.advance(1 / 60)
    assert.ok(ride.normal.distanceTo(last) < 0.01)
    assert.ok(Math.abs(ride.normal.length() - 1) < 1e-8)
    assert.ok(Math.abs(ride.heading.dot(ride.normal)) < 1e-8)
    last.copy(ride.normal)
  }
  assert.ok(ride.normal.distanceTo(target) < 1e-7)
})

test('the opposite side is reachable even when the starting direction is ambiguous', () => {
  const ride = makeCyclistNavigation(start, forward)
  const opposite = start.clone().negate()
  ride.driveTo(opposite)
  for (let frame = 0; frame < 660; frame++) ride.advance(1 / 60)
  assert.ok(ride.normal.distanceTo(opposite) < 1e-7)
})
