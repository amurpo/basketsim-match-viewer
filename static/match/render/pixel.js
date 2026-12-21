import { COURT, HOOP_X, benchSpot } from '../court.js'
import { FOOT_X, FOOT_Y, SPRITE_W, bandStyle, beardStyle, frame, hairStyle } from '../art/sprites.js'
import { FONT_H, MASCOT, MASCOT_FOOT, MASCOT_FUR, MASCOT_PALETTE, banners, cheers, drawText, ownMascot, plain, textWidth } from '../art/arena.js'
import { CLASSIC_COLORS } from './dots.js'
import { sceneAt } from './poses.js'

// The pixel renderer (the user, 2026-12-04, after Hoop Land): the floor seen
// from above and squashed, as from a raised camera, with the players drawn
// standing up, and a camera that follows the ball along the court instead of
// showing all of it. Everything is painted at a low resolution and scaled up
// without smoothing. It only reads the published clips and their poses, and
// decides nothing.

/**
 * Native pixels: the height of the picture before it is scaled up. Raised a
 * quarter on 2026-12-14 with the players, so that the taller, more detailed
 * figure keeps its size against the court; and by 30 more rows the same day
 * for more stands on top (the user: "let's make it bigger to see"), with
 * room for flags, banners and the commentators.
 */
const NATIVE_H = 292
/**
 * Native pixels across the stage. It stays as wide as before the stands grew,
 * so the stage gets taller instead of showing more of the court.
 */
const STAGE_W = 458
/** Native pixels per metre: along the court, across it, and up. */
const PX = 20
const PY = 14
const PZ = 13
/** Metres of arena shown beyond each baseline. */
const APRON = 4.5
/** How fast the camera catches up with the ball, per second of match time. */
const FOLLOW = 2.2
const ASPECT = STAGE_W / NATIVE_H
const TAU = Math.PI * 2

const OUTLINE = '#1d1b26'
const LINE = '#f6f1e6'
const SKIN = '#d7ad7c'
const HAIR = '#49382a'
const WOOD = ['#e2b47c', '#dcae75', '#e7bb85', '#d8a86f']
const CROWD_SKIN = ['#f1c9a5', '#e0ac7f', '#c68d5f', '#9b6a43', '#6e4a2f']
const CROWD_HAIR = ['#2a211c', '#4a3426', '#7a5532', '#c9a15a', '#1a1a1a', '#8c8c8c']
const CROWD_SHIRT = ['#d9d9d9', '#3a3f4b', '#b04a3a', '#3f6e9e', '#6a8f4a', '#e0c050']
const BALL = ['.ooo.', 'oaaAo', 'oaAAo', 'oAAAo', '.ooo.']
/** A seat in the stands, in native pixels. */
const CELL_W = 7
const CELL_H = 9
/** The height of the boards along the far sideline and of the scorers' table. */
const BOARD_H = 8
/** How fast the lines run along the boards, in native pixels a second. */
const TICKER_SPEED = 14
/** A fan's flag, in native pixels. */
const FLAG_W = 19
const FLAG_H = 12
// Where fans wave flags in the far stands: metres along the court, and the
// row counted from the court. The visitors' fans sit together at one end.
const FLAGS = [
  { x: -11.6, row: 2, side: 'home' }, { x: -7.2, row: 1, side: 'home' }, { x: -3.6, row: 3, side: 'home' },
  { x: 2.9, row: 2, side: 'home' }, { x: 7.6, row: 1, side: 'home' },
  { x: 11.0, row: 2, side: 'away' }, { x: 12.8, row: 3, side: 'away' },
]
/** Where two banners are held up, as the flags. */
const BANNER_SPOTS = [{ x: -9.4, row: 3 }, { x: 5.3, row: 4 }]
/**
 * The arrow over the head of the player who has the ball: o its dark
 * outline, w a white edge inside it, j his team's colour. It was 7 by 5
 * without the white edge (the user, 2026-12-14: "it is fine, but it is too
 * subtle").
 */
const OVERHEAD = [
  'ooooooooooo',
  'owwwwwwwwwo',
  '.owjjjjjwo.',
  '..owjjjwo..',
  '...owjwo...',
  '....owo....',
  '.....o.....',
]
/** The mascot, on the floor just beyond the far sideline. */
const MASCOT_SPOT = { x: -5.4, y: COURT.halfWidth + 0.35 }
// The dancers at half-time: along the court, how far across they dance, and
// when in the break they come on.
const DANCERS = [-3, -1.5, 0, 1.5, 3]
const DANCE_Y = 5.2
const DANCE_IN = 0.9
/** The engine's half-time row, the only break the dancers come on at. */
const HALF_TIME = 35
// The commentators' jackets, left to right.
const COMMENTATORS = ['#2f3a52', '#4a4f5a', '#5a2f35']
// Facing right: hair, skin, clothes, darker trousers, the camera and its lens.
const PHOTOGRAPHER = [
  '.hhh....',
  'hhsss...',
  'hsssmmm.',
  '.cccmmml',
  'cccccc..',
  'cccccc..',
  'ccdddd..',
  '.ddddd..',
]

