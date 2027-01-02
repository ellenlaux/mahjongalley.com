/**
 * og-award — the picture of a shared Deck the Halls Award
 * (/og/award/deck-the-halls.png?…, a _redirects rewrite; the query is the
 * link's own). 9:16, to text or post; `shape=square` is the link's preview.
 * What it can't draw: the preview falls back to the static brand card, and the
 * picture is a 404, so the app says so and never sends the wrong picture.
 */

import { drawAward, newPage, prepareAward } from './award-draw.mjs';
import { AWARD_VARY, readAward } from './award-copy.mjs';

export async function awardPng({ shared, name }, shape) {
  const p = await prepareAward(shared, name, shape);
  const page = newPage(p);
  drawAward(page.getContext('2d'), p, p.scene.frames);
  return page.encode('png');
}

export default async (req) => {
  const url = new URL(req.url);
  const square = url.searchParams.get('shape') === 'square';
  const fallback = () => (square ? Response.redirect(new URL('/assets/og-card.png', url.origin), 302) : new Response('no such award', { status: 404 }));
  try {
    const a = await readAward(url);
    if (!a) return fallback();
    const png = await awardPng(a, square ? 'square' : 'tall');
    return new Response(png, {
      status: 200,
      headers: {
        'content-type': 'image/png',
        'cache-control': 'public, max-age=86400',
        'netlify-cdn-cache-control': 'public, max-age=86400, durable',
        'netlify-vary': AWARD_VARY,
      },
    });
  } catch (e) {
    console.error('og-award', e?.message ?? e);
    return square ? fallback() : new Response('try again', { status: 503, headers: { 'cache-control': 'no-store' } });
  }
};
