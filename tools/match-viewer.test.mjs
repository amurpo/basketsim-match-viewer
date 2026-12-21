import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { direct } from '../static/match/director.js'
import { EVENTS, eventInfo } from '../static/match/families.js'
import { attackDir, COURT, hoop } from '../static/match/court.js'
import { Playback } from '../static/match/playback.js'
import { runningLines, stat } from '../static/match/stats.js'
import { LiveReplay } from '../static/match/live.js'
import { sceneAt } from '../static/match/render/poses.js'
import { courtTheme, kits, netSwing, PixelRenderer, pose } from '../static/match/render/pixel.js'
import { periodSounds } from '../static/match/sounds.js'
import { MASCOT_H, MASCOT_PALETTE, MASCOT_W, ownMascot } from '../static/match/art/arena.js'

function fixture(types = [1, 4, 31, 38, 2, 36]) {
  const lineup = {
    home: { starters: [101, 102, 103, 104, 105], bench: [106, 107, 108, 109, 110] },
    away: { starters: [201, 202, 203, 204, 205], bench: [206, 207, 208, 209, 210] },
  }
  const players = Object.fromEntries(Object.values(lineup).flatMap(side =>
    [...side.starters, ...side.bench].map((id, index) => [id, { name: `Player ${id}`, shirt: index + 1, position: index % 5 + 1 }]),
  ))
  return {
    id: 50, home: { id: 11, name: 'Home' }, away: { id: 22, name: 'Away' }, lineup, players,
    tactics: { home: { off: 3, def: 0 }, away: { off: 0, def: 4 } },
    events: types.map((type, index) => {
      let p1 = 101, p2 = 201, side1 = 'home', side2 = 'away'
      if ([1, 3, 8, 29].includes(type)) { p2 = 102; side2 = 'home' }
      if ([33, 38, 39].includes(type)) { p1 = 105; p2 = type === 39 ? 0 : 110; side2 = 'home' }
      if ([34, 35, 36, 37, 40, 41].includes(type)) { p1 = 0; p2 = 0; side1 = ''; side2 = '' }
      if (type === 32) { p1 = 0; p2 = 101; side1 = 'away'; side2 = 'home' }
      return { type, quarter: index % 4 + 1, p1, p2, side1, side2, clock: index * 16, homeScore: 2, awayScore: 0, minute: index + 1, html: 'Original commentary' }
    }),
  }
}

test('every engine event has a finite court animation without changing the match', () => {
  assert.equal(Object.keys(EVENTS).length, 41)
  for (let type = 1; type <= 41; type++) {
    const replay = fixture([type])
    const before = structuredClone(replay)
    const production = direct(replay)
    assert.deepEqual(replay, before, `event ${type} changed its input`)
    assert.equal(production.clips.length, 1)
    const clip = production.clips[0]
    assert.ok(Number.isFinite(clip.dur) && clip.dur > 0, `event ${type} has no duration`)
    assert.ok(clip.outcomeAt >= 0 && clip.outcomeAt <= clip.dur)
    assert.ok(clip.highlightAt >= 0 && clip.highlightAt <= clip.dur)
    assert.equal(clip.tag.type, type)
    assert.equal(clip.tag.family, eventInfo(type).family)
    for (const keys of [...clip.players.values(), clip.ball]) {
      assert.ok(keys.length > 0)
      for (const key of keys) {
        assert.ok([key.t, key.x, key.y].every(Number.isFinite), `event ${type} has an invalid track`)
      }
    }
  }
})

test('the extracted director is deterministic across possessions and substitutions', () => {
  const replay = fixture()
  assert.deepEqual(direct(replay), direct(structuredClone(replay)))
  const clips = direct(replay).clips
  assert.ok(clips[4].onCourt.home.includes(110))
  assert.ok(!clips[4].onCourt.home.includes(105))
  assert.equal(attackDir('home', 1), 1)
  assert.equal(attackDir('away', 1), -1)
  assert.equal(attackDir('home', 3), -1)
  assert.equal(attackDir('home', 5), -1)
})

test('playback reveals the score at the outcome and supports pause, seek, speed and replay', () => {
  const p = new Playback([{ dur: 4, outcomeAt: 2 }, { dur: 2, outcomeAt: 1 }])
  assert.equal(p.upto, -1)
  p.advance(3)
  assert.equal(p.local, 0)
  p.toggle()
  p.advance(1.9)
  assert.equal(p.upto, -1)
  p.advance(0.1)
  assert.equal(p.upto, 0)
  p.toggle()
  p.advance(100)
  assert.equal(p.local, 2)
  p.go(1)
  assert.equal(p.upto, 0)
  p.speed = 4
  p.toggle()
  p.advance(1)
  assert.equal(p.playing, false)
  assert.equal(p.local, 2)
  assert.equal(p.upto, 1)
  p.toggle()
  assert.equal(p.index, 0)
  assert.equal(p.upto, -1)
  p.go(-50)
  assert.equal(p.index, 0)
  p.go(50)
  assert.equal(p.index, 1)
  const empty = new Playback([])
  empty.toggle()
  empty.advance(100)
  assert.equal(empty.playing, false)
})