const hex = /^#[\da-f]{6}$/i
const rgb = value => value.slice(1).match(/../g).map(c => parseInt(c, 16))
const toHex = channels => '#' + channels.map(c => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')
const shade = (value, factor) => toHex(rgb(value).map(c => c * factor))
const mix = (a, b, t) => toHex(rgb(a).map((c, i) => c + (rgb(b)[i] - c) * t))
const apart = (a, b) => Math.hypot(...rgb(a).map((c, i) => c - rgb(b)[i]))
const rgbOf = colours => Object.fromEntries(Object.entries(colours).map(([key, value]) => [key, rgb(value)]))
const light = value => {
  const [r, g, b] = rgb(value)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 150
}
// glow is a colour as lit on a dark board: a dark one is lightened.
const glow = value => (light(value) ? value : mix(value, '#ffffff', 0.5))
// fit cuts a line until it fits a width, a letter at a time.
function fit(text, width) {
  let line = plain(text)
  while (line && textWidth(line) > width) line = line.slice(0, -1).trimEnd()
  return line
}
// spriteCanvas paints rows of colour keys, a dot being transparent.
function spriteCanvas(rows, colours) {
  const h = rows.length
  const w = rows[0].length
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')
  if (g) {
    const image = g.createImageData(w, h)
    rows.forEach((row, y) => {
      for (let x = 0; x < w; x++) {
        const colour = colours[row[x]]
        if (colour) image.data.set([...colour, 255], (y * w + x) * 4)
      }
    })
    g.putImageData(image, 0, 0)
  }
  return canvas
}
/** Seconds a made shot keeps its basket's net moving. */
const SWISH = 0.6

/**
 * netSwing is how far a basket's net is pulled down at local time t of a
 * clip: 0 at rest, 1 at full stretch, a little below 0 as it springs back up.
 * It rises as the ball drops through the ring (clip.swish, the director's)
 * and settles in SWISH seconds, so a seek lands on the same picture.
 */
export function netSwing(clip, t, dir) {
  if (!clip?.swish || clip.swish.dir !== dir) return 0
  for (const at of clip.swish.at) {
    const u = (t - at) / SWISH
    if (u < 0 || u >= 1) continue
    if (u < 0.2) return u / 0.2
    return Math.cos(((u - 0.2) / 0.8) * Math.PI * 1.5) * (1 - u) / 0.8
  }
  return 0
}

// A fixed scatter for the crowd: the same seats are full on every redraw.
const noise = (x, y) => {
  const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
  return v - Math.floor(v)
}

/**
 * Each side's jersey and trim. The club's colours when the server sends its
 * shirt, the classic's own team colours when it does not. A visitor whose
 * jersey is too close to the home one wears another of its colours, or white
 * or navy, so the two teams can always be told apart.
 */
export function kits(replay = {}) {
  const colours = side => {
    const given = replay[side]?.jersey?.colors
    const valid = Array.isArray(given) ? given.filter(c => hex.test(c)) : []
    return valid.length ? valid : [CLASSIC_COLORS[side]]
  }
  const home = colours('home')
  const away = colours('away')
  const plain = c => light(c) ? '#26303f' : '#f2f2ee'
  const jersey = { home: home[0], away: away[0] }
  if (apart(jersey.home, jersey.away) < 90) {
    jersey.away = away.find(c => apart(c, jersey.home) >= 90) ?? plain(jersey.home)
  }
  const trim = (side, list) => list.find(c => apart(c, jersey[side]) >= 60) ?? plain(jersey[side])
  return {
    home: { jersey: jersey.home, trim: trim('home', home) },
    away: { jersey: jersey.away, trim: trim('away', away) },
  }
}

/**
 * The home club's court (the user, 2026-12-05: "different courts by the home
 * team's colours"). The floor round the lines wears its jersey and the wood
 * leans a little towards it. The lane and the centre circle take whichever of
 * its colours stands apart from both jerseys, so that a player in the paint
 * can still be seen. The lines are white unless the paint is too light.
 */
export function courtTheme(kit) {
  const home = kit.home.jersey
  const wood = WOOD.map(c => mix(c, home, 0.1))
  // Paint on wood: the boards still show a little through it.
  const onWood = c => mix(c, wood[0], 0.2)
  const clear = c => Math.min(apart(c, kit.home.jersey), apart(c, kit.away.jersey))
  const choices = [kit.home.trim, mix(home, '#ffffff', 0.55), mix(home, '#000000', 0.5), '#f2f2ee', '#26303f'].map(onWood)
  // Apart from both jerseys, and from the white lines when it can be.
  const paint = choices.find(c => clear(c) >= 70 && apart(c, LINE) >= 60) ?? choices.find(c => clear(c) >= 70)
    ?? choices.reduce((a, b) => (clear(b) > clear(a) ? b : a))
  const line = apart(paint, LINE) >= 60 ? LINE : OUTLINE
  return { wood, paint, line, apron: home, stands: mix(home, '#141a22', 0.6) }
}

/**
 * Which frame a player is drawn with. His facing is in screen terms: down the
 * screen is towards the viewer.
 */
export function pose(p) {
  const across = Math.cos(p.angle)
  const down = Math.sin(p.angle)
  const dir = Math.abs(across) >= 0.55 ? 'side' : down > 0 ? 'front' : 'back'
  const flip = dir === 'side' && across < 0
  let upper = 'down'
  if (['shoot', 'dunk', 'rebound'].includes(p.action) && p.reach > 0.3) upper = 'up'
  else if (p.action === 'block' && p.reach > 0.3) upper = 'one'
  else if (['pass', 'catch'].includes(p.action) && p.reach > 0.3 && dir === 'side') upper = 'forward'
  else if (p.action === 'defend' && p.guard > 0.35) upper = dir === 'side' ? 'forward' : 'wide'
  else if (p.action === 'dribble') upper = 'dribble'
  let lower = 'stand'
  if (p.jump > 0.08) lower = 'jump'
  else if (p.stride > 0.3) lower = 'runA'
  else if (p.stride < -0.3) lower = 'runB'
  else if (p.action === 'defend' && p.guard > 0.35) lower = 'wide'
  return { dir, flip, upper, lower }
}

function dot(g, x, y) {
  g.fillRect(Math.round(x), Math.round(y), 1, 1)
}

// ring plots an ellipse, or the part of it from one angle to another, one
// pixel wide.
function ring(g, cx, cy, rx, ry, from = 0, to = TAU) {
  const steps = Math.ceil(Math.abs(to - from) * Math.max(rx, ry) * 2)
  for (let i = 0; i <= steps; i++) {
    const a = from + (to - from) * i / steps
    dot(g, cx + rx * Math.cos(a), cy + ry * Math.sin(a))
  }
}

function disc(g, cx, cy, rx, ry) {
  for (let dy = -Math.floor(ry); dy <= Math.floor(ry); dy++) {
    const half = rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2))
    g.fillRect(Math.round(cx - half), Math.round(cy + dy), Math.round(half * 2), 1)
  }
}

export class PixelRenderer {
  constructor(canvas, production, players = {}, replay = {}) {
    this.canvas = canvas
    this.prod = production
    this.players = players
    this.kits = kits(replay)
    this.colors = { home: this.kits.home.jersey, away: this.kits.away.jersey }
    this.buffer = document.createElement('canvas')
    this.buffer.height = NATIVE_H
    this.k = 1
    this.cx = 0
    // The row of the court's long axis, leaving room below the near
    // sideline for the benches and above the far one for a head.
    this.oy = NATIVE_H - 21 - Math.round(COURT.halfWidth * PY)
    this.zero = Math.round((COURT.halfLength + APRON) * PX)
    // The floor reaches five rows beyond the far sideline, the boards stand
    // behind it, and the far stands rise behind the boards.
    this.apronTop = Math.round(this.oy - COURT.halfWidth * PY) - 5
    this.boardTop = this.apronTop - BOARD_H
    this.replay = replay
    this.lines = cheers(replay)
    this.tickerLine = null
    this.cloths = null
    this.mascots = null
    this.camera = null
    this.camPx = 0
    this.lastClip = null
    this.lastIndex = -1
    this.lastT = 0
    this.sprites = new Map()
    this.palettes = new Map()
    this.theme = courtTheme(this.kits)
    this.logo = null
    this.logos = { home: null, away: null }
    /** Called when the court is painted again, so the viewer redraws. */
    this.repainted = null
    this.arena = this.paintArena()
    // Each club's logo, once it has loaded: the home one on the centre circle,
    // and both on their fans' flags. A logo is only drawn into the canvas,
    // never read back, so one on another host needs no CORS. Without a logo,
    // or if it fails to load, the circle stays plain and the flag has a band.
    for (const side of ['home', 'away']) {
      const url = replay[side]?.logo
      if (!url) continue
      const image = new Image()
      image.referrerPolicy = 'no-referrer'
      image.onload = () => {
        if (!image.naturalWidth || !image.naturalHeight) return
        this.logos[side] = image
        this.cloths = null
        if (side === 'home') {
          this.logo = image
          this.arena = this.paintArena()
        }
        this.repainted?.()
      }
      image.src = url
    }
  }

