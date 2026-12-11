/**
 * mobile-nav.js — hamburger drawer for the responsive header.
 *
 * Deliberately standalone: it touches only the toggle button and the nav
 * element, so app.js (Auth0 / Supabase wiring) is left exactly as it was.
 * No MutationObserver anywhere — Lucide icons are initialised once by the
 * page's own DOMContentLoaded handler.
 *
 * The drawer is a real element in the DOM on every screen size; CSS keeps it
 * out of the way above 900px and hides the toggle button, so desktop layout
 * and behaviour are unchanged.
 */
(function () {
  'use strict';

  var MOBILE_QUERY = '(max-width: 900px)';

  /** Closest ancestor matching a selector, tolerating old-ish engines. */
  function closest(el, selector) {
    while (el && el !== document) {
      if (el.matches && el.matches(selector)) return el;
      el = el.parentNode;
    }
    return null;
  }

  function init() {
    var toggle = document.getElementById('nav-toggle');
    var nav = document.getElementById('primary-nav');
    if (!toggle || !nav) return;

    var mq = typeof window.matchMedia === 'function' ? window.matchMedia(MOBILE_QUERY) : null;

    function isMobile() {
      return mq ? mq.matches : window.innerWidth <= 900;
    }

    function isOpen() {
      return nav.classList.contains('is-open');
    }

    function setOpen(open) {
      nav.classList.toggle('is-open', open);
      toggle.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    }

    toggle.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(!isOpen());
    });

    // Close as soon as a destination inside the drawer is chosen (but keep
    // the drawer open when tapping the profile avatar to toggle its menu).
    nav.addEventListener('click', function (event) {
      if (!isMobile() || !isOpen()) return;
      if (closest(event.target, '#profile-avatar-btn')) return;
      var actionable = closest(event.target, 'a, button, [data-section]');
      if (actionable) setOpen(false);
    });

    // Tap outside the drawer to dismiss it.
    document.addEventListener('click', function (event) {
      if (!isOpen() || !isMobile()) return;
      if (nav.contains(event.target) || toggle.contains(event.target)) return;
      setOpen(false);
    });

    // Escape closes, and focus returns to the button that opened it.
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' || !isOpen()) return;
      setOpen(false);
      toggle.focus();
    });

    // Going back to desktop widths must not leave a stuck "open" state.
    function onBreakpointChange() {
      if (!isMobile()) setOpen(false);
    }
    if (mq) {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onBreakpointChange);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(onBreakpointChange);
      }
    } else {
      window.addEventListener('resize', onBreakpointChange);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