test('running stats add only the server credits already shown on screen', () => {
  const events = [
    { credits: [{ id: 1, side: 'home', fg2m: 1, fg2a: 1 }, { id: 2, side: 'home', ast: 1 }] },
    { credits: [{ id: 3, side: 'away', ftm: 2, fta: 3 }] },
  ]
  assert.equal(runningLines(events, -1).players.size, 0)
  const first = runningLines(events, 0)
  assert.equal(stat(first.teams.home, 'PTS'), 2)
  assert.equal(stat(first.teams.away, 'PTS'), 0)
  assert.equal(first.players.get(2).ast, 1)
  assert.equal(stat(runningLines(events, 1).teams.away, 'PTS'), 2)
})

test('live events append without rewriting clips or duplicating reconnected history', () => {
  const replay = fixture([1])
  replay.live = true
  replay.events[0].id = 30
  replay.lineup.home.bench.fill(0)
  delete replay.players[110]
  const stream = new LiveReplay(replay)
  const first = structuredClone(stream.production.clips[0])
  const substitution = { id: 10, type: 38, quarter: 1, clock: 16, p1: 105, p2: 110, side1: 'home', side2: 'home', homeScore: 2, awayScore: 0 }
  const lineup = structuredClone(replay.lineup)
  lineup.home.bench[4] = 110
  const update = { id: replay.id, live: true, lineup, players: {110: {name: 'New substitute', position: 5, shirt: 10}}, events: [substitution] }
  stream.update(update)
  stream.update(update)
  assert.deepEqual(stream.production.clips[0], first)
  assert.equal(stream.production.clips.length, 2)
  assert.equal(stream.cursor, 10)
  assert.equal(stream.production.names.get(110), 'New substitute')
  const next = {id: 20, type: 2, quarter: 1, clock: 32, p1: 110, p2: 0, side1: 'home', side2: '', homeScore: 4, awayScore: 0}
  stream.update({...update, events: [substitution, next]})
  assert.equal(stream.production.clips.length, 3)
  assert.ok(stream.production.clips[2].onCourt.home.includes(110))
  assert.ok(!stream.production.clips[2].onCourt.home.includes(105))
  assert.equal(replay.events.length, 3)
  assert.throws(() => stream.update({...update, id: 999}), /another match/)
  assert.throws(() => stream.update({...update, events:[{...next,id:19,clock:0}]}), /out of order/)
})

test('the live court waits at its edge and resumes when a new clip arrives', () => {
  const replay = fixture([])
  replay.live = true
  const stream = new LiveReplay(replay)
  assert.equal(stream.production.opening.players.size, 10)
  const p = new Playback(stream.production.clips)
  p.live = true
  p.playing = true
  p.advance(100)
  assert.equal(p.local, 0)
  const event = {...fixture([1]).events[0],id:1}
  stream.update({id:replay.id,live:true,events:[event]})
  p.advance(100)
  assert.equal(p.local,p.clip.dur)
  assert.equal(p.playing,true)
  p.advance(100)
  assert.equal(p.local,p.clip.dur)
  stream.update({id:replay.id,live:true,events:[{...event,id:2,clock:16}]})
  p.advance(0.01)
  assert.equal(p.index,1)
  assert.ok(p.local < 0.1)
  assert.equal(p.playing,true)
  stream.update({id:replay.id,live:false,events:[]})
  p.live = replay.live
  p.advance(100)
  assert.equal(p.playing,false)
})

const holderOf = clip => [...clip.ball].reverse().find(key => key.holder)?.holder ?? 0
const liveFixture = types => {
  const replay = fixture(types)
  replay.live = true
  replay.events.forEach((event, i) => { event.id = i + 1 })
  return replay
}

// The user, 2026-12-08: the live viewer stood still for half of every match,
// waiting at its edge for the next play. It now goes on with the possession
// that leads to it, and the play starts from there.
test('a live court goes on with the possession until the next play, and the play starts from it', () => {
  const replay = liveFixture([1])
  const stream = new LiveReplay(replay)
  const production = stream.production
  const made = production.clips[0]
  const shown = made.dur
  const first = stream.idle()
  assert.ok(first > 0, 'after a score the other team takes the ball up')
  const grown = production.clips[0]
  assert.notEqual(grown, made)
  assert.equal(grown.dur, shown + first)
  assert.equal(grown.idled, 1)
  // What the clip showed up to its old end is unchanged, and nobody jumps there.
  for (const [id, keys] of made.players) {
    const track = grown.players.get(id)
    assert.deepEqual(track.slice(0, keys.length), keys)
    const end = keys.at(-1), next = track[keys.length]
    if (next) assert.ok(Math.hypot(next.x - end.x, next.y - end.y) < 1e-9, `player ${id} jumps when the possession goes on`)
  }
  assert.deepEqual(grown.ball.slice(0, made.ball.length), made.ball)
  for (const keys of [...grown.players.values(), grown.ball]) {
    for (let i = 1; i < keys.length; i++) assert.ok(keys[i].t >= keys[i - 1].t, 'a track goes back in time')
    for (const key of keys) assert.ok([key.t, key.x, key.y].every(Number.isFinite))
  }
  assert.equal(production.side.get(holderOf(grown)), 'away', 'the team scored on has the ball')
  const second = stream.idle()
  assert.ok(second > 0, 'the ball goes round the perimeter')
  assert.equal(production.clips[0].dur, shown + first + second)
  assert.equal(production.side.get(holderOf(production.clips[0])), 'away')

  // The next play, an away two: straight to its action, from where the
  // possession got to. Without the idle it brings the ball up itself.
  const before = production.clips[0]
  const next = { id: 2, type: 2, quarter: 1, clock: 40, p1: 201, p2: 0, side1: 'away', side2: '', homeScore: 2, awayScore: 2 }
  stream.update({ id: replay.id, live: true, events: [next] })
  const play = production.clips[1]
  assert.equal(play.tag.params.start, undefined)
  assert.equal(play.tag.params.probe, undefined)
  for (const [id, keys] of before.players) {
    const end = keys.at(-1), start = play.players.get(id)?.[0]
    if (start) assert.ok(Math.hypot(start.x - end.x, start.y - end.y) < 1e-9, `player ${id} jumps into the next play`)
  }
  const plain = new LiveReplay(liveFixture([1]))
  plain.update({ id: replay.id, live: true, events: [next] })
  assert.equal(plain.production.clips[1].tag.params.start, 'inbound after a score')
})

