// Extracted from the Basketsim web2.0 match viewer on 2026-10-27.
// Plain browser JavaScript; no build step or API client.

import { COURT, HOOP_X } from '../court.js'

// The first renderer of the original match viewer: coloured dots on a 2D court, plain Canvas 2D,
// no library. It only reads clips; a later renderer (PixiJS, 2.5D, 3D) takes
// the same clips and the same interface.

/**
 * The classic's own team colours, the ones its commentary paints names in, so
 * a dot and its name in the text below match.
 */
export const CLASSIC_COLORS = { home: '#56704B', away: '#A30006' }

const MARGIN = 1.2 // metres of floor around the lines

/**
 * A player's position at time t, on a curve through his keys that keeps his
 * speed continuous: a cubic Hermite per axis with Catmull-Rom tangents, set to
 * zero wherever he stands still or turns back on that axis, so he never
 * overshoots a spot or slides while waiting.
 */
export function at(keys, t) {
  const n = keys.length
  const first = keys[0]
  if (t <= first.t || n === 1) return first
  const lastKey = keys[n - 1]
  if (t >= lastKey.t) return lastKey
  let i = 1
  while (i < n - 1 && keys[i].t < t) i++
  const a = keys[i - 1]
  const b = keys[i]
  const h = b.t - a.t
  if (h <= 0) return b
  const u = (t - a.t) / h
  const tangent = (k, axis) => {
    const prev = keys[k - 1]
    const cur = keys[k]
    const next = keys[k + 1]
    if (!prev || !next) return 0
    const d1 = cur[axis] - prev[axis]
    const d2 = next[axis] - cur[axis]
    if (d1 === 0 || d2 === 0 || Math.sign(d1) !== Math.sign(d2)) return 0
    return (next[axis] - prev[axis]) / (next.t - prev.t)
  }
  const h00 = 2 * u ** 3 - 3 * u ** 2 + 1
  const h10 = u ** 3 - 2 * u ** 2 + u
  const h01 = -2 * u ** 3 + 3 * u ** 2
  const h11 = u ** 3 - u ** 2
  const axis = (ax) =>
    h00 * a[ax] + h10 * h * tangent(i - 1, ax) + h01 * b[ax] + h11 * h * tangent(i, ax)
  return { x: axis('x'), y: axis('y') }
}

/**
 * The ball at time t. Between two keys held by the same player it is in his
 * hand, bouncing; otherwise it flies, straight on the floor and on a parabola
 * in the air.
 */
export function ballAt(keys, t, players) {
  const first = keys[0]
  if (t <= first.t) return first
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i]
    if (t <= b.t) {
      const a = keys[i - 1]
      if (a.holder && a.holder === b.holder) {
        const track = players.get(a.holder)
        if (track) {
          const p = at(track, t)
          const bounce = Math.abs(Math.sin(t * Math.PI * 1.8))
          return { x: p.x + 0.25, y: p.y + 0.2, z: 0.15 + 0.85 * bounce }
        }
      }
      const u = b.t === a.t ? 1 : (t - a.t) / (b.t - a.t)
      return {
        x: a.x + (b.x - a.x) * u,
        y: a.y + (b.y - a.y) * u,
        z: a.z + (b.z - a.z) * u + b.arc * 4 * u * (1 - u),
      }
    }
  }
  return keys[keys.length - 1]
}

export class DotRenderer {
  scale = 1
  ox = 0
  oy = 0

  constructor(canvas, prod, colors = CLASSIC_COLORS) {
    this.canvas = canvas
    this.prod = prod
    this.colors = colors
  }

  /** Fit the court to the canvas's CSS width; call on resize. */
  resize(cssWidth) {
    const dpr = window.devicePixelRatio || 1
    const w = cssWidth
    const h = (w * (COURT.halfWidth + MARGIN) * 2) / ((COURT.halfLength + MARGIN) * 2)
    this.canvas.style.width = `${w}px`
    this.canvas.style.height = `${h}px`
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
    this.scale = this.canvas.width / ((COURT.halfLength + MARGIN) * 2)
    this.ox = this.canvas.width / 2
    this.oy = this.canvas.height / 2
  }

  px(x) {
    return this.ox + x * this.scale
  }
  py(y) {
    return this.oy - y * this.scale
  }

