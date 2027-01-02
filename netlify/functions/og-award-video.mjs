/**
 * og-award-video — a shared Deck the Halls Award's video
 * (/og/award-video/deck-the-halls.mp4?…, its own `path` below; the query is
 * the link's own). award-video-background draws it; this starts that, waits
 * for it, and sends it. Cached a week like og-receipt-print.
 *
 * The app asks (with a HEAD, which Netlify hands over as a GET) as the award
 * begins to play, so it's made by the time they share. Once it has waited as
 * long as it may it says 503, kept nowhere, and the app asks again. A link it
 * can't read → 404.
 */

import { AWARD_VARY } from './award-copy.mjs';
import { parseAwardLink } from './award-scene.mjs';
import { claimVideo, getVideo, videoFailed } from './award-video-store.mjs';

/** Under the 30 s a function may take, with room to send it. */
const WAIT_MS = 20_000;
const LOOK_MS = 1_000;

const again = () => new Response('try again', { status: 503, headers: { 'cache-control': 'no-store', 'retry-after': '1' } });

async function start(url) {
  if (!(await claimVideo(url))) return;
  try {
    const res = await fetch(new URL('/.netlify/functions/award-video-background', url.origin), { method: 'POST', body: url.href });
    if (!res.ok) throw new Error(`background ${res.status}`);
  } catch (e) {
    await videoFailed(url);
    throw e;
  }
}

/** A player asks a handful of times; someone making up links is stopped.
 *  Netlify only counts for a function with its own `path`, so this one isn't in
 *  _redirects. */
export const config = { path: '/og/award-video/*', rateLimit: { windowLimit: 120, windowSize: 60, aggregateBy: ['ip', 'domain'] } };

export default async (req) => {
  const url = new URL(req.url);
  try {
    if (!parseAwardLink(url.pathname, (k) => url.searchParams.get(k))) return new Response('no such award', { status: 404 });
    const until = Date.now() + WAIT_MS;
    let mp4 = await getVideo(url);
    if (!mp4) await start(url);
    while (!mp4 && Date.now() < until) {
      await new Promise((r) => setTimeout(r, LOOK_MS));
      mp4 = await getVideo(url);
    }
    if (!mp4) return again();
    return new Response(mp4, {
      status: 200,
      headers: {
        'content-type': 'video/mp4',
        'content-length': String(mp4.byteLength),
        'cache-control': 'public, max-age=86400',
        'netlify-cdn-cache-control': 'public, max-age=604800, durable',
        'netlify-vary': AWARD_VARY,
      },
    });
  } catch (e) {
    console.error('og-award-video', e?.message ?? e);
    return again();
  }
};
