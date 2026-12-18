// Extracted from the Basketsim web2.0 match viewer on 2026-10-27.
// Plain browser JavaScript; no build step or API client.

// The tagging table of the original match viewer: every one of the engine's 43 event
// types (app/internal/engine/event.go), its name, and the family of animation
// that draws it. This is the table the replay screen is for refining.
//
// Who is who in a row, read off the engine's emit calls (engine/shot.go):
//   shots (1-4, 7-9, 27-29): p1 the shooter; p2 the passer (1) or the rebounder
//   turnover (5): p1 lost it          steal (6): p1 lost it, p2 stole it
//   shooting foul (10, 11, 30): p1 fouled, p2 the fouler   and-one (12, 13): same
//   free throws (14-22): p1 the shooter     fast break (23-26): p1 the runner
//   block (31): p1 the shooter, p2 the blocker
//   offensive foul (32): p1 none, TEAM1 IS THE DEFENCE, p2 the attacking fouler
//   substitution (33, 38): p1 goes off, p2 comes on; 39: p1 off, nobody on

export const EVENTS = {
  1: { name: 'Made two, assisted', family: 'made2' },
  2: { name: 'Made two, unassisted', family: 'made2' },
  3: { name: 'Missed two, offensive rebound', family: 'miss2' },
  4: { name: 'Missed two, defensive rebound', family: 'miss2' },
  5: { name: 'Turnover', family: 'turnover' },
  6: { name: 'Steal', family: 'steal' },
  7: { name: 'Made three', family: 'made3' },
  8: { name: 'Missed three, offensive rebound', family: 'miss3' },
  9: { name: 'Missed three, defensive rebound', family: 'miss3' },
  10: { name: 'Shooting foul on a two', family: 'foul' },
  11: { name: 'Shooting foul on a three', family: 'foul' },
  12: { name: 'And-one: two plus foul', family: 'made2' },
  13: { name: 'And-one: three plus foul', family: 'made3' },
  14: { name: 'Free throws: 2 of 2', family: 'freeThrows' },
  15: { name: 'Free throws: 1 of 2', family: 'freeThrows' },
  16: { name: 'Free throws: 0 of 2', family: 'freeThrows' },
  17: { name: 'Free throws: 3 of 3', family: 'freeThrows' },
  18: { name: 'Free throws: 2 of 3', family: 'freeThrows' },
  19: { name: 'Free throws: 1 of 3', family: 'freeThrows' },
  20: { name: 'Free throws: 0 of 3', family: 'freeThrows' },
  21: { name: 'And-one free throw: made', family: 'freeThrows' },
  22: { name: 'And-one free throw: missed', family: 'freeThrows' },
  23: { name: 'Fast break: made two', family: 'break' },
  24: { name: 'Fast break: made three', family: 'break' },
  25: { name: 'Fast break stopped', family: 'break' },
  26: { name: 'Fast break lost', family: 'break' },
  27: { name: 'Putback made', family: 'putback' },
  28: { name: 'Putback missed, defensive rebound', family: 'putback' },
  29: { name: 'Putback missed, offensive rebound', family: 'putback' },
  30: { name: 'Intentional foul', family: 'foul' },
  31: { name: 'Block', family: 'block' },
  32: { name: 'Offensive foul', family: 'offensiveFoul' },
  33: { name: 'Injury, substituted', family: 'substitution' },
  34: { name: 'End of quarter', family: 'period' },
  35: { name: 'Half-time', family: 'period' },
  36: { name: 'End of the game', family: 'period' },
  37: { name: 'Walkover', family: 'period' },
  38: { name: 'Fouled out, substituted', family: 'substitution' },
  39: { name: 'Injury, no substitute', family: 'substitution' },
  40: { name: 'Half-time note: defence held', family: 'note' },
  41: { name: 'Half-time note: defence struggled', family: 'note' },
  42: { name: 'Half-time note: defence held, slight gap', family: 'note' },
  43: { name: 'Half-time note: defence held, wide gap', family: 'note' },
}

/**
 * The free throws a row stands for, in order: 1 made, 0 missed. The row says
 * how many went in, not which; a miss is put last, which reads naturally and
 * keeps the replay the same every time.
 */
export const FREE_THROWS = {
  14: [1, 1],
  15: [1, 0],
  16: [0, 0],
  17: [1, 1, 1],
  18: [1, 1, 0],
  19: [1, 0, 0],
  20: [0, 0, 0],
  21: [1],
  22: [0],
}

/**
 * Where a two goes up, read off its commentary line: the event's desc, a
 * descid of docker/mysql/init/03-descriptions.sql (the user, 2026-12-05, on
 * "Great pass by Johnson, Smith only has to lay it in" drawn as a jumper from
 * 5 m). 'rim' is a lay-up or a shot under the basket, 'mid' a jumper, and
 * 'dunk' the one line that says dunk, drawn as one (the user, 2026-12-06).
 * A line that does not say where is left out, and the director keeps choosing
 * at random; a line that names the left side is not put there.
 */
const SHOT_LINES = [
  // 1, made two, assisted
  ['rim', 'finds $player1id under the basket and he finishes it', [1, 8, 14, 20, 263, 310, 333, 344, 494, 500]],
  ['rim', 'only has to lay it in', [3, 9, 15, 21, 275, 318, 336, 345, 495]],
  ['rim', 'cuts to the hoop, takes the feed', [4, 10, 16, 22, 276, 319, 337, 346, 496]],
  ['dunk', 'gets an easy dunk', [7, 13, 19, 259, 279, 330, 343, 493, 499]],
  // 2, made two, unassisted
  ['mid', 'creates his own shot and buries it', [2, 27, 282, 316, 351, 356]],
  ['mid', 'rises over the defence and knocks it down', [25, 280, 302, 349, 354, 503]],
  ['rim', 'no one is in front of him and he goes for an easy finish', [26, 281, 311, 350, 355]],
  // 3 and 4, missed two
  ['mid', "shoots from the left wing and it's a miss", [31, 285, 358]],
  ['rim', "shoots from the short distance, but it's a miss", [37, 359, 506]],
  ['mid', 'misses a difficult shot from the left angle', [40, 362]],
  // 12, and-one on a two
  ['rim', 'finishes despite the foul', [132, 135, 376, 398, 521]],
  ['mid', 'nails a jumper from the left but is caught', [133, 136, 377, 519, 522]],
  // 31, block
  ['rim', 'rejects $player1id at the rim', [251, 253, 264, 456, 458, 460, 462, 464, 547]],
]

export const SHOT_ZONES = new Map(SHOT_LINES.flatMap(([zone, , ids]) => ids.map(id => [id, zone])))

export function eventInfo(type) {
  return EVENTS[type] ?? { name: `Unknown event ${type}`, family: 'note' }
}
