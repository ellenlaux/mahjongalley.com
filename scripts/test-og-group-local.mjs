// Checks a group link's page and card with the database stood in for, and
// writes the sample cards and pages.
//   node scripts/test-og-group-local.mjs [out-dir] [--serve]
// --serve then answers /g/<address> on http://localhost:8899 to look at.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { BADGE_FILES, parseGroupLink } from '../netlify/functions/group.mjs';
import { TILE_SVG_B64 } from '../netlify/functions/og-group-assets.mjs';
import page from '../netlify/functions/group-preview.mjs';
import card, { drawable } from '../netlify/functions/og-group.mjs';

const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith('--')) ?? '/tmp';
const SITE = 'https://mahjongalley.com';

// peek_group as migration 0174 answers it.
const pub = (name, badge, member_count) => ({ name, badge, visibility: 'public', member_count });
const priv = (badge) => ({ name: null, badge, visibility: 'private', member_count: null });
const GROUPS = {
  'tuesday-mahj': pub('Tuesday Mahj', 'dots_5_1', 12),
  'just-me': pub('Bam Bam', 'bams_2_1', 1),
  family: priv('flower_2'),
  // Were the database ever to say more about a private group than it should.
  leaky: { ...priv('dots_1_1'), name: 'The Riveras', member_count: 5, from_handle: 'ruth' },
  long: pub('The Thursday Night Mahjong Club', 'wind_W_1', 50),
  'long-word': pub('Wwwwwwwwwwwwwwwwwwwwwwwwwwwwww', 'blank_1', 2),
  emoji: pub('Crak Addicts 🀄️🔥', 'craks_9_1', 9),
  'all-emoji': pub('🔥🔥🔥', 'joker_1', 6),
  marks: pub(`<b>"A" & $& 'B'</b>`, 'dragon_R_1', 3),
  'new-badge': pub('A Badge Of Tomorrow', 'moon_9', 4),
};
const asked = [];
let mode = 'ok';
globalThis.fetch = async (url, init) => {
  assert.equal(String(url), 'https://bhtuztrwgpyzhxipcjda.supabase.co/rest/v1/rpc/peek_group');
  const { p_address, p_by } = JSON.parse(init.body);
  asked.push([p_address, p_by]);
  if (mode === 'network') throw new Error('offline');
  if (mode !== 'ok') return new Response('{}', { status: mode });
  const g = Object.hasOwn(GROUPS, p_address) ? GROUPS[p_address] : null;
  const from_handle = g?.visibility === 'public' && p_by === 'RUTH2345' ? 'ruth' : null;
  return Response.json(g ? [{ ...g, address: p_address, ...(p_address === 'leaky' ? {} : { from_handle }) }] : []);
};
const get = async (handler, path) => {
  const res = await handler(new Request(SITE + path));
  return { status: res.status, headers: res.headers, res };
};
const html = async (path) => {
  const r = await get(page, path);
  return { ...r, text: await r.res.text() };
};

// The two things read off a link, and nothing else.
const read = (path) => Object.values(parseGroupLink(new URL(SITE + path)));
assert.deepEqual(read('/g/Tuesday-Mahj?by=ruth2345&x=1'), ['tuesday-mahj', 'RUTH2345']);
assert.deepEqual(read('/og/g/tuesday-mahj.png?by=RUTH2345'), ['tuesday-mahj', 'RUTH2345']);
assert.deepEqual(read('/g/tuesday-mahj/?by=RUTH0123'), ['tuesday-mahj', null]);
for (const bad of ['/g/', '/g/ab', '/g/-abc', '/g/a--b', '/g/a_b_c', '/g/a%20b', `/g/${'a'.repeat(31)}`, '/g/a/b', '/g/%3Cb%3E']) {
  assert.equal(read(bad)[0], null, bad);
  asked.length = 0;
  assert.equal((await html(bad)).status, 404, bad);
  assert.equal(asked.length, 0, `${bad} reached the database`);
}

