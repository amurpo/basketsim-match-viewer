import { COURT, HOOP_X } from '../court.js'
import { at, ballAt } from './dots.js'

// Presentation only: derive poses from an already published clip. Absolute
// clip time drives every gesture, so pause, seeking and live reconnects draw
// the same frame. No pose can move an agent or decide a basketball result.
const motions = new WeakMap()
/** How high a dunker leaves the floor, against a jump shot's 0.42. */
const DUNK_JUMP = 0.75
/** How high the two fives go up for the tip-off, metres: a block's jump. */
const TIP_JUMP = 0.45
/** How high a blocker goes up (the director's BLOCK_Z counts it in). */
const BLOCK_JUMP = 0.45
/** Seconds either side of the top of his jump. */
const BLOCK_HANG = 0.3
/** Seconds after the block in which the drawn ball eases out of his hand. */
const BLOCK_TOUCH = 0.12
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const smooth = (lo, hi, value) => {
  const u = clamp((value - lo) / (hi - lo))
  return u * u * (3 - 2 * u)
}

function prepare(clip) {
  if (motions.has(clip)) return motions.get(clip)
  const gestures = []
  const flights = []
  const keys = clip.ball
  const firstHeld = keys.findIndex(key => key.holder)
  if (firstHeld > 0) {
    const target = keys[firstHeld]
    flights.push({ from: keys[0], to: target, caught: true })
    gestures.push({ id: target.holder, kind: 'catch', start: Math.max(0, target.t - 0.25),
      release: target.t, end: target.t + 0.2, target: keys[firstHeld - 1], jump: 0 })
  }
  // The agent simulation records possession at 10 Hz. Each uninterrupted
  // flight supplies both the releasing player's gesture and the catch.
  for (let i = 1; i < keys.length; i++) {
    if (!keys[i - 1].holder || keys[i].holder) continue
    const from = keys[i - 1]
    let end = i
    let apex = 0
    let nearHoop = false
    while (end < keys.length && !keys[end].holder) {
      const k = keys[end]
      apex = Math.max(apex, k.z)
      if (Math.abs(Math.abs(k.x) - HOOP_X) < 0.8 && Math.abs(k.y) < 0.8) nearHoop = true
      end++
    }
    // A dunk (the director's clip.dunk) is the dunker's own flight to the
    // ring, known by its take-off: the 10 Hz keys can miss its top, which
    // would read it as a pass.
    const dunk = clip.dunk?.id === from.holder && Math.abs(from.t - clip.dunk.up) < 0.15 ? clip.dunk : null
    const shot = !!dunk || (nearHoop && apex >= COURT.rimHeight - 0.15)
    const target = keys[Math.min(end, keys.length - 1)]
    const release = from.t
    // Find an early point on the flight to aim at. The final key may already
    // be a rebound going the other way after a miss.
    const aim = keys[Math.min(i + 2, end - 1)]
    flights.push({ from, to: target, caught: end < keys.length })
    // The dunker takes off just before his flight, rises higher than for a
    // shot and is still up when the ball goes through.
    gestures.push(dunk ? {
      id: from.holder, kind: 'dunk',
      start: Math.max(0, dunk.up - 0.18), release: dunk.at, end: dunk.at + 0.28,
      target: dunk.rim, jump: DUNK_JUMP,
    } : {
      id: from.holder, kind: shot ? 'shoot' : 'pass',
      start: Math.max(0, release - 0.26), release, end: release + 0.38,
      target: aim, jump: shot && clip.tag?.family !== 'freeThrows' ? 0.42 : 0,
    })
    if (end < keys.length) {
      const catcher = {
        id: target.holder, kind: shot ? 'rebound' : 'catch',
        start: Math.max(release, target.t - 0.25), release: target.t, end: target.t + 0.2,
        target: keys[Math.max(i, end - 2)], jump: shot ? 0.32 : 0,
      }
      gestures.push(catcher)
      // The player who fought him for the rebound goes up for it with him.
      if (shot && clip.contest && clip.contest !== target.holder) gestures.push({ ...catcher, id: clip.contest })
    }
    i = Math.max(i, end - 1)
  }
  // The tip-off: both jumpers go up for the ball as it is tapped.
  if (clip.tipoff) {
    for (const id of clip.tipoff.ids) {
      gestures.push({ id, kind: 'rebound', start: clip.tipoff.at - 0.3, release: clip.tipoff.at,
        end: clip.tipoff.at + 0.25, target: { x: 0, y: 0 }, jump: TIP_JUMP })
    }
  }
  // A block: the shooter goes up as for any shot, and the blocker is at the
  // top of his jump when the ball reaches his raised hand. Each faces the
  // other the whole way, at one fixed angle: following the ball, or each
  // other as they settled, the blocker turned in the air and his raised hand
  // went from one side of him to the other.
  if (clip.block) {
    const { shooter, blocker, release, at: meet } = clip.block
    const shooterAt = at(clip.players.get(shooter), meet)
    const blockerAt = at(clip.players.get(blocker), meet)
    // In screen terms, as facing returns it: down the screen is +y.
    const toward = (from, to) => Math.atan2(from.y - to.y, to.x - from.x)
    gestures.push({ id: shooter, kind: 'shoot', start: Math.max(0, release - 0.26), release,
      end: release + 0.38, target: blockerAt, jump: 0.42, face: toward(shooterAt, blockerAt) })
    gestures.push({ id: blocker, kind: 'block', start: meet - BLOCK_HANG, release: meet,
      end: meet + BLOCK_HANG, target: shooterAt, jump: BLOCK_JUMP, face: toward(blockerAt, shooterAt) })
  }
  const travel = new Map()
  for (const [id, track] of clip.players) {
    const lengths = [0]
    for (let i = 1; i < track.length; i++) lengths.push(lengths[i - 1] + distance(track[i], track[i - 1]))
    travel.set(id, lengths)
  }
  const prepared = { gestures, flights, travel }
  motions.set(clip, prepared)
  return prepared
}

