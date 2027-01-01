/* DoubleUp Studio — shared page behaviour.
   Deliberately tiny: the site must work fine with JS disabled. */
(function () {
  'use strict';

  // Mobile nav toggle -------------------------------------------------------
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('site-nav');

  if (toggle && nav) {
    var setOpen = function (open) {
      nav.setAttribute('data-open', String(open));
      toggle.setAttribute('aria-expanded', String(open));
    };
    var isOpen = function () { return nav.getAttribute('data-open') === 'true'; };

    toggle.addEventListener('click', function () { setOpen(!isOpen()); });

    // Close the panel when a link is tapped, on Esc, or when the page beside it is tapped.
    // (Capture phase: on the home that tap must close the menu, not start the game.)
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen()) { setOpen(false); toggle.focus(); }
    });
    document.addEventListener('click', function (e) {
      if (!isOpen() || nav.contains(e.target) || toggle.contains(e.target) || getComputedStyle(toggle).display === 'none') return;
      setOpen(false);
      if (!e.target.closest('a')) { e.preventDefault(); e.stopPropagation(); }
    }, true);
  }

  // The name story: 더블업 turns into 더불어 once it is on screen ----------------
  var name = document.querySelector('.name-play');
  if (name) {
    var show = function () { name.classList.add('is-on'); };
    if ('IntersectionObserver' in window) {
      var seen = new IntersectionObserver(function (list) {
        if (list[list.length - 1].isIntersecting) { show(); seen.disconnect(); }
      }, { threshold: .7 });
      seen.observe(name);
    } else show();
  }

  // Footer copyright year ---------------------------------------------------
  var year = document.querySelector('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());
})();
