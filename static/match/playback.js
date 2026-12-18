// Playback owns presentation time only. Match outcomes stay in the event data.
export class Playback {
  constructor(clips) {
    this.clips = clips
    this.index = 0
    this.local = 0
    this.playing = false
    this.speed = 1
    this.live = false
  }

  get clip() { return this.clips[this.index] ?? null }
  get happened() { return !!this.clip && this.local >= this.clip.outcomeAt }
  get upto() { return this.happened ? this.index : this.index - 1 }

  go(index) {
    if (!this.clips.length) return
    this.index = Math.max(0, Math.min(this.clips.length - 1, index))
    this.local = 0
  }

  toggle() {
    if (!this.clip && !this.live) return
    if (!this.live && this.clip && this.index === this.clips.length - 1 && this.local >= this.clip.dur) this.go(0)
    this.playing = !this.playing
  }

  advance(seconds) {
    if (!this.playing || !this.clip || seconds <= 0) return
    this.local += seconds * this.speed
    while (this.local >= this.clip.dur) {
      if (this.index === this.clips.length - 1) {
        this.local = this.clip.dur
        // At the live edge, wait without accumulating time. A newly appended
        // clip then starts normally instead of being skipped or restarting.
        if (!this.live) this.playing = false
        return
      }
      this.local -= this.clip.dur
      this.index++
    }
  }
}
