/**
 * og-award-video — the whole Deck the Halls Award, moving
 * (/og/award-video/deck-the-halls.mp4?…, a _redirects rewrite; the query is
 * the link's own). The trinkets into the pouch, the tree, the award: what the
 * player saw, drawn from the same numbers (award-draw). 9:16, 24 a second,
 * which is two to each of the award's own drawings.
 *
 * Each picture goes straight to ffmpeg as it is drawn. Cached a week like
 * og-receipt-print. A link it can't read → 404, and
 * anything that goes wrong → 503, kept nowhere: the app then says so, and
 * offers the picture.
 */

import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import { drawAward, newPage, prepareAward } from './award-draw.mjs';
import { AWARD_VARY, readAward } from './award-copy.mjs';

const FPS = 24;
/** The finished award stays up this long, to be read. */
const HOLD_S = 3;
/** Netlify sends at most 6 MB, counted after base64 (4.5 of ours), and stops a
 *  function at 30 s. `superfast` takes two thirds of `veryfast`'s time. */
const PRESET = 'superfast', CRF = '27';
/** A stuck encode is stopped here (og-receipt-print's limit). */
const STOP_MS = 50_000;

export async function awardMp4({ shared, name }, { threads = 0 } = {}) {
  const p = await prepareAward(shared, name, 'video');
  const page = newPage(p), g = page.getContext('2d');
  const { w, h } = p.frame;
  const dir = await mkdtemp(join(tmpdir(), 'award-'));
  const out = join(dir, 'award.mp4');
  try {
    const ff = spawn(ffmpegPath, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-r', String(FPS), '-i', 'pipe:0',
      // Silent stereo: a video-only file is refused by some upload paths.
      '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo',
      '-map', '0:v', '-map', '1:a', '-shortest',
      '-vf', `scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,tpad=stop_mode=clone:stop_duration=${HOLD_S}`,
      '-c:v', 'libx264', '-preset', PRESET, '-crf', CRF, '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      ...(threads ? ['-threads', String(threads)] : []),
      '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', out,
    ], { stdio: ['pipe', 'ignore', 'pipe'] });
    const stop = setTimeout(() => ff.kill('SIGKILL'), STOP_MS);
    let said = '';
    ff.stderr.on('data', (d) => (said += d));
    const over = new Promise((resolve, reject) => {
      ff.on('error', (e) => {
        clearTimeout(stop);
        reject(e);
      });
      ff.on('close', (code) => {
        clearTimeout(stop);
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg ${code}: ${said.slice(0, 300)}`));
      });
    });
    over.catch(() => {});
    // ffmpeg gone early: the write fails, and `over` says why.
    ff.stdin.on('error', () => {});
    // Before the garland, two pictures in a row are the same one (everything
    // is on its own drawing, twelve a second); the last is held by ffmpeg.
    const moving = Math.ceil((p.scene.frames * FPS) / 12);
    let shot = null;
    const t0 = Date.now();
    for (let i = 0; i < moving && ff.exitCode === null && ff.signalCode === null; i++) {
      const F = (i * 12) / FPS;
      if (!shot || F >= p.scene.treeFrom || Number.isInteger(F)) {
        drawAward(g, p, F);
        // A copy: the canvas is drawn on again while ffmpeg is still reading.
        shot = Buffer.from(page.data());
      }
      if (!ff.stdin.write(shot)) await Promise.race([new Promise((r) => ff.stdin.once('drain', r)), over.catch(() => {})]);
    }
    ff.stdin.end();
    const drawn = Date.now();
    await over;
    console.log(`award video: ${moving} pictures, drawn and sent ${drawn - t0} ms, then ${Date.now() - drawn} ms`);
    return await readFile(out);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

export default async (req) => {
  const url = new URL(req.url);
  try {
    const a = await readAward(url);
    if (!a) return new Response('no such award', { status: 404 });
    const mp4 = await awardMp4(a);
    return new Response(mp4, {
      status: 200,
      headers: {
        'content-type': 'video/mp4',
        'content-length': String(mp4.length),
        'cache-control': 'public, max-age=86400',
        'netlify-cdn-cache-control': 'public, max-age=604800, durable',
        'netlify-vary': AWARD_VARY,
      },
    });
  } catch (e) {
    console.error('og-award-video', e?.message ?? e);
    return new Response('try again', { status: 503, headers: { 'cache-control': 'no-store' } });
  }
};
