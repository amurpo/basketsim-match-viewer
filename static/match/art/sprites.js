// The match viewer's pixel players (the user, 2026-12-04: a court seen from
// above with the players standing, like Hoop Land, as a first try; and
// 2026-12-14: more detail in the players). One base figure, hand-drawn in
// colour keys and put together from a body, a pair of legs, a head, its hair,
// a beard and a headband. The renderer paints the keys with each player's own
// skin and hair and his club's colours. Its proportions, a head close to half
// the figure, were measured on the user's reference video; no drawing of it
// was copied.
//
// Keys: o outline, e pupil, i the white of the eye, b brow, s/S skin and its
// shade, h/H hair and its shade, j/J jersey and its shade, t the jersey's
// trim, n its number, p/P shorts and their shade, w/W socks and soles and
// their shade, z shoes, k headband. A dot is transparent: a part's dot leaves
// what is under it.

export const SPRITE_W = 21
export const SPRITE_H = 29
/** The pixel of the sprite that stands on the player's spot on the floor. */
export const FOOT_X = 10
export const FOOT_Y = 28

const KEYS = /^[.oeibsShHjJtnpPwWzk]+$/
const dots = n => '.'.repeat(n)

// A part is a run of rows starting at row `at`. Rows are written in pieces so
// their widths are easy to check; every one must come out SPRITE_W wide.
function part(at, rows) {
  for (const [i, row] of rows.entries()) {
    if (row.length !== SPRITE_W || !KEYS.test(row)) {
      throw new Error(`sprite row ${at + i} is malformed: "${row}"`)
    }
  }
  return { at, rows }
}
const row = (...pieces) => pieces.join('')
// mirror swaps a row left to right, for a body part drawn on one side only.
const mirror = r => [...r].reverse().join('')
// sides builds a row from a left piece, a middle and the left piece mirrored.
const sides = (left, middle) => row(left, middle, mirror(left))
// head centres an 11-pixel piece of a head, facing the viewer or away.
const head = (middle, ear = dots(5)) => sides(ear, middle)
// face centres an 11-pixel piece of a head in profile.
const face = middle => row(dots(5), middle, dots(5))

// --- heads, rows 3 to 13 ----------------------------------------------------
// Eleven pixels wide, ears outside: the head is close to half the figure.

const FRONT = [
  head('..ooooooo..'),
  head('.ossssssso.'),
  head('ossssssssso'),
  head('ossssssssso'),
  head('osbbsssbbso', '....o'),
  head('osiessseiso', '...os'),
  head('osiessseiso', '...os'),
  head('ossssssssso', '....o'),
  head('oSsssssssSo'),
  head('.oSsssssSo.'),
  head('..ooooooo..'),
]

const HEADS = {
  front: part(3, FRONT),
  back: part(3, FRONT.map(r => r.replace(/[bie]/g, 's'))),
  // Facing right: the eye near the front of the face, the ear behind it and
  // the nose standing out a pixel.
  side: part(3, [
    face('..ooooooo..'),
    face('.ossssssso.'),
    face('ossssssssso'),
    face('ossssssssso'),
    face('ossssssbbso'),
    face('osssSSsieso'),
    face('osssSSsieso'),
    row(dots(5), 'ossssssssss', 'o', dots(4)),
    face('oSsssssssSo'),
    face('.oSsssssSo.'),
    face('..ooooooo..'),
  ]),
}

// --- hair ---------------------------------------------------------------------
// Kept above the ears and off the nape (the user, 2026-12-14: "they have
// very long hair"): only long hair comes down, and only to the jaw.

const SHORT_TOP = [
  head('..ooooooo..'),
  head('.ohhhhhhho.'),
  head('ohhhhhhhhho'),
  head('oH.......Ho'),
]
const SHORT_BACK = [
  head('..ooooooo..'),
  head('.ohhhhhhho.'),
  ...Array.from({ length: 4 }, () => head('ohhhhhhhhho')),
  head('oHHHHHHHHHo'),
]
const SHORT_SIDE = [
  face('..ooooooo..'),
  face('.ohhhhhhho.'),
  face('ohhhhhhhhho'),
  face('ohhhhhhhH..'),
  face('ohhhhhH....'),
  face('ohhhH......'),
  face('oHH........'),
]
// Spikes on top of a short cut, from row 1.
const SPIKES = [head('..o.o.o.o..'), head('.ohohohoho.')]
const SPIKES_SIDE = [face('...o.o.o...'), face('..ohohoho..')]
// A high top or curls: two more rows on top, the sides as short.
const TOP = [head('...ooooo...'), head('..ohhhhho..'), head('.ohhhhhhho.')]
const TOP_SIDE = [face('...ooooo...'), face('..ohhhhho..'), face('.ohhhhhhho.')]

