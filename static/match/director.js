// Extracted from the Basketsim web2.0 match viewer on 2026-10-27.
// Plain browser JavaScript; no build step or API client.

import { BALL_OFFSET, Clipper, PASS_SPEED, reachIn, reachTime, SPEED } from './agents.js'
import { attackDir, benchSpot, COURT, dist, fromHoop, hoop, HOOP_X, lerpPt, polar } from './court.js'
import { eventInfo, FREE_THROWS, SHOT_ZONES } from './families.js'

// The director (the original match viewer): it turns each play of a finished match
// into a clip — where the ten players and the ball are at every moment — that
// ENDS in exactly what the engine decided. It decides nothing itself: who shot,
// who rebounded, who stole, the score, all come from the event. Only the
// positions are invented, drawn from a generator seeded with the match and the
// play, so a replay is the same every time it is watched.
//
// Step 1 of the original match viewer:
//
//   - Nobody moves faster than a player can: every move lasts at least its
//     distance over a running speed, so crossing the floor takes seconds.
//   - Possessions start the way they do in a match: an outlet pass after a
//     defensive rebound, an inbound from under the basket after a score, from
//     the sideline after the ball goes out, then the ball brought up.
//   - The pace is the engine's. The commentary spreads forty minutes of play
//     over the wall clock; each play gets the share of game time that passed
//     before it, and what the play itself does not use is spent moving the
//     ball round the perimeter.
//
// Plain JavaScript, no drawing: the renderer reads the clips.

/**
 * A ball key. z is the height in metres; arc lifts the segment that ENDS here.
 * holder is the player in whose hands the ball arrives at this key: a segment
 * between two keys with the same holder is the ball being dribbled.
 */

const SIDES = ['home', 'away']
const other = (s) => (s === 'home' ? 'away' : 'home')

/** Game seconds a play may claim at most, and the length of a regulation match. */
const MAX_BUDGET = 24
const GAME_SECONDS = 40 * 60

/** Offensive spots for PG, SG, SF, PF, C: metres back from the ring, and across. */
const OFFENSE = [
  [7.6, 0.3],
  [5.4, 4.8],
  [5.4, -4.8],
  [3.1, 2.7],
  [1.6, -1.9],
]
/** Distance shooting (3) spreads the floor: everybody out, the posts at the arc's edge. */
const OFFENSE_WIDE = [
  [8.2, 0.3],
  [6.2, 5.6],
  [6.2, -5.6],
  [5.6, 3.6],
  [4.6, -3.2],
]
/** Inside shooting (6) packs the paint: both posts on the blocks, the wings in. */
const OFFENSE_INSIDE = [
  [7.2, 0.3],
  [5.0, 4.2],
  [5.0, -4.2],
  [1.3, 1.9],
  [1.1, -1.7],
]
const offenseFor = (off) => (off === 3 ? OFFENSE_WIDE : off === 6 ? OFFENSE_INSIDE : OFFENSE)

/** The 2-3 zone (defence 4): two up top, three along the baseline, by slot. */
const ZONE = [
  [5.6, 2.0],
  [5.6, -2.0],
  [1.9, 3.6],
  [1.9, -3.6],
  [1.0, 0],
]

/** The classic's words for the tactics, for the tagging panel. */
const OFF_NAMES = ['normal', 'read the defense', 'fast early breaks', 'distance shooting', 'try to penetrate', 'crash the boards', 'inside shooting']
const DEF_NAMES = ['normal', 'sprint back on defense', 'contest every shot', 'block out and rebound', 'protect power zone', 'wear out opponents', 'half court trap']

/** Roughly how long each half-court action takes once the set-up is done. */
/** Seconds a dunker takes from leaving the floor to the ball at the ring. */
const DUNK_RISE = 0.4
/** Seconds he holds the ball before he takes off. */
const DUNK_GATHER = 0.2
/** Seconds a blocked shot is in the air before the blocker's hand meets it. */
const BLOCK_RISE = 0.2
/**
 * Seconds the shooter gathers on his spot before he goes up, as a dunker
 * does: both of them have stopped by then, and the blocker leaves the floor
 * from where he stands.
 */
const BLOCK_GATHER = 0.2
/**
 * How high, metres, the blocker's raised hand meets the ball: about 2.1 m
 * standing, plus the top of his jump (BLOCK_JUMP in poses.js).
 */
const BLOCK_Z = 2.5
/** How high, metres, the ball's centre is when it lies on the floor. */
const BALL_LYING = 0.15
/**
 * A throw-in from the end line is never taken from directly behind the
 * backboard (FIBA, art. 17.2), which is 1.8 m wide: at least this far, metres,
 * to one side of the court's axis.
 */
const BOARD_CLEAR = 1.2

/**
 * A two from this far out (metres from the ring) is a long two: missed and
 * got back by the attack, it is a long rebound, like a three's.
 */
const LONG_TWO = 3.0
/** The furthest from the ring a missed shot comes down, metres. */
const MAX_BOARD = 5.0
/**
 * How long an inbounder has the ball before he passes it in, seconds. With
 * none, the ball went from where it lay straight to the handler, and the
 * inbounder never had it: after a score, every time.
 */
const INBOUND_HOLD = 0.45
/**
 * How long the half-time break goes on after the players reach the benches,
 * seconds: the dancers' show (render/pixel.js). It lasted under three seconds
 * (the user, 2026-12-14: "at half-time in the replay it lasts a few seconds,
 * give it at least 10-15 s so the cheerleaders' show can be seen").
 */
const HALF_TIME_SHOW = 8.5
/**
 * The scorers' table, where the ball waits over a break (render/pixel.js
 * draws it between the benches), and how long the official's toss from it to
 * the inbounder of the next quarter takes, seconds.
 */
const SCORERS_TABLE = { x: -0.6, y: -(COURT.halfWidth + 0.9) }
const TABLE_TOSS = 1.3
/** Within this many metres of the ring a guard takes a short rebound. */
const GUARD_CLOSE = 3.0
/** How far behind the rebounder his rival stands, metres: a body apart. */
const RIVAL_GAP = 0.9
/** The tip-off: seconds the ball takes to go up, and how high it is tapped. */
const TOSS = 0.8
const TIP_Z = 3.4

const ACTION_EST = {
  made2: 2.6,
  made3: 2.8,
  miss2: 3.6,
  miss3: 3.8,
  turnover: 2.0,
  offensiveFoul: 2.2,
  steal: 1.6,
  foul: 2.2,
  block: 2.6,
}

/**
 * The families after which the ball stays in play, so that a live court can
 * go on with the next possession before its play is published (idle below).
 * After a foul, a quarter's end or a note the ball is dead and the court waits;
 * a substitution leaves it as it was. After a block the ball is out, and the
 * attack throws it in as after a turnover the other team does.
 */
const IDLEABLE = new Set(['made2', 'made3', 'miss2', 'miss3', 'putback', 'turnover', 'offensiveFoul', 'steal', 'break', 'freeThrows', 'block'])
const IDLE_INFO = { family: 'idle', name: 'Possession' }

/**
 * Who has the next possession, as far as the court knows: the team the last
 * play gave the ball to. Empty when the ball is dead or loose.
 */
function nextAttack(st, sideOf) {
  if (!st.idleable) return ''
  if (st.dead === 'made' || st.dead === 'out') return st.lastAttack ? other(st.lastAttack) : ''
  if (st.dead === 'blocked') return st.outKeep || ''
  if (st.dead) return ''
  const s = st.holder ? sideOf.get(st.holder) : ''
  return s && st.onCourt[s].includes(st.holder) ? s : ''
}

function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * The game time each play may claim, from the wall-clock gaps between plays.
 * The long gaps (the breaks between quarters) are left out of the scale and
 * every share is capped at a shot clock.
 */
function budgets(events) {
  const gaps = events.map((e, i) => (i === 0 ? 0 : Math.max(0, e.clock - events[i - 1].clock)))
  const playing = gaps.filter((g) => g < 120).reduce((a, b) => a + b, 0)
  const scale = playing > 0 ? GAME_SECONDS / playing : 0.5
  return gaps.map((g) => (g >= 120 ? 0 : Math.min(MAX_BUDGET, g * scale)))
}

