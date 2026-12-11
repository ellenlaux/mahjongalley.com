// The contents beside the column (nav.toc-side, site.css): mark the section
// being read. The list shows only on a wide screen, beside the text, never
// in the middle of it (Ellen 2026-12-11).
(function () {
  var nav = document.querySelector('.toc-side');
  if (!nav) return;
  var links = [].slice.call(nav.querySelectorAll('a[href^="#"]'));
  var heads = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  // The list is fixed in the margin, and the footer runs the full width:
  // once the footer climbs to the list's bottom edge, the list steps aside.
  var footer = document.querySelector('.site-footer');
  var queued = false;
  function mark() {
    queued = false;
    var current = null;
    heads.forEach(function (h, i) { if (h && h.getBoundingClientRect().top < window.innerHeight * 0.3) current = i; });
    links.forEach(function (a, i) { if (i === current) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    if (footer) nav.classList.toggle('is-past', footer.getBoundingClientRect().top < nav.getBoundingClientRect().bottom + 24);
  }
  window.addEventListener('resize', function () { if (!queued) { queued = true; requestAnimationFrame(mark); } });
  window.addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(mark); } }, { passive: true });
  mark();
})();
