/**
 * score — a shared arcade score: what its link may say, the words around it,
 * and its picture, in the game's own arcade look (Ellen 2026-12-31: "for share,
 * let's not print a receipt"). Pure: the picture is an SVG string.
 *
 *   /score/joker-blast?p=7060&lv=14&m=6&b=purse&best=1&i=ABCD2345&d=2026-12-31
 *
 * Every value is a number, a date, or a word from a list here. The name comes
 * from the invite peek, never the link.
 */

import { ART } from './og-score-assets.mjs';

/** The blasters, as the app names them, and what each one fires. */
const SHOT = { purse: 'coin', pointed: 'sparkle', match: 'flame', rat: 'circle', dynamite: 'spark', hand: 'ball', fa: 'fire' };

/** The game's name in its links, and the one it had until 2027-01-01: links
 *  already sent, and phones on an older version of the app, still use that. */
export const GAME = 'joker-blast';
export const OLD_GAME = 'joker-blaster';

/** The link, read; null for a game that isn't here or a link with no score. */
export function parseScore(url) {
  const game = /\/score\/([a-z-]+?)(?:\.png)?\/?$/.exec(url.pathname)?.[1];
  if (game !== GAME && game !== OLD_GAME) return null;
  const q = url.searchParams;
  const number = (token, digits) => (new RegExp(`^\\d{1,${digits}}$`).test(q.get(token) ?? '') ? Number(q.get(token)) : 0);
  const points = number('p', 7);
  const level = number('lv', 3);
  if (points < 1 || level < 1) return null;
  const from = number('lf', 3);
  const b = q.get('b') ?? '';
  const i = (q.get('i') ?? '').toUpperCase();
  return {
    points, level, from: from > 1 && from <= level ? from : 1, mahjongs: number('m', 3),
    best: q.get('best') === '1',
    blaster: Object.hasOwn(SHOT, b) ? b : 'purse',
    code: /^[A-Z2-9]{8}$/.test(i) ? i : null,
  };
}

const grouped = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');

/** The page's title and description, and the picture in words. */
export function scoreCopy(s, name) {
  const pts = `${grouped(s.points)} points`;
  const facts = [s.from > 1 ? `Levels ${s.from} to ${s.level}` : `Level ${s.level}`, ...(s.mahjongs ? [`${s.mahjongs} ${s.mahjongs === 1 ? 'Mahjong' : 'Mahjongs'}`] : [])].join(' · ');
  return {
    title: name
      ? s.best ? `${name}’s new Joker Blast hi-score: ${pts}` : `${name} scored ${pts} on Joker Blast`
      : `Joker Blast · ${s.best ? 'new hi-score · ' : ''}${pts}`,
    description: `${facts}. Can you beat it? Come play on Mahjong Alley.`,
  };
}

/** The app's colors for the game (theme/blasterColors, the first palette). */
const C = { ground: '#000000', ink: '#F6F2EA', quiet: '#96938A', gold: '#E0B86A' };

/** The app's arcade letters (components/dev/PixelText): seven rows a letter,
 *  each a five-bit number, left to right. */
const GLYPHS = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17], I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16], Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4], U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 17, 10, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31],
  3: [31, 2, 4, 2, 1, 17, 14], 4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14],
  6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14],
  9: [14, 17, 17, 15, 1, 2, 12],
  '.': [0, 0, 0, 0, 0, 12, 12], ',': [0, 0, 0, 0, 12, 4, 8], '?': [14, 17, 1, 2, 4, 0, 4],
  '!': [4, 4, 4, 4, 4, 0, 4], '-': [0, 0, 0, 14, 0, 0, 0], '’': [12, 4, 8, 0, 0, 0, 0],
};
const cols = (text) => text.length * 6 - 1;