export function direct(replay) {
  const director = createDirector(replay)
  const budget = budgets(replay.events)
  replay.events.forEach((event, i) => director.append(event, budget[i] ?? 0))
  const { clips, names, marks, side } = director
  return { clips, names, marks, side }
}

// The original replay normalizes pace against the whole game. Live playback
// must keep published clips immutable as events arrive (owner, 2026-10-27).
// Retain the same agents and possession state; only append the next script.
export function createDirector(replay) {
  const names = new Map()
  const marks = new Map()
  const side = new Map()
  const posLetters = ['', 'PG', 'SG', 'SF', 'PF', 'C']
  function syncPlayers() {
    for (const [idStr, p] of Object.entries(replay.players)) {
      const id = Number(idStr)
      names.set(id, p.name)
      marks.set(id, p.shirt ? String(p.shirt) : (posLetters[p.position] ?? ''))
    }
    for (const s of SIDES) {
      for (const id of [...replay.lineup[s].starters, ...replay.lineup[s].bench]) if (id) side.set(id, s)
    }
  }
  syncPlayers()

  const st = {
    pos: new Map(),
    vel: new Map(),
    ball: { x: 0, y: 0, z: 1 },
    holder: 0,
    dead: 'period',
    // Whether the game's tip-off has been drawn: every later quarter starts
    // with a throw-in instead, as does a live court first drawn after the
    // first quarter.
    tipped: false,
    onCourt: { home: [...replay.lineup.home.starters], away: [...replay.lineup.away.starters] },
  }
  // The tip-off: both fives around the centre circle, each team on the half
  // it defends, and the two fives face to face in the middle. The fives used
  // to stand at the same angle as the others, which put each on the other
  // team's half: going up for the ball they had to swap places through each
  // other.
  for (const s of SIDES) {
    st.onCourt[s].forEach((id, slot) => {
      if (!id) return
      const dir = s === 'home' ? -1 : 1
      if (slot === 4) {
        st.pos.set(id, { x: dir * 0.45, y: 0 })
        return
      }
      const ring = 2.2 + slot * 0.4
      const ang = (slot - 1.5) * 0.9
      st.pos.set(id, { x: dir * ring * Math.cos(ang), y: ring * Math.sin(ang) })
    })
  }

  const clips = []
  const opening = {
    players: new Map([...st.pos].map(([id, p]) => [id, [{ t: 0, ...p }]])),
    ball: [{ t: 0, ...st.ball, arc: 0, holder: 0 }],
    onCourt: { home: [...st.onCourt.home], away: [...st.onCourt.away] },
    p1: 0, p2: 0, label: '',
  }
  return {
    clips, names, marks, side, opening,
    append(event, budget) {
      syncPlayers()
      const clip = direct1(replay, event, clips.length, st, names, side, budget)
      clips.push(clip)
      return clip
    },
    /**
     * Live only. While the next play is not published yet, the possession it
     * comes from goes on at the end of the last clip, so the court never stands
     * still (the user, 2026-12-08: the viewer froze for half of every match).
     * The first call takes the ball up the floor the way setup does, the next
     * ones move it round the perimeter, one pass at a time. The last clip is
     * replaced by a longer copy: what it showed up to its old end is unchanged.
     * Returns the seconds added, 0 when the ball is dead or loose.
     */
    idle() {
      const at = clips.length - 1
      const last = clips[at]
      const s = last ? nextAttack(st, side) : ''
      if (!s) return 0
      syncPlayers()
      const idled = last.idled ?? 0
      const ev = { idle: true, type: 0, salt: 7919 * (idled + 1), quarter: st.quarter ?? 1, p1: 0, p2: 0, side1: s, side2: other(s) }
      const step = direct1(replay, ev, at, st, names, side, 0)
      const shift = last.dur
      const players = new Map([...last.players].map(([id, keys]) => [id, [...keys]]))
      for (const [id, keys] of step.players) {
        const into = players.get(id) ?? []
        for (const key of keys) into.push({ ...key, t: key.t + shift })
        players.set(id, into)
      }
      clips[at] = {
        ...last,
        players,
        ball: [...last.ball, ...step.ball.map((key) => ({ ...key, t: key.t + shift }))],
        dur: shift + step.dur,
        idled: idled + 1,
        onCourt: {
          home: [...new Set([...last.onCourt.home, ...step.onCourt.home])],
          away: [...new Set([...last.onCourt.away, ...step.onCourt.away])],
        },
      }
      return step.dur
    },
  }
}

