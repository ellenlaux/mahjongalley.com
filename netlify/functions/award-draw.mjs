/**
 * Draws the Deck the Halls Award: any moment of it, on a canvas. The motion,
 * the words and where everything sits come from award-scene.mjs, which the
 * app's repo builds from the files its own screen is drawn from, so what a
 * player sends is what they saw. This file only puts ink on a page.
 *
 * The stage is the app's shortest (402 x 800), with sky and snow carried on
 * past both sides. SHAPES: `tall` is 9:16, to post; `square` is a link's
 * preview, the award itself with the foot of the stage left off.
 */

import { readFile } from 'node:fs/promises';
import { getStore } from '@netlify/blobs';
import { createCanvas, GlobalFonts, loadImage, Path2D } from '@napi-rs/canvas';
import { AWARD_ART, AWARD_FONTS } from './award-assets.mjs';
import * as A from './award-scene.mjs';

const STAGE_H = A.STAGE_MIN_H;
/** Each shape's pixels, and how much of the stage's height it shows. */
export const SHAPES = {
  tall: { w: 1080, h: 1920, shows: STAGE_H },
  video: { w: 720, h: 1280, shows: STAGE_H },
  square: { w: 1200, h: 1200, shows: 700 },
};
const C = A.AWARD_COLORS;
const INTER_ASC = 0.96875, INTER_DESC = 0.2412;

/**
 * TAY Roony, which draws the name and the big words. Its licence doesn't let
 * the file be handed on, and this repo is public, so it is NOT here: it sits
 * in the site's private Netlify Blobs store, put there once with
 *   npx netlify-cli blobs:set award-fonts TAYRoony.otf --input <the file>
 * Without it nothing is drawn: no award in the wrong lettering.
 * AWARD_ROONY_FILE reads it from a disk instead, to try this out locally.
 */
async function roonyFont() {
  const local = process.env.AWARD_ROONY_FILE;
  if (local) return readFile(local);
  const data = await getStore('award-fonts').get('TAYRoony.otf', { type: 'arrayBuffer' });
  if (!data) throw new Error('TAYRoony.otf is not in the award-fonts store');
  return Buffer.from(data);
}

let ready = null;
function load() {
  return (ready ??= (async () => {
    GlobalFonts.register(await roonyFont(), 'AwardRoony');
    for (const [name, b64] of Object.entries(AWARD_FONTS)) GlobalFonts.register(Buffer.from(b64, 'base64'), `Award${name}`);
    const entries = await Promise.all(Object.entries(AWARD_ART).map(async ([k, b64]) => [k, await loadImage(Buffer.from(b64, 'base64'))]));
    return Object.fromEntries(entries);
  })().catch((e) => {
    // Asked again next time, not remembered as broken.
    ready = null;
    throw e;
  }));
}

/** A trinket's picture is named for its file: the id without its season. */
const fileOf = (art) => (art === A.PARCEL ? A.PARCEL : art.slice(A.AWARD_SET_ID.length + 1).replaceAll('_', '-'));

/** One line of words, its middle at x, in a line box `line` tall from y. */
function words(g, text, x, y, size, line, font) {
  const roony = font === 'AwardRoony';
  const asc = roony ? A.ROONY_ASCENT : INTER_ASC, desc = roony ? A.ROONY_DESCENT : INTER_DESC;
  g.font = `${size}px ${font}`;
  g.textAlign = 'center';
  g.fillStyle = C.ink;
  // TAY Roony's own space is wide; the award closes it up.
  g.wordSpacing = roony ? `${(-0.17 * size).toFixed(2)}px` : '0px';
  g.fillText(text, x, y + (line - (asc + desc) * size) / 2 + asc * size);
}
const faded = (g, o, draw) => {
  if (o <= 0) return;
  g.save();
  g.globalAlpha *= o;
  draw();
  g.restore();
};