  /** The top row of a row of seats in the far stands, counted from the court. */
  seatRow(row) {
    return this.boardTop - (row + 1) * CELL_H
  }

  resize(cssWidth) {
    const dpr = window.devicePixelRatio || 1
    const h = cssWidth / ASPECT
    this.canvas.style.width = `${cssWidth}px`
    this.canvas.style.height = `${h}px`
    this.canvas.width = Math.round(cssWidth * dpr)
    this.canvas.height = Math.round(h * dpr)
    this.buffer.width = Math.max(1, Math.round(NATIVE_H * this.canvas.width / Math.max(1, this.canvas.height)))
    this.k = this.canvas.width / this.buffer.width
    this.cx = Math.floor(this.buffer.width / 2)
  }

  sx(x) {
    return Math.round(this.cx + x * PX - this.camPx)
  }

  sy(y, z = 0) {
    return Math.round(this.oy - y * PY - z * PZ)
  }

  // --- the arena, painted once ----------------------------------------------

  paintArena() {
    const L = COURT.halfLength
    const W = COURT.halfWidth
    const canvas = document.createElement('canvas')
    canvas.width = this.zero * 2
    canvas.height = NATIVE_H
    const g = canvas.getContext('2d')
    if (!g) return canvas
    const ax = x => Math.round(this.zero + x * PX)
    const ay = y => Math.round(this.oy - y * PY)
    const theme = this.theme
    const left = ax(-L)
    const right = ax(L)
    const top = ay(W)
    const bottom = ay(-W)

    // The floor round the lines reaches this far beyond each sideline and
    // baseline.
    const apronTop = top - 5
    const apronBottom = bottom + 6
    const ends = [ax(-L - 2.6), ax(L + 2.6)]
    g.fillStyle = theme.stands
    g.fillRect(0, 0, canvas.width, canvas.height)
    // The floor round the lines, out to the stands, in the club's jersey.
    g.fillStyle = theme.apron
    g.fillRect(ends[0], apronTop, ends[1] - ends[0], apronBottom - apronTop)
    // The stands: the far side faces the court over a row of advertising
    // boards, the near side shows its backs, and both ends look in from
    // beyond the baskets.
    this.crowd(g, 0, 0, canvas.width, this.boardTop, 'far')
    this.boards(g, ends[0], this.boardTop, ends[1] - ends[0], BOARD_H)
    this.pressBox(g, ax)
    banners(this.replay).forEach((text, i) => {
      const spot = BANNER_SPOTS[i]
      if (spot) this.banner(g, ax(spot.x), this.seatRow(spot.row), text)
    })
    this.crowd(g, 0, apronBottom, canvas.width, NATIVE_H, 'near')
    this.crowd(g, 0, apronTop, ends[0], apronBottom, 'end')
    this.crowd(g, ends[1], apronTop, canvas.width, apronBottom, 'end')
    // The benches, on the near side where the director sends substitutes,
    // and the scorers' table between them.
    for (const side of ['home', 'away']) {
      for (let i = 0; i < 5; i++) {
        const spot = benchSpot(side, i)
        const x = ax(spot.x)
        const y = ay(spot.y) - 4
        g.fillStyle = OUTLINE
        g.fillRect(x - 6, y - 5, 12, 8)
        g.fillStyle = shade(this.kits[side].jersey, 0.8)
        g.fillRect(x - 5, y - 4, 10, 6)
        g.fillStyle = shade(this.kits[side].jersey, 0.62)
        g.fillRect(x - 5, y + 1, 10, 1)
      }
    }
    const table = { x: ax(-2.5), w: ax(1.3) - ax(-2.5), y: ay(benchSpot('home', 0).y) - 9 }
    g.fillStyle = OUTLINE
    g.fillRect(table.x - 1, table.y - 1, table.w + 2, BOARD_H + 2)
    this.boards(g, table.x, table.y, table.w, BOARD_H)
    const name = fit(this.replay.home?.name, table.w - 6)
    drawText(g, name, table.x + Math.round((table.w - textWidth(name)) / 2), table.y + Math.floor((BOARD_H - FONT_H) / 2),
      glow(this.kits.home.trim))

    // The boards, in rows of three pixels: each plank its own shade, the
    // joints staggered from row to row.
    for (let y = top, r = 0; y < bottom; y += 3, r++) {
      const h = Math.min(3, bottom - y)
      for (let x = left, k = 0; x < right; k++) {
        const length = (k ? 44 : 8) + Math.floor(noise(r, k + 0.5) * 48)
        const end = Math.min(right, x + length)
        g.fillStyle = theme.wood[Math.floor(noise(k + 3.1, r) * theme.wood.length)]
        g.fillRect(x, y, end - x, h)
        g.fillStyle = 'rgba(122, 70, 28, 0.3)'
        g.fillRect(end, y, 1, h)
        x = end + 1
      }
      g.fillStyle = 'rgba(122, 70, 28, 0.1)'
      g.fillRect(left, y + h - 1, right - left, 1)
    }

    const paint = theme.paint
    const centre = { x: ax(0), y: ay(0) }
    g.fillStyle = paint
    disc(g, centre.x, centre.y, COURT.circleRadius * PX, COURT.circleRadius * PY)
    for (const dir of [-1, 1]) {
      const base = ax(dir * L)
      const ft = ax(dir * (L - 5.8))
      g.fillStyle = paint
      g.fillRect(Math.min(base, ft), ay(COURT.laneHalfWidth), Math.abs(base - ft), ay(-COURT.laneHalfWidth) - ay(COURT.laneHalfWidth))
    }

    g.fillStyle = theme.line
    g.fillRect(left, top, right - left + 1, 1)
    g.fillRect(left, bottom, right - left + 1, 1)
    g.fillRect(left, top, 1, bottom - top)
    g.fillRect(right, top, 1, bottom - top)
    g.fillRect(centre.x, top, 1, bottom - top)
    ring(g, centre.x, centre.y, COURT.circleRadius * PX, COURT.circleRadius * PY)
    for (const dir of [-1, 1]) {
      const base = ax(dir * L)
      const ft = ax(dir * (L - 5.8))
      const laneTop = ay(COURT.laneHalfWidth)
      const laneBottom = ay(-COURT.laneHalfWidth)
      g.fillRect(Math.min(base, ft), laneTop, Math.abs(base - ft), 1)
      g.fillRect(Math.min(base, ft), laneBottom, Math.abs(base - ft), 1)
      g.fillRect(ft, laneTop, 1, laneBottom - laneTop)
      // The free-throw circle: solid towards midcourt, dashed inside the lane.
      const r = COURT.circleRadius
      const around = Math.ceil(TAU * r * PX * 2)
      for (let i = 0; i < around; i++) {
        const a = (i / around) * TAU
        const inside = Math.cos(a) * dir > 0
        if (inside && i % 14 >= 7) continue
        dot(g, ft + r * PX * Math.cos(a), centre.y + r * PY * Math.sin(a))
      }
      // The marks along the lane for the free-throw places, the second of
      // them a filled block, and the no-charge arc under the basket.
      for (const [from, to] of [[1.75, 1.8], [2.6, 3.0], [3.85, 3.9], [4.7, 4.75]]) {
        const a = ax(dir * (L - from))
        const b = ax(dir * (L - to))
        for (const y of [laneTop - 3, laneBottom + 1]) g.fillRect(Math.min(a, b), y, Math.abs(a - b) + 1, 3)
      }
      const hoopX = dir * HOOP_X
      for (let i = 0; i <= 180; i++) {
        const a = -Math.PI / 2 + (Math.PI * i) / 180
        dot(g, this.zero + (hoopX - dir * 1.25 * Math.cos(a)) * PX, this.oy - 1.25 * Math.sin(a) * PY)
      }
      // The three-point line: straight from the baseline, then the arc.
      const hoop = dir * HOOP_X
      const reach = Math.asin(COURT.threeCornerY / COURT.threeRadius)
      const meet = ax(hoop - dir * COURT.threeRadius * Math.cos(reach))
      for (const y of [COURT.threeCornerY, -COURT.threeCornerY]) {
        g.fillRect(Math.min(base, meet), ay(y), Math.abs(base - meet), 1)
      }
      const steps = 600
      for (let i = 0; i <= steps; i++) {
        const a = -reach + (2 * reach * i) / steps
        dot(g, this.zero + (hoop - dir * COURT.threeRadius * Math.cos(a)) * PX, this.oy - COURT.threeRadius * Math.sin(a) * PY)
      }
    }
    if (this.logo) this.centreLogo(g, centre)
    // Photographers sitting beyond each baseline, either side of the basket.
    for (const dir of [-1, 1]) {
      for (const y of [-5.3, -3.4, 3.4, 5.3]) this.photographer(g, ax(dir * (L + 1.95)), ay(y), dir)
    }
    return canvas
  }