function direct1(
  replay,
  ev,
  index,
  st,
  names,
  sideOf,
  budget,
) {
  const info = ev.idle ? IDLE_INFO : eventInfo(ev.type)
  const r = rng(replay.id * 4093 + index * 131 + ev.type + (ev.salt ?? 0))
  const between = (a, b) => a + (b - a) * r()
  const warnings = []
  const params = {}
  const nameOf = (id) => names.get(id) ?? String(id)

  // The attacking team. The offensive foul is the one row that puts the
  // defence in Team1 (see families.js).
  const attack = ev.type === 32 ? ev.side2 : ev.side1
  const p1Side = ev.type === 32 ? '' : ev.side1
  const p2Side = ev.side2

  // Who is on the floor. The engine only changes it through 33, 38 and 39,
  // but a player the row names must be on the floor to be drawn: if he is not,
  // he is put on in his bench slot's place and the play is flagged.
  const ensureOn = (id, s) => {
    if (!id || !s) return
    if (st.onCourt[s].includes(id)) return
    const bench = replay.lineup[s].bench
    let slot = bench.indexOf(id)
    if (slot < 0) slot = st.onCourt[s].indexOf(0)
    if (slot < 0) slot = 4
    warnings.push(`${nameOf(id)} is named by the play but was not on the floor; put on in slot ${slot + 1}`)
    st.onCourt[s][slot] = id
  }
  if (info.family !== 'substitution') {
    ensureOn(ev.p1, p1Side)
    ensureOn(ev.p2, p2Side)
  }

  // Every family but the breaks in play needs to know who attacks. A row that
  // does not say is drawn as a pause and flagged.
  const family =
    !attack && !['substitution', 'period', 'note'].includes(info.family) ? 'note' : info.family
  if (family !== info.family) warnings.push('the row names no attacking team: drawn as a pause')

  const onCourtBefore = { home: [...st.onCourt.home], away: [...st.onCourt.away] }
  const c = new Clipper(st)
  let outcomeAt = 0
  let highlightAt = -1
  // swishes are the local times the ball drops through the ring, one per made
  // shot (free throws included): the renderer moves that basket's net then.
  const swishes = []
  // dunk is the dunker, his take-off, the local time the ball goes through and
  // the ring, when the play is one (slam): poses.js draws his jump, turns him to
  // the ring and keeps the ball in his hand.
  let dunk = null
  // block is the shooter and the blocker, when the shot leaves the shooter's
  // hands and when the blocker's raised hand meets it, at the top of his
  // jump: poses.js has both jump and draws the ball into that hand.
  let block = null
  // contest is the player who fought the rebounder for the ball and lost:
  // poses.js has him jump for it too.
  let contest = 0
  // tipoff is the jump ball that starts the game: who jumps, and when the
  // ball is tapped. poses.js has them jump.
  let tipoff = null
  let label = ''
  let labelAt = { x: 0, y: 0 }

  const dir = attack ? attackDir(attack, ev.quarter) : 1
  const back = (dir === 1 ? -1 : 1)
  const rim = hoop(dir)

  // The tactics in play: the attack's offence, the defence's defence, and the
  // attack's OWN defensive tactic, which decides whether it sprints back as
  // soon as it shoots. Unknown numbers count as normal.
  const tac = replay.tactics
  const offT = attack ? (tac?.[attack]?.off ?? 0) : 0
  const defT = attack ? (tac?.[other(attack)]?.def ?? 0) : 0
  const ownDefT = attack ? (tac?.[attack]?.def ?? 0) : 0
  // The defence plays by itself in the half-court plays and on fast breaks;
  // in breaks in play and free throws it is ordered like everybody else. The
  // Clipper has it from the start, to plan where its defenders are.
  const selfDefending = ['made2', 'made3', 'miss2', 'miss3', 'putback', 'turnover', 'offensiveFoul', 'steal', 'foul', 'block', 'idle', 'break']
  const auto = {
    side: attack && selfDefending.includes(family) ? other(attack) : '',
    rim,
    dir,
    zone: defT === 4 ? ZONE : null,
    tight: defT === 2 ? 0.13 : 0.24,
    // On a fast break it sprints back, as fast as the runner and his
    // trailers: at a run it fell behind the men it was guarding.
    speed: family === 'break' ? SPEED.sprint : SPEED.run,
  }
  c.defence = auto
  const effects = []
  const note = (e) => {
    if (!effects.includes(e)) effects.push(e)
  }

  const slotOf = (s, id) => st.onCourt[s].indexOf(id)
  const firstOn = (s) => st.onCourt[s].find((id) => id) ?? 0
  const handlerOf = (s) => st.onCourt[s][0] || firstOn(s)

  // ---- Formations ------------------------------------------------------------

  const formation = offenseFor(offT)
  if (offT === 3) note('distance shooting: the floor spread wide')
  if (offT === 6) note('inside shooting: both posts on the blocks')
  const spot = (slot, jitter = 0.5) => {
    const [b, a] = formation[slot]
    return fromHoop(dir, b + between(-jitter, jitter), a + between(-jitter * 1.2, jitter * 1.2))
  }
  const offense = (s, jitter = 0.5) => {
    const out = {}
    st.onCourt[s].forEach((id, slot) => {
      if (id) out[id] = spot(slot, jitter)
    })
    return out
  }
  // The defence plays by itself (agents.js): man to man, or the zone (4).
  // Contest every shot (2) plays it tighter.
  if (defT === 4) note('zone defence (2-3), sliding to the ball')
  if (defT === 2) note('contest every shot: tight man to man')

  /** How far a player gets towards `to` in `dur` seconds at `speed`. */
  const partial = (id, to, speed, dur) => {
    const from = c.pos(id)
    const d = dist(from, to)
    return d <= speed * dur ? to : lerpPt(from, to, (speed * dur) / d)
  }
  const defenderOf = (id) => {
    if (!attack) return 0
    const slot = slotOf(attack, id)
    return slot < 0 ? 0 : (st.onCourt[other(attack)][slot] ?? 0)
  }

  // ---- The start of a possession --------------------------------------------

  /**
   * Gets the ball to the attacking team's handler the way a match does, then
   * brings it up while everybody takes their places.
   */
  const setup = () => {
    if (!attack) return
    const s = attack
    const handler = handlerOf(s)
    const ours = st.onCourt[s]
    // A throw-in in the attack's own frontcourt: nobody brings the ball up.
    let frontcourt = false
    if (st.dead === 'period' && (st.tipped || ev.quarter > 1)) {
      // A new quarter: a throw-in at the centre line extended, opposite the
      // scorers' table, as FIBA has it (the user, 2026-12-14: "I do not know
      // whether it should start from the side or the baseline, but check
      // that"). The ball waits on the table over the break (the 'period'
      // case); once the inbounder is on the line and the attack on its
      // spots, it is sent over to him, he has it a moment, and passes it in.
      // It used to be thrown in from the benches' side by whoever had
      // carried the ball off, who dribbled it back on the court first.
      const line = { x: 0, y: COURT.halfWidth + 0.35 }
      const inb = inbounder(s, handler, line)
      const receive = { x: back * between(1.5, 3.5), y: between(1.0, 3.0) }
      const carrier = c.holder
      if (carrier && carrier !== inb) c.pass(inb)
      c.settle({ ...offense(s), [inb]: line, [handler]: receive, ...press(line, receive) }, SPEED.jog, 0.6, 0)
      if (!carrier) {
        c.beat(TABLE_TOSS, {}, { fly: line, z: 1.1, arc: 3 })
        c.give(inb)
      }
      c.pause(INBOUND_HOLD)
      c.pass(handler)
      params.start = 'throw-in to start the quarter'
    } else if (c.holder && ours.includes(c.holder)) {
      // Already ours: after a defensive rebound or a steal. Outlet to the handler.
      if (c.holder !== handler) {
        const toward = lerpPt(c.pos(handler), c.pos(c.holder), 0.35)
        c.move({ [handler]: toward }, SPEED.run, 0.4)
        c.pass(handler)
        params.start = 'outlet pass'
      }
    } else if (st.dead === 'made') {
      // After a score: inbound from under the basket just scored on, which is
      // the one this team defends.
      const under = { x: back * (COURT.halfLength + 0.45), y: between(-1.8, 1.8) }
      const receive = fromHoop(back, between(3.5, 5.5), between(-3.5, 3.5))
      const inb = inbounder(s, handler, under)
      // The centre runs down the floor to his post meanwhile, on an order
      // of his own: the inbound does not wait for him. It waits for the
      // inbounder, who has to have the ball before he passes it in: settle
      // times his run from the way he was going, and he has it a moment.
      const big = ours[4] && ours[4] !== inb && ours[4] !== handler ? ours[4] : 0
      if (big) c.beat(0, { [big]: offense(s)[big] })
      c.settle({ [inb]: under, [handler]: receive, ...press(under, receive) }, SPEED.run, 0.6, 0, { fly: under, z: 0.4, arc: 0.2 })
      c.give(inb)
      c.pause(INBOUND_HOLD)
      c.pass(handler)
      params.start = 'inbound after a score'
    } else if (st.dead === 'blocked' && st.outKeep === s) {
      // The block sent the ball out (the 'block' case), and the attack keeps
      // it: a throw-in in its frontcourt from the place nearest to where it
      // went out, never from directly behind the backboard (FIBA, art. 17).
      // The others are in the half court already and go to their spots
      // meanwhile; nobody brings the ball up, and there is no press.
      const cross = st.outAt
      const endLine = st.outLine === 'end'
      const sy = (cross.y >= 0 ? 1 : -1)
      const spot = endLine
        ? { x: dir * (COURT.halfLength + 0.35), y: sy * Math.max(BOARD_CLEAR, Math.abs(cross.y)) }
        : { x: cross.x, y: sy * (COURT.halfWidth + 0.35) }
      const receive = endLine
        ? fromHoop(dir, between(3.5, 5.5), dir * sy * between(2, 4))
        : { x: dir * Math.max(1.5, Math.min(HOOP_X - 1, dir * spot.x + between(-1.5, 1.5))), y: spot.y * 0.55 }
      const inb = inbounder(s, handler, spot)
      c.settle({ ...offense(s), [inb]: spot, [handler]: receive }, SPEED.run, 0.6, 0, { fly: spot, z: 0.6, arc: 0.3 })
      c.give(inb)
      c.pause(INBOUND_HOLD)
      c.pass(handler)
      params.start = endLine ? 'baseline throw-in after the block' : 'sideline throw-in after the block'
      frontcourt = true
    } else if (st.dead === 'out' || st.dead === 'blocked') {
      // From the sideline, where the ball went out.
      const at = c.ballPos()
      const line = { x: at.x, y: (at.y >= 0 ? 1 : -1) * (COURT.halfWidth + 0.35) }
      const inb =
        ours
          .filter((id) => id && id !== handler)
          .sort((a, b) => dist(c.pos(a), line) - dist(c.pos(b), line))[0] ?? handler
      const receive = { x: line.x + between(-2, 2), y: line.y * 0.55 }
      c.settle({ [inb]: line, [handler]: receive, ...press(line, receive) }, SPEED.run, 0.6, 0, { fly: line, z: 0.6, arc: 0.3 })
      c.give(inb)
      c.pause(INBOUND_HOLD)
      c.pass(handler)
      params.start = 'sideline inbound'
    } else if (st.dead === 'period') {
      // The tip-off, the game's first ball; later quarters start with a
      // throw-in, as whoever carried the ball off still has it (the user,
      // 2026-12-14: "the first play is a jump ball, it does not look like
      // one"). The two fives face each other at the centre, the ball goes up
      // between them, both jump, and the attack's five taps it back to a
      // team-mate. The engine does not say who won the tip: the team with
      // the first possession did.
      const mine = ours[4] || firstOn(s)
      const theirs = st.onCourt[other(s)][4] || firstOn(other(s))
      const face = { [mine]: { x: back * 0.45, y: 0 }, ...(theirs ? { [theirs]: { x: -back * 0.45, y: 0 } } : {}) }
      c.beat(0.5, face)
      c.beat(TOSS, face, { fly: { x: 0, y: 0 }, z: TIP_Z, arc: 0.5 })
      tipoff = { ids: [mine, theirs].filter(Boolean), at: c.t }
      st.tipped = true
      c.pass([handler, ours[1], ours[2], ours[3]].find((id) => id && id !== mine) ?? handler)
      params.start = `tip-off won by ${nameOf(mine)}`
    } else {
      // A loose ball: the handler goes and gets it.
      c.pickUp(handler)
      params.start = 'ball picked up'
    }
    st.dead = ''
    const off = offense(s)
    // The half-court trap (6): two defenders close on the handler as he
    // crosses midcourt, and he gets rid of it. His team-mates come up the
    // floor to their spots as he brings it up, and he gets to midcourt when
    // they get to them. They used to stand where the possession found them
    // until the trap was over, the inbounder on the baseline, and the ball
    // was past midcourt with a forward still under the other ring (the
    // user, 2026-12-20: "the players constantly stay behind when plays
    // start, that should never happen").
    if (defT === 6 && !frontcourt) {
      note('half-court trap on the handler')
      // Just past midcourt, on the attack's side.
      const mid = { x: dir * 0.8, y: between(-3, 3) }
      const d1 = st.onCourt[other(s)][0] ?? 0
      const d2 = st.onCourt[other(s)][1] ?? 0
      const trapAt = (k) => ({ x: mid.x + dir * 0.9, y: mid.y + (k === 0 ? 0.8 : -0.8) })
      c.move({ ...off, [handler]: mid, ...(d1 ? { [d1]: trapAt(0) } : {}), ...(d2 ? { [d2]: trapAt(1) } : {}) }, SPEED.jog, 0.8)
      c.pause(0.5)
      const outlet = st.onCourt[s][1] || st.onCourt[s][2]
      if (outlet) {
        c.move({ [outlet]: fromHoop(dir, 9, (mid.y >= 0 ? -1 : 1) * 4) }, SPEED.run, 0.5)
        c.pass(outlet)
      }
    }
    // Bring it up: the attack takes its spots, the defence picks up its men.
    // Fast early breaks (2) push it up at a run.
    if (offT === 2 && !frontcourt) note('fast early breaks: the ball pushed up at a run')
    c.move(off, offT === 2 ? SPEED.run : SPEED.jog, 0.8)
  }

  /**
   * The full-court press (5): while the ball is inbounded, the defence picks
   * the attack up in its own backcourt, two on the receiver.
   */
  /**
   * Who takes the ball out at `at`. The point guard receives it (handlerOf,
   * the shooting guard without one: the user, 2026-12-14: "the great
   * majority of the time the pg takes the ball, I suppose the sg after").
   * The centre runs down the floor to his post first (the user: "the centre
   * must always go to the far end first if he can"). So a forward takes it
   * out, the nearer of the two; then the shooting guard; the centre only
   * when nobody else can. It used to be the centre whenever he was on: after
   * two free throws he ran nine metres back from the top of the key, and
   * the ball was passed in before he got to it.
   */
  const inbounder = (s, handler, at) => {
    const ours = st.onCourt[s]
    const near = (slots) => ours
      .filter((id, slot) => id && id !== handler && slots.includes(slot))
      .sort((a, b) => dist(c.pos(a), at) - dist(c.pos(b), at))[0]
    return near([2, 3]) || near([1, 0]) || near([4]) || handler
  }
  const press = (inbound, receiver) => {
    if (!attack || defT !== 5) return {}
    note('full-court press on the inbound')
    const out = {}
    st.onCourt[other(attack)].forEach((id, slot) => {
      if (!id) return
      if (slot === 0) out[id] = lerpPt(receiver, inbound, 0.25)
      else if (slot === 1) out[id] = { x: receiver.x - back * 1.2, y: receiver.y + 1 }
      else if (slot === 4) out[id] = lerpPt(inbound, receiver, 0.2)
      else out[id] = fromHoop(back, between(7, 11), (slot === 2 ? 1 : -1) * between(2.5, 5))
    })
    return out
  }

  /**
   * Moves the ball round the perimeter for `seconds`: small shifts around the
   * spots and a pass to a guard or a wing, the defence following. A live
   * court's idle does the same one step at a time (probeMove, probeAct).
   */
  const probed = { passes: 0, drives: 0, posts: 0, cuts: 0 }
  const probeMove = () => {
    const s = attack
    const off = offense(s, 1.2)
    // An off-ball cut now and then: a wing or a post goes to the ring and
    // back out, and his man goes with him by himself.
    const offBall = st.onCourt[s].filter((id, k) => id && id !== c.holder && k > 0)
    const cutter = r() < 0.45 ? offBall[Math.floor(r() * offBall.length)] : undefined
    if (cutter) {
      off[cutter] = polar(dir, between(0.8, 2.0), between(-60, 60))
      probed.cuts++
    }
    c.move(off, SPEED.shuffle, 1.2)
  }
  const probeAct = () => {
    const s = attack
    // Try to penetrate (4): the man with the ball drives into the lane and
    // kicks it out.
    if (offT === 4 && c.holder && r() < 0.6) {
      const lane = polar(dir, between(2.5, 3.5), between(-35, 35))
      const def = defenderOf(c.holder)
      c.move({ [c.holder]: lane, ...(def ? { [def]: lerpPt(lane, rim, 0.3) } : {}) }, SPEED.run, 0.5)
      probed.drives++
    }
    // Inside shooting (6): an entry pass to a post, and back out.
    if (offT === 6 && r() < 0.5) {
      const post = st.onCourt[s][4] || st.onCourt[s][3]
      if (post && post !== c.holder) {
        const from = c.holder
        c.pass(post)
        c.pause(0.6)
        if (from) c.pass(from)
        probed.posts++
      }
    }
    const perimeter = st.onCourt[s].slice(0, 3).filter((id) => id && id !== c.holder)
    const to = perimeter[Math.floor(r() * perimeter.length)]
    if (to) {
      c.pass(to)
      probed.passes++
    }
  }
  const probe = (seconds) => {
    if (!attack || seconds < 1.5) return
    const start = c.t
    while (c.t - start < seconds - 1.4) {
      probeMove()
      if (c.t - start >= seconds - 2.6) break
      probeAct()
    }
    const { passes, drives, posts, cuts } = probed
    if (passes) params.probe = `${passes} ${passes === 1 ? 'pass' : 'passes'} round the perimeter`
    if (drives) note(`try to penetrate: ${drives} drive-and-kick`)
    if (cuts) params.cuts = `${cuts} off-ball ${cuts === 1 ? 'cut' : 'cuts'} to the ring`
    if (posts) note(`inside shooting: ${posts} entry ${posts === 1 ? 'pass' : 'passes'} to the post`)
  }

  // A two goes up where its commentary line says (SHOT_ZONES), and at the
  // rim or from mid-range at random when the line does not say.
  const shotSpot = (three) => {
    if (three) return polar(dir, between(7.0, 7.5), between(-72, 72))
    const zone = SHOT_ZONES.get(ev.desc)
    if (zone === 'dunk') return polar(dir, between(0.4, 0.6), between(-35, 35))
    if (zone === 'rim' || (!zone && r() < 0.5)) return polar(dir, between(0.8, 1.6), between(-80, 80))
    return polar(dir, between(3.0, 5.4), between(-65, 65))
  }
  // The beat that takes a player to his shot lasts as long as he needs to get
  // there and stop, and he is planted (Clipper.plant) so that nobody pushes him
  // off it. With 0.5 s he was still running when the ball came, or a team-mate
  // or his man held him short: a two went up from outside the line (match
  // 16557) and a three from inside it.
  const spotTime = (id, at) => Math.max(0.5, reachTime(dist(c.pos(id), at), SPEED.run))
  const describe = (p) => `${dist(p, rim).toFixed(1)} m from the ring`

  /**
   * Where a defender stands to mark a player at `p`: `gap` metres from him
   * towards the ring, or beside him when he is already under it. Closer than
   * that the two dots would sit on top of each other.
   */
  const markSpot = (p, gap = 0.9) => {
    const d = dist(p, rim)
    if (d > gap + 0.25) return lerpPt(p, rim, gap / d)
    const ux = d > 0 ? (p.x - rim.x) / d : -dir
    const uy = d > 0 ? (p.y - rim.y) / d : 0
    return { x: p.x - uy * gap, y: p.y + ux * gap }
  }

  /**
   * Where a ball blocked at `mark` goes out: the line it crosses ('end' or
   * 'side'), the point where it crosses it, where it comes down beyond it and
   * where it stops rolling. Over the sideline when the shot was taken away
   * from the middle, or now and then from anywhere; otherwise over the end
   * line, passing the backboard's plane at least BOARD_CLEAR to the shot's
   * side so that it never flies through the board. Always in the attack's
   * half.
   */
  const blockedOut = (mark) => {
    const sy = Math.abs(mark.y) > 0.3 ? (mark.y > 0 ? 1 : -1) : (r() < 0.5 ? 1 : -1)
    const sideline = () => {
      // Swatted sideways and a little back, towards midcourt.
      const along = Math.max(2, Math.min(COURT.halfLength - 0.5, dir * mark.x - between(0, 2.5)))
      const cross = { x: dir * along, y: sy * COURT.halfWidth }
      const land = { x: dir * (along - between(0, 0.6)), y: sy * (COURT.halfWidth + between(0.6, 1.2)) }
      const rest = { x: land.x - dir * between(0, 0.3), y: land.y + sy * between(0.3, 0.6) }
      return { line: 'side', cross, land, rest }
    }
    if (Math.abs(mark.y) > 3 || r() < 0.35) return sideline()
    const land = { x: dir * (COURT.halfLength + between(0.6, 1.2)), y: sy * between(BOARD_CLEAR + 0.4, 5) }
    // The fraction of the flight done where it passes the board's plane.
    const u = (dir * (COURT.halfLength - COURT.boardFromBaseline) - mark.x) / (land.x - mark.x)
    if (u > 0 && sy * (mark.y + u * (land.y - mark.y)) < BOARD_CLEAR) land.y = mark.y + (sy * BOARD_CLEAR - mark.y) / u
    // Wide enough to clear the board, it would go out over the sideline.
    if (Math.abs(land.y) > COURT.halfWidth - 0.3) return sideline()
    const v = (dir * COURT.halfLength - mark.x) / (land.x - mark.x)
    const cross = { x: dir * COURT.halfLength, y: mark.y + v * (land.y - mark.y) }
    const rest = { x: land.x + dir * between(0.3, 0.6), y: land.y + sy * between(0, 0.3) }
    return { line: 'end', cross, land, rest }
  }

  /**
   * What the tactics do while a shot is in the air: the shooter's man closes
   * out (contest every shot, 2), the defence blocks out (3), the attack crashes
   * the boards (5) or its guards sprint back (its own defence 1).
   */
  const inFlight = (shooter, dur) => {
    if (!attack) return {}
    const moves = {}
    const ours = st.onCourt[attack]
    const theirs = st.onCourt[other(attack)]
    if (defT === 2) {
      const def = defenderOf(shooter)
      if (def) moves[def] = partial(def, markSpot(c.pos(shooter), 0.85), SPEED.run, dur)
    }
    if (defT === 3) {
      note('block out and rebound')
      theirs.forEach((id, slot) => {
        const man = ours[slot]
        if (!id || !man || man === shooter) return
        const p = lerpPt(rim, c.pos(man), Math.min(1, between(1.4, 2.2) / Math.max(0.1, dist(rim, c.pos(man)))))
        moves[id] = partial(id, p, SPEED.run, dur)
      })
    }
    if (offT === 5) {
      note('crash the boards')
      ;[ours[2], ours[3], ours[4]].forEach((id) => {
        if (id && id !== shooter) moves[id] = partial(id, polar(dir, between(1.2, 2.4), between(-70, 70)), SPEED.run, dur)
      })
    }
    if (ownDefT === 1) {
      note('sprint back on defense')
      ;[ours[0], ours[1]].forEach((id) => {
        if (id && id !== shooter) moves[id] = partial(id, fromHoop(dir, between(13, 16), between(-3, 3)), SPEED.sprint, dur)
      })
    }
    return moves
  }

  /**
   * Where a missed shot comes down, set by shoot for rebound. The row names
   * who takes the rebound, so it is planned from him: the ball comes off the
   * ring towards where he is, and he goes for it while the shot is in the
   * air. It used to come off to a spot drawn at random, the rebounder
   * running there after it, and the ball flew to where nobody was (the
   * user, 2026-12-14: "on a short rebound you can see BEFOREHAND which
   * player takes it and set things up, so the ball does not fly like a
   * ghost the way it does now").
   */
  let board = null
  /** Seconds a shot from `far` metres takes to reach the ring. */
  const flightOf = (far) => 0.75 + far * 0.035
  /** A point guard or shooting guard, by the roster or else by his slot. */
  const smallMan = (id) => {
    const position = replay.players[id]?.position
    return position ? position <= 2 : SIDES.some((s) => st.onCourt[s].indexOf(id) === 0 || st.onCourt[s].indexOf(id) === 1)
  }
  // A long rebound off a three or a long two that the attack gets back (the
  // user, 2026-12-14: "the worst case is a three or a long two with an
  // offensive rebound, because a long rebound is expected"), and any a guard
  // takes: one by the ring, set there before the shot, saw the future (the
  // user: "when a pg, and I imagine an sg, rebounds he literally sees the
  // future and stays near the ring and rebounds alone, which is odd; either
  // make the rebound longer or have him move not so close, but not so early
  // towards the ring either"). A guard already by the ring, with a driver
  // he went in with, takes it short like anybody there.
  const longBoard = (rebounder, three, from) => (smallMan(rebounder) && dist(c.pos(rebounder), rim) > GUARD_CLOSE) ||
    (attack !== '' && st.onCourt[attack].includes(rebounder) && (three || dist(from, rim) >= LONG_TWO))
  /**
   * The rebound is fought for (the user, 2026-12-14: "the idea of the rebound
   * is that the players fight for it, so normally the position is already
   * won"): the rebounder has his place, and the nearest opponent stands a
   * body behind him, further from the ring, on the side that lost. A long
   * rebound comes off over both, and the rival chases it from the ring side.
   * The shooter is no rival unless he shot from close in, nor is `busy`, the
   * shooter's man. `time` is all the time the rebounder has to get there.
   */
  const boardFor = (rebounder, shooter, long, time, busy = 0) => {
    const p = c.pos(rebounder)
    // His angle off the axis as polar counts it; one behind the ring takes
    // it off the side he is on.
    const deg = Math.max(-80, Math.min(80, (Math.atan2(p.y * dir, (rim.x - p.x) * dir) * 180) / Math.PI))
    let at = polar(dir, long ? between(2.8, 4.5) : between(1.0, 2.0), deg)
    const off = (d) => 0.3 + d * 0.12
    // When his time and the ball's way down are not enough, the ball comes
    // off only as far out as he gets, never past MAX_BOARD.
    const gets = reachIn(time + off(dist(at, rim)), SPEED.run)
    const need = dist(p, at)
    if (need > gets) {
      at = lerpPt(p, at, gets / need)
      const out = dist(at, rim)
      if (out > MAX_BOARD) at = lerpPt(rim, at, MAX_BOARD / out)
    }
    const d = dist(at, rim)
    const theirs = st.onCourt[st.onCourt.home.includes(rebounder) ? 'away' : 'home']
      .filter((id) => id && id !== busy && (id !== shooter || dist(c.pos(id), rim) < 3))
    const rival = theirs.sort((a, b) => dist(c.pos(a), at) - dist(c.pos(b), at))[0] ?? 0
    const behind = long ? -1 : 1
    const ux = behind * (d > 0.01 ? (at.x - rim.x) / d : -dir)
    const uy = behind * (d > 0.01 ? (at.y - rim.y) / d : 0)
    const rivalAt = {
      x: Math.max(-COURT.halfLength + 0.3, Math.min(COURT.halfLength - 0.3, at.x + ux * RIVAL_GAP)),
      y: Math.max(-COURT.halfWidth + 0.3, Math.min(COURT.halfWidth - 0.3, at.y + uy * RIVAL_GAP)),
    }
    return { id: rebounder, at, off: off(d), z: d > 2.5 ? 1.8 : 2.3, arc: 0.3 + d * 0.1, rival, rivalAt }
  }
  /** The orders that take the rebounder and his rival to their places. */
  const boardMoves = (b) => ({ [b.id]: b.at, ...(b.rival ? { [b.rival]: b.rivalAt } : {}) })

  /**
   * The shooter takes the shot; returns the local time it reaches the ring.
   * A miss whose rebounder is known comes off to him (boardFor, rebound).
   */
  const shoot = (shooter, three, made, tactics = true, rebounder = 0) => {
    const from = c.pos(shooter)
    const far = dist(from, rim)
    const flight = flightOf(far)
    // A board planned before the shot (the jump shots) is kept; otherwise
    // the rebounder wins his place while the ball is in the air.
    if (made || !rebounder) board = null
    else if (board?.id !== rebounder) board = boardFor(rebounder, shooter, longBoard(rebounder, three, from), flight)
    const moves = tactics ? inFlight(shooter, flight) : {}
    if (board) {
      Object.assign(moves, boardMoves(board))
      // Nobody pushes him off it while the ball comes down to him: four
      // defenders boxing out had pushed the rebounder behind the ring, and
      // the ball dropped to the floor in front of him.
      c.plant(rebounder)
    }
    c.beat(flight, moves, { fly: rim, z: COURT.rimHeight, arc: 1.5 + far * 0.3 })
    const landed = c.t
    if (made) {
      swishes.push(landed)
      c.beat(0.35, {}, { fly: { x: rim.x - dir * 0.1, y: rim.y }, z: 0.3 })
    } else if (!board) {
      c.beat(0.25, {}, { fly: polar(dir, 0.5, between(-90, 90)), z: COURT.rimHeight + 0.4, arc: 0.3 })
    }
    params.shot = `${three ? 'three' : 'two'} from ${describe(from)}`
    return landed
  }
  /**
   * A dunk: the ball goes up in the dunker's hand (poses.js keeps it there
   * and gives him the jump) and is put through the ring, which it reaches at
   * the returned local time. Only a made two whose line says dunk.
   */
  const slam = (dunker) => {
    // He gathers the ball before he goes up: without it the pass ran straight
    // into the rise, he never held the ball and the dunk was the passer's.
    c.pause(DUNK_GATHER)
    const from = c.pos(dunker)
    const up = c.t
    c.beat(DUNK_RISE, inFlight(dunker, DUNK_RISE), { fly: { x: rim.x - dir * 0.15, y: rim.y }, z: COURT.rimHeight + 0.15, arc: 0.05 })
    const through = c.t
    swishes.push(through)
    dunk = { id: dunker, up, at: through, rim: { x: rim.x, y: rim.y } }
    c.beat(0.3, {}, { fly: { x: rim.x - dir * 0.1, y: rim.y }, z: 0.3 })
    params.shot = `dunk from ${describe(from)}`
    return through
  }
  /**
   * The ball comes off the ring to the rebounder shoot planned it for; with
   * none in the row, to a spot drawn at random. A free throw keeps its own
   * label (`tagged` false).
   */
  const rebound = (rebounder, tagged = true) => {
    const { at, off, z, arc } = board ?? { at: polar(dir, between(1.0, 2.8), between(-85, 85)), off: 0.5, z: 1.9, arc: 0.5 }
    params.rebound = describe(at)
    c.beat(off, board ? boardMoves(board) : rebounder ? { [rebounder]: at } : {}, { fly: at, z, arc })
    c.give(rebounder)
    if (board?.rival) {
      contest = board.rival
      params.contest = `${nameOf(board.rival)} fights for it`
    }
    if (!tagged) return
    highlightAt = c.t
    c.pause(0.4)
    label = 'REB'
    labelAt = at
  }

  // A half-court play: set up, then spend what is left of the play's share of
  // game time moving the ball, keeping time for the action itself.
  // On a live court an idle may already have taken the ball up for this
  // attack: the play then starts from where the passing round got to.
  const halfCourt = (fam) => {
    if (st.possession !== attack) setup()
    probe(budget - c.t - (ACTION_EST[fam] ?? 2.5))
  }

  switch (family) {
    case 'made2':
    case 'made3':
    case 'miss2':
    case 'miss3': {
      const three = family === 'made3' || family === 'miss3'
      const made = family === 'made2' || family === 'made3'
      const shooter = ev.p1
      const passer = ev.type === 1 ? ev.p2 : 0
      const andOne = ev.type === 12 || ev.type === 13
      halfCourt(family)
      if (passer) c.pass(passer)
      const target = shotSpot(three)
      // The shooter gets to his spot, his man with him.
      const def = defenderOf(shooter)
      c.plant(shooter)
      const spot = { [shooter]: target, ...(def ? { [def]: markSpot(target, 1.0) } : {}) }
      // A miss with a short rebound: the rebounder wins his place by the
      // ring meanwhile, his rival with him, so it is already won when the
      // shot goes up. A long one nobody can read before the shot: it is gone
      // after while the ball is in the air, as is any the shooter's own man
      // takes, busy with him. The beat lasts what the shooter and his man
      // need, as c.move would.
      const lead = Math.max(spotTime(shooter, target), ...Object.entries(spot).map(([id, to]) => dist(c.pos(Number(id)), to) / SPEED.run))
      if (!made && ev.p2 && ev.p2 !== shooter && ev.p2 !== def && !longBoard(ev.p2, three, target)) {
        board = boardFor(ev.p2, shooter, false, lead + flightOf(dist(target, rim)), def)
        c.plant(ev.p2)
      }
      c.beat(lead, { ...spot, ...(board ? boardMoves(board) : {}) })
      c.pass(shooter)
      if (andOne) {
        c.move({ [ev.p2]: markSpot(target, 0.85) }, SPEED.run, 0.25)
        params.foul = `${nameOf(ev.p2)} fouls on the shot`
      }
      outcomeAt = made && !three && SHOT_ZONES.get(ev.desc) === 'dunk' ? slam(shooter) : shoot(shooter, three, made, true, ev.p2)
      if (made) {
        label = andOne ? (three ? '+3 AND-ONE' : '+2 AND-ONE') : three ? '+3' : '+2'
        labelAt = target
        st.dead = 'made'
        c.pause(0.6)
      } else {
        rebound(ev.p2)
      }
      break
    }

    case 'putback': {
      // A second chance right under the ring, after an offensive rebound.
      const player = ev.p1
      if (st.dead === 'period' || st.dead === 'blocked') {
        // The quarter ended between the offensive rebound and this shot: the
        // team starts the new one with the throw-in, and the shot comes off a
        // pass, close in. It was drawn from the bench, the shooter alone. The
        // same after a block, which sent the ball out.
        halfCourt(family)
        c.pass(player)
      } else if (c.holder !== player) c.pickUp(player)
      const at = polar(dir, between(0.6, 1.2), between(-60, 60))
      c.plant(player)
      c.move({ [player]: at }, SPEED.run, Math.max(0.35, reachTime(dist(c.pos(player), at), SPEED.run)))
      const made = ev.type === 27
      outcomeAt = shoot(player, false, made, true, ev.p2)
      if (made) {
        label = '+2'
        labelAt = at
        st.dead = 'made'
        c.pause(0.6)
      } else {
        rebound(ev.p2)
      }
      break
    }

    case 'turnover': {
      halfCourt(family)
      c.pass(ev.p1)
      const drive = polar(dir, between(4, 6.5), between(-60, 60))
      c.move({ [ev.p1]: drive }, SPEED.run, 0.5)
      const out = { x: drive.x + between(-1.5, 1.5), y: (drive.y >= 0 ? 1 : -1) * (COURT.halfWidth + 0.6) }
      c.beat(0.6, {}, { fly: out, z: 0.2, arc: 0.4 })
      outcomeAt = c.t
      label = 'TO'
      labelAt = out
      params.lost = 'ball out of bounds'
      st.dead = 'out'
      c.pause(0.6)
      break
    }

    case 'offensiveFoul': {
      // The attacker (p2) runs into a set defender.
      halfCourt(family)
      c.pass(ev.p2)
      const def = defenderOf(ev.p2)
      const contact = polar(dir, between(2.2, 4), between(-50, 50))
      c.move({ [ev.p2]: contact, ...(def ? { [def]: markSpot(contact, 0.85) } : {}) }, SPEED.run, 0.5)
      outcomeAt = c.t
      label = 'OFF. FOUL'
      labelAt = contact
      st.dead = 'out'
      c.pause(1.0)
      break
    }

    case 'steal': {
      halfCourt(family)
      c.pass(ev.p1)
      const mate = st.onCourt[attack ].find((id) => id && id !== ev.p1) ?? 0
      // He reads the pass: he is off for the lane, where it comes nearest
      // him in its middle part, before the ball leaves, and the pass is cut
      // out in his hands, homing on him at a pass's own speed. It used to fly
      // to the middle of the lane, timed as if he ran there at full speed
      // from a standstill, and wait there for him (the user, 2026-12-15,
      // showing a steal in match 7393 along with the blocks).
      const from = c.pos(ev.p1), to = c.pos(mate), me = c.pos(ev.p2)
      const span = dist(from, to)
      const along = span > 0 ? ((me.x - from.x) * (to.x - from.x) + (me.y - from.y) * (to.y - from.y)) / (span * span) : 0.5
      const lane = lerpPt(from, to, Math.max(0.3, Math.min(0.7, along)))
      const pass = Math.max(0.3, Math.min(1.4, dist(from, lane) / PASS_SPEED))
      const run = Math.max(pass, reachTime(dist(me, lane), SPEED.sprint))
      c.beat(run - pass, { [ev.p2]: lane }, {}, SPEED.sprint)
      c.beat(pass, { [ev.p2]: lane }, { to: ev.p2, arc: 0.3 }, SPEED.sprint)
      outcomeAt = c.t
      label = 'STL'
      labelAt = lane
      c.pause(0.4)
      break
    }

    case 'break': {
      // The runner (p1) has the ball from the steal and goes the other way.
      const runner = ev.p1
      const s = attack
      if (st.dead === 'period' || st.dead === 'blocked') {
        // The steal came at the end of the quarter: the new one starts with
        // the throw-in, and the runner goes from there. The engine draws a
        // fast break after a block now and then, too: the throw-in first.
        setup()
        c.pass(runner)
      } else if (c.holder !== runner) c.pickUp(runner, SPEED.sprint)
      // His team-mates trail him. The defence plays by itself (selfDefending):
      // each man gets back between his man and the ring, the runner's own
      // man chases him, and the nearest one steps in as he gets to the ring.
      // It used to be sent to spots drawn at random 3 to 9 m out, where it
      // stood while the runner scored alone (the user, 2026-12-17: "in every
      // play the players should defend to the end, not run off and leave the
      // defence or the play").
      const trail = {}
      st.onCourt[s].forEach((id) => {
        if (id && id !== runner) trail[id] = fromHoop(dir, between(6, 11), between(-5, 5))
      })
      // Nobody pushes him off his way to the shot.
      if (ev.type === 23 || ev.type === 24) c.plant(runner)
      if (ev.type === 23) {
        const lay = polar(dir, 1.0, between(-40, 40))
        c.move({ ...trail, [runner]: lay }, SPEED.sprint, 1.0)
        outcomeAt = shoot(runner, false, true)
        label = '+2'
        labelAt = lay
        st.dead = 'made'
      } else if (ev.type === 24) {
        const pull = polar(dir, 7.2, between(-50, 50))
        c.move({ ...trail, [runner]: pull }, SPEED.sprint, 1.0)
        outcomeAt = shoot(runner, true, true)
        label = '+3'
        labelAt = pull
        st.dead = 'made'
      } else if (ev.type === 25) {
        const stop = polar(dir, between(3.5, 5), between(-40, 40))
        const chaser = firstOn(other(s))
        c.move({ ...trail, [runner]: stop, ...(chaser ? { [chaser]: lerpPt(stop, rim, 0.2) } : {}) }, SPEED.sprint, 1.0)
        outcomeAt = c.t
        label = 'STOPPED'
        labelAt = stop
      } else {
        const lost = polar(dir, between(4, 7), between(-60, 60))
        c.move({ ...trail, [runner]: lost }, SPEED.sprint, 1.0)
        const out = { x: lost.x, y: (lost.y >= 0 ? 1 : -1) * (COURT.halfWidth + 0.6) }
        c.beat(0.5, {}, { fly: out, z: 0.2, arc: 0.3 })
        outcomeAt = c.t
        label = 'TO'
        labelAt = out
        st.dead = 'out'
      }
      params.break = `${nameOf(runner)} runs it`
      c.pause(0.6)
      break
    }

    case 'foul': {
      const victim = ev.p1
      if (ev.type === 30) {
        // An intentional foul comes as soon as the ball is in: no half-court play.
        setup()
      } else {
        halfCourt(family)
      }
      c.pass(victim)
      const three = ev.type === 11
      const at = ev.type === 30 ? c.pos(victim) : shotSpot(three)
      c.plant(victim)
      c.move({ [victim]: at, [ev.p2]: markSpot(at, 0.85) }, SPEED.run, spotTime(victim, at))
      outcomeAt = c.t
      label = ev.type === 30 ? 'INT. FOUL' : 'FOUL'
      labelAt = at
      params.foul = `${nameOf(ev.p2)} on ${nameOf(victim)}`
      c.pause(1.0)
      break
    }

    case 'freeThrows': {
      const shooter = ev.p1
      const s = attack
      const line = fromHoop(dir, COURT.freeThrow, 0)
      // The lane: defenders on the spots nearest the ring, then attackers,
      // everyone else behind the arc.
      const lane = { [shooter]: line }
      const laneSpot = (k, up) => fromHoop(dir, 1.2 + k * 1.0, up * (COURT.laneHalfWidth + 0.45))
      const defs = st.onCourt[other(s)].filter((id) => id)
      const atts = st.onCourt[s].filter((id) => id && id !== shooter)
      defs.forEach((id, k) => {
        lane[id] = k < 2 ? laneSpot(0, k === 0 ? 1 : -1) : k < 4 ? laneSpot(2, k === 2 ? 1 : -1) : fromHoop(dir, 8.2, 2)
      })
      atts.forEach((id, k) => {
        lane[id] = k < 2 ? laneSpot(1, k === 0 ? 1 : -1) : fromHoop(dir, 8.2, k === 2 ? -3 : 3)
      })
      if (c.holder !== shooter) c.pass(shooter)
      // Nobody shoots before the lane is set (the user, 2026-12-06: "the
      // players do not line up, and the shooter shoots before they are set").
      // The nine walked in pushing each other harder than they walked, jammed
      // in the middle until the deadline, then ran to their spots as the ball
      // went up. settle keeps them only a body apart on the way and waits for
      // the slowest; once there, each holds his spot through all the shots.
      c.settle(lane)
      for (const id of Object.keys(lane)) c.plant(Number(id))
      const shots = FREE_THROWS[ev.type] ?? []
      shots.forEach((made, k) => {
        c.pause(0.9)
        // A miss on the last one: the defence takes the rebound.
        const last = k === shots.length - 1
        shoot(shooter, false, made === 1, false, last && made !== 1 ? defs[0] ?? 0 : 0)
        if (k < shots.length - 1) {
          c.beat(0.6, {}, { fly: { x: line.x + BALL_OFFSET.x, y: line.y + BALL_OFFSET.y }, z: 1, arc: 0.6 })
          c.give(shooter)
        }
      })
      outcomeAt = c.t
      const madeCount = shots.filter((m) => m === 1).length
      label = `FT ${madeCount}/${shots.length}`
      labelAt = line
      params.freeThrows = shots.map((m) => (m ? 'in' : 'out')).join(', ')
      if (shots[shots.length - 1] === 1) {
        st.dead = 'made'
      } else if (defs[0]) {
        rebound(defs[0], false)
      }
      c.pause(0.6)
      break
    }

    case 'block': {
      halfCourt(family)
      c.pass(ev.p1)
      const at = shotSpot(false)
      const mark = markSpot(at, 1.0)
      c.plant(ev.p1)
      c.plant(ev.p2)
      // Both are on their spots before either leaves the floor: timed by the
      // shooter alone, the blocker was still running in the air, up to a
      // metre during his jump.
      c.move({ [ev.p1]: at, [ev.p2]: mark }, SPEED.run, Math.max(spotTime(ev.p1, at), spotTime(ev.p2, mark)))
      c.pause(BLOCK_GATHER)
      // The shot goes up into the blocker's raised hand and only then flies
      // off. It used to fly from the shooter's hands straight to where it
      // landed, past the hand that stopped it (the user, 2026-12-15: "the
      // blocks are slightly out of line").
      const release = c.t
      c.beat(BLOCK_RISE, {}, { fly: mark, z: BLOCK_Z, arc: 0.05 })
      outcomeAt = c.t
      block = { shooter: ev.p1, blocker: ev.p2, release, at: outcomeAt }
      // Swatted out of bounds. The engine gives the ball back to the attack
      // after a block (engine/shot.go: "the loose ball after a block goes to
      // the OFFENSE"), with no rebound: the one way that happens is a throw-in
      // after the defence sent the ball out, which setup draws. Over the end
      // line beside the backboard, or over the sideline on the shot's side;
      // it comes down out there and rolls on a little (not a bounce: the
      // ball's track is kept ten times a second, and the moment it touched
      // the floor fell between two of them). It used to come down on the
      // court and lie there for the next play to pick up (the user,
      // 2026-12-21: "with blocks the ball sometimes stays on the court and it
      // looks bad").
      const out = blockedOut(mark)
      c.beat(Math.max(0.5, dist(mark, out.land) / 12), {}, { fly: out.land, z: BALL_LYING, arc: 0.8 })
      c.beat(0.4, {}, { fly: out.rest, z: BALL_LYING })
      st.dead = 'blocked'
      st.outKeep = attack
      st.outAt = out.cross
      st.outLine = out.line
      label = 'BLK'
      labelAt = at
      params.block = `${nameOf(ev.p2)} on a two from ${describe(at)}`
      params.out = `out over the ${out.line === 'end' ? 'end line' : 'sideline'}, ${attack}'s ball`
      c.pause(0.3)
      break
    }

    case 'substitution': {
      const s = (ev.side1 || ev.side2)
      const slot = s ? slotOf(s, ev.p1) : -1
      if (!s || slot < 0) warnings.push(`${nameOf(ev.p1)} leaves but was not on the floor`)
      const where = c.pos(ev.p1)
      if (c.holder === ev.p1) {
        // The ball stays on the floor where he leaves it.
        c.holder = 0
      }
      c.move({ [ev.p1]: benchSpot(s || 'home', 2) }, SPEED.walk, 1.0)
      if (s && ev.p2) {
        c.track(ev.p2, benchSpot(s, 3))
        c.move({ [ev.p2]: where }, SPEED.jog, 1.0)
        if (slot >= 0) st.onCourt[s][slot] = ev.p2
      } else if (s && slot >= 0) {
        st.onCourt[s][slot] = 0
      }
      outcomeAt = c.t
      label = ev.type === 38 ? 'FOULED OUT' : ev.type === 39 ? 'INJURED' : 'SUB'
      labelAt = where
      params.change = `${nameOf(ev.p1)} off${ev.p2 ? `, ${nameOf(ev.p2)} on` : ', nobody on'}`
      break
    }

    case 'period': {
      // Everyone walks to the bench side, and the ball goes with them:
      // whoever has it, or else the nearest player picks it up. It used to fly
      // to the centre by itself (the user, 2026-12-05: "the ball went straight
      // to the middle").
      const moves = {}
      for (const s of SIDES) {
        st.onCourt[s].forEach((id, k) => {
          if (id) moves[id] = { x: benchSpot(s, k).x, y: -COURT.halfWidth + 0.8 }
        })
      }
      if (!c.holder) {
        const ball = c.ballPos()
        const nearest = SIDES.flatMap((s) => st.onCourt[s]).filter((id) => id)
          .sort((a, b) => dist(c.pos(a), ball) - dist(c.pos(b), ball))[0]
        if (nearest) c.pickUp(nearest, SPEED.jog)
      }
      // Whoever has it takes it to the scorers' table on his way and leaves
      // it there for the break, then goes on to his bench. He used to keep
      // it, and stood dribbling it at the bench all through half-time (the
      // user, 2026-12-14: "when the game restarted after half-time the player
      // stayed dribbling").
      const carrier = c.holder
      const bench = carrier ? moves[carrier] : null
      if (carrier) moves[carrier] = { x: SCORERS_TABLE.x, y: -COURT.halfWidth + 0.4 }
      c.move(moves, SPEED.jog, 1.5)
      if (carrier) {
        c.beat(0.4, bench ? { [carrier]: bench } : {}, { fly: SCORERS_TABLE, z: 0.9, arc: 0.3 })
        c.give(0)
      }
      outcomeAt = c.t
      label = ev.type === 36 ? 'FINAL' : ev.type === 35 ? 'HALF-TIME' : ev.type === 37 ? 'WALKOVER' : `END OF Q${ev.quarter}`
      labelAt = { x: 0, y: 1.5 }
      st.dead = 'period'
      c.pause(0.8 + (ev.type === 35 ? HALF_TIME_SHOW : 0))
      break
    }

    case 'note':
      c.pause(1.0)
      outcomeAt = c.t
      break

    case 'idle':
      // Live only (createDirector's idle): the ball taken up the floor once,
      // then one move and one pass at a time.
      if (st.possession !== attack) {
        setup()
        st.possession = attack
      } else {
        probeMove()
        probeAct()
      }
      break
  }

  const { players, ball } = c.finish(sideOf, auto)
  if (c.helps) params.help = `${c.helps} help ${c.helps === 1 ? 'rotation' : 'rotations'} on drives`
  params.pace = `${budget.toFixed(1)} s of game time; clip ${c.t.toFixed(1)} s`
  if (attack && ['made2', 'made3', 'miss2', 'miss3', 'turnover', 'offensiveFoul', 'steal', 'foul', 'block', 'putback', 'break'].includes(family)) {
    params.tactics = `attack ${OFF_NAMES[offT] ?? offT} · defence ${DEF_NAMES[defT] ?? defT}`
  }
  if (effects.length) params.drawn = effects.join('; ')
  // What an idle needs to know about the play just drawn: whose ball it is
  // next, which way they attack, and whether the ball is still in play.
  if (family !== 'idle') {
    if (family !== 'substitution') {
      st.possession = ''
      st.idleable = IDLEABLE.has(family)
    }
    if (attack && !['substitution', 'period', 'note'].includes(family)) st.lastAttack = attack
    if (ev.quarter) st.quarter = ev.quarter
  }
  return {
    index,
    dur: Math.max(c.t, outcomeAt + 0.2, 0.6),
    outcomeAt,
    highlightAt: highlightAt >= 0 ? highlightAt : outcomeAt,
    players,
    ball,
    onCourt: {
      home: [...new Set([...onCourtBefore.home, ...st.onCourt.home])],
      away: [...new Set([...onCourtBefore.away, ...st.onCourt.away])],
    },
    p1: ev.p1,
    p2: ev.p2,
    label,
    labelAt,
    swish: swishes.length ? { dir, at: swishes } : null,
    dunk,
    block,
    contest,
    tipoff,
    tag: {
      index,
      type: ev.type,
      name: info.name,
      family: info.family,
      attack,
      p1: ev.p1 ? nameOf(ev.p1) : '',
      p2: ev.p2 ? nameOf(ev.p2) : '',
      params,
      warnings,
    },
  }
}
