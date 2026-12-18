// Extracted from the Basketsim web2.0 match viewer on 2026-10-27.
// Plain browser JavaScript; no build step or API client.

import { COURT, dist, fromHoop, lerpPt } from './court.js'

// Step 2 of the original match viewer: the players as agents.
//
// The director still writes the script — who has the ball and when, every
// pass, shot and rebound, and where each attacker is going — as ORDERS with a
// deadline. It no longer writes where anybody is. That comes from a small
// simulation run over the clip at 20 steps a second:
//
//   - every player has a speed and a velocity, accelerates and brakes within
//     limits, and arrives at his order's point by its deadline when he can;
//   - nobody runs through anybody: team-mates keep their spacing and
//     opponents do not overlap;
//   - the defence plays by itself, step by step, unless an order says
//     otherwise (a close-out, a trap, a block): man to man between its man and
//     the ring, sagging towards the ball, and the nearest defender helping when
//     the ball is driven in; or the zone, sliding with the ball.
//
// The ball follows the script: in its holder's hands, or in the air from where
// it actually left to where it goes, a pass homing on the receiver.
//
// Deterministic: no randomness in here, so the same script moves the same way.

export const SPEED = { walk: 2.5, shuffle: 3.2, jog: 4.5, run: 6.0, sprint: 7.5 }
export const PASS_SPEED = 12
export const BALL_OFFSET = { x: 0.25, y: 0.2 }

/** Simulation step and how often a key is kept. */
const DT = 0.05
const KEY_EVERY = 2
/** Acceleration and braking, m/s². */
const ACCEL = 5.5
const DECEL = 8
/**
 * Spacing: team-mates stay this far apart, opponents at least this far — the
 * dots are 0.42 m across the radius, so less than about 0.85 m reads as two
 * players on top of each other.
 */
const MATE_GAP = 1.6
const OPP_GAP = 0.9
/**
 * While players walk into a formation (settle), team-mates keep only the
 * opponents' gap: at 1.6 m nine players crossing the lane pushed each other
 * harder than they walked and jammed in the middle.
 */
const FORM_GAP = OPP_GAP
/** How hard players push apart when too close, m/s per metre of overlap. */
const SPACING_PUSH = 7
/** A man-to-man defender never stands closer to his man than this. */
const GUARD_GAP = 0.95
/** A loose ball is picked up once the player's hand is this close. */
const PICK_UP = 0.9
/** How long a clip may run past its script for a loose ball to be picked up. */
const MAX_EXTRA = 3
/** How long an order holds a defender after its deadline before he plays on his own again. */
const ORDER_HOLD = 0.6
/**
 * A loose ball, nobody's yet: it falls at GRAVITY (m/s²), keeps LOOSE_KEEP of
 * the ground speed it flew in with, which ROLL_DRAG (per second) takes off,
 * and bounces back up with BOUNCE of the speed it hit the floor with.
 */
const GRAVITY = 9.8
const LOOSE_KEEP = 0.35
const ROLL_DRAG = 1.5
const BOUNCE = 0.55
/**
 * How much longer a formation waits when two of its players have to get past
 * each other on the way (see settle).
 */
const CROSS_WAIT = 1.0

/**
 * How close two players come on their way, each walking straight from `a` to
 * `b` and from `c` to `d` in the same time; Infinity when they are closest at
 * the start or at the end, which is no getting past each other.
 */
function passing(a, b, c, d) {
  const rx = a.x - c.x
  const ry = a.y - c.y
  const vx = b.x - a.x - (d.x - c.x)
  const vy = b.y - a.y - (d.y - c.y)
  const vv = vx * vx + vy * vy
  if (vv < 1e-9) return Infinity
  const u = -(rx * vx + ry * vy) / vv
  if (u <= 0 || u >= 1) return Infinity
  return Math.hypot(rx + vx * u, ry + vy * u)
}

/**
 * How the defence plays by itself during a clip: where defender `k` goes. In
 * the zone, his spot slid with the ball; man to man, between his man and the
 * ring, sagging towards the ball when his man does not have it. finish moves
 * the agents there; Clipper.guard plans with it.
 */
