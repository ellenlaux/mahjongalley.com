// Step 1 of the web plan (app repo: docs/DESKTOP_SPEC.md): count how many
// people open our shared links on a computer, a phone or a tablet.
//
// Sends two words, once per page load: which kind of page this is, and the
// kind of device. No cookie, nothing stored on the device, no ID. The site's
// own function (netlify/functions/visit.mjs) relays it, so the visitor's IP
// address never reaches the analytics provider. Do Not Track, Global Privacy
// Control, automated browsers and link-preview bots send nothing.
(function () {
  try {
    var nav = navigator;
    if (nav.doNotTrack === '1' || window.doNotTrack === '1' || nav.globalPrivacyControl === true) return;
    if (nav.webdriver || /bot|crawl|spider|preview|headless|facebookexternalhit|slurp/i.test(nav.userAgent || '')) return;

    var first = (location.pathname.split('/')[1] || '').toLowerCase();
    var PAGES = { '': 'home', code: 'code', join: 'join', invite: 'invite', receipt: 'receipt', 'daily-deal': 'daily-deal', daily: 'daily', 'daily-invite': 'daily-invite' };
    var page = PAGES[first];
    if (!page) return; // a real 404 or a page that isn't a link's landing

    // Touch-first means a phone or a tablet; a mouse or trackpad means a
    // computer. iPadOS Safari reports itself as a Mac, so a "Mac" with a
    // touchscreen is an iPad.
    var coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    var shortSide = Math.min(screen.width, screen.height);
    var device = 'computer';
    if (coarse) device = shortSide < 600 ? 'phone' : 'tablet';
    else if (/Macintosh/.test(nav.userAgent || '') && nav.maxTouchPoints > 1) device = 'tablet';

    var body = JSON.stringify({ page: page, device: device });
    if (nav.sendBeacon) nav.sendBeacon('/.netlify/functions/visit', new Blob([body], { type: 'application/json' }));
    else fetch('/.netlify/functions/visit', { method: 'POST', body: body, keepalive: true, headers: { 'Content-Type': 'application/json' } });
  } catch (e) { /* counting must never break a page */ }
})();