function heldBy(keys, t) {
  if (t <= keys[0].t) return keys[0].holder || 0
  for (let i = 1; i < keys.length; i++) {
    if (t > keys[i].t) continue
    if (t === keys[i].t) return keys[i].holder || 0
    return keys[i - 1].holder === keys[i].holder ? keys[i].holder || 0 : 0
  }
  return keys[keys.length - 1].holder || 0
}

function travelled(track, lengths, t) {
  let i = 1
  while (i < track.length && track[i].t < t) i++
  if (i >= track.length) return lengths[lengths.length - 1]
  const a = track[i - 1], b = track[i]
  return lengths[i - 1] + (lengths[i] - lengths[i - 1]) * clamp((t - a.t) / Math.max(0.001, b.t - a.t))
}

function facing(track, t, ball, guard, target, reach) {
  // Average nearby directions to soften turns without a mutable per-frame
  // angle, which would break seeking and make high-speed playback differ.
  let x = 0, y = 0
  for (const offset of [-0.18, -0.09, 0]) {
    const now = at(track, Math.max(0, t + offset))
    const before = at(track, Math.max(0, t + offset - 0.12))
    const after = at(track, t + offset + 0.12)
    const dx = after.x - before.x, dy = after.y - before.y
    const speed = Math.hypot(dx, dy) / 0.24
    const move = clamp((speed - 0.3) / 1.2) * (1 - guard)
    const length = Math.max(0.001, Math.hypot(dx, dy))
    const look = Math.max(0.001, distance(now, ball))
    const weight = offset === 0 ? 2 : 1
    let angle = Math.atan2(move * dy / length + (1 - move) * (ball.y - now.y) / look,
      move * dx / length + (1 - move) * (ball.x - now.x) / look)
    if (target) {
      const turn = Math.atan2(target.y - now.y, target.x - now.x) - angle
      angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * reach
    }
    x += weight * Math.cos(angle)
    y -= weight * Math.sin(angle)
  }
  return Math.hypot(x, y) < 0.001 ? 0 : Math.atan2(y, x)
}

// Owner, 2026-11-04: arms relax while travelling, and open when actually
// guarding nearby opponents. Blend by distance and speed so a defender
// running back does not keep a wide stance or turn sideways towards the ball.
function defensiveReach(clip, t, sides, position, speed, ball) {
  if (['freeThrows', 'period', 'substitution', 'note'].includes(clip.tag?.family) ||
      Math.abs(position.x) > COURT.halfLength || Math.abs(position.y) > COURT.halfWidth) return 0
  let gap = distance(position, ball)
  for (const [id, track] of clip.players) {
    if (sides.get(id) === clip.tag.attack) gap = Math.min(gap, distance(position, at(track, t)))
  }
  return (1 - smooth(1.4, 3, gap)) * (1 - smooth(2.5, 4.5, speed))
}