const HAIRS = {
  bald: {},
  short: {
    front: part(2, SHORT_TOP),
    back: part(2, SHORT_BACK),
    side: part(2, SHORT_SIDE),
  },
  spike: {
    front: part(1, [...SPIKES, ...SHORT_TOP.slice(1)]),
    back: part(1, [...SPIKES, ...SHORT_BACK.slice(1)]),
    side: part(1, [...SPIKES_SIDE, ...SHORT_SIDE.slice(1)]),
  },
  top: {
    front: part(0, [...TOP, ...SHORT_TOP.slice(1)]),
    back: part(0, [...TOP, ...SHORT_BACK.slice(1)]),
    side: part(0, [...TOP_SIDE, ...SHORT_SIDE.slice(1)]),
  },
  // An afro: round, a little wider than the head, down to the temples.
  afro: {
    front: part(0, [
      row(dots(6), 'ooooooooo', dots(6)),
      row(dots(4), 'oohhhhhhhhhoo', dots(4)),
      ...Array.from({ length: 3 }, () => row(dots(3), 'o', 'h'.repeat(13), 'o', dots(3))),
      row(dots(3), 'ohH', 'h'.repeat(9), 'Hho', dots(3)),
      row(dots(3), 'oHH', dots(9), 'HHo', dots(3)),
      row(dots(3), '.oo', dots(9), 'oo.', dots(3)),
    ]),
    back: part(0, [
      row(dots(6), 'ooooooooo', dots(6)),
      row(dots(4), 'oohhhhhhhhhoo', dots(4)),
      ...Array.from({ length: 6 }, () => row(dots(3), 'o', 'h'.repeat(13), 'o', dots(3))),
      row(dots(4), 'oH', 'h'.repeat(9), 'Ho', dots(4)),
      row(dots(5), 'o', 'H'.repeat(9), 'o', dots(5)),
    ]),
    side: part(0, [
      row(dots(5), 'ooooooooo', dots(7)),
      row(dots(3), 'oohhhhhhhhhoo', dots(5)),
      ...Array.from({ length: 3 }, () => row(dots(2), 'o', 'h'.repeat(13), 'o', dots(4))),
      row(dots(2), 'o', 'h'.repeat(11), dots(7)),
      row(dots(2), 'o', 'h'.repeat(9), dots(9)),
      row(dots(2), 'oH', 'hhhh', 'H', dots(12)),
      row(dots(3), 'oHHH', dots(14)),
      row(dots(4), 'oo', dots(15)),
    ]),
  },
  // A dancer's hair, down over the shoulders, with a bow on top in the
  // band's colour (the user, 2026-12-14: "make them more feminine, they have
  // short hair"). The back and the profile are long's.
  flow: {
    front: part(1, [
      head('...kk.kk...'),
      head('..oookooo..'),
      ...SHORT_TOP.slice(1),
      ...Array.from({ length: 7 }, () => sides('...oh', 'H.........H')),
      sides('....o', 'hH.......Hh'),
      // Over the shoulders it is two pixels wide, so the arm still shows.
      ...Array.from({ length: 3 }, () => sides('.....', 'hH.......Hh')),
      sides('.....', 'oo.......oo'),
    ]),
    // The outer edge of the hair over the shoulders, drawn behind the body:
    // it shows only where no arm hangs.
    behind: part(14, Array.from({ length: 3 }, () => sides('....o', dots(11)))),
  },
  // Long hair or dreads, hanging to the jaw.
  long: {
    front: part(2, [
      ...SHORT_TOP,
      ...Array.from({ length: 5 }, () => sides('...oh', 'H.........H')),
      sides('...oH', 'H.........H'),
      sides('...oo', dots(11)),
    ]),
    back: part(2, [
      head('..ooooooo..'),
      head('.ohhhhhhho.'),
      head('ohhhhhhhhho'),
      head('ohhhhhhhhho'),
      ...Array.from({ length: 5 }, () => sides('...oh', 'hhhhhhhhhhh')),
      sides('...oH', 'HHHHHHHHHHH'),
      sides('...oo', 'ooooooooooo'),
    ]),
    side: part(2, [
      face('..ooooooo..'),
      face('.ohhhhhhho.'),
      face('ohhhhhhhhho'),
      face('ohhhhhhhH..'),
      row(dots(3), 'ohhhhhhH', dots(10)),
      row(dots(3), 'ohhhhhH', dots(11)),
      ...Array.from({ length: 3 }, () => row(dots(3), 'ohhhH', dots(13))),
      row(dots(3), 'oHHH', dots(14)),
      row(dots(3), 'oooo', dots(14)),
    ]),
  },
}

