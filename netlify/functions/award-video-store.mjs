/**
 * Where a drawn award video waits to be sent: the site's private Netlify Blobs
 * store `award-videos`. It carries the player's name, so it is kept a day or
 * two and cleared (award-video-clear, daily); a link opened after that draws it again.
 */

import { createHash } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { AWARD_VARY } from './award-copy.mjs';

/** Netlify sends at most 6 MB, counted after base64. */
export const MAX_BYTES = 4_400_000;
/** One that hasn't arrived by now has died, and may be started again. */
const GIVE_UP_MS = 90_000;
const DAY_MS = 86_400_000;
/** Raise it when the drawing changes, so an old one isn't handed out. */
const DRAWING = 1;

const store = () => getStore({ name: 'award-videos', consistency: 'strong' });
const day = (ago = 0) => new Date(Date.now() - ago * DAY_MS).toISOString().slice(0, 10);

/** One link, one video, whatever else is in its address. */
function nameOf(url) {
  const q = AWARD_VARY.slice('query='.length).split('|').filter((k) => k !== 'shape').map((k) => `${k}=${url.searchParams.get(k) ?? ''}`);
  return createHash('sha256').update(`${DRAWING}&${q.join('&')}`).digest('hex');
}

export async function getVideo(url) {
  const name = nameOf(url);
  for (const ago of [0, 1]) {
    const mp4 = await store().get(`${day(ago)}/${name}.mp4`, { type: 'arrayBuffer' });
    if (mp4) return mp4;
  }
  return null;
}
export const putVideo = (url, mp4) => store().set(`${day()}/${nameOf(url)}.mp4`, mp4);

/** True for the one who should start it: nobody else has, or theirs died. */
export async function claimVideo(url) {
  const key = `${day()}/${nameOf(url)}`;
  const { modified } = await store().set(`${key}.started`, String(Date.now()), { onlyIfNew: true });
  if (modified) return true;
  const at = Number(await store().get(`${key}.started`));
  if (at && Date.now() - at < GIVE_UP_MS) return false;
  await store().delete(`${key}.drawing`);
  await store().set(`${key}.started`, String(Date.now()));
  return true;
}
/** The background's own check, since anyone can call it: true once for each
 *  claim, and never for a video nobody asked for. */
export async function mayDraw(url) {
  const key = `${day()}/${nameOf(url)}`;
  if (!(await store().get(`${key}.started`)) || (await getVideo(url))) return false;
  return (await store().set(`${key}.drawing`, '1', { onlyIfNew: true })).modified;
}
export async function videoFailed(url) {
  const key = `${day()}/${nameOf(url)}`;
  await store().delete(`${key}.drawing`);
  await store().delete(`${key}.started`);
}

export async function clearOld() {
  const keep = [day(0), day(1)];
  const { blobs } = await store().list();
  const old = blobs.filter((b) => !keep.includes(b.key.slice(0, 10)));
  // A few at a time; one that won't go is tried again tomorrow.
  for (let i = 0; i < old.length; i += 50) {
    await Promise.allSettled(old.slice(i, i + 50).map((b) => store().delete(b.key)));
  }
}