function playerAt(clip, prepared, t, sides, id, ball) {
  const track = clip.players.get(id)
  const position = at(track, t)
  const before = at(track, Math.max(0, t - 0.06))
  const after = at(track, t + 0.06)
  const speed = distance(before, after) / 0.12
  const defending = !!clip.tag?.attack && sides.get(id) !== clip.tag.attack
  const guard = defending && ball.holder !== id ? defensiveReach(clip, t, sides, position, speed, ball) : 0
  const gesture = prepared.gestures.findLast(g => g.id === id && t >= g.start && t <= g.end)
  const progress = gesture ? clamp((t - gesture.start) / Math.max(0.001, gesture.end - gesture.start)) : 0
  const reach = gesture ? Math.sin(progress * Math.PI) : 0
  const jump = gesture ? gesture.jump * Math.sin(progress * Math.PI) : 0
  const phase = travelled(track, prepared.travel.get(id), t) * Math.PI * 2 / 2.8 + id * 0.71
  return {
    id, ...position, speed, defending, guard,
    // A dunker looks at the ring the whole way: turning in the air flipped
    // his drawn hand, and the ball in it, from one side to the other.
    angle: gesture?.face ?? facing(track, t, ball, guard, gesture?.target, gesture?.kind === 'dunk' ? 1 : reach),
    stride: Math.sin(phase) * clamp(speed / 3.5),
    bob: Math.abs(Math.sin(phase)) * 0.035 * clamp(speed / 3.5),
    action: gesture?.kind ?? (ball.holder === id ? 'dribble' : guard > 0 ? 'defend' : 'run'),
    reach, jump,
  }
}

export function sceneAt(clip, t, sides) {
  const prepared = prepare(clip)
  const ball = { ...ballAt(clip.ball, t, clip.players), holder: heldBy(clip.ball, t), transitions: [] }
  const players = [...clip.players.keys()].map(id => playerAt(clip, prepared, t, sides, id, ball))
  const dunker = !ball.holder && clip.dunk && t > clip.dunk.up - 0.1 && t < clip.dunk.at
    ? players.find(p => p.id === clip.dunk.id) : null
  if (dunker) {
    // On the way up the ball is in the dunker's hand, not on its own flight,
    // and it lets go of the hand only in the last moment, at the ring.
    const weight = 1 - smooth(clip.dunk.at - 0.08, clip.dunk.at, t)
    ball.transitions.push({ key: { x: ball.x, y: ball.y, z: ball.z, t }, weight, player: dunker })
  } else if (!ball.holder) {
    const flight = prepared.flights.find(f => t > f.from.t && t < f.to.t)
    // The blocked shot is drawn from the shooter's raised hands into the
    // blocker's, which meet it at about the same height, and then out of
    // his: from the ball's own track, which leaves a hand at a carried ball's
    // height, it dipped on the way and missed his hand (the user, 2026-12-15).
    const block = clip.block
    const blocked = !!block && !!flight && flight.from.holder === block.shooter &&
      flight.from.t <= block.at && flight.to.t > block.at && t < block.at + BLOCK_TOUCH
    if (blocked) {
      const meet = { ...ballAt(clip.ball, block.at, clip.players), t: block.at }
      const hand = { key: meet, player: playerAt(clip, prepared, block.at, sides, block.blocker, meet) }
      if (t <= block.at) {
        // Linear, so that the shooter's hand hands over to the blocker's
        // evenly: the ball crosses at their height.
        const u = clamp((t - flight.from.t) / Math.max(0.001, block.at - flight.from.t))
        const from = flight.from
        ball.transitions.push({ key: from, weight: 1 - u, player: playerAt(clip, prepared, from.t, sides, from.holder, from) })
        ball.transitions.push({ ...hand, weight: u })
      } else {
        const u = clamp((t - block.at) / BLOCK_TOUCH)
        ball.transitions.push({ ...hand, weight: 1 - u * u * (3 - 2 * u) })
      }
    }
    if (flight) {
      // Blend the drawn hand back into the original flight for a short
      // interval at either end. The ball must not jump from its old dot-era
      // fixed hand offset when a player releases it or catches a pass.
      const window = Math.min(0.16, (flight.to.t - flight.from.t) * 0.4)
      for (const [key, age] of [[blocked ? null : flight.from, t - flight.from.t], [flight.caught ? flight.to : null, flight.to.t - t]]) {
        if (!key || age >= window || !clip.players.has(key.holder)) continue
        const u = clamp(age / window)
        const weight = 1 - u * u * (3 - 2 * u)
        ball.transitions.push({ key, weight, player: playerAt(clip, prepared, key.t, sides, key.holder, key) })
      }
    }
  }
  return { players, ball }
}