  // centreLogo paints the home logo on the centre circle, squashed like the
  // floor and a little see-through, as if painted on it. It stays inside the
  // circle's line. A club without a logo gets nothing there (the user,
  // 2026-12-05: "if it has no logo don't put the letters in the centre").
  centreLogo(g, centre) {
    const rx = COURT.circleRadius * PX - 1.5
    const ry = COURT.circleRadius * PY - 1.5
    g.save()
    g.beginPath()
    g.ellipse(centre.x + 0.5, centre.y + 0.5, rx, ry, 0, 0, TAU)
    g.clip()
    g.globalAlpha = 0.9
    const box = 2.8
    const aspect = this.logo.naturalWidth / this.logo.naturalHeight
    const across = Math.min(box, box * aspect)
    const w = Math.max(1, Math.round(across * PX))
    const h = Math.max(1, Math.round((across / aspect) * PY))
    // Smoothed down to the court's few pixels; the frame is then scaled up
    // without smoothing, which gives the logo the court's pixel look.
    g.imageSmoothingEnabled = true
    g.imageSmoothingQuality = 'high'
    g.drawImage(this.logo, Math.round(centre.x - w / 2), Math.round(centre.y - h / 2), w, h)
    g.restore()
  }

  // crowd fills a block of the stands with rows of seats in the home
  // colours, most of them taken, split by stairs every few seats. side says
  // where the block is: 'far' fills from the court up and faces it, 'near'
  // fills from the court down and shows its backs, 'end' looks in from
  // beyond a baseline. Rows further from the court are in shadow.
  crowd(g, x0, y0, x1, y1, side) {
    const seat = mix(this.kits.home.jersey, '#11151c', 0.55)
    const lit = mix(this.kits.home.jersey, '#11151c', 0.3)
    const rows = Math.floor((y1 - y0) / CELL_H)
    for (let r = 0; r < rows; r++) {
      const y = side === 'far' ? y1 - (r + 1) * CELL_H : y0 + r * CELL_H
      for (let x = x0, n = 0; x + CELL_W <= x1; x += CELL_W + 1, n++) {
        if (side !== 'end' && n % 14 === 13) {
          g.fillStyle = '#3a3f4a'
          g.fillRect(x, y, CELL_W + 1, CELL_H)
          g.fillStyle = '#4c5260'
          g.fillRect(x, y + CELL_H - 1, CELL_W + 1, 1)
          continue
        }
        g.fillStyle = seat
        g.fillRect(x, y + 4, CELL_W, CELL_H - 4)
        g.fillStyle = lit
        g.fillRect(x, y + 4, CELL_W, 1)
        if (noise(x, y) > 0.8) continue
        this.fan(g, x, y, side !== 'near')
      }
      if (side !== 'end' && r > 0) {
        g.fillStyle = `rgba(8, 10, 16, ${Math.min(0.45, r * 0.14)})`
        g.fillRect(x0, y, x1 - x0, CELL_H)
      }
    }
  }

  // fan draws one person in a seat CELL_W wide: the face and hair when he
  // looks this way, the back of the head when he does not, and a shirt that
  // is often the home club's.
  fan(g, x, y, facing) {
    const kit = this.kits.home
    const shirt = noise(y, x) < 0.45 ? (noise(x + 1, y) < 0.7 ? kit.jersey : kit.trim)
      : CROWD_SHIRT[Math.floor(noise(x, y + 3) * CROWD_SHIRT.length)]
    const skin = CROWD_SKIN[Math.floor(noise(x + 7, y) * CROWD_SKIN.length)]
    const hair = CROWD_HAIR[Math.floor(noise(x, y + 9) * CROWD_HAIR.length)]
    const style = Math.floor(noise(x + 3, y + 5) * 4)
    g.fillStyle = shirt
    g.fillRect(x + 1, y + 5, CELL_W - 2, 1)
    g.fillRect(x, y + 6, CELL_W, CELL_H - 6)
    g.fillStyle = shade(shirt, 0.75)
    g.fillRect(x, y + CELL_H - 1, CELL_W, 1)
    g.fillStyle = skin
    g.fillRect(x + 1, y + 1, 5, 4)
    g.fillStyle = hair
    if (!facing) {
      g.fillRect(x + 1, y + 1, 5, 3)
      g.fillRect(x + 2, y, 3, 1)
      return
    }
    if (style !== 2) {
      g.fillRect(x + 2, y, 3, 1)
      g.fillRect(x + 1, y + 1, 5, 1)
    }
    if (style === 3) {
      g.fillRect(x + 1, y + 2, 1, 3)
      g.fillRect(x + 5, y + 2, 1, 3)
    }
    g.fillStyle = OUTLINE
    g.fillRect(x + 2, y + 3, 1, 1)
    g.fillRect(x + 4, y + 3, 1, 1)
  }

  // boards paints a dark advertising board with an edge in the home colours;
  // its lettering is drawn over it.
  boards(g, x0, y0, width, height) {
    g.fillStyle = '#151a24'
    g.fillRect(x0, y0, width, height)
    g.fillStyle = shade(this.kits.home.jersey, 0.7)
    g.fillRect(x0, y0, width, 1)
    g.fillRect(x0, y0 + height - 1, width, 1)
  }