function guardSpot(defence, k, man, manPos, holder, ballNow) {
  if (defence.zone) {
    const [b, a] = defence.zone[k]
    const slide = Math.max(-1.6, Math.min(1.6, ballNow.y * 0.3))
    // fromHoop mirrors `across` for the left-hand ring, so the slide is
    // given in the same mirrored terms to land on the ball's side.
    const spot = fromHoop(defence.dir, b, a + defence.dir * slide)
    return lerpPt(spot, ballNow, 0.08)
  }
  const mp = man ? manPos : ballNow
  const toRim = dist(mp, defence.rim)
  const along = toRim > 0 ? Math.min(1, Math.max(defence.tight, GUARD_GAP / toRim)) : 0
  const p = lerpPt(mp, defence.rim, along)
  return man !== holder ? lerpPt(p, ballNow, 0.14) : p
}

/**
 * How long a player standing still needs to cover `d` metres at `speed` at
 * most and stop there: he speeds up at ACCEL and brakes at DECEL. The `d /
 * speed` of a move is shorter, and a player who gets the ball before he is at
 * his spot shoots from wherever he got to.
 */
export function reachTime(d, speed) {
  const k = 1 / (2 * ACCEL) + 1 / (2 * DECEL)
  const ramp = speed * speed * k
  if (d >= ramp) return speed / ACCEL + speed / DECEL + (d - ramp) / speed
  const peak = Math.sqrt(d / k)
  return peak / ACCEL + peak / DECEL
}

/** How far a player standing still gets in `time` seconds: reachTime turned round. */
export function reachIn(time, speed) {
  let lo = 0
  let hi = speed * time
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (reachTime(mid, speed) <= time) lo = mid
    else hi = mid
  }
  return lo
}

/** Records the script of one clip by beats, then plays it out with agents. */
export class Clipper {
  t = 0
  holder
  orders = new Map()
  segs = []
  starts = new Map()
  ball0
  holder0
  onCourt0
  /** How many times a defender stepped in to help, for the tagging panel. */
  helps = 0
  /**
   * Players nobody pushes aside from a moment on: a shooter going to his spot.
   * Whoever is too close gives way twice as hard instead.
   */
  planted = new Map()
  /** Players walking into a formation, from when: see FORM_GAP. */
  forming = new Map()
  /**
   * The defence that plays by itself in this clip, finish's `defence`, when
   * the director gives it before writing the script: see guard.
   */
  defence = null

  constructor(st) {
    this.st = st
    this.onCourt0 = { home: [...st.onCourt.home], away: [...st.onCourt.away] }
    for (const side of ['home', 'away'] ) {
      for (const id of st.onCourt[side]) if (id) this.track(id)
    }
    this.holder = st.holder
    this.holder0 = st.holder
    this.ball0 = { ...st.ball }
  }

  /** Make sure a player is an agent, starting where he stands (or at his bench). */
  track(id, from) {
    if (!id || this.starts.has(id)) return
    const p = this.st.pos.get(id) ?? from ?? { x: 0, y: -COURT.halfWidth - 1 }
    this.st.pos.set(id, p)
    this.starts.set(id, p)
  }

  /** Where the director has planned a player to be by now. */
  pos(id) {
    return this.st.pos.get(id) ?? { x: 0, y: 0 }
  }

  ballPos() {
    return { x: this.st.ball.x, y: this.st.ball.y }
  }

  /**
   * Players are ordered to points at `speed` at most: the beat lasts as long as
   * the furthest of them needs, and at least `min`. A flying ball takes the same time.
   */
  move(
    moves,
    speed = SPEED.jog,
    min = 0.3,
    ball = {},
  ) {
    let need = min
    for (const [idStr, to] of Object.entries(moves)) {
      const id = Number(idStr)
      if (id) need = Math.max(need, dist(this.pos(id), to) / speed)
    }
    this.beat(need, moves, ball, speed)
  }

  /**
   * A formation that has to be complete when the beat ends, such as the
   * free-throw lane: move's `dist / speed` is too short for it, since a
   * player first stops whatever run he carries in from the play before, then
   * speeds up and brakes (reachTime). The beat lasts what the slowest of them
   * really needs, and at least `min`; then `slack` seconds with no new order,
   * for the last half metre, which an agent covers slowing down as he nears
   * his spot, and only after the beat's deadline. `ball` flies meanwhile, as
   * in a beat.
   */
  settle(moves, speed = SPEED.walk, min = 1.2, slack = 0.4, ball = {}) {
    let need = 0
    const paths = []
    for (const [idStr, to] of Object.entries(moves)) {
      const id = Number(idStr)
      if (!id) continue
      paths.push([this.pos(id), to])
      if (!this.forming.has(id)) this.forming.set(id, this.t)
      const v = this.st.vel.get(id) ?? { x: 0, y: 0 }
      const carried = Math.hypot(v.x, v.y)
      const drift = (carried * carried) / (2 * DECEL)
      need = Math.max(need, carried / DECEL + reachTime(dist(this.pos(id), to) + drift, speed))
    }
    // Two who have to get past each other, such as two swapping places
    // along the free-throw lane, push each other straight back for a while
    // first: they were still walking to their spots as the first free throw
    // went up. The formation waits for them.
    const crossing = paths.some(([a, b], i) => paths.slice(i + 1).some(([c, d]) => passing(a, b, c, d) < FORM_GAP))
    this.beat(Math.max(min, need), moves, ball, speed)
    this.pause(slack + (crossing ? CROSS_WAIT : 0))
  }

