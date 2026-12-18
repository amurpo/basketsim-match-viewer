// The buzzer and the horn, from the classic's sounds/ folder (the user,
// 2026-12-05: "put the buzzer and the horn in the viewer"). prikaz.php, the
// classic's live report, plays them with <embed>, but the whole block is
// commented out, so they never reached a player: the buzzer at the end of a
// quarter, at half-time and at the end of the game (events 34, 35 and 36), and
// at the end of the game the horn too, with the buzzer at 75 per cent.
//
// The port plays one signal, the same at the end of every period and of the
// game, as the game clock's is under the rules; which one depends on the
// competition, as if each had its own arena: the horn for the playoffs, the
// Champions Series and the Cup Winners Series, the buzzer for everything
// else (the user, 2026-12-15: "I would like to use both, maybe by league or
// competition", then "that's fine, without the variant" of the horn for a
// first division's league games too).

// HORN_TYPES are the competitions, the `type` of `matches`, that end their
// periods with the horn: 4 playoff, 6 Champions Series, 7 Cup Winners Series.
const HORN_TYPES = new Set([4, 6, 7])

// periodSignal is the file a match of this competition ends its periods with.
export function periodSignal(matchType) {
  return HORN_TYPES.has(matchType) ? 'horn' : 'buzz'
}

// periodSounds lists the sounds of the events that happened after event from,
// up to and including event to: the competition's signal at the end of each
// quarter, at half-time and at the end of the game (events 34, 35 and 36).
export function periodSounds(events, from, to, matchType) {
  const file = periodSignal(matchType)
  const sounds = []
  for (let index = Math.max(0, from + 1); index <= to; index++) {
    if ([34, 35, 36].includes(events[index]?.type)) sounds.push({ file, volume: 1 })
  }
  return sounds
}

// The note beside the classic's block asks for a way to switch them off
// ("možnost izklopa!"). The choice stays in this browser, like the time zone
// of weekcalendar.js.
const storageKey = 'bs_replay_sound'

export class PeriodSounds {
  constructor() {
    this.audio = { buzz: new Audio('/static/sounds/buzz.mp3'), horn: new Audio('/static/sounds/horn.wav') }
    for (const audio of Object.values(this.audio)) audio.preload = 'auto'
    try {
      this.muted = window.localStorage.getItem(storageKey) === 'off'
    } catch {
      this.muted = false
    }
  }

  toggle() {
    this.muted = !this.muted
    if (this.muted) this.stop()
    try {
      window.localStorage.setItem(storageKey, this.muted ? 'off' : 'on')
    } catch {
      // A private window: the choice lasts this page.
    }
  }

  play(sounds) {
    if (this.muted) return
    for (const { file, volume } of sounds) {
      const audio = this.audio[file]
      audio.volume = volume
      audio.currentTime = 0
      // A browser plays no sound before the first click on the page, and a
      // live match starts by itself: that sound is lost, it is not an error.
      audio.play().catch(() => {})
    }
  }

  stop() {
    for (const audio of Object.values(this.audio)) audio.pause()
  }
}
