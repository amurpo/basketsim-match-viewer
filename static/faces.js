// Draws the players' portraits: every element with class "bs-face" and a
// data-face attribute holding the stored face. The face is chosen on the
// server; this only draws it, with facesjs, and applies what depends on the
// moment rather than on the player, age, and the two things facesjs cannot
// draw by itself: the eye colour and a coach's outfit.

import { display } from "./facesjs/display.js";
import svgs from "./facesjs/svgs.js";

// Which path of each eye drawing is the pupil, counted from 0. Read off the
// drawings of facesjs 5.0.3: it is the round one, second in most of them and
// third where an eyelid is drawn before it.
const PUPIL = {
  eye1: 1, eye2: 1, eye4: 1, eye5: 1, eye6: 1, eye7: 1, eye8: 1, eye9: 1,
  eye10: 1, eye11: 1, eye16: 1, eye17: 1, eye18: 1, eye19: 1,
  eye3: 2, eye12: 2, eye13: 2, eye14: 2, eye15: 2,
};

const GREY = "#9a9590";
const LIGHT_GREY = "#cbc7c1";

// --- coaches' outfits ------------------------------------------------------
//
// A coach wears one of three outfits instead of a jersey (the user,
// 2026-12-01): his stored face names it as its jersey, an id facesjs does not
// have, and it is drawn here. The cloth is clipped to the outline of the body
// facesjs draws, so it fits any of the five bodies and their widths, and the
// outline is drawn again on top. Whatever the cloth leaves uncovered at the
// neck is the body's own skin. The chin is at y 500 of the 400x600 canvas.

// neckline is a curve under the chin, from one side of the neck to the other:
// its ends at y top, its middle at about (top + low) / 2.
const neckline = (top, low) => `M124 ${top}Q200 ${low} 276 ${top}`;

// cloth covers the whole body but the neck above that curve.
const cloth = (top, low, fill) =>
  `<path fill="${fill}" d="M-10 612V290H124V${top}Q200 ${low} 276 ${top}V290H410V612Z"/>`;

// The suit: the coach's own colours, stored with his face, so the same on the
// market and at any club. Shirt and collar, the tie, then the jacket open in a
// V down to the edge of the picture, with its lapels.
function suit(face) {
  const o = face.outfit || {};
  const jacket = o.suit || "#2b2e33";
  const shirt = o.shirt || "#f7f7f5";
  const tie = o.tie || "#7a1f2b";
  return cloth(450, 560, shirt) +
    `<path fill="${shirt}" stroke="#000" stroke-width="4" stroke-linejoin="round" d="M126 452L197 521L166 552L132 488ZM274 452L203 521L234 552L268 488Z"/>` +
    `<path fill="${tie}" stroke="#000" stroke-width="4" stroke-linejoin="round" d="M189 514H211L207 537H193ZM193 537H207L216 600L200 614L184 600Z"/>` +
    `<path fill="${jacket}" d="M-10 612V290H142V462L172 612H228L258 462V290H410V612Z"/>` +
    `<path fill="rgba(0,0,0,.2)" stroke="#000" stroke-width="3" stroke-linejoin="round" d="M142 462L110 528L166 612H172ZM258 462L290 528L234 612H228Z"/>` +
    `<path fill="none" stroke="#000" stroke-width="5" d="M142 462L172 612M258 462L228 612"/>`;
}

// The tracksuit top, in the club's colours like a player's jersey: a stand
// collar up to the jaw, a stripe down each shoulder and a zip. The stripes run
// inside the shoulders of all five bodies.
const STRIPES = "M150 512C122 524 92 536 72 548C56 560 44 584 38 612M250 512C278 524 308 536 328 548C344 560 356 584 362 612";
function tracksuit() {
  return cloth(440, 548, "$[primary]") +
    `<path fill="none" stroke="#000" stroke-width="16" d="${STRIPES}"/>` +
    `<path fill="none" stroke="$[secondary]" stroke-width="10" d="${STRIPES}"/>` +
    `<path fill="none" stroke="#000" stroke-width="6" d="${neckline(440, 548)}"/>` +
    `<path fill="none" stroke="#000" stroke-width="3" d="${neckline(470, 578)}"/>` +
    `<path fill="none" stroke="#000" stroke-width="4" d="M200 490V612"/>` +
    `<rect x="194" y="526" width="12" height="20" rx="3" fill="#c9c9c9" stroke="#000" stroke-width="3"/>`;
}

