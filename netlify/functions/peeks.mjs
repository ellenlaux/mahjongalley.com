/**
 * peeks — shared Supabase reads for the link-preview functions.
 *
 * Uses the app's PUBLIC url + publishable key (the same pair shipped in
 * the app binary — not secrets) against the two anon-callable preview
 * RPCs from app migration 0084:
 *   - peek_lobby_preview(p_code)  → table card data
 *   - peek_app_invite(p_code)     → friend-invite card data
 *
 * Every failure resolves to null — callers fall back to the generic
 * brand card / untouched page. A short timeout keeps a slow DB from
 * stalling crawler fetches (they give up fast).
 */

import { topTenBoard } from './receipt.mjs';

const SUPABASE_URL = 'https://bhtuztrwgpyzhxipcjda.supabase.co';
const SUPABASE_KEY = 'sb_publishable_86_PUFmbyZ5tKDuik07Y8A_8xNqUTE3';

/** One call: `data`, or null. `down` says it couldn't be asked (a timeout, no
 *  network, any refusal), as opposed to a function that isn't there (404). */
async function call(fn, args) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        authorization: `Bearer ${SUPABASE_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(args),
      signal: controller.signal,
    });
    if (!res.ok) return { data: null, down: res.status !== 404 };
    return { data: await res.json(), down: false };
  } catch {
    return { data: null, down: true };
  } finally {
    clearTimeout(timer);
  }
}

const rpc = async (fn, args) => (await call(fn, args)).data;

/**
 * kind + code from the ORIGINAL request URL. Netlify DISCARDS query
 * params written in a _redirects destination (only the client's own
 * query string is forwarded), so `?kind=&code=` never reaches the
 * function on a rewritten request — the preserved pathname is the
 * reliable carrier: /join/CODE, /invite/CODE, /og/join/CODE.png,
 * /og/invite/CODE.png. Query params remain as a fallback so direct
 * function invocation (testing) still works.
 */
export function parsePreviewRequest(url) {
  const m = url.pathname.match(
    /^\/(?:og\/)?(join|invite)\/([A-Za-z0-9]{4,12})(?:\.png)?\/?$/,
  );
  if (m) return { kind: m[1], code: m[2] };
  return {
    kind: url.searchParams.get('kind'),
    code: (url.searchParams.get('code') ?? '').replace(/\.png$/i, ''),
  };
}

/** A scheduled table's start, "Thu, Nov 5, 7:00 PM MST" (the date wording of
 *  the app's formatScheduledFor). One preview goes to everyone in the thread,
 *  so it names the zone, and that's the host's (app migration 0127). It never
 *  says Today or Tomorrow: the preview is read on some other day. Null when
 *  there's no time or zone to give, or the start has passed, and the table
 *  then just says Scheduled. */
export function startLabel(scheduledFor, tz, now = Date.now()) {
  const at = Date.parse(scheduledFor);
  if (!tz || Number.isNaN(at) || at <= now) return null;
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    })
      .format(at)
      .replace(/ /g, ' ');
  } catch {
    return null; // not a zone Intl knows
  }
}

/** When a table plays, for someone deciding whether to join: the head word
 *  of the app's paceLabelFor, or a scheduled table's start. */
export function whenLabel(peek) {
  if (peek.mode === 'async') return 'Async';
  if (peek.mode === 'live_scheduled') return startLabel(peek.scheduledFor, peek.scheduledTz) ?? 'Scheduled';
  return 'Join now';
}

/** One way to write the host, as the app's personLabel: @handle, or the
 *  display name when they have no handle. A guest's name is a placeholder the
 *  server made (Player-3F2A, app src/utils/autoName.ts) and means nothing to
 *  the person reading, so it reads "A friend" here. */
export function hostLabel(peek) {
  if (peek.hostHandle) return `@${peek.hostHandle}`;
  return /^Player-[0-9A-F]{4}$/.test(peek.hostDisplayName) ? 'A friend' : peek.hostDisplayName;
}

/** The table's name. A guest's table was named for the placeholder when it was
 *  made, and keeps that name after they sign in, so it follows the host. */
export function tableLabel(peek) {
  const name = peek.name ?? `${peek.hostDisplayName}’s Table`;
  return /^Player-[0-9A-F]{4}’s Table$/.test(name) ? `${hostLabel(peek)}’s Table` : name;
}

/** kind 'join' → table peek; kind 'invite' → friend-invite peek.
 *  Null on miss/error. */
export async function fetchPeek(kind, code) {
  if (kind === 'join') {
    const rows = await rpc('peek_lobby_preview', { p_code: code.toUpperCase() });
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) return null;
    return {
      name: row.name ?? null,
      hostDisplayName: row.host_display_name ?? 'A player',
      hostHandle: row.host_handle ?? null,
      mode: row.mode ?? 'live_now',
      joinable: Boolean(row.joinable),
      scheduledFor: row.scheduled_for ?? null,
      scheduledTz: row.scheduled_tz ?? null,
    };
  }
  const rows = await rpc('peek_app_invite', { p_code: code.toUpperCase() });
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) return null;
  return {
    displayName: row.display_name ?? 'A friend',
    handle: row.handle ?? null,
  };
}

/**
 * A group, by its link's address (app migration 0174 peek_group), with who
 * sent it when `by` is a member's code and the group is public. `group` is
 * null when the link opens nothing: never a group, retired, deleted, Groups
 * not open to every player yet, or 0174 not applied yet. `down` means we
 * couldn't ask, so the page must not say the link is dead.
 */
export async function fetchGroup(address, by) {
  const { data, down } = await call('peek_group', { p_address: address, p_by: by });
  const row = Array.isArray(data) ? data[0] : null;
  const isPublic = row?.visibility === 'public';
  if (!row || (isPublic && !row.name)) return { group: null, down };
  return {
    group: {
      // A private group's name never reaches the site, and wouldn't be shown.
      name: isPublic ? row.name : null,
      badge: row.badge ?? null,
      visibility: isPublic ? 'public' : 'private',
      memberCount: isPublic ? row.member_count ?? null : null,
      fromHandle: isPublic ? row.from_handle ?? null : null,
    },
    down: false,
  };
}

const SEAT_ORDER = ['east', 'south', 'west', 'north'];

/**
 * The seats of a FINISHED Social Play hand, by the game's id (app
 * migration 0122 peek_game_seats): the names the table showed its own
 * players, nothing else. Returns the OTHER seats' names in turn order
 * after `viewerSeat` (all four in table order when no seat is given), or
 * null when the game is unknown, unfinished, or the RPC is not deployed
 * yet — the receipt then prints without the names.
 */
export async function fetchSeatNames(gameId, viewerSeat) {
  const rows = await rpc('peek_game_seats', { p_game_id: gameId });
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const bySeat = new Map(rows.map((row) => [row.seat, String(row.display_name ?? '').trim()]));
  const start = SEAT_ORDER.indexOf(viewerSeat);
  const order = start >= 0 ? [...SEAT_ORDER.slice(start + 1), ...SEAT_ORDER.slice(0, start)] : SEAT_ORDER;
  const names = order.map((seat) => bySeat.get(seat)).filter((n) => !!n).map((n) => n.slice(0, 24));
  return names.length ? names : null;
}

/** A receipt with its Social Play seats named: `r.session.with` filled
 *  from the finished game when the link names one. Never throws. */
export async function withSeatNames(r) {
  if (!r?.session?.gameId) return r;
  const names = await fetchSeatNames(r.session.gameId, r.session.viewerSeat).catch(() => null);
  return names ? { ...r, session: { ...r.session, with: names } } : r;
}

/** The board the app reads is this many rows (its LEADERBOARD_FETCH). */
const APP_BOARD_FETCH = 200;

/**
 * The day's top ten on one of the Daily's boards (app migration 0124
 * peek_daily_board): rank, the name as the board shows it, and the
 * numbers that rank — the live field of named players, never a guest or
 * a late play. Null when the day has no board, the kind is unknown, or
 * the RPC is not deployed yet.
 */
export async function fetchDailyBoard(kind, date) {
  const rows = await rpc('peek_daily_board', { p_kind: kind, p_date: date });
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const read = Number(rows[0].field ?? rows.length);
  const field = Number.isFinite(read) ? read : rows.length;
  return {
    // The field only below the rows the app reads (its LEADERBOARD_FETCH):
    // the app can't count past what it fetched, so neither does the card —
    // at 200 or more there is no "AND n MORE" on either.
    field: field < APP_BOARD_FETCH ? field : null,
    rows: rows.map((r) => ({
      rank: Number(r.rank),
      name: String(r.display_name ?? '').trim().slice(0, 24) || 'A PLAYER',
      solved: r.solved === true,
      seconds: r.seconds == null ? null : Number(r.seconds),
      score: r.score == null ? null : Number(r.score),
      greens: r.greens == null ? null : Number(r.greens),
      points: r.points == null ? null : Number(r.points),
      swept: r.swept === true,
      // The Shuffle's hints (app migration 0135); null for the other
      // boards, and on a database without 0135.
      hints: r.hints == null ? null : Number(r.hints),
    })),
  };
}

/** A board receipt with its rows: `r.board.rows` / `r.board.of` filled
 *  from the day's board when the link names one. Never throws. */
export async function withBoardRows(r) {
  if (!r?.board) return r;
  const board = await fetchDailyBoard(r.board.kind, r.board.date).catch(() => null);
  return board ? { ...r, board: { ...r.board, rows: board.rows, of: board.field } } : r;
}

/** A daily's OWN receipt (the Daily Deal's, the Shuffle's, the Read's)
 *  with the day's top ten: `r.top` = { kind, rows, of } read from that
 *  day's board the way withBoardRows reads it (Ellen 2026-10-28: the
 *  player's bill, then the top 10). Any other receipt, a board that
 *  doesn't answer, or an empty one → `r` untouched, and the slip prints
 *  as it always has. Never throws. */
export async function withTopTen(r) {
  const which = topTenBoard(r);
  if (!which) return r;
  const board = await fetchDailyBoard(which.kind, which.date).catch(() => null);
  return board && board.rows.length > 0 ? { ...r, top: { kind: which.kind, rows: board.rows, of: board.field } } : r;
}

/** A promo / teacher code (app migration 0113): true when an ACTIVE code
 *  exists. The peek returns only yes/no (0121) — never the owner or the
 *  count — so a crawler can card a real code and nothing else. */
// Unused since 2026-11-10 (the promo-code page came down; see
// archive/promo-code-page). Kept for when it returns.
export async function fetchCodeExists(code) {
  const ok = await rpc('peek_redeem_code', { p_code: code.toUpperCase() });
  return ok === true;
}
