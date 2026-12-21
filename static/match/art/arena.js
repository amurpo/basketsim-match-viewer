// The arena's decoration in the match viewer (the user, 2026-12-14: "let's
// make it bigger to see, apply your proposals, make up random texts, we'll
// clean them up later"): a pixel font for the boards and the fans' banners,
// the lines they show, and the home mascot. The lines are placeholders, in
// English like the court's own labels, until they are cleaned up.

export const FONT_H = 5

const GLYPHS = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '##.', '.##'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  Z: ['###', '..#', '.#.', '#..', '###'],
  0: ['###', '#.#', '#.#', '#.#', '###'],
  1: ['.#.', '##.', '.#.', '.#.', '###'],
  2: ['###', '..#', '###', '#..', '###'],
  3: ['###', '..#', '###', '..#', '###'],
  4: ['#.#', '#.#', '###', '..#', '..#'],
  5: ['###', '#..', '###', '..#', '###'],
  6: ['###', '#..', '###', '#.#', '###'],
  7: ['###', '..#', '..#', '..#', '..#'],
  8: ['###', '#.#', '###', '#.#', '###'],
  9: ['###', '#.#', '###', '..#', '###'],
  '!': ['#', '#', '#', '.', '#'],
  '.': ['.', '.', '.', '.', '#'],
  ',': ['.', '.', '.', '#', '#'],
  ':': ['.', '#', '.', '#', '.'],
  "'": ['#', '#', '.', '.', '.'],
  '-': ['...', '...', '###', '...', '...'],
  '?': ['##.', '..#', '.#.', '...', '.#.'],
  '&': ['.#.', '#.#', '.#.', '#.#', '.##'],
  ' ': ['..', '..', '..', '..', '..'],
}

// plain writes a name in the font's letters: accents dropped, upper case, and
// anything the font does not have left as a space.
export function plain(text) {
  return [...String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()]
    .map(c => (GLYPHS[c] ? c : ' ')).join('').replace(/ {2,}/g, ' ').trim()
}

/** The width of a line in pixels, one pixel between letters. */
export function textWidth(text) {
  const letters = [...plain(text)]
  return letters.reduce((w, c) => w + GLYPHS[c][0].length, 0) + Math.max(0, letters.length - 1)
}

/** drawText paints a line with its top left corner at x, y. */
export function drawText(g, text, x, y, colour) {
  g.fillStyle = colour
  for (const c of plain(text)) {
    const glyph = GLYPHS[c]
    glyph.forEach((line, dy) => {
      for (let dx = 0; dx < line.length; dx++) if (line[dx] === '#') g.fillRect(x + dx, y + dy, 1, 1)
    })
    x += glyph[0].length + 1
  }
}

// --- the lines on the boards and the banners -----------------------------------

const CHEERS = [
  'DEFENSE!', "LET'S GO {home}!", 'MAKE SOME NOISE!', 'WELCOME TO {arena}', '{home} VS {away}',
  'GET LOUD!', 'BASKETSIM', 'HOME OF THE {home}', 'WHO GOT NEXT?', 'BOX OUT!', 'HANDS UP!',
  'FULL HOUSE TONIGHT', 'NO EASY BUCKETS', 'CLAP YOUR HANDS!', 'ONE TEAM, ONE DREAM', 'BRING THE NOISE',
]
// "WE WANT D" was taken out: it read as a double meaning (the user,
// 2026-12-14: "something like want the d, which sounds like a double
// meaning").
const BANNERS = ['DEFENSE', 'GO {home}!', 'NO. 1 FANS', 'MVP', 'LOUD!', 'BELIEVE', 'D-FENSE!', 'HOME COURT', 'ALL IN']