// The white shirt of a trainer, not a basketball one. First a round-necked
// T-shirt with a whistle on a cord, which at the portrait's size read as a
// medal (the user, 2026-12-01: "what is that, a medal and a T-shirt?"); now a
// white polo, after a photo the user gave, without its lanyard ("I mean the
// shirt more than anything, the rest does not matter"): a soft collar open at
// the neck, a buttoned placket and short sleeves. The sleeves' seams are a
// light grey: in black they cut the shoulders off the arms ("the line between
// shoulders and arms is very marked").
const WHITE = "#f6f6f4";
function tee() {
  return `<path fill="${WHITE}" d="M-10 612V290H124V450L200 532L276 450V290H410V612Z"/>` +
    `<path fill="none" stroke="#cfcfca" stroke-width="2" d="M64 526C58 556 52 586 52 612M336 526C342 556 348 586 348 612"/>` +
    `<path fill="${WHITE}" stroke="#000" stroke-width="3" d="M191 528V612H209V528"/>` +
    `<circle cx="200" cy="552" r="4" fill="#d8d8d4" stroke="#000" stroke-width="2"/>` +
    `<circle cx="200" cy="580" r="4" fill="#d8d8d4" stroke="#000" stroke-width="2"/>` +
    `<path fill="${WHITE}" stroke="#000" stroke-width="4" stroke-linejoin="round" d="M122 448C146 480 172 506 198 530L176 560C150 552 130 536 116 512ZM278 448C254 480 228 506 202 530L224 560C250 552 270 536 284 512Z"/>`;
}

// A colour light enough that dark things show on it.
function light(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return true;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5;
}

// The hoodie, after a photo the user gave: the hood lying around the neck and
// crossing on the chest, a T-shirt under it, and the two drawstrings hanging
// out of the picture. Strings first, so they come out from under the hood. Its
// colour is the coach's own, stored with his face; the T-shirt and the strings
// are dark on a light hoodie and light on a dark one. A face without a colour
// is the heather grey of the photo.
const HOOD = "M128 446Q146 520 200 568M272 446Q254 520 200 568";
function hoodie(face) {
  const colour = (face.outfit && face.outfit.hoodie) || "#a3a6aa";
  const under = light(colour) ? "#2b2b2e" : "#e9e9e6";
  return cloth(458, 580, under) +
    `<path fill="${colour}" d="M-10 612V290H126V450L200 566L274 450V290H410V612Z"/>` +
    `<path fill="none" stroke="${under}" stroke-width="4" d="M184 548V612M216 548V612"/>` +
    `<path fill="none" stroke="#000" stroke-width="30" stroke-linecap="round" d="${HOOD}"/>` +
    `<path fill="none" stroke="${blend(colour, "#ffffff", 0.15)}" stroke-width="24" stroke-linecap="round" d="${HOOD}"/>`;
}

// A shirt on its own, after a photo the user gave: open at the neck, a pointed
// collar and a buttoned front, in the coach's own colour, stored with his face
// like a suit's: one of a few plain ones that go with any club's.
function shirt(face) {
  const colour = (face.outfit && face.outfit.shirt) || "#cfe0f0";
  return `<path fill="${colour}" d="M-10 612V290H124V450L200 530L276 450V290H410V612Z"/>` +
    `<path fill="none" stroke="#000" stroke-width="3" d="M200 532V612"/>` +
    `<circle cx="207" cy="558" r="3.5" fill="#f7f7f5" stroke="#000" stroke-width="2"/>` +
    `<circle cx="207" cy="592" r="3.5" fill="#f7f7f5" stroke="#000" stroke-width="2"/>` +
    `<path fill="${colour}" stroke="#000" stroke-width="4" stroke-linejoin="round" d="M120 446L198 528L172 566L124 508ZM280 446L202 528L228 566L276 508Z"/>`;
}

