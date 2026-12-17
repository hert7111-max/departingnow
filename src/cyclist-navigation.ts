import { MathUtils, Vector3 } from 'three'

const cruisingSpeed = 0.46
const stoppingAngle = 0.006
const turnSpeed = 4.5

export function makeCyclistNavigation(start: Vector3, forward: Vector3) {
  const normal = start.clone().normalize()
  const heading = forward.clone().addScaledVector(normal, -forward.dot(normal)).normalize()
  const target = new Vector3()
  const desired = new Vector3()
  const cross = new Vector3()
  const previousNormal = new Vector3()
  let moving = false, distance = 0, speed = 0

  function driveTo(direction: Vector3) {
    target.copy(direction).normalize()
    moving = true
  }

  function advance(delta: number) {
    if (!moving || delta <= 0) return 0
    const alignment = MathUtils.clamp(normal.dot(target), -1, 1)
    const remaining = Math.acos(alignment)
    if (remaining <= stoppingAngle) {
      normal.copy(target)
      heading.addScaledVector(normal, -heading.dot(normal)).normalize()
      moving = false
      speed = 0
      return 0
    }
    desired.copy(target).addScaledVector(normal, -alignment)
    // At the opposite point any great circle reaches the target. Keep the current heading.
    if (desired.lengthSq() < 1e-12) desired.copy(heading)
    else desired.normalize()
    const angle = Math.atan2(normal.dot(cross.crossVectors(heading, desired)), heading.dot(desired))
    heading.applyAxisAngle(normal, MathUtils.clamp(angle, -turnSpeed * delta, turnSpeed * delta))
    const pace = Math.min(cruisingSpeed, 0.034 + remaining * 1.8)
    speed = MathUtils.lerp(speed, pace, 1 - Math.exp(-delta * 6))
    const step = Math.min(remaining, speed * delta * Math.max(0, heading.dot(desired)))
    const cosine = Math.cos(step), sine = Math.sin(step)
    previousNormal.copy(normal)
    normal.multiplyScalar(cosine).addScaledVector(heading, sine).normalize()
    heading.multiplyScalar(cosine).addScaledVector(previousNormal, -sine).normalize()
    distance += step
    return step / (delta * cruisingSpeed)
  }

  return { normal, heading, driveTo, advance, get distance() { return distance } }
}