// --- beards and headbands -------------------------------------------------------
// facesjs draws a beard in the hair's colour, and so does the sprite.

const BEARDS = {
  none: {},
  beard: {
    front: part(10, [
      head('oh.......ho'),
      head('ohhhHHHhhho'),
      head('.ohhhhhhho.'),
    ]),
    side: part(10, [
      face('.....h.....'),
      face('.....hhhhh.'),
      face('...hhhhhh..'),
    ]),
  },
  goatee: {
    front: part(11, [head('...hhhhh...'), head('....hhh....')]),
    side: part(11, [face('.......hhh.'), face('.....hhh...')]),
  },
  stache: {
    front: part(11, [head('...hhhhh...')]),
    side: part(11, [face('.......hhh.')]),
  },
}

// A band round the forehead, over the hair; high sits a row up.
const band = at => ({
  front: part(at, [head('okkkkkkkkko')]),
  back: part(at, [head('okkkkkkkkko')]),
  side: part(at, [face('okkkkkkkkko')]),
})
const BANDS = { none: {}, low: band(5), high: band(4) }

// --- bodies: torso, arms and the top of the shorts, rows 14 to 20 -----------
// Arms raised above the shoulders start higher, and are painted over the
// head afterwards.

// The jersey from the front, a tank top with its V neck, and from behind,
// where it carries the number. Its shade is one column down the right-hand
// edge, top to bottom: shade at the edges of one row and across the whole
// of the next made an odd, irregular band (the user, 2026-12-14: "check the
// jerseys, the irregular style looked odd").
const TORSO_FRONT = ['ojtssstjo', 'ojjtstjJo', 'ojjjtjjJo', 'ojjjjjjJo', 'ojjjjjjJo', 'ojjjjjjJo', 'otpppppto']
const TORSO_BACK = ['ojjtttjjo', 'ojjjjjjJo', 'ojjjjjjJo', 'ojjjjjjJo', 'ojjjjjjJo', 'ojjjjjjJo', 'otpppppto']
// A dancer's outfit: a short top with the midriff bare, then the waistband
// of a skirt (SKIRT).
const TORSO_CHEER = ['ojtssstjo', 'ojjtstjJo', 'ojjjjjjJo', 'ottttttto', 'ossssssso', 'oSsssssSo', 'ottttttto']

// An arm hanging at the side, from the shoulder to the hand, rows 14 to 21.
const ARM_DOWN = ['....oo', '...oss', '...oss', '...osS', '...osS', '...oss', '...oss', '....oo']
// An arm raised beside the head, from row 0 to the shoulder at 14.
const ARM_UP = ['..ooo.', ...Array.from({ length: 13 }, () => '..osso'), '...ooo']
// The ball hand reaching out and down to the dribble, rows 14 to 20: the
// right piece, as the viewer sees it.
const ARM_DRIBBLE = ['oo....', 'sso...', 'osso..', '.osso.', '.ossso', '..ooo.', dots(6)]

function bodies(torso) {
  const below = (arm, from) => torso.map((t, i) => row(arm(i), t, mirror(arm(i)))).slice(from)
  return {
    // Arms at the sides, the hands by the shorts.
    down: part(14, [...torso.map((t, i) => sides(ARM_DOWN[i], t)), sides(ARM_DOWN[7], dots(9))]),
    // Both arms up beside the head: a shot, a rebound or a dunk.
    up: part(0, [
      ...ARM_UP.slice(0, 14).map(a => sides(a, dots(9))),
      sides(ARM_UP[14], torso[0]),
      ...torso.slice(1).map(t => sides(dots(6), t)),
    ]),
    // One arm up, the other down: reaching to block.
    one: part(0, [
      ...ARM_UP.slice(0, 14).map(a => row(dots(6), dots(9), mirror(a))),
      row(ARM_DOWN[0], torso[0], mirror(ARM_UP[14])),
      ...torso.slice(1).map((t, i) => row(ARM_DOWN[i + 1], t, dots(6))),
      row(ARM_DOWN[7], dots(15)),
    ]),
    // Arms out to the sides, the hands up: guarding.
    wide: part(11, [
      sides('.oo...', dots(9)),
      sides('osso..', dots(9)),
      sides('osso..', dots(9)),
      sides('ossooo', torso[0]),
      sides('osssss', torso[1]),
      sides('.ooooo', torso[2]),
      ...below(() => dots(6), 3),
    ]),
    // The ball hand out and down to the bounce, the other at the side.
    dribble: part(14, [
      ...torso.map((t, i) => row(ARM_DOWN[i], t, ARM_DRIBBLE[i])),
      row(ARM_DOWN[7], dots(15)),
    ]),
  }
}

