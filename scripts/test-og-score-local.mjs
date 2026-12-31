// Local smoke test for a shared arcade score: writes sample pictures.
//   node scripts/test-og-score-local.mjs [out-dir]
import { writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { parseScore, scoreSvg, SHAPES, signOf, SIGNS } from '../netlify/functions/score.mjs';

const out = process.argv[2] ?? '/tmp';
const samples = {
  'best': ['p=7060&lv=14&m=6&b=purse&best=1', 'ElleBell'],
  'guest': ['p=640&lv=2&b=hand', null],
  // It kept going from a later level, under a long name.
  'kept': ['p=128450&lv=14&lf=12&m=1&b=rat', 'Bartholomew Featherston'],
  // A name the arcade letters don't have: the picture says Game over.
  'accent': ['p=21300&lv=22&m=11&b=fa&best=1', 'Zoë'],
  'pointed': ['p=9999999&lv=999&m=999&b=pointed&best=1', 'Daryl'],
  'match': ['p=1&lv=1&b=match', 'Q'],
  'dynamite': ['p=4180&lv=9&m=2&b=dynamite', 'Pat'],
};
for (const [k, [q, name]] of Object.entries(samples)) {
  const s = parseScore(new URL(`https://mahjongalley.com/score/joker-blaster?${q}`));
  for (const shape of Object.keys(SHAPES)) {
    writeFileSync(`${out}/og-score-${k}-${shape}.png`, new Resvg(scoreSvg(s, name, shape)).render().asPng());
  }
}
for (const bad of ['/score/joker-blaster', '/score/other?p=5&lv=1', '/score/joker-blaster?p=-5&lv=1', '/score/joker-blaster?p=<b>&lv=1']) {
  if (parseScore(new URL(`https://mahjongalley.com${bad}`)) !== null) throw new Error(`read a bad link: ${bad}`);
}
console.log('ok');
// Every sign, on the fullest picture.
for (let k = 0; k < SIGNS.length; k++) {
  const s = { points: 7060, level: 14, from: 1, mahjongs: 6, best: true, blaster: ['purse', 'match', 'rat', 'hand', 'dynamite', 'fa'][k], code: null };
  while (signOf(s) !== SIGNS[k]) s.points += 10;
  for (const shape of Object.keys(SHAPES)) writeFileSync(`${out}/og-score-sign${k}-${shape}.png`, new Resvg(scoreSvg(s, 'ElleBell', shape)).render().asPng());
}
// They come up about evenly over real-looking scores.
const count = SIGNS.map(() => 0);
for (let p = 200; p < 20000; p += 10) for (let level = 1; level < 25; level += 3) count[SIGNS.indexOf(signOf({ points: p, level, mahjongs: level % 6 }))] += 1;
console.log('signs', count.join(' '));