const OUTFITS = {
  "coach-suit": suit, "coach-tracksuit": tracksuit, "coach-tee": tee,
  "coach-hoodie": hoodie, "coach-shirt": shirt,
};

// --- coaches' glasses -------------------------------------------------------
//
// Four pairs facesjs does not have, for coaches (the user, 2026-12-01: "add
// more kinds of glasses"), stored as the face's glasses id and put in for one
// draw like the outfits. Drawn where facesjs draws its own: the eyes are at
// (140, 310) and (260, 310), the brows at 270, the ears at 55 and 345, and
// display.js narrows the pair with the face. The lenses are lightly tinted so
// the eyes show through.
const LENS = "rgba(150,150,175,.3)";
const GOLD = "#a8863a";
const SILVER = "#8d939a";
const TORTOISE = "#5b3a24";
const SPECS = {
  "coach-glasses-round":
    `<g fill="${LENS}" stroke="${GOLD}" stroke-width="5"><circle cx="140" cy="313" r="36"/><circle cx="260" cy="313" r="36"/></g>` +
    `<path fill="none" stroke="${GOLD}" stroke-width="5" d="M176 308Q200 294 224 308M104 304L55 296M296 304L345 296"/>`,
  "coach-glasses-wire":
    `<g fill="${LENS}" stroke="${SILVER}" stroke-width="4"><rect x="92" y="287" width="96" height="52" rx="16"/><rect x="212" y="287" width="96" height="52" rx="16"/></g>` +
    `<path fill="none" stroke="${SILVER}" stroke-width="4" d="M188 303Q200 296 212 303M92 298L52 292M308 298L348 292"/>`,
  "coach-glasses-tortoise":
    `<g fill="${LENS}" stroke="#000" stroke-width="13" stroke-linejoin="round"><path d="M90 290H190V326Q190 344 168 344H112Q90 344 90 326ZM210 290H310V326Q310 344 288 344H232Q210 344 210 326Z"/></g>` +
    `<g fill="none" stroke="${TORTOISE}" stroke-width="9" stroke-linejoin="round"><path d="M90 290H190V326Q190 344 168 344H112Q90 344 90 326ZM210 290H310V326Q310 344 288 344H232Q210 344 210 326Z"/></g>` +
    `<path fill="none" stroke="${TORTOISE}" stroke-width="9" d="M190 300H210M90 296L52 290M310 296L348 290"/>`,
  "coach-glasses-browline":
    `<g fill="${LENS}" stroke="${SILVER}" stroke-width="3"><rect x="92" y="288" width="96" height="52" rx="18"/><rect x="212" y="288" width="96" height="52" rx="18"/></g>` +
    `<path fill="none" stroke="#000" stroke-width="13" stroke-linecap="round" d="M96 292Q140 282 184 292M216 292Q260 282 304 292"/>` +
    `<path fill="none" stroke="#2b2b2e" stroke-width="9" stroke-linecap="round" d="M96 292Q140 282 184 292M216 292Q260 282 304 292"/>` +
    `<path fill="none" stroke="${SILVER}" stroke-width="4" d="M188 300Q200 294 212 300M92 296L52 290M308 296L348 290"/>`,
};

let clips = 0;