// In profile the jersey is seven pixels wide, from column 7 to 13, its shade
// down the back.
const TORSO_SIDE = ['oojjtoo', 'oJjjjjo', 'oJjjjjo', 'oJjjjjo', 'oJjjjjo', 'oJjjjjo', 'otppppo']
const flank = (middle, right = dots(7)) => row(dots(7), middle, right)

const BODIES = {
  front: bodies(TORSO_FRONT),
  back: bodies(TORSO_BACK),
  // Facing right: the near arm in front of the body.
  side: {
    down: part(14, [
      flank(TORSO_SIDE[0]),
      flank('oJossoo'),
      flank('oJossoo'),
      flank('oJossoo'),
      flank('oJosSoo'),
      flank('oJossoo'),
      flank('otossoo'),
      row(dots(9), 'oooo', dots(8)),
    ]),
    // The near arm straight up, just in front of the face.
    up: part(0, [
      row(dots(14), 'oooo', dots(3)),
      ...Array.from({ length: 13 }, () => row(dots(14), 'osso', dots(3))),
      row(dots(7), TORSO_SIDE[0], 'osso', dots(3)),
      row(dots(7), TORSO_SIDE[1], 'oooo', dots(3)),
      ...TORSO_SIDE.slice(2).map(t => flank(t)),
    ]),
    // The arm held out in front: a pass, a catch, or guarding sideways.
    forward: part(14, [
      flank(TORSO_SIDE[0]),
      flank(TORSO_SIDE[1], 'ooooo..'),
      flank('oJjjjjs', 'ssssso.'),
      flank('oJjjjjs', 'ssssso.'),
      flank(TORSO_SIDE[4], 'ooooo..'),
      flank(TORSO_SIDE[5]),
      flank(TORSO_SIDE[6]),
    ]),
    // The near hand forward and down to the bounce.
    dribble: part(14, [
      flank(TORSO_SIDE[0]),
      row(dots(7), 'oJjjosso', dots(6)),
      row(dots(7), 'oJjjjosso', dots(5)),
      row(dots(7), 'oJjjjjosso', dots(4)),
      row(dots(7), 'oJjjjjoosso', dots(3)),
      row(dots(7), TORSO_SIDE[5], '.ossso', dots(1)),
      row(dots(7), TORSO_SIDE[6], '..ooo.', dots(1)),
    ]),
  },
}
BODIES.side.one = BODIES.side.up
BODIES.side.wide = BODIES.side.forward
// The dancers only ever face the viewer.
const CHEER = bodies(TORSO_CHEER)

// --- legs: the bottom of the shorts, legs, socks and shoes, rows 21 to 28 ----

const SHORTS = row(dots(6), 'otPPoPPto', dots(6))
// A dancer's pleated skirt, flaring two pixels wider than shorts.
const SKIRT = part(21, [row(dots(5), 'ojJjJjJjJjo', dots(5))])
const SHORTS_SIDE = row(dots(7), 'oPPPPPo', dots(7))

const RUN_FRONT = [
  SHORTS,
  row(dots(6), 'osso.osso', dots(6)),
  row(dots(6), 'owwo.oSso', dots(6)),
  row(dots(5), 'ozzzo', '.', 'owwo', dots(6)),
  row(dots(5), 'owwwo', '.', 'owWo', dots(6)),
  row(dots(5), 'ooooo', '.', 'ozzzo', dots(5)),
  row(dots(11), 'owwwo', dots(5)),
  row(dots(11), 'ooooo', dots(5)),
]