  // pressBox puts the commentators in a box at midcourt, in the front rows of
  // the far stands: three of them with headsets, behind a desk with two
  // monitors, looking at the court.
  pressBox(g, ax) {
    const y = this.seatRow(0)
    const x0 = ax(-1.7)
    const x1 = ax(1.7)
    g.fillStyle = '#1b202b'
    g.fillRect(x0, y - CELL_H, x1 - x0, CELL_H * 2)
    g.fillStyle = '#2b3140'
    g.fillRect(x0, y - CELL_H, x1 - x0, 1)
    COMMENTATORS.forEach((jacket, i) => {
      const cx = ax(i - 1)
      g.fillStyle = jacket
      g.fillRect(cx - 4, y + 1, 9, 4)
      g.fillStyle = '#e8e8e4'
      g.fillRect(cx, y + 1, 1, 2)
      g.fillStyle = CROWD_SKIN[(i * 2 + 1) % CROWD_SKIN.length]
      g.fillRect(cx - 2, y - 5, 5, 6)
      g.fillStyle = CROWD_HAIR[(i * 3) % CROWD_HAIR.length]
      g.fillRect(cx - 2, y - 6, 5, 2)
      g.fillStyle = OUTLINE
      g.fillRect(cx - 1, y - 3, 1, 1)
      g.fillRect(cx + 1, y - 3, 1, 1)
      // The headset: a band over the hair, a cup at each ear and the
      // microphone at the mouth.
      g.fillStyle = '#111317'
      g.fillRect(cx - 3, y - 6, 7, 1)
      g.fillRect(cx - 3, y - 4, 1, 3)
      g.fillRect(cx + 3, y - 4, 1, 3)
      g.fillRect(cx - 2, y - 1, 2, 1)
    })
    g.fillStyle = '#8fd3ff'
    for (const m of [-0.5, 0.5]) g.fillRect(ax(m) - 2, y + 2, 4, 2)
    g.fillStyle = '#232836'
    g.fillRect(x0 + 2, y + 4, x1 - x0 - 4, CELL_H - 4)
    g.fillStyle = this.kits.home.trim
    g.fillRect(x0 + 2, y + 4, x1 - x0 - 4, 1)
  }

  // banner draws a cloth held up over a row of seats, with a line on it in
  // the home colours, and the hands holding it at both ends.
  banner(g, cx, y, text) {
    const w = textWidth(text) + 6
    const h = FONT_H + 4
    const x = Math.round(cx - w / 2)
    const cloth = '#f2efe6'
    g.fillStyle = OUTLINE
    g.fillRect(x - 1, y, w + 2, h + 2)
    g.fillStyle = cloth
    g.fillRect(x, y + 1, w, h)
    drawText(g, text, x + 3, y + 3, apart(this.kits.home.jersey, cloth) >= 90 ? this.kits.home.jersey : OUTLINE)
    g.fillStyle = CROWD_SKIN[Math.floor(noise(cx, y) * CROWD_SKIN.length)]
    g.fillRect(x - 1, y + h + 1, 2, 2)
    g.fillRect(x + w - 1, y + h + 1, 2, 2)
  }

  // photographer draws someone sitting on the floor beyond a baseline with a
  // camera at his face, looking along the court.
  photographer(g, cx, cy, dir) {
    const colours = {
      h: CROWD_HAIR[Math.floor(noise(cx, cy) * CROWD_HAIR.length)],
      s: CROWD_SKIN[Math.floor(noise(cy, cx) * CROWD_SKIN.length)],
      c: '#2b2f3a', d: '#3d4250', m: '#15171d', l: '#8fb4e0', o: OUTLINE,
    }
    PHOTOGRAPHER.forEach((line, dy) => {
      for (let dx = 0; dx < line.length; dx++) {
        // Drawn facing right, for the left end; the right end looks left.
        const key = line[dir > 0 ? line.length - 1 - dx : dx]
        if (key === '.') continue
        g.fillStyle = colours[key]
        g.fillRect(cx - 4 + dx, cy - 7 + dy, 1, 1)
      }
    })
  }

  // --- players ----------------------------------------------------------------

  palette(id) {
    if (this.palettes.has(id)) return this.palettes.get(id)
    // Only a face the server already supplied gives the skin, the hair, the
    // beard and a headband; everybody else gets the same generic figure, as
    // the portraits do. Under 18 there is no beard, as on the player card
    // (faces.js). The shirt number is on every back.
    const player = this.players[id]
    const face = player?.face
    const skin = hex.test(face?.body?.color ?? '') ? face.body.color : SKIN
    const hair = hex.test(face?.hair?.color ?? '') ? face.hair.color : HAIR
    const kit = this.kits[this.prod.side.get(id) ?? 'home']
    const colours = {
      o: OUTLINE, e: OUTLINE, i: '#f4f1ea', b: shade(hair, 0.75),
      s: skin, S: shade(skin, 0.8),
      h: hair, H: shade(hair, 0.7),
      j: kit.jersey, J: shade(kit.jersey, 0.78), t: kit.trim, n: kit.trim,
      p: kit.jersey, P: shade(kit.jersey, 0.78),
      w: '#f3f3f0', W: '#c3c7d0', z: '#30333c', k: '#f3f3f0',
    }
    const young = (player?.age ?? 0) > 0 && player.age < 18
    const palette = {
      look: {
        hair: face ? hairStyle(face.hair?.id) : 'short',
        beard: face && !young ? beardStyle(face.facialHair?.id) : 'none',
        band: face ? bandStyle(face.accessories?.id) : 'none',
        shirt: Number.isInteger(player?.shirt) ? player.shirt : 0,
      },
      rgb: rgbOf(colours),
    }
    this.palettes.set(id, palette)
    return palette
  }

  sprite(id, { dir, upper, lower }) {
    const key = `${id}|${dir}|${upper}|${lower}`
    let canvas = this.sprites.get(key)
    if (canvas) return canvas
    const palette = this.palette(id)
    canvas = spriteCanvas(frame(dir, upper, lower, palette.look), palette.rgb)
    this.sprites.set(key, canvas)
    return canvas
  }

  shadow(g, p) {
    const x = this.sx(p.x)
    const y = this.sy(p.y)
    g.fillStyle = 'rgba(40, 24, 10, 0.28)'
    disc(g, x, y, 7 - Math.min(2, p.jump * 3), 2.5)
  }

  // overhead marks the player who has the ball with an arrow over his head,
  // in his team's colour inside a white edge and a dark outline, bobbing two
  // pixels on the page's clock.
  // A ring under his feet looked bad on the floor in any colour (the user,
  // 2026-12-14: "leave the indicator on the players who have the ball, but
  // take out the primary and secondary ones", then "it does not look good,
  // maybe take it out and leave a better overhead"); the play's first and
  // second player have no mark of their own any more.
  overhead(g, scene, now) {
    const p = scene.players.find(q => q.id === scene.ball.holder)
    if (!p) return
    const x = Math.round(this.sx(p.x)) - (OVERHEAD[0].length >> 1)
    const top = this.sy(p.y) - FOOT_Y - Math.round((p.jump + p.bob) * PZ)
    const y = Math.round(top) - OVERHEAD.length - 3 + Math.round(Math.sin(now * 5) * 1.5)
    const fill = this.colors[this.prod.side.get(p.id) ?? 'home']
    OVERHEAD.forEach((row, dy) => {
      for (let dx = 0; dx < row.length; dx++) {
        if (row[dx] === '.') continue
        g.fillStyle = row[dx] === 'o' ? OUTLINE : row[dx] === 'w' ? '#ffffff' : fill
        g.fillRect(x + dx, y + dy, 1, 1)
      }
    })
  }

