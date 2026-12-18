// Extracted from the Basketsim web2.0 match viewer on 2026-10-27.
// Plain browser JavaScript; no build step or API client.

// The court in metres, FIBA measures. The origin is the centre of the court; x
// runs along its length and y across it.

export const COURT = {
  halfLength: 14,
  halfWidth: 7.5,
  /** From the baseline to the centre of the ring. */
  hoopFromBaseline: 1.575,
  /** From the baseline to the backboard. */
  boardFromBaseline: 1.2,
  threeRadius: 6.75,
  /** The straight part of the three-point line runs at this |y|. */
  threeCornerY: 6.6,
  /** From the centre of the ring to the free-throw line. */
  freeThrow: 5.8 - 1.575,
  laneHalfWidth: 2.45,
  circleRadius: 1.8,
  rimRadius: 0.225,
  rimHeight: 3.05,
}

export const HOOP_X = COURT.halfLength - COURT.hoopFromBaseline

/**
 * Which way a team attacks: +1 is the right-hand basket. Home takes the right
 * one in the first half and they swap at half-time. Overtime is played inside
 * quarter 4 by the engine, so it keeps the second half's direction.
 */
export function attackDir(side, quarter) {
  const firstHalf = quarter <= 2
  return (side === 'home') === firstHalf ? 1 : -1
}

export function hoop(dir) {
  return { x: dir * HOOP_X, y: 0 }
}

/**
 * A point given from the attacked basket: `back` metres towards midcourt and
 * `side` metres across. Mirrored for the left-hand basket, so a play drawn for
 * one end looks the same at the other.
 */
export function fromHoop(dir, back, side) {
  return { x: dir * (HOOP_X - back), y: dir * side }
}

/** A point at `dist` metres from the ring, at `deg` degrees off the axis. */
export function polar(dir, dist, deg) {
  const a = (deg * Math.PI) / 180
  const side = Math.max(-COURT.halfWidth + 0.4, Math.min(COURT.halfWidth - 0.4, dist * Math.sin(a)))
  const back = Math.max(0.3, dist * Math.cos(a))
  return fromHoop(dir, back, side)
}

export function lerpPt(a, b, u) {
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }
}

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** Where each team's bench sits, along the near sideline. */
export function benchSpot(side, i) {
  const base = side === 'home' ? -9 : 3
  return { x: base + i * 1.2, y: -COURT.halfWidth - 0.9 }
}
