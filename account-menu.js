/**
 * account-menu.js — Profile avatar dropdown & logout confirmation modal.
 *
 * Shared across index.html, ksp/index.html, and mandi.html:
 *   - Opens the profile dropdown on hover, click/tap, or keyboard toggle.
 *   - Contains two items in order: Dashboard, then Logout.
 *   - Clicking Logout opens a confirmation popup ("Are you sure you want to logout?")
 *     with Cancel and Logout buttons; actual logout only runs on confirmation.
 *
 * No MutationObserver — uses one-shot lucide.createIcons() when needed.
 */
(function () {
  'use strict';

  var logoutCallback = null;
  var hoverCloseTimer = null;
  var pinnedOpen = false;
  var lastFocusedEl = null;

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function defaultLogout() {
    try { localStorage.removeItem('currentFarmerProfile'); } catch (e) { /* ignore */ }
    try { localStorage.removeItem('agritech_guest_mode'); } catch (e) { /* ignore */ }
    sessionStorage.removeItem('isLoggedIn');
    sessionStorage.removeItem('isLockedIn');
    sessionStorage.removeItem('currentUser');
    sessionStorage.removeItem('postLoginProfileRedirectDone');

    if (window.auth0Client && typeof window.auth0Client.logout === 'function') {
      window.auth0Client.logout({
        logoutParams: { returnTo: window.location.origin }
      });
    } else {
      window.location.href = '/index.html';
    }
  }

  function tr(key, fallback) {
    if (window.AgriI18n && typeof window.AgriI18n.t === 'function') {
      return window.AgriI18n.t(key, fallback);
    }
    return fallback;
  }

  function ensureConfirmModal() {
    var existing = document.getElementById('logout-confirm-modal');
    if (existing) return existing;

    var modal = document.createElement('div');
    modal.id = 'logout-confirm-modal';
    modal.className = 'logout-confirm-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'logout-confirm-title');
    modal.style.display = 'none';

    modal.innerHTML =
      '<div class="logout-confirm-backdrop" id="logout-confirm-backdrop"></div>' +
      '<div class="logout-confirm-card">' +
        '<div class="logout-confirm-icon">' +
          '<i data-lucide="log-out" class="lucide-icon"></i>' +
        '</div>' +
        '<h3 id="logout-confirm-title" class="logout-confirm-title" data-i18n="logout.confirmTitle">' + tr('logout.confirmTitle', 'Are you sure you want to logout?') + '</h3>' +
        '<p class="logout-confirm-text" data-i18n="logout.confirmText">' + tr('logout.confirmText', 'You will need to sign in again to access your personal Farm Dashboard.') + '</p>' +
        '<div class="logout-confirm-actions">' +
          '<button type="button" id="logout-cancel-btn" class="btn btn--secondary" data-i18n="logout.cancel">' + tr('logout.cancel', 'Cancel') + '</button>' +
          '<button type="button" id="logout-confirm-btn" class="btn btn--danger-solid">' +
            '<i data-lucide="log-out" class="lucide-icon"></i>' +
            '<span data-i18n="nav.logout">' + tr('nav.logout', 'Logout') + '</span>' +
          '</button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(modal);
    refreshIcons();
    if (window.AgriI18n && typeof window.AgriI18n.apply === 'function') {
      window.AgriI18n.apply(modal);
    }

    var backdrop = document.getElementById('logout-confirm-backdrop');
    var cancelBtn = document.getElementById('logout-cancel-btn');
    var confirmBtn = document.getElementById('logout-confirm-btn');

    if (backdrop) backdrop.addEventListener('click', closeConfirmModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeConfirmModal);
    if (confirmBtn) {
      confirmBtn.addEventListener('click', function () {
        closeConfirmModal();
        if (typeof logoutCallback === 'function') {
          logoutCallback();
        } else {
          defaultLogout();
        }
      });
    }

    return modal;
  }

  function openConfirmModal() {
    lastFocusedEl = document.activeElement;
    var modal = ensureConfirmModal();
    if (window.AgriI18n && typeof window.AgriI18n.apply === 'function') {
      window.AgriI18n.apply(modal);
    }
    modal.style.display = 'flex';
    document.body.classList.add('logout-modal-open');

    var cancelBtn = document.getElementById('logout-cancel-btn');
    if (cancelBtn && typeof cancelBtn.focus === 'function') {
      cancelBtn.focus();
    }
  }

  function closeConfirmModal() {
    var modal = document.getElementById('logout-confirm-modal');
    if (!modal || modal.style.display === 'none') return;
    modal.style.display = 'none';
    document.body.classList.remove('logout-modal-open');

    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      try { lastFocusedEl.focus(); } catch (e) { /* ignore */ }
    }
    lastFocusedEl = null;
  }

  function init() {
    var wrapper = document.getElementById('user-profile-nav');
    var avatarBtn = document.getElementById('profile-avatar-btn');
    var dropdown = document.getElementById('profile-dropdown-card');
    var dashItem = document.getElementById('profile-menu-dashboard');
    var logoutItem = document.getElementById('profile-menu-logout');

    if (!wrapper || !avatarBtn || !dropdown) return;

    function isOpen() {
      return wrapper.classList.contains('is-open');
    }

    function setOpen(open, pinned) {
      if (hoverCloseTimer) {
        clearTimeout(hoverCloseTimer);
        hoverCloseTimer = null;
      }
      wrapper.classList.toggle('is-open', Boolean(open));
      avatarBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      pinnedOpen = open ? Boolean(pinned) : false;
    }

    function scheduleHoverClose() {
      if (pinnedOpen) return;
      if (hoverCloseTimer) clearTimeout(hoverCloseTimer);
      hoverCloseTimer = setTimeout(function () {
        hoverCloseTimer = null;
        if (!pinnedOpen) setOpen(false, false);
      }, 150);
    }

    // Hover support for desktop pointers.
    wrapper.addEventListener('mouseenter', function () {
      if (window.matchMedia && !window.matchMedia('(hover: hover)').matches) return;
      if (hoverCloseTimer) {
        clearTimeout(hoverCloseTimer);
        hoverCloseTimer = null;
      }
      if (!isOpen()) setOpen(true, false);
    });

    wrapper.addEventListener('mouseleave', function () {
      if (window.matchMedia && !window.matchMedia('(hover: hover)').matches) return;
      scheduleHoverClose();
    });

    // Click / tap / keyboard Enter or Space toggles pinned state cleanly.
    avatarBtn.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (isOpen() && pinnedOpen) {
        setOpen(false, false);
      } else {
        setOpen(true, true);
      }
    });

    if (dashItem) {
      dashItem.addEventListener('click', function () {
        setOpen(false, false);
      });
    }

    if (logoutItem) {
      logoutItem.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false, false);
        openConfirmModal();
      });
    }

    // Close dropdown on outside click.
    document.addEventListener('click', function (event) {
      if (isOpen() && !wrapper.contains(event.target)) {
        setOpen(false, false);
      }
    });

    // Close dropdown or confirmation modal on Escape.
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      var modal = document.getElementById('logout-confirm-modal');
      if (modal && modal.style.display !== 'none') {
        closeConfirmModal();
        return;
      }
      if (isOpen()) {
        setOpen(false, false);
        avatarBtn.focus();
      }
    });
  }

  window.AgriAccountMenu = {
    registerLogout: function (fn) {
      if (typeof fn === 'function') logoutCallback = fn;
    },
    openLogoutConfirm: openConfirmModal,
    closeLogoutConfirm: closeConfirmModal
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