  /**
   * One beat of exactly `dur` seconds. `ball.to`, a player, is a pass that
   * homes on him while he moves, and ends in his hands when the beat does.
   */
  beat(
    dur,
    moves = {},
    ball = {},
    speed = SPEED.run,
  ) {
    const t0 = this.t
    const t1 = t0 + dur
    for (const [idStr, to] of Object.entries(moves)) {
      const id = Number(idStr)
      if (!id) continue
      this.track(id)
      const list = this.orders.get(id) ?? []
      list.push({ t0, t1, to, speed })
      this.orders.set(id, list)
      this.st.pos.set(id, to)
    }
    let order = { kind: 'hold' }
    if (ball.to) {
      order = { kind: 'pass', to: ball.to, arc: ball.arc ?? 0 }
      this.holder = ball.to
      const p = this.pos(ball.to)
      this.st.ball = { x: p.x + BALL_OFFSET.x, y: p.y + BALL_OFFSET.y, z: 1 }
    } else if (ball.fly) {
      const z = ball.z ?? 1
      order = { kind: 'fly', to: ball.fly, z, arc: ball.arc ?? 0 }
      this.holder = 0
      this.st.ball = { x: ball.fly.x, y: ball.fly.y, z }
    } else if (this.holder) {
      const p = this.pos(this.holder)
      this.st.ball = { x: p.x + BALL_OFFSET.x, y: p.y + BALL_OFFSET.y, z: 1 }
    }
    this.segs.push({ t0, t1, ball: order, holderAfter: this.holder })
    this.t = t1
    this.guard(moves)
  }

  /**
   * The script does not move a defence that plays by itself, yet the
   * director measures from where its defenders are: how far one gets on a
   * block-out, how long the ball takes to come down to a rebounder. Left
   * where the clip found them, they were measured from the other end of the
   * floor: in match 16463 a defender was sent away from the ring while the
   * three was in the air, and the ball took 1.9 s to come off it and lay on
   * the floor until he came back for it. So once a defender's last order has
   * run out, he is planned where finish will move him.
   */
  guard(moves = {}) {
    const d = this.defence
    if (!d?.side) return
    const men = this.onCourt0[d.side === 'home' ? 'away' : 'home']
    const ball = { x: this.st.ball.x, y: this.st.ball.y }
    this.onCourt0[d.side].forEach((id, k) => {
      if (!id || moves[id] || this.planted.has(id)) return
      const list = this.orders.get(id)
      const last = list?.[list.length - 1]
      if (last && this.t < last.t1 + ORDER_HOLD) return
      const man = men[k]
      this.st.pos.set(id, guardSpot(d, k, man, this.st.pos.get(man) ?? ball, this.holder, ball))
    })
  }

  pause(dur) {
    this.beat(dur)
  }

  /** From now to the end of the clip this player holds his line. */
  plant(id) {
    if (id && !this.planted.has(id)) this.planted.set(id, this.t)
  }

  /** A pass: it flies at pass speed and arrives in the receiver's hands. */
  pass(to) {
    if (!to || to === this.holder) return
    const p = this.pos(to)
    const d = dist(this.ballPos(), p)
    const dur = Math.max(0.3, Math.min(1.4, d / PASS_SPEED))
    this.segs.push({ t0: this.t, t1: this.t + dur, ball: { kind: 'pass', to, arc: 0.25 + d * 0.05 }, holderAfter: to })
    this.holder = to
    this.st.ball = { x: p.x + BALL_OFFSET.x, y: p.y + BALL_OFFSET.y, z: 1 }
    this.t += dur
    this.guard()
  }

  /** The ball ends the last beat in this player's hands (a rebound, an inbound). */
  give(id) {
    this.holder = id
    const last = this.segs[this.segs.length - 1]
    if (last) last.holderAfter = id
    if (id) {
      const p = this.pos(id)
      this.st.ball = { x: p.x + BALL_OFFSET.x, y: p.y + BALL_OFFSET.y, z: 1 }
    }
  }