// A small seeded generator: the same match picks the same lines every time
// it is opened, and two matches usually pick different ones.
function generator(seed) {
  let a = (Math.abs(Math.trunc(seed)) || 1) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// pick fills the names into the lines, drops those missing a name or too wide,
// and takes count of them in an order of the match's own.
function pick(lines, replay, count, salt, widest = Infinity) {
  const names = { home: plain(replay.home?.name), away: plain(replay.away?.name), arena: plain(replay.arena) }
  const filled = lines
    .map(line => line.replace(/\{(\w+)\}/g, (_, key) => names[key] || '\u0000'))
    .filter(line => !line.includes('\u0000') && textWidth(line) <= widest)
  const random = generator((Number(replay.id) || 1) * 31 + salt)
  for (let i = filled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[filled[i], filled[j]] = [filled[j], filled[i]]
  }
  return filled.slice(0, count)
}

/** The lines that run along the advertising boards. */
export const cheers = (replay, count = 7) => pick(CHEERS, replay, count, 1)

/** The lines on the fans' banners, short enough to hold up. */
export const banners = (replay, count = 2) => pick(BANNERS, replay, count, 2, 38)

// --- the mascot -------------------------------------------------------------------
// A round furry head with ears, a muzzle and a smile, in the home jersey;
// waving both arms up, or with them down. Keys: o outline, f/F fur and its
// shade, c the muzzle and paws, i the white of the eyes, e dark (pupils, nose,
// smile), j/J jersey and its shade, t trim, w shoes.

export const MASCOT_W = 23
export const MASCOT_H = 29
export const MASCOT_FOOT = { x: 11, y: 28 }

function mascotFrame(up) {
  const grid = Array.from({ length: MASCOT_H }, () => Array(MASCOT_W).fill('.'))
  const rect = (x, y, w, h, key) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) grid[j][i] = key
  }
  const oval = (cx, cy, rx, ry, key) => {
    for (let y = 0; y < MASCOT_H; y++) {
      for (let x = 0; x < MASCOT_W; x++) {
        if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) grid[y][x] = key
      }
    }
  }
  for (const x of [6, 17]) {
    oval(x, 4, 2.7, 2.7, 'f')
    oval(x, 4, 1.3, 1.3, 'F')
  }
  oval(11.5, 9.5, 7.6, 6.7, 'f')
  oval(11.5, 12.6, 3.7, 2.5, 'c')
  rect(7, 6, 2, 3, 'i')
  rect(14, 6, 2, 3, 'i')
  rect(8, 7, 1, 2, 'e')
  rect(14, 7, 1, 2, 'e')
  rect(10, 11, 3, 1, 'e')
  for (const [x, y] of [[9, 13], [10, 14], [11, 14], [12, 14], [13, 13]]) grid[y][x] = 'e'
  rect(7, 17, 9, 7, 'j')
  rect(7, 23, 9, 1, 'J')
  rect(9, 17, 5, 1, 't')
  rect(8, 24, 3, 2, 'f')
  rect(12, 24, 3, 2, 'f')
  rect(6, 26, 5, 2, 'w')
  rect(12, 26, 5, 2, 'w')
  if (up) {
    rect(2, 9, 2, 9, 'f')
    rect(19, 9, 2, 9, 'f')
    rect(2, 8, 2, 1, 'c')
    rect(19, 8, 2, 1, 'c')
    rect(4, 17, 3, 2, 'f')
    rect(16, 17, 3, 2, 'f')
  } else {
    rect(3, 18, 3, 5, 'f')
    rect(17, 18, 3, 5, 'f')
    rect(3, 23, 3, 1, 'c')
    rect(17, 23, 3, 1, 'c')
  }
  // The outline: every empty pixel beside a drawn one.
  const drawn = (x, y) => grid[y]?.[x] !== undefined && grid[y][x] !== '.' && grid[y][x] !== 'o'
  for (let y = 0; y < MASCOT_H; y++) {
    for (let x = 0; x < MASCOT_W; x++) {
      if (grid[y][x] === '.' && (drawn(x - 1, y) || drawn(x + 1, y) || drawn(x, y - 1) || drawn(x, y + 1))) grid[y][x] = 'o'
    }
  }
  return grid.map(r => r.join(''))
}

export const MASCOT = { down: mascotFrame(false), up: mascotFrame(true) }

/** Fur colours, one per club by its id. */
export const MASCOT_FUR = ['#8a5a36', '#c9a04a', '#6f7a86', '#3e6fb0', '#a8452f']

// --- a club's own mascot --------------------------------------------------------
// A club may draw a mascot of its own in place of the bear (the game's arena
// page, 2026-12-21). It comes as replay.home.mascot: MASCOT_H strings of
// MASCOT_W keys, a dot being see-through. o is the outline and j/J/t the
// jersey, its shade and the trim, as on the bear; every other key is one of
// the fixed colours below, the bear's own among them (white, cream, the five
// furs and the shades the renderer gives them).

export const MASCOT_PALETTE = {
  o: '#1d1b26',
  a: '#ffffff', b: '#b8bcc4', d: '#6f7a86', g: '#505860',
  h: '#f1dcb4', k: '#d7ad7c', l: '#c9a04a', m: '#8a5a36', n: '#633f27', p: '#a8452f',
  q: '#d43b3b', r: '#f08a24', s: '#f2d03b', u: '#4f9a3e', v: '#2e6b34',
  x: '#7fc3ef', y: '#3e6fb0', z: '#2d507f', A: '#7d4fb0', B: '#f2a0b8',
}

/** The keys that take the home club's colours: the jersey, its shade and the trim. */
export const MASCOT_CLUB_KEYS = ['j', 'J', 't']

const MASCOT_KEYS = new Set(['.', ...Object.keys(MASCOT_PALETTE), ...MASCOT_CLUB_KEYS])

/** ownMascot is the club's own mascot when it is a whole grid of known keys, else null. */
export function ownMascot(rows) {
  const whole = Array.isArray(rows) && rows.length === MASCOT_H &&
    rows.every(row => typeof row === 'string' && row.length === MASCOT_W && [...row].every(key => MASCOT_KEYS.has(key)))
  return whole ? rows : null
}
