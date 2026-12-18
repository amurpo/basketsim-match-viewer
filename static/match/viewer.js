import { direct } from './director.js'
import { CLASSIC_COLORS } from './render/dots.js'
import { PixelRenderer } from './render/pixel.js'
import { playerMoves, runningLines, stat, zero } from './stats.js'
import { Playback } from './playback.js'
import { playerPortrait, preloadPortraits } from './portraits.js'
import { LiveReplay, watchLive } from './live.js'
import { PeriodSounds, periodSounds } from './sounds.js'

// Only the match screen is extracted from web2.0. The server embeds this
// window's initial data. Live updates are HTML fragments from the same page;
// no separate API, router or framework dependencies.
const root = document.querySelector('#match-replay')
const dataNode = document.querySelector('#replay-data')
if (dataNode) {
  try {
    const data = JSON.parse(dataNode.textContent)
    if (root) mount(data)
    else if (data.replay.waiting) {
      const status = document.querySelector('#replay-status')
      watchLive({
        cursor: () => 0,
        receive: ({ replay }) => {
          if (!replay.waiting) location.reload()
          else status.textContent = data.labels.live_starting
        },
        failed: reason => { status.textContent = data.labels[reason === 'session' ? 'live_session' : reason === 'error' ? 'live_error' : 'live_reconnect'] },
      })
    }
  } catch (error) {
    const notice = document.querySelector('#replay-error')
    if (notice) notice.hidden = false
    console.error('Could not initialize the match viewer', error)
  }
}

// How long before the end of the last clip a live court asks for more of the
// possession: well under the shortest step it adds (0.6 s), so that it never
// reaches the edge while there is a possession to play.
const IDLE_LEAD = 0.4

// The screen stays on while the court plays: neither dimmed nor turned off,
// nor the screensaver on a desktop (the user, 2026-12-15: "only in the viewer,
// while it plays"). Called with what playback wants on every frame; it asks
// only when that changes. The browser lets go by itself when the tab is
// hidden, and the next frame that plays asks again; a refused request (a
// phone saving battery) waits for the next Play. Without the API, or outside
// HTTPS, the screen sleeps as it always did.
function screenAwake() {
  let lock = null
  let held = false
  let turn = 0
  return wanted => {
    if (!navigator.wakeLock || wanted === held) return
    held = wanted
    const mine = ++turn
    if (!wanted) {
      lock?.release().catch(() => {})
      lock = null
      return
    }
    navigator.wakeLock.request('screen').then(sentinel => {
      // A Pause before the answer came: this lock is no longer wanted.
      if (mine !== turn) { sentinel.release().catch(() => {}); return }
      lock = sentinel
      sentinel.addEventListener('release', () => { if (mine === turn) { lock = null; held = false } })
    }, () => {})
  }
}

// The report's move marks (movemark in _matchpresentation.gohtml).
const MOVE_ICONS = { injury: '/static/img/injured.gif', fouled_out: '/static/img/pos_down.png', came_on: '/static/img/pos_up.png' }