const LEGS = {
  front: {
    stand: part(21, [
      SHORTS,
      row(dots(6), 'osso.osso', dots(6)),
      row(dots(6), 'osSo.oSso', dots(6)),
      row(dots(6), 'owwo.owwo', dots(6)),
      row(dots(6), 'owWo.oWwo', dots(6)),
      row(dots(5), 'ozzzo.ozzzo', dots(5)),
      row(dots(5), 'owwwo.owwwo', dots(5)),
      row(dots(5), 'ooooo.ooooo', dots(5)),
    ]),
    // Running at the viewer or away: one foot up, then the other.
    runA: part(21, RUN_FRONT),
    runB: part(21, RUN_FRONT.map(mirror)),
    jump: part(21, [
      SHORTS,
      row(dots(6), 'osso.osso', dots(6)),
      row(dots(6), 'owwo.owwo', dots(6)),
      row(dots(5), 'ozzzo.ozzzo', dots(5)),
      row(dots(5), 'owwwo.owwwo', dots(5)),
      row(dots(5), 'ooooo.ooooo', dots(5)),
    ]),
    // Feet apart, knees bent: guarding.
    wide: part(21, [
      SHORTS,
      row(dots(5), 'osso...osso', dots(5)),
      row(dots(5), 'osSo...oSso', dots(5)),
      row(dots(4), 'osso.....osso', dots(4)),
      row(dots(4), 'owwo.....owwo', dots(4)),
      row(dots(3), 'ozzzo.....ozzzo', dots(3)),
      row(dots(3), 'owwwo.....owwwo', dots(3)),
      row(dots(3), 'ooooo.....ooooo', dots(3)),
    ]),
  },
  side: {
    stand: part(21, [
      SHORTS_SIDE,
      row(dots(8), 'osso', dots(9)),
      row(dots(8), 'osSo', dots(9)),
      row(dots(8), 'owwo', dots(9)),
      row(dots(8), 'owWo', dots(9)),
      row(dots(8), 'ozzzzo', dots(7)),
      row(dots(8), 'owwwwo', dots(7)),
      row(dots(8), 'oooooo', dots(7)),
    ]),
    // A stride: the front foot out ahead, the back one behind.
    runA: part(21, [
      SHORTS_SIDE,
      row(dots(6), 'osso.osso', dots(6)),
      row(dots(5), 'osso...osso', dots(5)),
      row(dots(4), 'owwo.....owwo', dots(4)),
      row(dots(3), 'owwo.......owWo', dots(3)),
      row(dots(2), 'ozzzo', dots(7), 'ozzzzo', dots(1)),
      row(dots(2), 'owwwo', dots(7), 'owwwwo', dots(1)),
      row(dots(2), 'ooooo', dots(7), 'oooooo', dots(1)),
    ]),
    // Passing: the back foot up behind, the front one under the body.
    runB: part(21, [
      SHORTS_SIDE,
      row(dots(5), 'osoosso', dots(9)),
      row(dots(3), 'owwo', '.', 'osSo', dots(9)),
      row(dots(2), 'ozzzo', '.', 'owwo', dots(9)),
      row(dots(2), 'ooooo', '.', 'owWo', dots(9)),
      row(dots(8), 'ozzzzo', dots(7)),
      row(dots(8), 'owwwwo', dots(7)),
      row(dots(8), 'oooooo', dots(7)),
    ]),
    jump: part(21, [
      SHORTS_SIDE,
      row(dots(8), 'osso', dots(9)),
      row(dots(8), 'owwo', dots(9)),
      row(dots(8), 'ozzzzo', dots(7)),
      row(dots(8), 'owwwwo', dots(7)),
      row(dots(8), 'oooooo', dots(7)),
    ]),
  },
}
LEGS.side.wide = LEGS.side.runA

// --- the number on the back ---------------------------------------------------
// Three-pixel-high digits, rows 16 to 18, so a clean row of jersey stays under
// the neck and over the shorts. The five-high digits filled the back from the
// neck to the shorts and from side to side (the user, 2026-12-14: "the number
// is big and distorts the style of the back, try to make the number
// smaller"). A one is a single column wide, so the tens and teens keep the
// jersey's edges; a number is centred on the back.

const DIGITS = [
  ['###', '#.#', '###'],
  ['#', '#', '#'],
  ['##.', '.#.', '.##'],
  ['###', '.##', '###'],
  ['#.#', '###', '..#'],
  ['.##', '.#.', '##.'],
  ['#..', '###', '###'],
  ['###', '..#', '..#'],
  ['###', '###', '###'],
  ['###', '###', '..#'],
]
/** The back's middle column, and the row the digits start on. */
const NUMBER_MID = 10
const NUMBER_TOP = 16

