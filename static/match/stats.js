// Extracted from the Basketsim web2.0 match viewer on 2026-10-27.
// Plain browser JavaScript; no build step or API client.

// The running box score of a replay: each play's credits (worked out by the
// engine's own BoxScore, server side) summed up to the play on screen. Nothing
// here decides what a play is worth; it only adds.

export const zero = () => ({
  fg2m: 0,
  fg2a: 0,
  fg3m: 0,
  fg3a: 0,
  ftm: 0,
  fta: 0,
  oreb: 0,
  dreb: 0,
  ast: 0,
  stl: 0,
  blk: 0,
  pf: 0,
  to: 0,
})

const KEYS = Object.keys(zero())

/** Each player's line after the plays 0..upto, and each side's. */
export function runningLines(events, upto) {
  const players = new Map()
  const teams = { home: zero(), away: zero() }
  for (let i = 0; i <= upto && i < events.length; i++) {
    for (const c of events[i].credits ?? []) {
      let l = players.get(c.id)
      if (!l) {
        l = zero()
        players.set(c.id, l)
      }
      const t = c.side === 'home' || c.side === 'away' ? teams[c.side] : null
      for (const k of KEYS) {
        const v = c[k] ?? 0
        l[k] += v
        if (t) t[k] += v
      }
    }
  }
  return { players, teams }
}

/**
 * Each player's move mark after the plays 0..upto, the one the report's box
 * score prints (store/playermoves.go, movemark): hurt (player 1 of 33 and 39),
 * fouled out (player 1 of 38) or came on (player 2 of 33 and 38), in that
 * order of precedence. Only the plays already shown count, so on a live court
 * a mark appears when its play is drawn.
 */
export function playerMoves(events, upto) {
  const flags = new Map()
  const mark = (id, key) => {
    if (id) flags.set(id, { ...flags.get(id), [key]: true })
  }
  for (let i = 0; i <= upto && i < events.length; i++) {
    const { type, p1, p2 } = events[i]
    if (type === 33 || type === 39) mark(p1, 'injury')
    if (type === 38) mark(p1, 'fouled_out')
    if (type === 33 || type === 38) mark(p2, 'came_on')
  }
  const moves = new Map()
  for (const [id, f] of flags) moves.set(id, f.injury ? 'injury' : f.fouled_out ? 'fouled_out' : 'came_on')
  return moves
}

/** The Meteor client's stat columns (STAT_ORDER), in its order. */
export const STAT_ORDER = [
  'PTS',
  '2P',
  '2PA',
  '2P%',
  '3P',
  '3PA',
  '3P%',
  'FT',
  'FTA',
  'FT%',
  'DRB',
  'ORB',
  'TRB',
  'AST',
  'FO',
  'STL',
  'TO',
  'BLK',
]

export function stat(l, name) {
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)
  switch (name) {
    case 'PTS':
      return l.ftm + 2 * l.fg2m + 3 * l.fg3m
    case '2P':
      return l.fg2m
    case '2PA':
      return l.fg2a
    case '2P%':
      return pct(l.fg2m, l.fg2a)
    case '3P':
      return l.fg3m
    case '3PA':
      return l.fg3a
    case '3P%':
      return pct(l.fg3m, l.fg3a)
    case 'FT':
      return l.ftm
    case 'FTA':
      return l.fta
    case 'FT%':
      return pct(l.ftm, l.fta)
    case 'DRB':
      return l.dreb
    case 'ORB':
      return l.oreb
    case 'TRB':
      return l.oreb + l.dreb
    case 'AST':
      return l.ast
    case 'FO':
      return l.pf
    case 'STL':
      return l.stl
    case 'TO':
      return l.to
    case 'BLK':
      return l.blk
  }
}

/** The Meteor client's efficiency (Ratings.js): what helped minus what was missed or lost. */
export function eff(l) {
  const missedFG = l.fg2a - l.fg2m + (l.fg3a - l.fg3m)
  return stat(l, 'PTS') + stat(l, 'TRB') + l.ast + l.stl + l.blk - missedFG - (l.fta - l.ftm) - l.to
}
