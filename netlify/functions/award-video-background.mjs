/**
 * award-video-background — draws the whole Deck the Halls Award, moving, and
 * leaves it in the private `award-videos` store for og-award-video to hand
 * out. What the player saw (the trinkets into the pouch, the tree, the award),
 * from the same numbers (award-draw). 9:16, 24 a second.
 *
 * In the background because it takes Netlify 20 to 30 s, and a function that
 * answers a phone is stopped at 30. Asked for only by og-award-video, with the
 * link as the body; anyone else who calls it gets nothing drawn (`mayDraw`).
 *
 * Each picture goes straight to ffmpeg as it is drawn.
 */

import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import { drawAward, newPage, prepareAward } from './award-draw.mjs';
import { readAward } from './award-copy.mjs';
import { parseAwardLink } from './award-scene.mjs';
import { MAX_BYTES, mayDraw, putVideo, videoFailed } from './award-video-store.mjs';

const FPS = 24;
/** The finished award stays up this long, to be read. */
const HOLD_S = 3;
/** `superfast` takes two thirds of `veryfast`'s time. The second is for one
 *  that comes out too big to send (a full set is 4 MB at 27). */
const PRESET = 'superfast', CRFS = ['27', '32'];
/** A stuck encode is stopped here. */
const STOP_MS = 180_000;

export async function awardMp4({ shared, name }, { threads = 0, crf = CRFS[0] } = {}) {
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
      '-c:v', 'libx264', '-preset', PRESET, '-crf', crf, '-pix_fmt', 'yuv420p',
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
  let url = null;
  try {
    const link = new URL(await req.text());
    if (!parseAwardLink(link.pathname, (k) => link.searchParams.get(k))) return;
    url = link;
    if (!(await mayDraw(link))) return;
    const a = await readAward(url);
    let mp4 = null;
    for (const crf of CRFS) {
      mp4 = await awardMp4(a, { crf });
      if (mp4.length <= MAX_BYTES) break;
    }
    if (mp4.length > MAX_BYTES) throw new Error(`${mp4.length} bytes`);
    await putVideo(url, mp4);
  } catch (e) {
    console.error('award-video-background', e?.message ?? e);
    // The next one to ask starts it again.
    if (url) await videoFailed(url).catch(() => {});
  }
};