/** Everything that doesn't change from one drawing to the next. */
export async function prepareAward(shared, name, shape = 'tall') {
  const art = await load();
  const { award, wrapped } = shared;
  const pieces = A.awardPieces(award);
  const aspects = Object.fromEntries(A.trinketsInSet(award.setId).map((t) => [t.id, t.aspect]));
  const scene = A.buildAwardScene({ pieces, aspects, wrapped, H: STAGE_H, words: 9 });
  const standing = A.awardStanding(award);
  const layout = A.layoutPaper({ H: STAGE_H, single: pieces.total === 1, name: name ?? A.AWARD_NO_NAME, standingLines: standing.length, signIn: false });
  const box = A.paperBox(STAGE_H), mid = box.w / 2;
  // The award's parts, each drawn once, so a drawing only moves and fades them.
  const parts = [
    (g) => g.drawImage(art.title, mid - A.TITLE_BOX.w / 2, layout.title, A.TITLE_BOX.w, A.TITLE_BOX.h),
    (g) => g.drawImage(art.sprig, mid - A.SPRIG_BOX.w / 2, layout.sprigs[0], A.SPRIG_BOX.w, A.SPRIG_BOX.h),
    (g) => words(g, A.AWARD_TO, mid, layout.to, 18, 24, 'AwardInterMedium'),
    (g) => layout.nameFit.lines.forEach((l, i) => words(g, l, mid, layout.name + i * layout.nameFit.line, layout.nameFit.size, layout.nameFit.line, 'AwardRoony')),
    (g) => words(g, A.AWARD_FOR, mid, layout.forWhat, 18, 24, 'AwardInterMedium'),
    (g) => words(g, A.awardCount(award), mid, layout.count, 28, 32, 'AwardRoony'),
    (g) => standing.forEach((l, i) => words(g, l, mid, layout.standing + i * 24, 18, 24, 'AwardInterMedium')),
    (g) => g.drawImage(art.sprig, mid - A.SPRIG_BOX.w / 2, layout.sprigs[1], A.SPRIG_BOX.w, A.SPRIG_BOX.h),
    (g) => {
      A.AWARD_THANKS.forEach((l, i) => words(g, l, mid, layout.thanks + i * 22, 16, 22, 'AwardInterMedium'));
      words(g, A.AWARD_SIGNED, mid, layout.signed, 16, 22, 'AwardInterSemiBold');
      g.drawImage(art.logo, mid - A.LOGO_BOX.w / 2, layout.logo, A.LOGO_BOX.w, A.LOGO_BOX.h);
    },
  ];
  const { w, h, shows } = SHAPES[shape];
  const scale = h / shows;
  // `left`: where the stage starts across the frame, in its own points.
  return { art, scene, parts, box, frame: { w, h, scale, left: (w / scale - A.STAGE_W) / 2 } };
}

