export const HAND_ANCHOR_RADIUS = 24
const HOLD_TIME = 330

type Press<T> = { target: T; x: number; y: number; time: number; canRotate: boolean }

export class PinchGesture<T> {
  private press: Press<T> | undefined
  private drifted = false

  start(press: Press<T>) {
    this.press = press
    this.drifted = false
  }

  move(x: number, y: number, time: number) {
    const press = this.press
    if (!press) return false
    this.drifted ||= Math.hypot(x - press.x, y - press.y) > HAND_ANCHOR_RADIUS
    return press.canRotate && time - press.time >= HOLD_TIME
  }

  release(time: number) {
    const press = this.press
    const short = press && time >= press.time && time - press.time < HOLD_TIME && !this.drifted
    this.reset()
    return short ? press : undefined
  }

  reset() {
    this.press = undefined
    this.drifted = false
  }
}