  /** The ball goes to a player who picks it up where it lies. */
  pickUp(id, speed = SPEED.run) {
    this.move({ [id]: this.ballPos() }, speed, 0.4)
    this.give(id)
  }

  /**
   * Plays the script out with the agents and returns everybody's track and the
   * ball's. The state is left where the clip actually ends, velocities included.
   */
  finish(sideOf, defence) {
    const T = this.t
    const ids = [...this.starts.keys()]
    const pos = new Map()
    const vel = new Map()
    for (const id of ids) {
      pos.set(id, { ...this.starts.get(id)})
      vel.set(id, { ...(this.st.vel.get(id) ?? { x: 0, y: 0 }) })
    }
    const keys = new Map(ids.map((id) => [id, [{ t: 0, ...pos.get(id)}]]))
    const ballKeys = []

    // Each player's orders, and the last point any of them sent him to.
    const lastTarget = new Map(ids.map((id) => [id, pos.get(id)]))
    const activeOrder = (id, t, auto) => {
      const list = this.orders.get(id)
      if (!list) return null
      let found = null
      for (const o of list) if (o.t0 <= t + 1e-9) found = o
      if (!found) return null
      // A defender playing by himself takes an order only for its own beat
      // and a moment after, unless he is planted: a rebounder who has won his
      // place by the ring keeps it until the ball comes down to him.
      if (auto && t > found.t1 + ORDER_HOLD && !(this.planted.has(id) && t >= this.planted.get(id))) return null
      return found
    }

    // The ball.
    let holder = this.holder0
    // A player the script hands the ball to who is not there yet: the ball
    // waits where it is until he gets to it, instead of jumping to his hands.
    let pending = 0
    // How the loose ball moves while it waits for him, m/s.
    let loose = { x: 0, y: 0, z: 0 }
    let ball = { ...this.ball0 }
    // Typed with `as` so the checker does not narrow it to null: enter() below
    // assigns it from inside a closure, which control-flow analysis cannot see.

    let flight = null
    let seg = -1
    const hand = (id) => {
      const p = pos.get(id) ?? { x: ball.x, y: ball.y }
      return { x: p.x + BALL_OFFSET.x, y: p.y + BALL_OFFSET.y }
    }
    const handOver = (to) => {
      const f = flight
      flight = null
      if (!to) {
        holder = 0
        pending = 0
        return
      }
      const h = hand(to)
      if (Math.hypot(h.x - ball.x, h.y - ball.y) <= PICK_UP) {
        holder = to
        pending = 0
      } else {
        holder = 0
        pending = to
        // It goes on the way it flew in, slower, from the speed it had at the
        // end of its flight; a ball that was not flying only drops.
        loose = { x: 0, y: 0, z: 0 }
        if (f) {
          const dur = Math.max(1e-6, f.t1 - f.t0)
          const target = typeof f.to === 'number' ? hand(f.to) : f.to
          loose = {
            x: ((target.x - f.from.x) / dur) * LOOSE_KEEP,
            y: ((target.y - f.from.y) / dur) * LOOSE_KEEP,
            z: (f.z1 - f.z0 - 4 * f.arc) / dur,
          }
        }
      }
    }
    const enter = (i) => {
      const s = this.segs[i]
      if (i > 0) {
        const prev = this.segs[i - 1]
        // A pass ends in the receiver's hands by construction (it homes on
        // him); anything else is a hand-over that may have to wait.
        if (prev.ball.kind === 'pass') {
          flight = null
          holder = prev.holderAfter
          pending = 0
        } else if (prev.holderAfter !== holder || flight) {
          handOver(prev.holderAfter)
        }
      }
      if (s.ball.kind === 'fly' || s.ball.kind === 'pass') {
        const from = holder ? hand(holder) : { x: ball.x, y: ball.y }
        pending = 0
        flight = {
          from,
          z0: holder ? 1 : ball.z,
          to: s.ball.kind === 'fly' ? s.ball.to : s.ball.to,
          z1: s.ball.kind === 'fly' ? s.ball.z : 1,
          arc: s.ball.arc,
          t0: s.t0,
          t1: s.t1,
        }
        holder = 0
      }
    }

    const att = defence.side ? (defence.side === 'home' ? 'away' : 'home') : ''
    // The clip runs to the end of its script, and on past it while a loose
    // ball is still waiting for the player it was given to.
    let end = T
    let endHandled = false
    let prevT = 0
    for (let step = 1; ; step++) {
      const t = Math.min(end, step * DT)
      // The last step can be shorter than the others: the physics uses it as it is.
      const dt = t - prevT
      prevT = t
      if (dt <= 0) continue

      // The ball's segment for this moment.
      while (seg + 1 < this.segs.length && this.segs[seg + 1].t0 <= t - DT / 2 + 1e-9) enter(++seg)
      const ballNow = (() => {
        if (flight) {
          const target = typeof flight.to === 'number' ? hand(flight.to) : flight.to
          const u = Math.min(1, Math.max(0, (t - flight.t0) / Math.max(1e-6, flight.t1 - flight.t0)))
          return { x: flight.from.x + (target.x - flight.from.x) * u, y: flight.from.y + (target.y - flight.from.y) * u }
        }
        return holder ? hand(holder) : { x: ball.x, y: ball.y }
      })()

      // The defence's own targets for this step.
      const autoTargets = new Map()
      if (defence.side && att) {
        const defs = this.onCourt0[defence.side]
        const men = this.onCourt0[att]
        // The helper: the off-ball defender nearest a ball driven inside 4.5 m.
        let helper = 0
        const rimDist = dist(ballNow, defence.rim)
        if (!defence.zone && holder && men.includes(holder) && rimDist < 4.5) {
          let best = Infinity
          defs.forEach((d, k) => {
            if (!d || men[k] === holder) return
            const dd = dist(pos.get(d) ?? ballNow, ballNow)
            if (dd < best) {
              best = dd
              helper = d
            }
          })
        }
        defs.forEach((d, k) => {
          if (!d) return
          const man = men[k]
          let p = guardSpot(defence, k, man, pos.get(man) ?? ballNow, holder, ballNow)
          // The zone has no helper: helper is only picked man to man.
          if (d === helper) p = lerpPt(p, lerpPt(ballNow, defence.rim, 0.45), 0.6)
          autoTargets.set(d, p)
        })
        if (helper && (step === 1 || !this.helping)) this.helps++
        this.helping = helper !== 0
      }

      // Every agent's wanted velocity, then spacing, then the physics.
      const want = new Map()
      for (const id of ids) {
        const p = pos.get(id)
        const auto = autoTargets.has(id)
        const o = activeOrder(id, t, auto)
        let target
        let deadline
        let vmax
        if (id === pending) {
          // He is due to have the ball and it is lying there: go and get it.
          target = { x: ball.x - BALL_OFFSET.x, y: ball.y - BALL_OFFSET.y }
          deadline = t
          vmax = SPEED.run
        } else if (o) {
          target = o.to
          deadline = o.t1
          vmax = o.speed * 1.15
          lastTarget.set(id, o.to)
        } else if (auto) {
          target = autoTargets.get(id)
          deadline = t + 0.5
          // At a run in the half court; a fast break has it sprint back.
          vmax = defence.speed ?? SPEED.run
        } else {
          target = lastTarget.get(id)
          deadline = t
          vmax = SPEED.jog
        }
        const dx = target.x - p.x
        const dy = target.y - p.y
        const d = Math.hypot(dx, dy)
        let vx = 0
        let vy = 0
        if (d > 0.03) {
          // No faster than he can still stop from on his point: late for a
          // deadline, a player ran at it flat out and stopped well past it. A
          // shooter late for a corner three overran the sideline by half a
          // metre and took the pass and the shot from out of bounds (match
          // 16463, the opening play).
          const sp = Math.min(vmax, d / Math.max(0.25, deadline - t), Math.sqrt(2 * DECEL * d))
          vx = (dx / d) * sp
          vy = (dy / d) * sp
        }
        // Spacing.
        // Nobody pushes aside a planted shooter, nor the player going for a
        // loose ball: with the shooter planted between a rebounder and the
        // ball, the ball lay on the floor for two seconds (match 16463).
        const holds = (who) => who === pending || (this.planted.has(who) && t >= this.planted.get(who))
        for (const other of ids) {
          if (other === id || holds(id)) continue
          const q = pos.get(other)
          const ox = p.x - q.x
          const oy = p.y - q.y
          const od = Math.hypot(ox, oy) || 0.001
          const forms = (who) => this.forming.has(who) && t >= this.forming.get(who)
          const gap = forms(id) || forms(other) ? FORM_GAP : sideOf.get(id) === sideOf.get(other) ? MATE_GAP : OPP_GAP
          if (od < gap) {
            // Strong enough to beat a player running at his target: at half
            // the gap it is already ~3 m/s.
            const push = (gap - od) * SPACING_PUSH * (holds(other) ? 2 : 1)
            vx += (ox / od) * push
            vy += (oy / od) * push
          }
        }
        want.set(id, { x: vx, y: vy })
      }
      for (const id of ids) {
        const v = vel.get(id)
        const w = want.get(id)
        let dvx = w.x - v.x
        let dvy = w.y - v.y
        const dv = Math.hypot(dvx, dvy)
        const lim = (Math.hypot(w.x, w.y) < Math.hypot(v.x, v.y) ? DECEL : ACCEL) * dt
        if (dv > lim) {
          dvx = (dvx / dv) * lim
          dvy = (dvy / dv) * lim
        }
        v.x += dvx
        v.y += dvy
        const sp = Math.hypot(v.x, v.y)
        if (sp > SPEED.sprint) {
          v.x = (v.x / sp) * SPEED.sprint
          v.y = (v.y / sp) * SPEED.sprint
        }
        const p = pos.get(id)
        p.x += v.x * dt
        p.y += v.y * dt
      }

      // The ball, after the players have moved.
      if (flight) {
        const f = flight
        const target = typeof f.to === 'number' ? hand(f.to) : f.to
        const u = Math.min(1, Math.max(0, (t - f.t0) / Math.max(1e-6, f.t1 - f.t0)))
        ball = {
          x: f.from.x + (target.x - f.from.x) * u,
          y: f.from.y + (target.y - f.from.y) * u,
          z: f.z0 + (f.z1 - f.z0) * u + f.arc * 4 * u * (1 - u),
        }
      } else if (holder) {
        const h = hand(holder)
        ball = { x: h.x, y: h.y, z: 1 }
      } else if (pending) {
        // A loose ball falls, bounces and rolls on a little; the player it is
        // for picks it up on arrival. It used to stop in the air where its
        // flight ended and drop straight down from there (match 16463, the
        // opening play's rebound).
        loose.z -= GRAVITY * dt
        ball.z += loose.z * dt
        if (ball.z < 0.2) {
          ball.z = 0.2
          loose.z = -loose.z * BOUNCE
        }
        ball.x += loose.x * dt
        ball.y += loose.y * dt
        const drag = Math.exp(-ROLL_DRAG * dt)
        loose.x *= drag
        loose.y *= drag
        const h = hand(pending)
        if (Math.hypot(h.x - ball.x, h.y - ball.y) <= PICK_UP) {
          holder = pending
          pending = 0
          ball = { x: h.x, y: h.y, z: 1 }
        }
      }

      const atEnd = t >= end - 1e-9
      if (step % KEY_EVERY === 0 || atEnd) {
        for (const id of ids) keys.get(id).push({ t, ...pos.get(id)})
        // A held ball is drawn in the holder's hand by the renderer; a flying
        // one carries its own height, so its keys have no extra arc.
        const heldBy = flight ? 0 : holder
        ballKeys.push({ t, x: ball.x, y: ball.y, z: ball.z, arc: 0, holder: heldBy })
      }
      if (!atEnd) continue
      if (!endHandled) {
        // The script's last hand-over happens at its end.
        endHandled = true
        const last = this.segs[this.segs.length - 1]
        if (last?.ball.kind === 'pass') {
          flight = null
          holder = last.holderAfter
          pending = 0
        } else if (last && (last.holderAfter !== holder || flight)) {
          handOver(last.holderAfter)
        }
      }
      if (pending && end < T + MAX_EXTRA - 1e-9) {
        end = Math.min(T + MAX_EXTRA, end + DT)
        continue
      }
      break
    }
    this.t = end
    // Three seconds were not enough (it should not happen): he is given the
    // ball where he is, and the next clip starts from him.
    if (pending) {
      holder = pending
      pending = 0
      const h = hand(holder)
      ball = { x: h.x, y: h.y, z: 1 }
    }
    ballKeys.unshift({ t: 0, ...this.ball0, arc: 0, holder: this.holder0 })

    // Leave the state where the clip really ends.
    for (const id of ids) {
      this.st.pos.set(id, { ...pos.get(id)})
      this.st.vel.set(id, { ...vel.get(id)})
    }
    this.st.ball = { ...ball }
    this.st.holder = holder
    this.holder = holder
    return { players: keys, ball: ballKeys }
  }

  helping = false
}
