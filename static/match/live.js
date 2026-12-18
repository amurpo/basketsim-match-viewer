import { createDirector } from './director.js'

// A live match is an ordered prefix of the story, never the full future game.
// This controller only appends published events; earlier clips stay unchanged.
export class LiveReplay {
  constructor(replay) {
    this.replay = replay
    this.production = createDirector(replay)
    this.seen = new Set()
    const events = replay.events
    replay.events = []
    this.append(events)
  }

  get cursor() { return this.replay.events.at(-1)?.id ?? 0 }

  append(events) {
    for (const event of events) {
      if (this.seen.has(event.id)) continue
      if (!Number.isSafeInteger(event.id) || event.id <= 0) throw new Error('Invalid live event ID')
      const previous = this.replay.events.at(-1)
      if (previous && (event.clock < previous.clock || (event.clock === previous.clock && event.id < previous.id))) {
        throw new Error('Live events are out of order')
      }
      // The replay's 0.5 fallback scale is causal: it uses only the preceding
      // published gap. Never renormalize old clips against a growing history.
      // When the court has been idling (idle below), that possession already
      // spent the gap moving the ball: the play goes straight to its action.
      const gap = previous ? Math.max(0, event.clock - previous.clock) : 0
      const idled = this.production.clips.at(-1)?.idled > 0
      const budget = idled || gap >= 120 ? 0 : Math.min(24, gap * 0.5)
      this.production.append(event, budget)
      this.replay.events.push(event)
      this.seen.add(event.id)
    }
  }

  // While the match is live and the next play is not published, the last
  // clip goes on with the possession that leads to it (director.js, idle).
  // Returns the seconds added; 0 when the ball is dead or the match is over.
  idle() {
    return this.replay.live ? this.production.idle() : 0
  }

  update(snapshot) {
    if (snapshot.id !== this.replay.id) throw new Error('The live update belongs to another match')
    Object.assign(this.replay.players, snapshot.players ?? {})
    if (snapshot.lineup) this.replay.lineup = snapshot.lineup
    for (const side of ['home', 'away']) {
      if (snapshot[side]?.jersey) this.replay[side].jersey = snapshot[side].jersey
    }
    this.append(snapshot.events ?? [])
    this.replay.live = snapshot.live
  }
}

// Ask this same authenticated HTML page for its update fragment. No separate
// JSON API or external service; the database remains accessible only to Go.
//
// It keeps asking while the tab is hidden (the user, 2026-12-08: switching to
// the report and back left the viewer behind), and tells a network failure,
// which it retries, from an update the page could not apply, which it logs to
// the console and stops on: asking again for the same plays fails the same way.
export function watchLive({ cursor, receive, failed, interval = 5000 }) {
  let timer = 0
  let controller = null
  let stopped = false
  let failures = 0

  function schedule(delay = interval) {
    if (!stopped) timer = setTimeout(poll, delay)
  }

  async function poll() {
    if (stopped || controller) return
    controller = new AbortController()
    const timeout = setTimeout(() => controller?.abort(), 15000)
    try {
      const url = new URL(location.href)
      url.searchParams.set('updates', '1')
      url.searchParams.set('after', String(cursor()))
      const response = await fetch(url, {
        credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        headers: { Accept: 'text/html' },
      })
      if (stopped) return
      if (response.redirected) {
        failed('session')
        stop()
        return
      }
      if (!response.ok) throw new Error(`Live update failed (${response.status})`)
      const document = new DOMParser().parseFromString(await response.text(), 'text/html')
      const fragment = document.querySelector('script[data-replay-update]')
      if (!fragment) throw new Error('Missing live update fragment')
      const data = JSON.parse(fragment.textContent)
      if (stopped) return
      try {
        receive(data)
      } catch (error) {
        console.error('The live viewer could not apply an update and stopped', error)
        failed('error')
        stop()
        return
      }
      failures = 0
    } catch (error) {
      if (!stopped) {
        console.warn('The live viewer could not reach the match, retrying', error)
        failures++
        failed('connection')
      }
    } finally {
      clearTimeout(timeout)
      controller = null
      schedule(Math.min(30000, interval * 2 ** Math.min(failures, 3)))
    }
  }

  function resume() {
    if (!document.hidden && !stopped && !controller) { clearTimeout(timer); poll() }
  }
  function stop() {
    stopped = true
    clearTimeout(timer)
    controller?.abort()
    document.removeEventListener('visibilitychange', resume)
  }
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('pagehide', event => { if (!event.persisted) stop() })
  schedule()
  return stop
}