// Public: the count, and the sender only when the database names them.
let r = await html('/g/tuesday-mahj?by=RUTH2345');
assert.equal(r.status, 200);
for (const s of ['<h1 dir="auto">Tuesday Mahj</h1>', 'Public group · 12 members<br />From @ruth', '/assets/tiles/dot_5.svg', `${SITE}/og/g/tuesday-mahj.png?by=RUTH2345`, 'ct=link-group', 'content="noindex"']) assert.ok(r.text.includes(s), s);
r = await html('/g/tuesday-mahj?by=XXXX2345');
assert.ok(!r.text.includes('From @') && !r.text.includes('XXXX2345'), 'an outsider’s code shows nobody and is not printed');
assert.ok((await html('/g/just-me')).text.includes('Public group · 1 member<'));

// Private: a badge, whatever the link says and whatever the database adds.
for (const address of ['family', 'leaky']) {
  r = await html(`/g/${address}?by=RUTH2345`);
  assert.equal(r.status, 200);
  assert.ok(r.text.includes('<h1 dir="auto">Private group</h1>') && r.text.includes('<title>Private group · Mahjong Alley</title>'));
  assert.ok(!/Riveras|member|@ruth|RUTH2345|null/.test(r.text), 'a private page says its name, who or how many');
}

// No way into the app yet, on any answer.
for (const path of ['/g/tuesday-mahj', '/g/family', '/g/nobody']) assert.ok(!/mahjong:\/\/|apple-itunes-app/.test((await html(path)).text), path);

// A player's text is text.
r = await html('/g/marks');
assert.ok(r.text.includes('<h1 dir="auto">&lt;b&gt;&quot;A&quot; &amp; $&amp; &#39;B&#39;&lt;/b&gt;</h1>') && !r.text.includes('<b>'));

// Dead, not there yet, and couldn't ask.
r = await html('/g/no-such-group');
assert.equal(r.status, 404);
assert.ok(r.text.includes('This link doesn’t open a group anymore'));
mode = 404;
assert.equal((await html('/g/tuesday-mahj')).status, 404);
for (mode of [500, 401, 429, 'network']) {
  r = await html('/g/tuesday-mahj');
  assert.equal(r.status, 503);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.ok(!r.text.includes('anymore'));
  assert.equal((await get(card, '/og/g/tuesday-mahj.png')).status, 302);
}
mode = 'ok';
assert.equal((await get(card, '/og/g/no-such-group.png')).headers.get('location'), `${SITE}/assets/og-card.png`);

// Every badge has its tile on the site and in the card.
for (const file of Object.values(BADGE_FILES)) assert.ok(existsSync(new URL(`../assets/tiles/${file}.svg`, import.meta.url)) && TILE_SVG_B64[file], file);
assert.equal(Object.keys(BADGE_FILES).length, 40);

// The card's name is the group's name, or none: never part of one.
for (const [name, drawn] of [['Crak Addicts 🀄️🔥', 'Crak Addicts'], ['Łódź & Þór 7', 'Łódź & Þór 7'], ['麻雀 & Tea 7', ''], ['מאהג׳ונג Club', ''], ['🀄 & 🔥', ''], ['🔥 13', '13']]) assert.equal(drawable(name), drawn, name);

await Promise.all(
  Object.keys(GROUPS).map(async (address) => {
    const c = await get(card, `/og/g/${address}.png?by=RUTH2345`);
    assert.equal(c.status, 200, address);
    writeFileSync(`${out}/og-group-${address}.png`, Buffer.from(await c.res.arrayBuffer()));
  }),
);
console.log(`ok: the page and card for a group's link; samples in ${out}`);

if (args.includes('--serve')) {
  const root = new URL('../', import.meta.url);
  const TYPES = { svg: 'image/svg+xml', ttf: 'font/ttf', png: 'image/png' };
  createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost:8899');
    if (/^\/assets\/[\w/.-]+$/.test(url.pathname) && !url.pathname.includes('..')) {
      const file = new URL(`.${url.pathname}`, root);
      if (existsSync(file)) return res.writeHead(200, { 'content-type': TYPES[url.pathname.split('.').pop()] ?? 'application/octet-stream' }).end(readFileSync(file));
    }
    mode = url.pathname === '/g/down-now' ? 500 : 'ok';
    const answer = await (url.pathname.startsWith('/og/') ? card : page)(new Request(url));
    res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(Buffer.from(await answer.arrayBuffer()));
  }).listen(8899, () => console.log('http://localhost:8899/g/tuesday-mahj?by=RUTH2345'));
}