/** Words centered on `x`, their top at `y`, one square `px` wide. */
function letters(text, x, y, px, color) {
  const left = x - (cols(text) * px) / 2;
  let d = '';
  [...text.toUpperCase()].forEach((c, n) => {
    (GLYPHS[c] ?? []).forEach((bits, row) => {
      for (let k = 0; k < 5; k++) if (bits & (16 >> k)) d += `M${n * 6 + k} ${row}h1v1h-1z`;
    });
  });
  return `<path transform="translate(${left} ${y}) scale(${px})" d="${d}" fill="${color}"/>`;
}
const drawing = (id, x, y, w, turn = 0) => {
  const a = ART[id];
  const h = (w * a.h) / a.w;
  return `<image x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" transform="rotate(${turn} ${x} ${y})" xlink:href="data:image/png;base64,${a.b64}"/>`;
};

/** The joke under the tiles, a line at a time (Ellen 2026-12-31: "something
 *  funny … like No Singles. No Pairs.", then "mix"; all hers but the first). A
 *  game always gets the same one, so its card, page and tall picture agree. */
export const SIGNS = [
  ['No singles.', 'No pairs.', 'No mercy.'],
  ['Three’s a party.', 'Two’s a funeral.'],
  ['Parties of three', 'or more only.'],
  ['No singles.', 'No pairs.', 'Ever.'],
  ['This joker was', 'in a pair. Was.'],
  ['What do you call', 'a joker in a pair?', 'A dead hand.'],
  ['No pungs were', 'harmed in the making', 'of this game.'],
];
export const signOf = (s) => SIGNS[(s.points / 10 + s.level * 7 + s.mahjongs * 3 | 0) % SIGNS.length];

/** Square for a link's preview and its page; tall for a Story, clear of what
 *  Instagram and TikTok lay over the top and the foot. `name`, `score` and
 *  `foot` are tops; `tiles` and `joke` are middles. */
export const SHAPES = {
  square: { w: 1200, h: 1200, most: 1040, name: 62, score: 170, tiles: 604, tile: 232, joke: 968 },
  tall: { w: 1080, h: 1920, most: 900, name: 330, score: 440, tiles: 890, tile: 240, joke: 1280, foot: 1530 },
};

/** The game's name, the score, the pair coming apart around the shot that did
 *  it, and the joke. No more than that (Ellen 2026-12-31: "simplify the share
 *  card"): whose it is, whether it's a hi-score and the dare are already in the
 *  message and the title it arrives with. */
export function scoreSvg(s, shape = 'square') {
  const L = SHAPES[shape];
  const mid = L.w / 2;
  const fit = (text, px) => Math.min(px, L.most / cols(text));
  const out = [letters('Joker Blast', mid, L.name, 7, C.ink)];
  const score = grouped(s.points);
  // A long score is smaller, and stays in the middle of its room.
  const big = fit(score, 28);
  out.push(letters(score, mid, L.score + (28 - big) * 3.5, big, C.gold));

  const apart = L.tile * 0.78;
  out.push(drawing('bam', mid - apart, L.tiles, L.tile, 11), drawing('joker', mid + apart, L.tiles, L.tile, -11));
  const shot = SHOT[s.blaster];
  out.push(drawing(shot, mid, L.tiles + L.tile * 0.42, L.tile * 0.4));

  const joke = signOf(s);
  const px = Math.min(...joke.map((line) => fit(line, 10)));
  const top = L.joke - (px * (11 * joke.length - 4)) / 2;
  joke.forEach((line, n) => out.push(letters(line, mid, top + n * px * 11, px, C.ink)));
  // Posted, it has no title under it to say where the game is.
  if (L.foot) out.push(letters('Mahjong Alley', mid, L.foot, 5, C.quiet));

  // The glass: fine dark lines across, the way those screens were drawn.
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${L.w}" height="${L.h}" viewBox="0 0 ${L.w} ${L.h}"><defs><pattern id="lines" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="2" fill="#000" fill-opacity="0.13"/></pattern></defs><rect width="100%" height="100%" fill="${C.ground}"/>${out.join('')}<rect width="100%" height="100%" fill="url(#lines)"/></svg>`;
}
