// Local smoke test for a shared arcade score: writes sample pictures.
//   node scripts/test-og-score-local.mjs [out-dir]
import { writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import picture from '../netlify/functions/og-score.mjs';
import preview from '../netlify/functions/score-preview.mjs';
import { parseScore, scoreSvg, SHAPES, signOf, SIGNS } from '../netlify/functions/score.mjs';

const out = process.argv[2] ?? '/tmp';
const samples = {
  'best': 'p=7060&lv=14&m=6&b=purse&best=1',
  'guest': 'p=640&lv=2&b=hand',
  // It kept going from a later level.
  'kept': 'p=128450&lv=14&lf=12&m=1&b=rat',
  'fa': 'p=21300&lv=22&m=11&b=fa&best=1',
  'pointed': 'p=9999999&lv=999&m=999&b=pointed&best=1',
  'match': 'p=1&lv=1&b=match',
  'dynamite': 'p=4180&lv=9&m=2&b=dynamite',
};
for (const [k, q] of Object.entries(samples)) {
  const s = parseScore(new URL(`https://mahjongalley.com/score/joker-blast?${q}`));
  for (const shape of Object.keys(SHAPES)) {
    writeFileSync(`${out}/og-score-${k}-${shape}.png`, new Resvg(scoreSvg(s, shape)).render().asPng());
  }
}
for (const bad of ['/score/joker-blast', '/score/joker-blaster', '/score/other?p=5&lv=1', '/score/joker-blasters?p=5&lv=1', '/score/joker-blast?p=-5&lv=1', '/score/joker-blast?p=<b>&lv=1']) {
  if (parseScore(new URL(`https://mahjongalley.com${bad}`)) !== null) throw new Error(`read a bad link: ${bad}`);
}
// The game's old name: its links go to the new one, and its pictures still draw.
const Q = '?p=7060&lv=14&m=6&b=purse&best=1';
const AT = 'https://mahjongalley.com';
const page = async (path) => preview(new Request(AT + path));
const moved = await page(`/score/joker-blaster${Q}`);
if (moved.status !== 301 || moved.headers.get('location') !== `${AT}/score/joker-blast${Q}`) throw new Error('an old link goes astray');
const html = await (await page(`/score/joker-blast${Q}`)).text();
if (!html.includes(`content="${AT}/og/score/joker-blast.png${Q.replaceAll('&', '&amp;')}"`) || /joker.?blaster/i.test(html)) throw new Error('the page has the old name');
// The sender's code is on the button, whether or not their name could be read.
const invited = await (await page(`/score/joker-blast${Q}&i=ABCD2345`)).text();
if (!invited.includes('data-scheme="mahjong://invite/ABCD2345"')) throw new Error('the invite is lost');
const [oldPng, newPng] = await Promise.all(['joker-blaster', 'joker-blast'].map(async (g) => Buffer.from(await (await picture(new Request(`${AT}/og/score/${g}.png${Q}&shape=tall`))).arrayBuffer())));
if (newPng.length < 5000 || !oldPng.equals(newPng)) throw new Error('an old picture is not the new one');
console.log('ok');
// Every sign, on the fullest picture.
for (let k = 0; k < SIGNS.length; k++) {
  const s = { points: 7060, level: 14, from: 1, mahjongs: 6, best: true, blaster: ['purse', 'match', 'rat', 'hand', 'dynamite', 'fa', 'pointed'][k], code: null };
  while (signOf(s) !== SIGNS[k]) s.points += 10;
  for (const shape of Object.keys(SHAPES)) writeFileSync(`${out}/og-score-sign${k}-${shape}.png`, new Resvg(scoreSvg(s, shape)).render().asPng());
}
// They come up about evenly over real-looking scores.
const count = SIGNS.map(() => 0);
for (let p = 200; p < 20000; p += 10) for (let level = 1; level < 25; level += 3) count[SIGNS.indexOf(signOf({ points: p, level, mahjongs: level % 6 }))] += 1;
console.log('signs', count.join(' '));