test('a live court waits when the ball is dead or the match is over', () => {
  // A shooting foul, an intentional foul, a quarter's end, the final, a note.
  for (const type of [10, 30, 34, 36, 40]) {
    assert.equal(new LiveReplay(liveFixture([type])).idle(), 0, `event ${type}`)
  }
  // A substitution leaves the ball where it was: after a score, the other team's.
  const subbed = new LiveReplay(liveFixture([1, 38]))
  assert.ok(subbed.idle() > 0)
  assert.equal(subbed.production.side.get(holderOf(subbed.production.clips[1])), 'away')
  const replay = liveFixture([1])
  const over = new LiveReplay(replay)
  replay.live = false
  assert.equal(over.idle(), 0)
})

test('the viewer remains browser JavaScript with no separate frontend service dependencies', () => {
  for (const file of ['viewer', 'director', 'agents', 'court', 'families', 'playback', 'stats', 'portraits', 'live', 'render/dots', 'render/poses', 'render/pixel', 'art/sprites', 'art/arena']) {
    const source = readFileSync(new URL(`../static/match/${file}.js`, import.meta.url), 'utf8')
    assert.doesNotMatch(source, /\bXMLHttpRequest\b|\bWebSocket\b|from ['"](?:vue|primevue|.*\/api\/)/)
    assert.doesNotMatch(source, /import type|export interface|from ['"][^'"]+\.ts['"]/)
  }
})

test('player poses support every event and seeking without changing published tracks', () => {
  for (let type = 1; type <= 41; type++) {
    const production = direct(fixture([type]))
    const clip = production.clips[0]
    const before = structuredClone(clip)
    for (const t of [0, clip.dur * 0.25, clip.dur * 0.5, clip.dur * 0.75, clip.dur]) {
      const frame = sceneAt(clip, t, production.side)
      for (const p of frame.players) {
        assert.ok([p.x, p.y, p.angle, p.stride, p.jump, p.reach].every(Number.isFinite), `event ${type}: invalid pose`)
        assert.ok(p.jump >= 0 && p.jump <= 0.45, `event ${type}: invalid jump`)
      }
      sceneAt(clip, clip.dur, production.side)
      sceneAt(clip, 0, production.side)
      assert.deepEqual(sceneAt(clip, t, production.side), frame, `event ${type}: seeking changed the pose`)
    }
    assert.deepEqual(clip, before, `event ${type}: a pose rewrote the published clip`)
  }
})

test('a player stops stepping when stationary and raises both hands to shoot', () => {
  const production = direct(fixture([2]))
  const clip = production.clips[0]
  let shot = false
  for (let t = 0; t <= clip.dur; t += 0.05) {
    const frame = sceneAt(clip, t, production.side)
    if (frame.players.some(p => p.id === 101 && p.action === 'shoot' && p.reach > 0.9 && p.jump > 0.2)) shot = true
  }
  assert.ok(shot, 'the scorer never prepared and released a jump shot')
  const still = { players: new Map([[101, [{ t: 0, x: 0, y: 0 }, { t: 3, x: 0, y: 0 }]]]),
    ball: [{ t: 0, x: 0.25, y: 0.2, z: 1, arc: 0, holder: 101 }, { t: 3, x: 0.25, y: 0.2, z: 1, arc: 0, holder: 101 }],
    p1: 101, p2: 0 }
  for (const t of [0, 1, 2, 3]) {
    const frame = sceneAt(still, t, production.side)
    assert.equal(frame.players[0].stride, 0)
    assert.equal(frame.players[0].bob, 0)
    assert.equal(frame.players[0].action, 'dribble')
    assert.equal(frame.ball.holder, 101)
  }
})

test('the rendered ball leaves and reaches the hand without a position jump', () => {
  const production = direct(fixture([1]))
  const clip = production.clips[0]
  // Only where the ball goes, without a canvas: the pixel renderer's own
  // projection, from the centre of the court.
  const renderer = Object.assign(Object.create(PixelRenderer.prototype), { cx: 0, camPx: 0, oy: 0 })
  const position = t => renderer.ballPoint(sceneAt(clip, t, production.side), t)
  let checked = 0
  for (let i = 1; i < clip.ball.length; i++) {
    const a = clip.ball[i - 1], b = clip.ball[i]
    if (!!a.holder === !!b.holder || b.t <= a.t) continue
    const time = a.holder ? a.t : b.t
    if (time <= 0 || time >= clip.dur) continue
    const before = position(time - 0.00001), after = position(time + 0.00001)
    assert.ok(Math.hypot(before.x - after.x, before.y - after.y) < 1, `ball jumped at ${time}`)
    checked++
  }
  assert.ok(checked >= 3, 'the assisted basket did not exercise release and catch transitions')
})

// One signal at every period end, the last one too, as the game clock's is
// under the rules; the competition picks which (the user, 2026-12-15).
test('every period ends with one signal, the horn in the big competitions and the buzzer elsewhere', () => {
  const events = fixture([1, 34, 2, 35, 4, 34, 1, 36]).events
  for (const [type, file] of [[1, 'buzz'], [2, 'buzz'], [3, 'buzz'], [4, 'horn'], [5, 'buzz'], [6, 'horn'], [7, 'horn'], [18, 'buzz'], [19, 'buzz'], [undefined, 'buzz']]) {
    assert.deepEqual(periodSounds(events, -1, events.length - 1, type).map(sound => sound.file), [file, file, file, file], `type ${type}`)
    assert.deepEqual(periodSounds(events, 6, 7, type), [{ file, volume: 1 }], `type ${type}: the end of the game`)
  }
  // Events already reached, or not reached yet, sound nothing.
  assert.deepEqual(periodSounds(events, 1, 2, 4), [])
  assert.deepEqual(periodSounds(events, 3, 3, 4), [])
})

// Where the shooter stands when the ball leaves his hands: the last moment it
// is at his hands before it reaches the ring.
function shotFrom(production, event, clip) {
  const rim = hoop(attackDir(event.side1, event.quarter))
  const shooter = t => sceneAt(clip, t, production.side).players.find(player => player.id === event.p1)
  const arrives = clip.ball.findIndex(key => Math.hypot(key.x - rim.x, key.y - rim.y) < 0.35 && key.z > 2.5)
  let from = null
  for (const key of clip.ball.slice(0, arrives)) {
    const p = shooter(key.t)
    if (Math.hypot(key.x - p.x, key.y - p.y) < 0.7) from = p
  }
  assert.ok(from, `the type ${event.type} play has no shot`)
  return { ...from, rim, distance: Math.hypot(from.x - rim.x, from.y - rim.y) }
}

test('a two goes up inside the three-point line and a three from outside it', () => {
  const threes = [7, 8, 9, 13]
  const replay = fixture(Array.from({ length: 160 }, (_, i) => [7, 1, 9, 2, 13, 4, 8, 12, 3, 7][i % 10]))
  const production = direct(replay)
  production.clips.forEach((clip, i) => {
    const event = replay.events[i]
    const from = shotFrom(production, event, clip)
    const back = (from.x - from.rim.x) * -Math.sign(from.rim.x)
    const outside = back <= Math.sqrt(6.75 ** 2 - 6.6 ** 2) ? Math.abs(from.y) >= 6.6 : from.distance >= 6.75
    assert.equal(outside, threes.includes(event.type), `event ${i} (type ${event.type}) went up ${from.distance.toFixed(2)} m from the ring`)
  })
})

test('a two goes up where its commentary line says', () => {
  // 15 "only has to lay it in", 132 "finishes despite the foul": at the rim.
  // 25 "rises over the defence and knocks it down", 40 "a difficult shot from
  // the left angle": a jumper.
  const lines = [[1, 15, 'rim'], [2, 25, 'mid'], [4, 40, 'mid'], [12, 132, 'rim']]
  const replay = fixture(Array.from({ length: 48 }, (_, i) => lines[i % 4][0]))
  replay.events.forEach((event, i) => { event.desc = lines[i % 4][1] })
  const production = direct(replay)
  production.clips.forEach((clip, i) => {
    const event = replay.events[i]
    const { distance } = shotFrom(production, event, clip)
    const rim = lines[i % 4][2] === 'rim'
    assert.ok(rim ? distance < 2.2 : distance > 2.5, `line ${event.desc} went up ${distance.toFixed(2)} m from the ring`)
  })
})

test('a quarter ends with the ball on the scorers\' table, and the next one starts with a throw-in opposite it', () => {
  // An offensive rebound, the end of the quarter, then the putback: the
  // engine carries the possession over the break (match 16557, Grima).
  // Whoever has the ball leaves it on the table for the break, instead of
  // dribbling it at the bench (the user, 2026-12-14: "when the game
  // restarted after half-time the player stayed dribbling"), and the new
  // quarter is thrown in at the centre line extended, on the far side.
  const replay = fixture([3, 34, 27])
  const production = direct(replay)
  const [, period, putback] = production.clips
  const resting = sceneAt(period, period.dur, production.side).ball
  assert.equal(resting.holder, 0, 'a player still had the ball at the end of the break')
  assert.ok(resting.y < -COURT.halfWidth && Math.abs(resting.x) < 2, `the ball rested at ${resting.x.toFixed(1)}, ${resting.y.toFixed(1)}, not on the scorers' table`)
  let t = 0
  while (t < putback.dur && !sceneAt(putback, t, production.side).ball.holder) t += 0.05
  const first = sceneAt(putback, t, production.side)
  const inbounder = first.players.find(player => player.id === first.ball.holder)
  assert.ok(inbounder.y > COURT.halfWidth && Math.abs(inbounder.x) < 0.5, `the quarter started with the ball at ${inbounder.x.toFixed(1)}, ${inbounder.y.toFixed(1)}`)
  const scene = sceneAt(putback, putback.outcomeAt, production.side)
  const benched = scene.players.filter(player => player.y < -COURT.halfWidth + 1.2)
  assert.deepEqual(benched.map(player => player.id), [], 'players were still at the bench when the putback went up')
})

test('the home court wears its club\'s colours and players stay visible in the paint', () => {
  const apart = (a, b) => Math.hypot(...[0, 1, 2].map(i => parseInt(a.slice(1 + i * 2, 3 + i * 2), 16) - parseInt(b.slice(1 + i * 2, 3 + i * 2), 16)))
  const shirts = (home, away) => ({ home: { jersey: { colors: home } }, away: { jersey: { colors: away } } })
  for (const replay of [{}, shirts(['#ffffff', '#1a1a1a'], ['#c8102e']), shirts(['#1f2a44', '#c9a227'], ['#c9a227', '#ffffff']),
    shirts(['#2e7d32'], ['#388e3c', '#000000']), shirts(['#f5d000', '#0033a0'], ['#0033a0'])]) {
    const kit = kits(replay)
    const theme = courtTheme(kit)
    assert.equal(theme.apron, kit.home.jersey)
    for (const side of ['home', 'away']) assert.ok(apart(theme.paint, kit[side].jersey) >= 70, `the paint ${theme.paint} hides the ${side} jersey ${kit[side].jersey}`)
    assert.ok(apart(theme.line, theme.paint) >= 60, `the lines ${theme.line} vanish on the paint ${theme.paint}`)
  }
})

test('a made shot swings the net of the basket it went through, and only then', () => {
  // Made twos and threes, a putback, both fast-break baskets and free throws
  // 2 of 3; then misses, a block and free throws 0 of 2, which move no net.
  const made = { 1: 1, 2: 1, 7: 1, 12: 1, 13: 1, 23: 1, 24: 1, 27: 1, 14: 2, 18: 2, 21: 1 }
  const types = [1, 2, 7, 12, 13, 23, 24, 27, 14, 18, 21, 4, 9, 28, 31, 16, 22, 5]
  const replay = fixture(types)
  const production = direct(replay)
  production.clips.forEach((clip, i) => {
    const type = replay.events[i].type
    if (!made[type]) {
      assert.equal(clip.swish, null, `event ${type} moved a net with no basket`)
      return
    }
    assert.equal(clip.swish.at.length, made[type], `event ${type}: wrong number of swishes`)
    for (const at of clip.swish.at) {
      assert.ok(at > 0 && at < clip.dur, `event ${type}: swish outside the clip`)
      const ball = sceneAt(clip, at, production.side).ball
      assert.ok(Math.hypot(ball.x - hoop(clip.swish.dir).x, ball.y) < 0.3, `event ${type}: the ball is not at that basket`)
      assert.equal(netSwing(clip, at - 0.01, clip.swish.dir), 0)
      assert.ok(netSwing(clip, at + 0.12, clip.swish.dir) > 0.6, `event ${type}: the net did not stretch`)
      assert.equal(netSwing(clip, at + 0.12, -clip.swish.dir), 0, `event ${type}: the other net moved`)
      assert.ok(Math.abs(netSwing(clip, at + 0.6, clip.swish.dir)) < 1e-9, `event ${type}: the net did not settle`)
    }
  })
  // It springs back past rest before settling, and stays slight.
  const clip = production.clips[0]
  const swing = t => netSwing(clip, clip.swish.at[0] + t, clip.swish.dir)
  const samples = Array.from({ length: 60 }, (_, k) => swing(k / 100))
  assert.ok(Math.min(...samples) < 0 && Math.min(...samples) > -0.5)
  assert.ok(Math.max(...samples) <= 1)
})

test('a dunk goes up in the dunker\'s hand, higher than a jump shot, and through the ring', () => {
  // 7 "gets an easy dunk"; 15 "only has to lay it in" stays a lay-up. Match
  // 57 had a dunk whose top fell between two 10 Hz keys (read as a pass), and
  // 50, 54 and 55 dunkers who turned in the air (the ball changed hands).
  const renderer = Object.assign(Object.create(PixelRenderer.prototype), { cx: 0, camPx: 0, oy: 0 })
  for (const id of [50, 54, 55, 57]) {
    const replay = { ...fixture(Array.from({ length: 40 }, () => 1)), id }
    replay.events.forEach((event, i) => {
      event.desc = i % 3 === 2 ? 15 : 7
      if (i % 2) Object.assign(event, { p1: 201, p2: 202, side1: 'away', side2: 'away' })
    })
    const production = direct(replay)
    production.clips.forEach((clip, i) => {
      const event = replay.events[i]
      if (event.desc === 15) {
        assert.equal(clip.dunk, null, 'a lay-up became a dunk')
        return
      }
      const { dunk } = clip
      assert.equal(dunk?.id, event.p1, `match ${id} clip ${i} has no dunk`)
      assert.ok(dunk.at - dunk.up > 0.3 && clip.swish.at.includes(dunk.at), `clip ${i}: the dunk is not a basket`)
      assert.ok(shotFrom(production, event, clip).distance < 0.8, `clip ${i}: dunked from too far`)
      const scene = t => sceneAt(clip, t, production.side)
      const dunker = t => scene(t).players.find(p => p.id === dunk.id)
      // In his hand on the way up, arms up, higher than a jump shot's 0.42.
      for (const t of [dunk.up + 0.1, dunk.up + 0.25]) {
        const hand = renderer.hand(dunker(t), t)
        const ball = renderer.ballPoint(scene(t), t)
        assert.ok(Math.hypot(hand.x - ball.x, hand.y - ball.y) < 1, `clip ${i}: the ball left his hand at ${t}`)
        assert.equal(pose(dunker(t)).upper, 'up')
      }
      let top = 0
      for (let t = dunk.up; t <= dunk.at; t += 0.02) top = Math.max(top, dunker(t).jump)
      assert.ok(top > 0.6, `clip ${i}: the dunker jumped only ${top.toFixed(2)}`)
      // The drawn ball never jumps, from the take-off to the net. (Raising the
      // arms after the catch moves the held ball over the head in one frame, as
      // it does before every shot: the hand has no in-between.)
      let last = null
      for (let t = dunk.up; t <= dunk.at + 0.3; t += 1 / 60) {
        const at = renderer.ballPoint(scene(t), t)
        if (last) assert.ok(Math.hypot(at.x - last.x, at.y - last.y) < 4, `match ${id} clip ${i}: the ball jumped at ${t.toFixed(2)}`)
        last = at
      }
    })
  }
})

// Every free throw goes up with the players already set: the shooter on the
// line and everybody else standing still in the lane or behind the arc. The
// user, 2026-12-06: "on fouls and free throws in the viewer the players do
// not line up, and the shooter shoots before they are set".
test('a free throw goes up only once everybody is set', () => {
  const wrong = []
  const check = (ok, message) => { if (!ok) wrong.push(message) }
  const plays = [[1, 10, 14], [2, 11, 17], [5, 10, 16], [23, 30, 15], [3, 12, 21], [9, 11, 20], [27, 10, 15], [4, 13, 22],
    [6, 10, 14], [8, 11, 19], [24, 30, 16], [25, 30, 14], [26, 10, 15], [31, 11, 18], [7, 30, 20], [1, 4, 30, 17]]
  for (const types of plays) {
    const replay = fixture(types)
    // The foul and its free throws in one quarter, as in a real match: the
    // fixture's rotating quarters would send the teams the other way.
    for (const e of replay.events) e.quarter = 1
    const production = direct(replay)
    const index = replay.events.length - 1
    const event = replay.events[index]
    const clip = production.clips[index]
    const at = (t) => new Map(sceneAt(clip, t, production.side).players.map(p => [p.id, p]))
    const rim = hoop(attackDir(event.side1, event.quarter))
    // The moments the shooter lets the ball go towards the ring.
    const releases = []
    for (let k = 1; k < clip.ball.length; k++) {
      const prev = clip.ball[k - 1], key = clip.ball[k]
      if (prev.holder === event.p1 && key.holder === 0 &&
        Math.hypot(key.x - rim.x, key.y - rim.y) < Math.hypot(prev.x - rim.x, prev.y - rim.y)) releases.push(prev.t)
    }
    const shots = { 14: 2, 15: 2, 16: 2, 17: 3, 18: 3, 19: 3, 20: 3, 21: 1, 22: 1 }[event.type]
    check(releases.length === shots, `${types}: ${releases.length} releases, want ${shots}`)
    if (!releases.length) continue
    const onCourt = [...clip.onCourt.home, ...clip.onCourt.away].filter(Boolean)
    const first = at(releases[0])
    for (const t of releases) {
      const now = at(t), before = at(t - 0.3)
      for (const id of onCourt) {
        const p = now.get(id), q = before.get(id), f = first.get(id)
        const speed = Math.hypot(p.x - q.x, p.y - q.y) / 0.3
        check(speed < 0.3, `${types}: player ${id} still moving at ${speed.toFixed(2)} m/s as shot ${releases.indexOf(t) + 1} goes up`)
        check(Math.hypot(p.x - f.x, p.y - f.y) < 0.25, `${types}: player ${id} left his spot between the shots`)
      }
    }
    const shooter = first.get(event.p1)
    const line = Math.abs(Math.abs(shooter.x - rim.x) - COURT.freeThrow)
    check(line < 0.3 && Math.abs(shooter.y - rim.y) < 0.3, `${types}: the shooter is ${line.toFixed(2)} m off the line`)
  }
  assert.deepEqual(wrong, [])
})

// The user, 2026-12-15, on match 16463 ("Jiménez rejects Ruiz at the rim!")
// and match 7393 ("Great anticipation by Vega"): the blocks and the steals
// were slightly out of line. The blocked shot flew from the shooter's hands
// straight to where it landed, past the blocker's, who was still running to
// his spot in the air and turned round on the way up; the stolen pass flew to
// the middle of the lane and waited there for the stealer.
test('a blocked shot goes into the blocker\'s raised hand at the top of his jump', () => {
  const renderer = Object.assign(Object.create(PixelRenderer.prototype), { cx: 0, camPx: 0, oy: 0 })
  for (const id of [50, 51, 52, 53, 54, 55]) {
    const production = direct({ ...fixture([31]), id })
    const clip = production.clips[0]
    const { block } = clip
    assert.deepEqual([block?.shooter, block?.blocker], [101, 201], `match ${id} has no block`)
    assert.equal(block.at, clip.outcomeAt)
    const scene = t => sceneAt(clip, t, production.side)
    const blocker = t => scene(t).players.find(p => p.id === block.blocker)
    const top = blocker(block.at)
    assert.ok(top.jump > 0.44 && pose(top).upper === 'one', `match ${id}: not at the top of his jump`)
    const hand = renderer.hand(top, block.at)
    const ball = renderer.ballPoint(scene(block.at), block.at)
    assert.ok(Math.hypot(hand.x - ball.x, hand.y - ball.y) < 1, `match ${id}: the ball missed his hand`)
    // He goes up and comes down where he stands, facing the shooter.
    const views = new Set()
    for (let t = block.at - 0.28; t <= block.at + 0.28; t += 0.02) views.add(`${pose(blocker(t)).dir} ${pose(blocker(t)).flip}`)
    assert.equal(views.size, 1, `match ${id}: he turned in the air (${[...views]})`)
    const up = blocker(block.at - 0.28), down = blocker(block.at + 0.28)
    assert.ok(Math.hypot(up.x - down.x, up.y - down.y) < 0.15, `match ${id}: he moved in the air`)
    // The drawn ball never jumps, from the shooter's hands to the floor: a
    // frame at 60 Hz moves it up to 4 px at a pass's speed, a jump is more.
    let last = null
    for (let t = block.release - 0.05; t <= block.at + 0.4; t += 1 / 60) {
      const at = renderer.ballPoint(scene(t), t)
      if (last) assert.ok(Math.hypot(at.x - last.x, at.y - last.y) < 7, `match ${id}: the ball jumped at ${t.toFixed(2)}`)
      last = at
    }
    // And it ends on the floor: in match 16463 it stopped in the air at
    // waist height, far from everybody.
    const end = scene(clip.dur).ball
    assert.ok(!end.holder && end.z < 0.25, `match ${id}: the ball hangs ${end.z.toFixed(2)} m up`)
  }
})

test('a blocked shot goes out of bounds, and the attack throws it in where it went out', () => {
  // The engine gives the ball back to the attack after a block, with no
  // rebound: the defence sent it out. It used to come down on the court and
  // lie there (the user, 2026-12-21: "with blocks the ball sometimes stays on
  // the court and it looks bad").
  const lines = new Set()
  const boardX = COURT.halfLength - COURT.boardFromBaseline
  for (let id = 50; id < 110; id++) {
    for (const quarter of [1, 3]) {
      const replay = { ...fixture([31, 2]), id }
      replay.events = replay.events.map(event => ({ ...event, quarter, p1: 101, side1: 'home' }))
      const production = direct(replay)
      const [blocked, play] = production.clips
      const dir = attackDir('home', quarter)
      const scene = (clip, t) => sceneAt(clip, t, production.side)
      const end = scene(blocked, blocked.dur).ball
      assert.ok(Math.abs(end.x) > COURT.halfLength || Math.abs(end.y) > COURT.halfWidth,
        `match ${id}, Q${quarter}: the ball lies on the court at ${end.x.toFixed(1)}, ${end.y.toFixed(1)}`)
      // Never through the backboard on its way out.
      for (let t = blocked.block.at; t <= blocked.dur; t += 0.005) {
        const b = scene(blocked, t).ball
        assert.ok(!(Math.abs(b.x * dir - boardX) < 0.03 && Math.abs(b.y) < 1), `match ${id}, Q${quarter}: the ball went through the board`)
      }
      // The next play starts with the attack's throw-in from that line, in
      // its frontcourt, and never from behind the backboard.
      const start = play.tag.params.start
      const endLine = blocked.tag.params.out.includes('end line')
      lines.add(endLine)
      assert.equal(start, endLine ? 'baseline throw-in after the block' : 'sideline throw-in after the block')
      // Where the inbounder is as he passes it in: he gets it stepping onto
      // the line, as on every throw-in.
      let inbound = null
      for (let t = 0; t < play.dur; t += 0.02) {
        const s = scene(play, t)
        if (inbound && s.ball.holder !== inbound.id) break
        if (s.ball.holder) inbound = s.players.find(p => p.id === s.ball.holder)
      }
      assert.equal(production.side.get(inbound.id), 'home', `match ${id}, Q${quarter}: the other team threw it in`)
      assert.ok(inbound.x * dir > 0, `match ${id}, Q${quarter}: thrown in from the backcourt`)
      if (endLine) {
        assert.ok(inbound.x * dir > COURT.halfLength - 0.1 && Math.abs(inbound.y) >= 1.15, `match ${id}, Q${quarter}: not on the end line beside the board`)
      } else {
        assert.ok(Math.abs(inbound.y) > COURT.halfWidth - 0.1, `match ${id}, Q${quarter}: not on the sideline`)
      }
    }
  }
  assert.equal(lines.size, 2, 'the ball always goes out over the same line')
  // A live court throws it in as soon as the block is drawn.
  const stream = new LiveReplay(liveFixture([31]))
  assert.ok(stream.idle() > 0)
  assert.equal(stream.production.side.get(holderOf(stream.production.clips[0])), 'home', 'the attack keeps the ball')
})

test('a stolen pass ends in the stealer\'s hands, on the passing lane', () => {
  const renderer = Object.assign(Object.create(PixelRenderer.prototype), { cx: 0, camPx: 0, oy: 0 })
  for (const id of [50, 51, 52, 53, 54, 55]) {
    const production = direct({ ...fixture([6]), id })
    const clip = production.clips[0]
    const scene = t => sceneAt(clip, t, production.side)
    // He is where the pass was cut out when it reaches him.
    const stealer = scene(clip.outcomeAt).players.find(p => p.id === 201)
    assert.ok(Math.hypot(stealer.x - clip.labelAt.x, stealer.y - clip.labelAt.y) < 0.2, `match ${id}: he was not in the lane`)
    // The pass flies straight into his hands, without stopping on the way.
    const caught = clip.ball.find(key => key.holder === 201)
    assert.ok(caught && caught.t - clip.outcomeAt < 0.15, `match ${id}: the ball waited for him`)
    let last = null
    for (let t = clip.outcomeAt - 0.4; t <= caught.t + 0.1; t += 1 / 60) {
      const at = renderer.ballPoint(scene(t), t)
      if (last) assert.ok(Math.hypot(at.x - last.x, at.y - last.y) < 7, `match ${id}: the ball jumped at ${t.toFixed(2)}`)
      last = at
    }
  }
})

test('a fast break is defended to the end', () => {
  // The defence that lost the ball chases the play back to its own ring and
  // keeps on it until the shot (the user, 2026-12-17: "in every play the
  // players should defend to the end, not run off and leave the defence or
  // the play"). It used to be sent to spots drawn at random and stood there
  // while the runner scored alone.
  for (const id of [50, 51, 52, 53, 54, 55, 56, 57]) {
    const replay = { ...fixture([6, 23]), id }
    replay.events[1] = { ...replay.events[1], quarter: 1, p1: 201, p2: 0, side1: 'away', side2: '' }
    const production = direct(replay)
    const clip = production.clips[1]
    const defenders = t => sceneAt(clip, t, production.side).players.filter(p => [101, 102, 103, 104, 105].includes(p.id))
    const runner = sceneAt(clip, clip.outcomeAt, production.side).players.find(p => p.id === 201)
    const atShot = defenders(clip.outcomeAt)
    const nearest = Math.min(...atShot.map(p => Math.hypot(p.x - runner.x, p.y - runner.y)))
    assert.ok(nearest < 2, `match ${id}: nobody is on the runner, the nearest is ${nearest.toFixed(1)} m away`)
    const before = defenders(clip.outcomeAt - 0.5)
    for (const p of atShot) {
      const q = before.find(d => d.id === p.id)
      assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > 1, `match ${id}: ${p.id} stood still as the runner went up`)
    }
  }
})

test('the attack comes up the floor with the ball against a half-court trap', () => {
  // The user, 2026-12-20: "the players constantly stay behind when plays
  // start, that should never happen". Against the trap (defence 6) the
  // handler's team-mates stood where the possession found them until the
  // trap was over: the ball crossed midcourt with a forward still under the
  // other ring.
  const starts = {
    // After a score: an inbound from under the basket scored on.
    score: [{ type: 2, p1: 201, p2: 0, side1: 'away', side2: '' }, { type: 4, p1: 101, p2: 201, side1: 'home', side2: 'away' }],
    // After a defensive rebound: an outlet pass.
    rebound: [{ type: 4, p1: 201, p2: 101, side1: 'away', side2: 'home' }, { type: 4, p1: 101, p2: 201, side1: 'home', side2: 'away' }],
  }
  for (const [start, rows] of Object.entries(starts)) {
    for (const id of [50, 51, 52, 53, 54, 55, 56, 57]) {
      const replay = { ...fixture([2, 4]), id, tactics: { home: { off: 0, def: 0 }, away: { off: 0, def: 6 } } }
      replay.events = replay.events.map((event, k) => ({ ...event, ...rows[k], quarter: 1 }))
      const production = direct(replay)
      const clip = production.clips[1]
      const dir = attackDir('home', 1)
      let crossed = false
      for (let t = 0.1; t <= clip.outcomeAt && !crossed; t += 0.1) {
        const scene = sceneAt(clip, t, production.side)
        const holder = scene.players.find(p => p.id === scene.ball.holder)
        if (!holder || production.side.get(holder.id) !== 'home' || holder.x * dir < 0) continue
        crossed = true
        for (const p of scene.players) {
          if (p.id === holder.id || !clip.onCourt.home.includes(p.id)) continue
          assert.ok(p.x * dir > -4, `${start}, match ${id}: ${p.id} is ${(-p.x * dir).toFixed(1)} m into his own half as the ball crosses midcourt`)
        }
      }
      assert.ok(crossed, `${start}, match ${id}: the ball never crossed midcourt`)
    }
  }
})

test('a club\'s own mascot is drawn only when it is a whole grid of known keys', () => {
  const keys = ['.', 'j', 'J', 't', ...Object.keys(MASCOT_PALETTE)].join('')
  const rows = Array.from({ length: MASCOT_H }, (_, y) => Array.from({ length: MASCOT_W }, (_, x) => keys[(x + y) % keys.length]).join(''))
  assert.equal(ownMascot(rows), rows)
  assert.equal(ownMascot(undefined), null, 'no mascot: the bear')
  assert.equal(ownMascot(rows.slice(1)), null, 'a row short')
  assert.equal(ownMascot([...rows.slice(1), rows[0].slice(1)]), null, 'a pixel short')
  assert.equal(ownMascot([...rows.slice(1), '#' + rows[0].slice(1)]), null, 'a key with no colour')
  assert.equal(ownMascot(rows.map(row => [...row])), null, 'rows that are not strings')
})