  player(g, p) {
    const look = pose(p)
    const sprite = this.sprite(p.id, look)
    const x = this.sx(p.x) - FOOT_X
    const y = this.sy(p.y) - FOOT_Y - Math.round((p.jump + p.bob) * PZ)
    if (!look.flip) {
      g.drawImage(sprite, x, y)
      return
    }
    g.save()
    g.translate(x + SPRITE_W, y)
    g.scale(-1, 1)
    g.drawImage(sprite, 0, 0)
    g.restore()
  }

  // hand is where a player holds the ball, in native pixels: over his head
  // for a shot, out in front for a pass, bouncing under his hand when
  // dribbling (the sprite's dribble arm reaches down to it).
  hand(p, t) {
    const look = pose(p)
    const ahead = look.flip ? -1 : 1
    const x = this.sx(p.x)
    const feet = this.sy(p.y)
    const lift = (p.jump + p.bob) * PZ
    if (look.upper === 'up') return { x: x + (look.dir === 'side' ? 6 * ahead : 0), y: feet - lift - 27, floor: feet }
    // A blocker's one raised hand: on the viewer's right from the front or
    // behind; in profile the sprite is the shot's, its arm in front.
    if (look.upper === 'one') return { x: x + (look.dir === 'side' ? 6 * ahead : 7), y: feet - lift - 27, floor: feet }
    if (look.upper === 'forward') return { x: x + 10 * ahead, y: feet - lift - 11, floor: feet }
    const bounce = 0.15 + 0.85 * Math.abs(Math.sin(t * Math.PI * 1.8))
    return { x: x + (look.dir === 'side' ? 7 * ahead : 8), y: feet - 1 - bounce * 8, floor: feet }
  }

  // ballPoint is where the ball is drawn, in native pixels, with the floor
  // row under it for its shadow.
  ballPoint(scene, t) {
    const b = scene.ball
    const holder = scene.players.find(p => p.id === b.holder)
    if (holder) return this.hand(holder, t)
    const at = { x: this.sx(b.x), y: this.sy(b.y, b.z), floor: this.sy(b.y) }
    // Ease into the flight from the hand that let it go, and into the hand
    // that takes it, so the ball never jumps at a release or a catch.
    for (const { key, player, weight } of b.transitions) {
      const hand = this.hand(player, key.t)
      at.x += (hand.x - this.sx(key.x)) * weight
      at.y += (hand.y - this.sy(key.y, key.z)) * weight
    }
    return at
  }

  ball(g, scene, t) {
    const at = this.ballPoint(scene, t)
    g.fillStyle = 'rgba(40, 24, 10, 0.3)'
    disc(g, at.x, at.floor, 2, 1)
    const colours = { o: OUTLINE, a: '#f08a24', A: '#c4621a' }
    BALL.forEach((row, dy) => {
      for (let dx = 0; dx < row.length; dx++) {
        if (row[dx] === '.') continue
        g.fillStyle = colours[row[dx]]
        g.fillRect(Math.round(at.x) - 2 + dx, Math.round(at.y) - 2 + dy, 1, 1)
      }
    })
  }

  // --- baskets ----------------------------------------------------------------

  // hoop draws one basket: its padded base and pole behind the players
  // ('back'), and the backboard, rim and net over them ('front'). A made
  // shot swings the net (netSwing) and dips the rim a pixel as it goes in;
  // a dunk (the director's clip.dunk) pulls it down two as the ball is put
  // through.
  hoop(g, dir, layer, clip, t) {
    const L = COURT.halfLength
    const pole = this.sx(dir * (L + 1.25))
    const board = this.sx(dir * (L - COURT.boardFromBaseline))
    const arm = this.sy(0, 3.4)
    if (layer === 'back') {
      const floor = this.sy(0)
      g.fillStyle = OUTLINE
      g.fillRect(pole - 11, floor - 16, 22, 24)
      g.fillStyle = shade(this.kits.home.jersey, 0.85)
      g.fillRect(pole - 10, floor - 15, 20, 22)
      g.fillStyle = mix(this.kits.home.jersey, '#ffffff', 0.25)
      g.fillRect(pole - 10, floor - 15, 20, 1)
      g.fillStyle = shade(this.kits.home.jersey, 0.65)
      g.fillRect(pole - 10, floor + 2, 20, 5)
      g.fillStyle = OUTLINE
      g.fillRect(pole - 2, arm - 1, 5, floor - 15 - arm + 1)
      g.fillRect(Math.min(pole, board), arm - 1, Math.abs(pole - board), 5)
      g.fillStyle = '#9aa3ad'
      g.fillRect(pole - 1, arm, 3, floor - 15 - arm)
      g.fillRect(Math.min(pole, board), arm, Math.abs(pole - board), 3)
      g.fillStyle = '#c3cad2'
      g.fillRect(Math.min(pole, board), arm, Math.abs(pole - board), 1)
      return
    }
    const top = this.sy(0.9, 3.95)
    const bottom = this.sy(-0.9, 2.9)
    g.fillStyle = OUTLINE
    g.fillRect(board - 2, top - 1, 5, bottom - top + 2)
    g.fillStyle = '#f4f6f8'
    g.fillRect(board - 1, top, 3, bottom - top)
    g.fillStyle = '#d24b3a'
    g.fillRect(board - 1, this.sy(0, 3.35), 3, 5)
    const swing = netSwing(clip, t, dir)
    const slammed = clip?.dunk && clip.swish?.dir === dir && t >= clip.dunk.at && t < clip.dunk.at + 0.18
    const rim = { x: this.sx(dir * HOOP_X), y: this.sy(0, COURT.rimHeight) + (slammed ? 2 : swing > 0.6 ? 1 : 0) }
    g.fillStyle = '#f3f3f0'
    for (let row = 1; row <= 6; row++) {
      const half = (5 - row * 0.5) * (1 - 0.3 * swing)
      const y = rim.y + Math.round(row * (1 + 0.45 * swing))
      for (let x = -Math.floor(half); x <= Math.floor(half); x += 2) dot(g, rim.x + x + (row % 2), y)
    }
    g.fillStyle = '#e8731c'
    g.fillRect(Math.min(rim.x, board), rim.y, Math.abs(rim.x - board), 1)
    ring(g, rim.x, rim.y, 5, 2.5)
  }

  // --- the arena's movement ---------------------------------------------------