function mount({ replay, labels }) {
  preloadPortraits(replay)
  const stream = replay.live ? new LiveReplay(replay) : null
  const production = stream ? stream.production : direct(replay)
  if (!production.clips.length && !stream) throw new Error('The replay has no plays')
  const playback = new Playback(production.clips)
  playback.live = !!stream
  playback.playing = !!stream
  if (stream) playback.go(Math.max(0, production.clips.length - 1))
  let following = !!stream
  let networkState = ''
  let stopUpdates = () => {}
  const canvas = document.querySelector('#replay-court')
  // The user, 2026-12-04: the pixel court, after Hoop Land.
  const renderer = new PixelRenderer(canvas, production, replay.players, replay)
  // The home logo arrives after the first frame; a paused court redraws then.
  renderer.repainted = () => { dirty = true }
  // The scoreboard's and the tactics' dots wear each team's jersey.
  for (const side of ['home', 'away']) {
    for (const dot of document.querySelectorAll(`.replay-${side} > .replay-dot, .replay-dot.replay-${side}`)) {
      dot.style.background = renderer.colors[side]
    }
  }
  const stage = document.querySelector('#replay-stage')
  const controls = document.querySelector('#replay-controls')
  const seek = document.querySelector('#replay-seek')
  const count = document.querySelector('#replay-count')
  const feed = document.querySelector('#replay-feed')
  const stats = document.querySelector('#replay-stats')
  const spot = document.querySelector('#replay-spot')
  const idleSpot = [...spot.childNodes].map(node => node.cloneNode(true))
  const playButton = controls.querySelector('[data-action="play"]')
  const soundButton = controls.querySelector('[data-action="sound"]')
  // The user, 2026-12-08: while the match is live the window only follows it.
  // Speed, the bar, the steps and Play / Pause make no sense at the live edge,
  // so only Mute stays; they come back once the match is over, to watch it
  // again. The keys follow them.
  const navigation = [
    controls.querySelector('[data-action="previous"]'), playButton,
    controls.querySelector('[data-action="next"]'), controls.querySelector('.replay-speed'), seek, count,
  ]
  const watchingLive = () => !!stream && replay.live
  function showNavigation() {
    for (const node of navigation) node.hidden = watchingLive()
  }
  const status = document.querySelector('#replay-status')
  const sounds = new PeriodSounds()
  const awake = screenAwake()
  const format = (key, values = {}) => Object.entries(values).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), labels[key] ?? key,
  )
  // The button names what it does, like Play / Pause.
  function showSound() {
    soundButton.textContent = format(sounds.muted ? 'unmute' : 'mute')
    soundButton.setAttribute('aria-pressed', String(sounds.muted))
  }
  showSound()

  // The director's labels describe its picture, never decide a result.
  const fixedLabels = {
    REB: 'label_rebound', TO: 'label_turnover', 'OFF. FOUL': 'label_offensive_foul',
    STL: 'label_steal', STOPPED: 'label_stopped', 'INT. FOUL': 'label_intentional_foul',
    FOUL: 'label_foul', BLK: 'label_block', 'FOULED OUT': 'label_fouled_out',
    INJURED: 'label_injured', SUB: 'label_substitution', FINAL: 'label_final',
    'HALF-TIME': 'label_halftime', WALKOVER: 'label_walkover',
  }
  function localizeClips(from = 0) {
    for (const clip of production.clips.slice(from)) {
      if (fixedLabels[clip.label]) clip.label = format(fixedLabels[clip.label])
      else if (clip.label.includes('AND-ONE')) clip.label = format('label_and_one', { points: clip.label.slice(0, 2) })
      else if (clip.label.startsWith('END OF Q')) clip.label = format('label_quarter_end', { quarter: replay.events[clip.index].quarter })
      else if (clip.label.startsWith('FT ')) clip.label = format('label_free_throws', { shots: clip.label.slice(3) })
    }
  }
  localizeClips()

  function feedLine(event, index) {
    const line = document.createElement('p')
    line.dataset.index = index
    const minute = document.createElement('span')
    minute.className = 'replay-minute'
    minute.textContent = event.minute === null ? '' : `${event.minute}′`
    const text = document.createElement('span')
    // This is loadReportMatch's escaped commentary, not arbitrary player HTML.
    text.innerHTML = event.html
    line.append(minute, text)
    return line
  }
  const lines = replay.events.map(feedLine)

  let visible = -1
  let previousState = ''
  let shownSpot = -1
  let spotUntil = 0
  let last = 0
  let raf = 0
  let dirty = true
  let disposed = false
  seek.max = playback.clips.length - 1
  showNavigation()
  controls.hidden = false

  function resetSpot() {
    shownSpot = -1
    spotUntil = 0
    spot.replaceChildren(...idleSpot.map(node => node.cloneNode(true)))
    spot.classList.remove('replay-spot-active')
  }

  function go(index) {
    following = false
    playback.go(index)
    resetSpot()
    dirty = true
  }

  function refresh() {
    const event = replay.events[playback.index]
    const score = replay.events[playback.upto]
    document.querySelector('#replay-score-home').textContent = score?.homeScore ?? 0
    document.querySelector('#replay-score-away').textContent = score?.awayScore ?? 0
    const quarter = !event ? '' : event.quarter > 4 ? format('overtime') : format('quarter', { quarter: event.quarter })
    document.querySelector('#replay-clock').textContent = !event || event.minute === null ? quarter : `${quarter} · ${event.minute}′`
    playButton.textContent = format(playback.playing ? 'pause' : 'play')
    playButton.setAttribute('aria-pressed', String(playback.playing))
    seek.max = Math.max(0, playback.clips.length - 1)
    seek.value = playback.index
    count.textContent = format(stream && replay.live ? 'live_count' : 'count', { current: playback.clips.length ? playback.index + 1 : 0, total: playback.clips.length })

    const upto = playback.upto
    if (upto !== visible) {
      // Preserve scroll position when somebody is reading earlier commentary.
      const atBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 45
      if (upto < visible || visible < 0) {
        feed.replaceChildren(...lines.slice(0, upto + 1))
      } else {
        feed.append(...lines.slice(visible + 1, upto + 1))
      }
      if (lines[visible]) lines[visible].classList.remove('current')
      if (lines[upto]) lines[upto].classList.add('current')
      if (upto < 0) {
        const empty = document.createElement('p')
        empty.className = 'replay-empty'
        empty.textContent = format(stream ? 'live_waiting' : 'empty_feed')
        feed.replaceChildren(empty)
      }
      if (atBottom || upto < visible) feed.scrollTop = feed.scrollHeight
      visible = upto
    }
    drawStats(runningLines(replay.events, upto))
  }

  function drawStats(running) {
    const fragment = document.createDocumentFragment()
    const columns = ['PTS', '2P', '3P', 'FT', 'TRB', 'AST', 'FO', 'STL', 'TO', 'BLK']
    const court = playback.clip?.onCourt ?? production.opening?.onCourt ?? { home: [], away: [] }
    const onCourt = new Set([...court.home, ...court.away])
    const revealed = new Set(replay.events.slice(0, playback.upto + 1).flatMap(event => [event.p1, event.p2]))
    const moves = playerMoves(replay.events, playback.upto)
    for (const side of ['home', 'away']) {
      const table = document.createElement('table')
      table.className = `replay-box replay-${side}`
      const caption = table.createCaption()
      caption.textContent = replay[side].name
      const header = table.createTHead().insertRow()
      // The narrow first column carries the player's move mark, as in the
      // report's box score (movemark), so the names keep one left edge.
      const markHead = document.createElement('th')
      markHead.className = 'replay-move'
      header.append(markHead)
      for (const [index, label] of [labels.player, ...columns.map(key => labels[`column_${key}`])].entries()) {
        const cell = document.createElement('th')
        cell.scope = 'col'
        cell.textContent = label
        if (!index) cell.className = 'replay-player'
        header.append(cell)
      }
      const body = table.createTBody()
      const ids = [...new Set([...replay.lineup[side].starters, ...replay.lineup[side].bench])].filter(Boolean)
      for (const id of ids) {
        if (stream && !replay.lineup[side].starters.includes(id) && !revealed.has(id)) continue
        const player = replay.players[id]
        const row = body.insertRow()
        if (onCourt.has(id)) {
          row.className = 'replay-on-court'
          row.title = format('on_court')
        }
        const markCell = row.insertCell()
        markCell.className = 'replay-move'
        const move = moves.get(id)
        if (move) {
          const icon = document.createElement('img')
          icon.src = MOVE_ICONS[move]
          icon.width = 12
          icon.height = 12
          icon.alt = icon.title = format(`move_${move}`)
          markCell.append(icon)
        }
        const name = row.insertCell()
        name.className = 'replay-player'
        const link = document.createElement('a')
        link.href = `/players/${id}`
        link.target = '_blank'
        link.rel = 'noopener'
        link.textContent = player?.name ?? `#${id}`
        name.append(link)
        const line = running.players.get(id) ?? zero()
        for (const key of columns) row.insertCell().textContent = stat(line, key)
      }
      const total = table.createTFoot().insertRow()
      total.insertCell().className = 'replay-move'
      const totalName = total.insertCell()
      totalName.className = 'replay-player'
      totalName.textContent = labels.total
      for (const key of columns) total.insertCell().textContent = stat(running.teams[side], key)
      fragment.append(table)
    }
    stats.replaceChildren(fragment)
  }

  function spotlight(now) {
    const clip = playback.clip
    if (!clip) return
    if (playback.local >= clip.highlightAt && shownSpot !== playback.index) {
      shownSpot = playback.index
      const event = replay.events[playback.index]
      const previous = replay.events[playback.index - 1]
      const delta = event.homeScore + event.awayScore - (previous?.homeScore ?? 0) - (previous?.awayScore ?? 0)
      let id = 0
      let side = ''
      let text = ''
      const running = runningLines(replay.events, playback.index)
      if (delta > 0 && event.p1 && event.side1 && event.type !== 37) {
        id = event.p1
        side = event.side1
        text = format('points', { points: delta, total: stat(running.players.get(id) ?? zero(), 'PTS') })
      } else if ([3, 4, 8, 9, 28, 29, 6, 31].includes(event.type) && event.p2 && event.side2) {
        id = event.p2
        side = event.side2
        const key = event.type === 6 ? 'steals' : event.type === 31 ? 'blocks' : 'rebounds'
        const statKey = key === 'steals' ? 'STL' : key === 'blocks' ? 'BLK' : 'TRB'
        text = format(key, { total: stat(running.players.get(id) ?? zero(), statKey) })
      }
      if (id) {
        const player = replay.players[id]
        const mark = player?.shirt || ['', 'PG', 'SG', 'SF', 'PF', 'C'][player?.position] || '·'
        const portrait = playerPortrait(player, replay[side].jersey, CLASSIC_COLORS[side], mark)
        const copy = document.createElement('div')
        const name = document.createElement('strong')
        name.textContent = player?.name ?? `#${id}`
        const team = document.createElement('small')
        team.textContent = replay[side].name
        const line = document.createElement('span')
        line.textContent = text
        copy.append(name, team, line)
        if (event.type === 1 && event.p2) {
          const assist = document.createElement('small')
          assist.textContent = format('assist', { player: replay.players[event.p2]?.name ?? `#${event.p2}` })
          copy.append(assist)
        }
        spot.replaceChildren(portrait, copy)
        spot.classList.add('replay-spot-active')
        spotUntil = now + 4500
      }
    }
    if (spotUntil && now >= spotUntil) {
      spot.replaceChildren(...idleSpot.map(node => node.cloneNode(true)))
      spot.classList.remove('replay-spot-active')
      spotUntil = 0
    }
  }

  function frame(now) {
    if (disposed) return
    const elapsed = last ? Math.min(0.1, (now - last) / 1000) : 0
    last = now
    const wasPlaying = playback.playing
    // Live: before the court gets to the end of the last clip, the possession
    // goes on until the next play is published (director.js, idle), instead
    // of standing still at the edge. Plays published together are drawn at
    // their own pace, without the old catch-up of up to four times: the next
    // wait takes the delay in (the user, 2026-12-08). A hidden tab still jumps
    // to the edge when it comes back.
    if (stream && following && playback.playing && playback.clip && playback.index === playback.clips.length - 1 &&
      playback.local >= playback.clip.dur - IDLE_LEAD && stream.idle() > 0) dirty = true
    // Sound only for what playback reaches by itself: a seek, a step or a jump
    // to the live edge moves playback between frames, before upto is read here.
    const reached = playback.upto
    playback.advance(elapsed)
    awake(playback.playing)
    if (wasPlaying) sounds.play(periodSounds(replay.events, reached, playback.upto, replay.type))
    const state = `${playback.index}:${playback.happened}:${playback.playing}`
    if (state !== previousState || dirty) {
      refresh()
      previousState = state
    }
    if (wasPlaying || dirty) renderer.draw(playback.clip ?? production.opening, playback.local)
    spotlight(now)
    if (stream) {
      const complete = !replay.live && playback.index === playback.clips.length - 1 && playback.local >= playback.clip.dur
      const atEdge = !playback.clip || (playback.index === playback.clips.length - 1 && playback.local >= playback.clip.dur)
      const key = networkState === 'session' ? 'live_session' : networkState === 'error' ? 'live_error' : networkState ? 'live_reconnect'
        : complete ? 'live_finished' : !replay.live ? 'live_finishing'
          : !playback.playing ? 'live_paused' : atEdge ? 'live_waiting' : 'live'
      status.hidden = false
      if (status.textContent !== format(key)) status.textContent = format(key)
      status.dataset.state = key
    }
    dirty = false
    raf = requestAnimationFrame(frame)
  }

  controls.addEventListener('click', event => {
    const action = event.target.closest('[data-action]')?.dataset.action
    if (action === 'previous') go(playback.index - 1)
    if (action === 'next') go(playback.index + 1)
    if (action === 'play') { following = false; playback.toggle() }
    if (action === 'sound') { sounds.toggle(); showSound() }
  })
  seek.addEventListener('input', () => go(Number(seek.value)))
  document.querySelector('#replay-speed').addEventListener('change', event => {
    playback.speed = Number(event.target.value)
  })
  function onKey(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input, select, textarea, button, a, summary, [contenteditable="true"]')) return
    if (watchingLive()) return
    if (event.key === ' ') { following = false; playback.toggle() }
    else if (event.key === 'ArrowLeft') go(playback.index - 1)
    else if (event.key === 'ArrowRight') go(playback.index + 1)
    else return
    event.preventDefault()
  }
  function onVisibility() {
    last = 0
    if (document.hidden) playback.playing = false
    else if (following) goLive()
  }
  // Back on the tab, the court jumps only when plays were published while it
  // was hidden. Already on the last one, it goes on from where it stopped:
  // starting it over again replayed that play and its buzzer (the user,
  // 2026-12-10, at half-time: back from another tab, the last play came again).
  function goLive() {
    following = true
    if (playback.index !== playback.clips.length - 1) {
      playback.go(Math.max(0, playback.clips.length - 1))
      resetSpot()
    }
    playback.playing = true
    dirty = true
  }
  if (stream) {
    stopUpdates = watchLive({
      cursor: () => stream.cursor,
      receive: ({ replay: snapshot, reset }) => {
        if (snapshot.waiting) return
        if (snapshot.pruned) { networkState = 'connection'; stopUpdates(); return }
        if (reset) { stopUpdates(); location.reload(); return }
        const previous = production.clips.length
        stream.update(snapshot)
        localizeClips(previous)
        while (lines.length < replay.events.length) lines.push(feedLine(replay.events[lines.length], lines.length))
        preloadPortraits(replay)
        playback.live = replay.live
        networkState = ''
        dirty = true
        if (!replay.live) {
          stopUpdates()
          showNavigation()
        }
      },
      failed: reason => { networkState = reason },
    })
  }
  document.addEventListener('keydown', onKey)
  document.addEventListener('visibilitychange', onVisibility)
  const resize = () => {
    renderer.resize(Math.max(1, stage.clientWidth))
    dirty = true
  }
  const observer = new ResizeObserver(resize)
  observer.observe(stage)
  window.addEventListener('pagehide', event => {
    playback.playing = false
    last = 0
    sounds.stop()
    awake(false)
    if (event.persisted) return
    disposed = true
    stopUpdates()
    cancelAnimationFrame(raf)
    observer.disconnect()
    document.removeEventListener('keydown', onKey)
    document.removeEventListener('visibilitychange', onVisibility)
  })
  resize()
  raf = requestAnimationFrame(frame)
}
