/**
 * ksp/view-switcher.js — two mutually exclusive views on ksp/index.html.
 *
 *   Farmer Advisory  → Agricultural Information form, Get Recommendations and
 *                      the Agricultural Advisory Report.
 *   Crop Disease & Remedy Analyzer → the analyzer card and its diagnostic
 *                      report only (no farm-profile form, no recommendations).
 *
 * Routing is hash based so the links from the other pages keep working:
 *   /ksp/index.html#farmer-advisory   → advisory view (also the default)
 *   /ksp/index.html#disease-analyzer  → analyzer view
 *
 * Deliberately a standalone classic script, like mobile-nav.js: it owns the two
 * view containers, the two navbar links and the per-view hero chrome, and
 * nothing else. It never writes text into a node another script owns — the
 * hero copy exists once per view and is only shown/hidden here, so
 * app.js's #mainTitle translation and disease-analyzer.js's copy stay intact.
 *
 * It is the ONLY owner of the location hash — there must be exactly one
 * hashchange handler, or the two views fight each other on load.
 *
 * No MutationObserver — Lucide icons are initialised once by each page's own
 * DOMContentLoaded handler.
 */
(function () {
  'use strict';

  var ADVISORY = 'advisory';
  var ANALYZER = 'analyzer';

  var VIEWS = {
    advisory: {
      containerId: 'farmer-advisory',
      navId: 'nav-farmer-advisory',
      hashes: ['farmer-advisory', 'advisory', 'formSection', 'resultSection'],
      title: 'Farmer Advisory - AgriTech Solutions',
      titleKey: 'ksp.docTitleAdvisory'
    },
    analyzer: {
      containerId: 'disease-analyzer-view',
      navId: 'nav-disease-analyzer',
      hashes: ['disease-analyzer', 'disease-analyzer-view', 'diseaseAnalyzerSection'],
      title: 'Crop Disease & Remedy Analyzer - AgriTech Solutions',
      titleKey: 'ksp.docTitleAnalyzer'
    }
  };

  var ORDER = [ADVISORY, ANALYZER];

  var currentView = '';

  function byId(id) {
    return document.getElementById(id);
  }

  function normalizeHash(hash) {
    return String(hash || '').replace(/^#/, '').toLowerCase();
  }

  /** Map a location hash onto a view; anything unrecognised is the advisory view. */
  function viewForHash(hash) {
    var key = normalizeHash(hash);
    if (key) {
      for (var i = 0; i < ORDER.length; i++) {
        if (VIEWS[ORDER[i]].hashes.indexOf(key) !== -1) return ORDER[i];
      }
    }
    return ADVISORY;
  }

  /**
   * Show the hero chrome that belongs to this view. Elements are marked up with
   * data-view-only="advisory" / "analyzer" — this hides and shows them and never
   * touches their text, so each owner script keeps control of its own copy.
   */
  function applyViewChrome(view) {
    var nodes = document.querySelectorAll('[data-view-only]');
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var owns = node.getAttribute('data-view-only') === view;
      node.hidden = !owns;
      if (owns) {
        node.removeAttribute('aria-hidden');
      } else {
        node.setAttribute('aria-hidden', 'true');
      }
    }
  }

  /** Exactly one of the two navbar links carries .active / aria-current. */
  function applyNavState(view) {
    ORDER.forEach(function (key) {
      var link = byId(VIEWS[key].navId);
      if (!link) return;
      var active = key === view;
      link.classList.toggle('active', active);
      if (active) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  function highlightAnalyzerCard() {
    var card = byId('diseaseAnalyzerCard');
    if (!card) return;
    card.classList.add('is-highlighted');
    window.setTimeout(function () {
      if (card) card.classList.remove('is-highlighted');
    }, 1600);
  }

  function scrollToViewStart() {
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      window.scrollTo(0, 0);
    }
  }

  /**
   * Show one view and hide the other. `hidden` removes the inactive view from
   * the layout AND from the accessibility tree, and never touches the inline
   * display styles ksp/app.js sets on #formSection / #resultSection, so a
   * rendered advisory report survives a trip to the analyzer view and back.
   */
  function show(view, options) {
    var opts = options || {};
    var target = VIEWS[view] ? view : ADVISORY;
    var config = VIEWS[target];

    ORDER.forEach(function (key) {
      var node = byId(VIEWS[key].containerId);
      if (!node) return;
      var active = key === target;
      node.hidden = !active;
      if (active) {
        node.removeAttribute('aria-hidden');
      } else {
        node.setAttribute('aria-hidden', 'true');
      }
    });

    applyViewChrome(target);
    applyNavState(target);
    if (opts.updateTitle !== false) {
      document.title = (window.AgriI18n && window.AgriI18n.t)
        ? window.AgriI18n.t(config.titleKey, config.title)
        : config.title;
    }

    currentView = target;

    if (target === ANALYZER && opts.highlight) highlightAnalyzerCard();
    if (opts.scroll) scrollToViewStart();
  }

  function navigate(view, options) {
    var hash = '#' + VIEWS[view].hashes[0];
    if (window.location.hash !== hash) {
      var moved = false;
      if (window.history && typeof window.history.replaceState === 'function') {
        try {
          window.history.replaceState(null, '', hash);
          moved = true;
        } catch (e) {
          moved = false;   // file:// and similar origins refuse history writes
        }
      }
      if (!moved) window.location.hash = hash;
    }
    show(view, options);
  }

  function wireNavLink(view) {
    var link = byId(VIEWS[view].navId);
    if (!link) return;
    link.addEventListener('click', function (event) {
      // On any page that is not the advisory page, fall through to the real
      // navigation so /ksp/index.html#disease-analyzer still loads the page.
      if (!byId(VIEWS[view].containerId)) return;
      event.preventDefault();
      navigate(view, { highlight: view === ANALYZER, scroll: true });
    });
  }

  function init() {
    if (!byId(VIEWS[ADVISORY].containerId) && !byId(VIEWS[ANALYZER].containerId)) return;

    wireNavLink(ADVISORY);
    wireNavLink(ANALYZER);

    // Cross-page deep links, manual hash edits and back/forward.
    window.addEventListener('hashchange', function () {
      show(viewForHash(window.location.hash), { scroll: true });
    });

    var initial = viewForHash(window.location.hash);
    show(initial, { highlight: initial === ANALYZER });
  }

  window.AgriViews = {
    show: function (view) { show(view, {}); },
    navigate: function (view) { navigate(view, { scroll: true }); },
    current: function () { return currentView; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