  // ticker runs the made-up lines along the boards beyond the far sideline,
  // right to left. The text belongs to the boards, so it pans with them.
  ticker(g, now) {
    if (!this.tickerLine) this.tickerLine = this.paintTicker()
    const line = this.tickerLine
    const start = this.sx(-COURT.halfLength - 2.6)
    const x0 = Math.max(0, start)
    const x1 = Math.min(this.buffer.width, this.sx(COURT.halfLength + 2.6))
    if (x1 <= x0 || !line.width) return
    const y = this.boardTop + Math.floor((BOARD_H - FONT_H) / 2)
    const offset = Math.floor(now * TICKER_SPEED) % line.width
    g.save()
    g.beginPath()
    g.rect(x0, y, x1 - x0, FONT_H)
    g.clip()
    for (let x = start - offset; x < x1; x += line.width) {
      if (x + line.width > x0) g.drawImage(line, x, y)
    }
    g.restore()
  }

  paintTicker() {
    const gap = 26
    const lines = this.lines.length ? this.lines : ['BASKETSIM']
    const canvas = document.createElement('canvas')
    canvas.width = lines.reduce((w, line) => w + textWidth(line) + gap, 0)
    canvas.height = FONT_H
    const g = canvas.getContext('2d')
    if (!g) return canvas
    const colours = [glow(this.kits.home.trim), glow(this.kits.home.jersey)]
    let x = 0
    lines.forEach((line, i) => {
      drawText(g, line, x, 0, colours[i % 2])
      x += textWidth(line) + gap
    })
    return canvas
  }

  // cloth paints a side's flag: its jersey inside a border of its trim, with
  // the club's logo in the middle, or a band of the trim without one.
  cloth(side) {
    const kit = this.kits[side]
    const canvas = document.createElement('canvas')
    canvas.width = FLAG_W
    canvas.height = FLAG_H
    const g = canvas.getContext('2d')
    if (!g) return canvas
    g.fillStyle = kit.trim
    g.fillRect(0, 0, FLAG_W, FLAG_H)
    g.fillStyle = kit.jersey
    g.fillRect(1, 1, FLAG_W - 2, FLAG_H - 2)
    const logo = this.logos[side]
    if (!logo) {
      g.fillStyle = kit.trim
      g.fillRect(1, Math.floor(FLAG_H / 2) - 1, FLAG_W - 2, 2)
      return canvas
    }
    const box = FLAG_H - 2
    const aspect = logo.naturalWidth / logo.naturalHeight
    const w = Math.max(1, Math.round(Math.min(box, box * aspect)))
    const h = Math.max(1, Math.round(Math.min(box, box / aspect)))
    g.imageSmoothingEnabled = true
    g.imageSmoothingQuality = 'high'
    g.drawImage(logo, Math.round((FLAG_W - w) / 2), Math.round((FLAG_H - h) / 2), w, h)
    return canvas
  }

  // flags waves the fans' flags in the far stands: each on a pole held up
  // from a seat, the cloth rippling more the further it is from the pole.
  flags(g, now) {
    if (!this.cloths) this.cloths = { home: this.cloth('home'), away: this.cloth('away') }
    FLAGS.forEach((flag, i) => {
      const x = this.sx(flag.x)
      if (x < -FLAG_W - 2 || x > this.buffer.width + 2) return
      const seat = this.seatRow(flag.row)
      const top = seat - FLAG_H + 1
      g.fillStyle = '#c8ccd4'
      g.fillRect(x, top - 1, 1, seat + 6 - top)
      const cloth = this.cloths[flag.side]
      for (let col = 0; col < FLAG_W; col++) {
        const wave = Math.round(Math.sin(now * 5 + col * 0.55 + i * 1.7) * 1.6 * (col / FLAG_W))
        g.drawImage(cloth, col, 0, 1, FLAG_H, x + 1 + col, top + wave, 1, FLAG_H)
      }
    })
  }

  // mascot draws the home mascot beyond the far sideline, waving its arms.
  // Its fur is one of a few colours, the same for a club every match. A club
  // that drew a mascot of its own (ownMascot) gets that one instead: a single
  // picture with no arms to wave, so it hops a little higher on the beat.
  mascot(g, now) {
    if (!this.mascots) {
      const kit = this.kits.home
      const own = ownMascot(this.replay.home?.mascot)
      if (own) {
        const picture = spriteCanvas(own, rgbOf({
          ...MASCOT_PALETTE, j: kit.jersey, J: shade(kit.jersey, 0.78), t: kit.trim,
        }))
        this.mascots = { up: picture, down: picture, hop: 2 }
      } else {
        const fur = MASCOT_FUR[Math.abs(Number(this.replay.home?.id) || 0) % MASCOT_FUR.length]
        const colours = rgbOf({
          o: OUTLINE, e: OUTLINE, f: fur, F: shade(fur, 0.72), c: '#f1dcb4', i: '#ffffff',
          j: kit.jersey, J: shade(kit.jersey, 0.78), t: kit.trim, w: '#f3f3f0',
        })
        this.mascots = { up: spriteCanvas(MASCOT.up, colours), down: spriteCanvas(MASCOT.down, colours), hop: 1 }
      }
    }
    const x = this.sx(MASCOT_SPOT.x)
    if (x < -20 || x > this.buffer.width + 20) return
    const y = this.sy(MASCOT_SPOT.y)
    const up = Math.floor(now * 2.2) % 2 === 1
    g.fillStyle = 'rgba(40, 24, 10, 0.28)'
    disc(g, x, y, 8, 2.5)
    g.drawImage(this.mascots[up ? 'up' : 'down'], x - MASCOT_FOOT.x, y - MASCOT_FOOT.y - (up ? this.mascots.hop : 0))
  }

  // dancers brings the dancers on at half-time, and at no other break (the
  // user, 2026-12-14: "take the cheerleaders off every quarter, half-time
  // only"): they run in from the far sideline while the players walk to the
  // benches, dance with pom-poms on the far half of the court, and run back
  // off in the break's last second. When they come on and off follows the
  // clip; their steps follow the page's clock.
  dancers(g, clip, t, now) {
    if (clip?.tag?.type !== HALF_TIME || t < DANCE_IN || t >= clip.dur) return
    const u = Math.max(0, Math.min(1, t - DANCE_IN, clip.dur - t))
    const from = COURT.halfWidth + 0.4
    const y = this.sy(from + (DANCE_Y - from) * u * u * (3 - 2 * u))
    DANCERS.forEach((along, i) => {
      const beat = Math.floor(now / 0.35 + i) % 2 === 0
      const look = u < 1 ? { upper: 'down', lower: Math.floor(now * 6 + i) % 2 ? 'runA' : 'runB', lift: 0 }
        : beat ? { upper: 'up', lower: 'jump', lift: 2 } : { upper: 'wide', lower: 'stand', lift: 0 }
      const x = this.sx(along)
      if (x < -SPRITE_W || x > this.buffer.width + SPRITE_W) return
      g.fillStyle = 'rgba(40, 24, 10, 0.28)'
      disc(g, x, y, 6, 2)
      const left = x - FOOT_X
      const top = y - FOOT_Y - look.lift
      g.drawImage(this.dancer(i, look), left, top)
      // The pom-poms, in the dancer's hands.
      const hands = { up: [[3.5, 0.5], [16.5, 0.5]], wide: [[1.5, 11.5], [18.5, 11.5]], down: [[4.5, 20], [15.5, 20]] }
      for (const [hx, hy] of hands[look.upper]) this.pom(g, left + hx, top + hy)
    })
  }