  draw(clip, t) {
    const ctx = this.canvas.getContext('2d')
    if (!ctx) return
    this.court(ctx)

    // Players: the two on the play get a ring, p1 orange and p2 white.
    for (const [id, keys] of clip.players) {
      const p = at(keys, t)
      const side = this.prod.side.get(id) ?? 'home'
      const r = 0.42 * this.scale
      ctx.beginPath()
      ctx.arc(this.px(p.x), this.py(p.y), r, 0, Math.PI * 2)
      ctx.fillStyle = this.colors[side]
      ctx.fill()
      ctx.lineWidth = Math.max(1, 0.06 * this.scale)
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()
      if (id === clip.p1 || id === clip.p2) {
        ctx.beginPath()
        ctx.arc(this.px(p.x), this.py(p.y), r + 0.16 * this.scale, 0, Math.PI * 2)
        ctx.lineWidth = Math.max(2, 0.1 * this.scale)
        ctx.strokeStyle = id === clip.p1 ? '#ffab40' : '#ffffff'
        ctx.stroke()
      }
      const mark = this.prod.marks.get(id) ?? ''
      if (mark) {
        ctx.fillStyle = '#ffffff'
        ctx.font = `bold ${Math.round(0.42 * this.scale)}px 'Roboto Condensed', sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(mark, this.px(p.x), this.py(p.y) + 0.02 * this.scale)
      }
    }

    // The ball: its shadow on the floor, and the ball lifted by its height.
    const b = ballAt(clip.ball, t, clip.players)
    ctx.beginPath()
    ctx.ellipse(this.px(b.x), this.py(b.y), 0.22 * this.scale, 0.12 * this.scale, 0, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(0,0,0,0.25)'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(this.px(b.x), this.py(b.y) - b.z * 0.32 * this.scale, 0.2 * this.scale + b.z * 0.02 * this.scale, 0, Math.PI * 2)
    ctx.fillStyle = '#e8741c'
    ctx.fill()
    ctx.lineWidth = Math.max(1, 0.04 * this.scale)
    ctx.strokeStyle = '#5a2a00'
    ctx.stroke()

    this.label(ctx, clip, t)
  }

  label(ctx, clip, t) {
    // What happened, for a moment after it happens.
    if (clip.label && t >= clip.outcomeAt && t <= clip.outcomeAt + 1.6) {
      const fade = 1 - Math.max(0, t - clip.outcomeAt - 1.1) / 0.5
      ctx.globalAlpha = Math.max(0, fade)
      ctx.font = `bold ${Math.round(0.8 * this.scale)}px 'Roboto Condensed', sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      ctx.lineWidth = Math.max(2, 0.12 * this.scale)
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'
      const lx = this.px(clip.labelAt.x)
      const ly = this.py(clip.labelAt.y) - 0.9 * this.scale
      ctx.strokeText(clip.label, lx, ly)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(clip.label, lx, ly)
      ctx.globalAlpha = 1
    }
  }

  floor(ctx) {
    const s = this.scale
    const L = COURT.halfLength
    const W = COURT.halfWidth
    ctx.fillStyle = '#c99a62'
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.fillStyle = '#ddb27a'
    ctx.fillRect(this.px(-L), this.py(W), 2 * L * s, 2 * W * s)
  }

  court(ctx) {
    const s = this.scale
    const L = COURT.halfLength
    const W = COURT.halfWidth
    this.floor(ctx)

    ctx.strokeStyle = '#fff7ea'
    ctx.lineWidth = Math.max(1, 0.05 * s)
    ctx.strokeRect(this.px(-L), this.py(W), 2 * L * s, 2 * W * s)
    ctx.beginPath()
    ctx.moveTo(this.px(0), this.py(W))
    ctx.lineTo(this.px(0), this.py(-W))
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(this.px(0), this.py(0), COURT.circleRadius * s, 0, Math.PI * 2)
    ctx.stroke()

    for (const dir of [1, -1] ) {
      const base = dir * L
      const hx = dir * HOOP_X
      // The lane, painted.
      const ftX = dir * (L - 5.8)
      ctx.fillStyle = this.laneColor ?? 'rgba(122, 64, 30, 0.35)'
      ctx.fillRect(
        Math.min(this.px(base), this.px(ftX)),
        this.py(COURT.laneHalfWidth),
        Math.abs(this.px(base) - this.px(ftX)),
        2 * COURT.laneHalfWidth * s,
      )
      ctx.strokeRect(
        Math.min(this.px(base), this.px(ftX)),
        this.py(COURT.laneHalfWidth),
        Math.abs(this.px(base) - this.px(ftX)),
        2 * COURT.laneHalfWidth * s,
      )
      ctx.beginPath()
      ctx.arc(this.px(ftX), this.py(0), COURT.circleRadius * s, 0, Math.PI * 2)
      ctx.stroke()

      // The three-point line: two straight runs from the baseline, then the arc.
      const cornerY = COURT.threeCornerY
      const meet = Math.sqrt(COURT.threeRadius ** 2 - cornerY ** 2)
      ctx.beginPath()
      ctx.moveTo(this.px(base), this.py(cornerY))
      ctx.lineTo(this.px(hx - dir * meet), this.py(cornerY))
      const a = Math.asin(cornerY / COURT.threeRadius)
      if (dir === 1) ctx.arc(this.px(hx), this.py(0), COURT.threeRadius * s, Math.PI + a, Math.PI - a, true)
      else ctx.arc(this.px(hx), this.py(0), COURT.threeRadius * s, -a, a, false)
      ctx.lineTo(this.px(base), this.py(-cornerY))
      ctx.stroke()

      this.hoop(ctx, dir)
    }
  }

  hoop(ctx, dir) {
    const s = this.scale
    const bx = dir * (COURT.halfLength - COURT.boardFromBaseline)
    ctx.beginPath()
    ctx.moveTo(this.px(bx), this.py(0.9))
    ctx.lineTo(this.px(bx), this.py(-0.9))
    ctx.lineWidth = Math.max(2, 0.08 * s)
    ctx.stroke()
    ctx.lineWidth = Math.max(1, 0.05 * s)
    ctx.beginPath()
    ctx.arc(this.px(dir * HOOP_X), this.py(0), COURT.rimRadius * s, 0, Math.PI * 2)
    ctx.strokeStyle = '#e8741c'
    ctx.stroke()
    ctx.strokeStyle = '#fff7ea'
  }
}