// outfit is the drawing of the face's outfit, to stand in for the jersey, or
// null for a face in a jersey.
function outfit(face) {
  const draw = OUTFITS[face.jersey && face.jersey.id];
  const body = /d="([^"]+)"/.exec(svgs.body[face.body && face.body.id] || "");
  if (!draw || !body) return null;
  const clip = "bs-outfit-" + ++clips;
  return `<defs><clipPath id="${clip}"><path d="${body[1]}"/></clipPath></defs>` +
    `<g clip-path="url(#${clip})">${draw(face)}</g>` +
    `<path fill="none" stroke="#000" stroke-width="6" d="${body[1]}"/>`;
}

// tintPupil returns the eye drawing with its pupil filled in colour. The
// outline keeps its black.
function tintPupil(svg, index, colour) {
  let n = -1;
  return svg.replace(/<path([^>]*)>/g, (whole, attrs) => {
    n++;
    if (n !== index) return whole;
    if (/style="[^"]*fill:[^;"]*/.test(attrs)) {
      return "<path" + attrs.replace(/fill:[^;"]*/, "fill:" + colour) + ">";
    }
    if (/style="/.test(attrs)) {
      return "<path" + attrs.replace(/style="/, 'style="fill:' + colour + ";") + ">";
    }
    return "<path" + attrs.replace(/\/?$/, "") + ' style="fill:' + colour + '"' + (attrs.endsWith("/") ? "/" : "") + ">";
  });
}

function blend(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

// The match viewer also draws portraits after page load. Share the player
// cards' rendering and age rules; clone so replaying a play cannot repeatedly
// grey the stored hair or keep a previous team's jersey (owner, 2026-10-27).
export function drawFace(el, storedFace, opts = {}) {
  const face = structuredClone(storedFace);
  // The jersey is the club's, not the player's: every player of a club
  // wears the same one, in its colours. The server works it out from the
  // club's shirt; a stored face keeps its own only if none is given.
  if (opts.jersey) face.jersey = { id: opts.jersey };
  if (Array.isArray(opts.colors) && opts.colors.length === 3) face.teamColors = opts.colors;

  // Greyer with the years. Only coaches reach 45 (the user, 2026-12-01), and
  // the beard greys with the hair: facesjs draws both in hair.color. A coach
  // whose face says noGrey keeps his colour.
  const age = parseInt(opts.age, 10) || 0;
  if (age < 18) face.facialHair = { id: "none" };
  if (age >= 33 && !face.noGrey && /^#[0-9a-f]{6}$/i.test(face.hair.color)) {
    if (age >= 55) face.hair.color = blend(face.hair.color, LIGHT_GREY, 0.85);
    else if (age >= 45) face.hair.color = blend(face.hair.color, GREY, 0.75);
    else face.hair.color = blend(face.hair.color, GREY, age >= 36 ? 0.55 : 0.3);
  }

  // The drawings are shared by every portrait on the page, so the tinted eye
  // and a coach's outfit and glasses are put in only for this one draw and
  // taken out after.
  const id = face.eye && face.eye.id;
  const original = svgs.eye[id];
  if (original && face.eyeColor && PUPIL[id] !== undefined) {
    svgs.eye[id] = tintPupil(original, PUPIL[id], face.eyeColor);
  }
  const extra = [];
  const dress = outfit(face);
  if (dress) extra.push(["jersey", face.jersey.id, dress]);
  const specs = face.glasses && SPECS[face.glasses.id];
  if (specs) extra.push(["glasses", face.glasses.id, specs]);
  for (const [kind, name, drawing] of extra) svgs[kind][name] = drawing;
  try {
    display(el, face);
  } finally {
    if (original) svgs.eye[id] = original;
    for (const [kind, name] of extra) delete svgs[kind][name];
  }
}

for (const el of document.querySelectorAll(".bs-face[data-face]")) {
  let face;
  try {
    face = JSON.parse(el.dataset.face);
  } catch {
    continue;
  }
  let colors = null;
  try {
    colors = JSON.parse(el.dataset.colors || "null");
  } catch {}
  drawFace(el, face, { age: el.dataset.age, jersey: el.dataset.jersey, colors });
}