  dancer(i, { upper, lower }) {
    const key = `dancer|${i}|${upper}|${lower}`
    let canvas = this.sprites.get(key)
    if (canvas) return canvas
    const kit = this.kits.home
    const skin = CROWD_SKIN[(i * 2) % CROWD_SKIN.length]
    const hair = CROWD_HAIR[(i + 1) % CROWD_HAIR.length]
    const colours = rgbOf({
      o: OUTLINE, e: OUTLINE, i: '#f4f1ea', b: shade(hair, 0.75),
      s: skin, S: shade(skin, 0.8), h: hair, H: shade(hair, 0.7),
      j: kit.jersey, J: shade(kit.jersey, 0.78), t: kit.trim, n: kit.trim,
      p: kit.trim, P: shade(kit.trim, 0.78),
      w: '#f3f3f0', W: '#c3c7d0', z: '#f3f3f0', k: kit.trim,
    })
    // Long hair with a bow in the trim, a short top and a skirt.
    canvas = spriteCanvas(frame('front', upper, lower, { hair: 'flow', outfit: 'cheer' }), colours)
    this.sprites.set(key, canvas)
    return canvas
  }

  pom(g, x, y) {
    const kit = this.kits.home
    x = Math.round(x)
    y = Math.round(y)
    g.fillStyle = OUTLINE
    g.fillRect(x - 3, y - 2, 6, 5)
    g.fillRect(x - 2, y - 3, 4, 7)
    g.fillStyle = kit.trim
    g.fillRect(x - 2, y - 2, 4, 5)
    g.fillRect(x - 3, y - 1, 6, 3)
    g.fillStyle = mix(kit.trim, '#ffffff', 0.5)
    g.fillRect(x - 1, y - 1, 1, 1)
    g.fillRect(x + 1, y + 1, 1, 1)
  }

  // --- the frame --------------------------------------------------------------

  // follow moves the camera along the court after the ball. It eases while
  // the clips play in order, and jumps to the ball on a seek.
  follow(clip, t, ball) {
    const half = this.buffer.width / 2 / PX
    const limit = Math.max(0, COURT.halfLength + APRON - half)
    const target = Math.max(-limit, Math.min(limit, ball.x))
    let dt = NaN
    if (clip === this.lastClip) dt = t - this.lastT
    else {
      const index = this.prod.clips.indexOf(clip)
      // A live clip that grew (director.js, idle) is a new copy of the same
      // clip: the camera goes on easing instead of jumping.
      if (this.lastClip && index >= 0 && index === this.lastIndex) dt = t - this.lastT
      else if (this.lastClip && index >= 0 && index === this.lastIndex + 1) dt = t
      this.lastIndex = index
    }
    this.lastClip = clip
    this.lastT = t
    if (this.camera === null || !(dt >= 0) || dt > 2) this.camera = target
    else this.camera += (target - this.camera) * (1 - Math.exp(-FOLLOW * dt))
    this.camPx = Math.round(this.camera * PX)
  }

  draw(clip, t) {
    const ctx = this.canvas.getContext('2d')
    const g = this.buffer.getContext('2d')
    if (!ctx || !g || !this.canvas.width) return
    const scene = sceneAt(clip, t, this.prod.side)
    this.follow(clip, t, scene.ball)
    // The arena's own movement (the boards, the flags, the mascot, the
    // dancers) runs on the page's clock: it goes on while a live match waits
    // for its next play, and it has nothing to do with the match.
    const now = (globalThis.performance?.now() ?? 0) / 1000
    g.clearRect(0, 0, this.buffer.width, NATIVE_H)
    g.drawImage(this.arena, this.cx - this.camPx - this.zero, 0)
    this.ticker(g, now)
    this.flags(g, now)
    for (const dir of [-1, 1]) this.hoop(g, dir, 'back')
    this.mascot(g, now)
    for (const p of scene.players) this.shadow(g, p)
    this.dancers(g, clip, t, now)
    // Far players first, so a nearer one stands in front of them.
    scene.players.sort((a, b) => b.y - a.y || a.jump - b.jump || a.id - b.id)
    for (const p of scene.players) this.player(g, p)
    for (const dir of [-1, 1]) this.hoop(g, dir, 'front', clip, t)
    this.ball(g, scene, t)
    this.overhead(g, scene, now)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(this.buffer, 0, 0, this.canvas.width, this.canvas.height)
    this.vignette(ctx)
    for (const p of scene.players) this.mark(ctx, p)
    this.label(ctx, clip, t)
  }

  // vignette darkens the corners a little, as under arena lights, keeping the
  // middle of the court as it is.
  vignette(ctx) {
    const { width, height } = this.canvas
    if (this.vignetteFor !== `${width}x${height}`) {
      const gradient = ctx.createRadialGradient(width / 2, height / 2, height * 0.45, width / 2, height / 2, width * 0.62)
      gradient.addColorStop(0, 'rgba(6, 8, 14, 0)')
      gradient.addColorStop(1, 'rgba(6, 8, 14, 0.28)')
      this.vignetteFill = gradient
      this.vignetteFor = `${width}x${height}`
    }
    ctx.fillStyle = this.vignetteFill
    ctx.fillRect(0, 0, width, height)
  }

  // mark writes a player's shirt number or position under his feet, at the
  // screen's own resolution so it stays readable.
  mark(ctx, p) {
    const text = this.prod.marks.get(p.id)
    if (!text) return
    const dpr = this.canvas.width / parseFloat(this.canvas.style.width)
    const size = Math.max(8 * dpr, 3.2 * this.k)
    ctx.font = `bold ${size}px Arial, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const width = Math.max(size * 1.3, ctx.measureText(text).width + size * 0.65)
    const x = this.sx(p.x) * this.k
    const y = (this.sy(p.y) + 6) * this.k
    const jersey = this.colors[this.prod.side.get(p.id) ?? 'home']
    ctx.fillStyle = jersey
    ctx.beginPath()
    ctx.roundRect(x - width / 2, y - size * 0.65, width, size * 1.3, size * 0.3)
    ctx.fill()
    ctx.fillStyle = light(jersey) ? OUTLINE : '#ffffff'
    ctx.fillText(text, x, y + size * 0.03)
  }

  // label shows what happened, for a moment after it happens.
  label(ctx, clip, t) {
    if (!clip.label || t < clip.outcomeAt || t > clip.outcomeAt + 1.6) return
    const fade = 1 - Math.max(0, t - clip.outcomeAt - 1.1) / 0.5
    ctx.globalAlpha = Math.max(0, fade)
    ctx.font = `bold ${Math.round(11 * this.k)}px 'Roboto Condensed', Arial, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    ctx.lineWidth = Math.max(2, 1.2 * this.k)
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)'
    const x = Math.max(60, Math.min(this.canvas.width - 60, this.sx(clip.labelAt.x) * this.k))
    const y = Math.max(15 * this.k, (this.sy(clip.labelAt.y) - 37) * this.k)
    ctx.strokeText(clip.label, x, y)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(clip.label, x, y)
    ctx.globalAlpha = 1
  }
}