function number(grid, value) {
  const digits = String(value).split('').map(Number)
  const width = digits.reduce((w, d) => w + DIGITS[d][0].length, digits.length - 1)
  let left = NUMBER_MID - Math.floor((width - 1) / 2)
  for (const d of digits) {
    DIGITS[d].forEach((line, y) => {
      for (let x = 0; x < line.length; x++) if (line[x] === '#') grid[NUMBER_TOP + y][left + x] = 'n'
    })
    left += DIGITS[d][0].length + 1
  }
}

// --- what a face says -----------------------------------------------------------

// hairStyle sorts facesjs's hair into the six the sprite draws. Only a true
// afro is big; curls and high tops are a top, shaggy cuts and fringes short.
export function hairStyle(id) {
  if (typeof id !== 'string') return 'short'
  if (/bald/.test(id)) return 'bald'
  if (/^afro/.test(id)) return 'afro'
  if (/^(curly|high|juice|tall-fade|blowout)/.test(id)) return 'top'
  if (/^(dreads|longHair|female)/.test(id)) return 'long'
  if (/^(spike|faux|messy)/.test(id)) return 'spike'
  return 'short'
}

// beardStyle sorts facesjs's facial hair into the three the sprite draws.
export function beardStyle(id) {
  if (typeof id !== 'string' || id === 'none' || /^sideburns/.test(id)) return 'none'
  if (/^(mustache)/.test(id)) return 'stache'
  if (/^(beard\d|neckbeard|honest-abe|harl|wilt|fullgoatee)|^logan$|^mutton(Stache|Soul|StacheSoul)?$/.test(id)) return 'beard'
  return 'goatee'
}

// bandStyle reads facesjs's accessories: only the headbands show.
export function bandStyle(id) {
  if (id === 'headband') return 'low'
  if (id === 'headband-high') return 'high'
  return 'none'
}

const frames = new Map()

/**
 * The rows of one frame. dir is front (facing the viewer), back or side
 * (facing right; the renderer mirrors it for left); upper is down, up, one,
 * wide, forward or dribble; lower is stand, runA, runB, jump or wide. look
 * holds the hair (a hairStyle, or flow for a dancer), beard (a beardStyle),
 * band (a bandStyle), the shirt number, drawn on the back, and the outfit:
 * kit, or cheer for a dancer.
 */
export function frame(dir, upper, lower, look = {}) {
  const { hair = 'short', beard = 'none', band = 'none', shirt = 0, outfit = 'kit' } = look
  const key = `${dir}:${upper}:${lower}:${hair}:${beard}:${band}:${shirt}:${outfit}`
  if (frames.has(key)) return frames.get(key)
  const grid = Array.from({ length: SPRITE_H }, () => Array(SPRITE_W).fill('.'))
  const paint = (p, only = () => true) => {
    if (!p) return
    p.rows.forEach((r, i) => {
      if (!only(p.at + i)) return
      for (let x = 0; x < SPRITE_W; x++) if (r[x] !== '.') grid[p.at + i][x] = r[x]
    })
  }
  const view = dir === 'side' ? 'side' : 'front'
  // A dancer (outfit cheer) wears her top and skirt facing the viewer.
  const cheer = outfit === 'cheer' && dir === 'front'
  const body = cheer ? CHEER[upper] ?? CHEER.down : BODIES[dir][upper] ?? BODIES[dir].down
  paint(LEGS[view][lower] ?? LEGS[view].stand)
  if (cheer) paint(SKIRT)
  if (dir === 'front') paint(HAIRS[hair]?.behind)
  paint(body)
  if (dir === 'back' && Number.isInteger(shirt) && shirt > 0 && shirt < 100) number(grid, shirt)
  paint(HEADS[dir])
  // A bald head has no hair part; a style the sprite does not know is short.
  // Flowing hair is drawn from the front only; seen otherwise it is long.
  paint((HAIRS[hair] ?? HAIRS.short)[dir] ?? (hair === 'flow' ? HAIRS.long[dir] : undefined))
  paint(BEARDS[beard]?.[dir])
  paint(BANDS[band]?.[dir])
  // Raised arms go over the head and its hair.
  paint(body, y => y < 14)
  const rows = grid.map(r => r.join(''))
  frames.set(key, rows)
  return rows
}