/** Draws the moment `F` (twelve a second) onto a canvas of its shape. */
export function drawAward(g, p, F) {
  const { art, scene: s } = p;
  const { w: W, h: H, scale: SCALE, left: LEFT } = p.frame;
  const f = Math.floor(F), G = F - s.treeFrom, act = F < s.treeFrom ? 0 : F < s.awardFrom ? 1 : 2;
  const pic = (t, x, y, r, sx = 1, sy = 1) => {
    g.save();
    g.translate(x, y);
    g.rotate((r * Math.PI) / 180);
    g.scale(sx, sy);
    g.drawImage(art[fileOf(t.art)], -t.w / 2 - t.e, -t.h / 2 - t.e, t.w + t.e * 2, t.h + t.e * 2);
    g.restore();
  };
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = C.sky;
  g.fillRect(0, 0, W, H);
  g.setTransform(SCALE, 0, 0, SCALE, LEFT * SCALE, 0);

  // Snow, a sheet at a time; each sheet follows itself down.
  g.fillStyle = C.snow;
  s.flakes.forEach((sheet, k) => {
    const fall = (f * A.SNOW_SPEED[k]) % s.H, sway = A.snowSway(f, k);
    for (const q of sheet) for (const up of [0, -s.H]) for (const over of [-A.STAGE_W, 0, A.STAGE_W]) {
      g.beginPath();
      g.arc(q.x + sway + over, q.y + fall + up, q.r, 0, 7);
      g.fill();
    }
  });

  const down = act === 0 ? { hillY: s.hillY, hill: 0, bag: 0 } : A.groundAt(G, s.H, s.hillY, s.bagDrop);
  const { head, len } = act === 0 ? { head: 0, len: s.treeLen } : A.garlandAt(G, s.treeLen, s.ringLen, s.road.len);
  const A2 = F - s.awardFrom;

  // The hill.
  g.save();
  g.translate(0, down.hillY);
  g.fillStyle = C.snow;
  g.fill(path(A.HILL.ground));
  g.strokeStyle = C.ink;
  g.lineWidth = 3;
  g.stroke(path(A.HILL.ground));
  g.strokeStyle = C.snowShade;
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.stroke(path(A.HILL.marks));
  g.restore();

  // The headlines.
  const top = Math.round(s.H * 0.12);
  const says = (lines, o) => faded(g, o, () => lines.forEach((l, i) => words(g, l, A.STAGE_W / 2, top + i * 36, 32, 36, 'AwardRoony')));
  const counted = act === 0 ? s.pouch.counted[f] : s.total;
  if (act < 2) says(A.awardOpening(counted), act === 0 ? 1 : A.clamp01(1 - G / 3));
  if (act === 1) says(A.awardHang(s.total), A.hangWordsAt(G, A.along(s.road.ys, Math.max(0, head)), s.H));

  // The award.
  if (act === 2) {
    g.save();
    g.translate(p.box.x, p.box.y + A.paperDropAt(Math.floor(A2), s.H));
    g.fillStyle = C.paperShade;
    g.beginPath();
    g.roundRect(4, 7, p.box.w, p.box.h, 20);
    g.fill();
    g.fillStyle = C.paper;
    g.beginPath();
    g.roundRect(0, 0, p.box.w, p.box.h, 20);
    g.fill();
    p.parts.forEach((draw, i) => faded(g, A.wordAt(A2, i), () => draw(g)));
    g.restore();
  }

  // The pouch, back then front, with what sits in it between.
  const held = Math.min(f, s.pouchFrames - 1), lean = act === 1 ? A.pullAt(G) : act === 0 ? s.pouch.r[held] : 0;
  const pose = act === 0 ? [s.pouch.sx[held], s.pouch.sy[held]] : [1 - Math.abs(lean) * 0.006, 1 + Math.abs(lean) * 0.008];
  const large = act > 0 || s.pouch.large[held];
  const inBag = (draw) => {
    g.save();
    g.translate(s.bag.x + s.bag.w * A.BAG_PIVOT.x, s.bag.y + s.bag.h + down.bag);
    g.rotate((lean * Math.PI) / 180);
    g.scale(...pose);
    g.translate(-s.bag.w * A.BAG_PIVOT.x, -s.bag.h);
    draw();
    g.restore();
  };
  const bagSeen = act < 2 || A2 <= 30;
  if (bagSeen) inBag(() => {
    if (large) g.drawImage(art['pouch-large-back'], 0, 0, s.bag.w, s.bag.h);
    for (const t of [...s.pile].reverse()) {
      if (F < t.from || F >= t.leaves) continue;
      const at = (xs) => A.trackAt(xs, F, t.from, t.per, false);
      pic(t, at(t.x), at(t.y), at(t.r));
    }
  });

  // Falling in, cut off at the tie.
  if (act === 0) {
    g.save();
    g.beginPath();
    g.rect(-LEFT, -50, W / SCALE, s.cutY + 50);
    g.clip();
    for (const t of s.falling) {
      if (F < t.from || !A.trackAt(t.v, F, t.from, t.per, false)) continue;
      const at = (xs) => A.trackAt(xs, F, t.from, t.per, false);
      pic(t, at(t.x), at(t.y), at(t.r));
    }
    g.restore();
  }

  // The garland: knots, the rope over them, then the trinkets.
  if (head > 0) {
    const boil = Math.floor(f / 4);
    s.knots.forEach((k, i) => {
      const d = head - (1 - k.u) * len;
      if (d < 0) return;
      g.save();
      g.translate(A.along(s.road.xs, d), A.along(s.road.ys, d));
      g.rotate(A.along(s.road.as, d) + ((boil + i) % 2 ? 0.045 : -0.045));
      g.drawImage(art[`node-${k.art}`], -A.KNOT_BOX / 2, -A.KNOT_BOX / 2, A.KNOT_BOX, A.KNOT_BOX);
      g.restore();
    });
    g.strokeStyle = C.stem;
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    for (let d = Math.max(0, head - len), first = true; ; d = Math.min(head, d + 4), first = false) {
      const x = A.along(s.road.xs, d), y = A.along(s.road.ys, d);
      if (first) g.moveTo(x, y);
      else g.lineTo(x, y);
      if (d >= head) break;
    }
    g.stroke();
    const { round } = A.garlandAt(G, s.treeLen, s.ringLen, s.road.len);
    for (const o of s.hung) {
      const d = head - (1 - o.u) * len;
      if (d < s.skip - 26) continue;
      const x = A.withinStage(A.along(s.road.xs, d), o.w, o.e), y = A.along(s.road.ys, d) + o.h * A.mix(0.36, 0.06, round);
      const a = (A.trackAt(o.swing, G, 0, 2, true) * Math.PI) / 180, up = o.h * 0.42;
      // It swings from a point just under its own top.
      pic(o, x - Math.sin(-a) * -up, y - up + Math.cos(a) * up, (a * 180) / Math.PI);
    }
  }

  if (bagSeen) inBag(() => {
    const { w, h } = s.bag;
    g.fillStyle = '#FFE3F0';
    g.beginPath();
    g.roundRect(w * 0.1, h * 0.38, w * 0.75, h * 0.46, w * 0.18);
    g.fill();
    if (large) g.drawImage(art['pouch-large-front'], 0, 0, w, h);
    else g.drawImage(art['pouch-small'], 0, A.BAG_SMALL.y * 0.8, A.BAG_SMALL.w * 0.8, A.BAG_SMALL.h * 0.8);
  });

  for (const t of s.spilled) {
    if (F < t.from || !A.trackAt(t.v, F, t.from, t.per, false)) continue;
    const at = (xs) => A.trackAt(xs, F, t.from, t.per, act > 0);
    pic(t, at(t.x), at(t.y), at(t.r));
  }
}

const paths = new Map();
function path(d) {
  if (!paths.has(d)) paths.set(d, new Path2D(d));
  return paths.get(d);
}
export const newPage = (p) => createCanvas(p.frame.w, p.frame.h);
