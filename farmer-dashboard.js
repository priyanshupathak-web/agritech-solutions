/**
 * farmer-dashboard.js — Farmer Dashboard Controller
 *
 * Orchestrates the Farmer Dashboard UI:
 *   - Hooks into Auth0 authentication events
 *   - First-time user: shows "Complete Your Profile" form
 *   - Returning user: shows profile header + farm overview cards
 *   - Edit mode: pre-fills the form with saved Supabase data
 *   - Delete profile support
 *
 * Dependencies (load in order):
 *   1. Supabase JS v2 CDN
 *   2. supabase-config.js   → window.SUPABASE_CONFIG
 *   3. supabase-db.js       → window.FarmerDB
 *   4. auth0-config.js    → window.AUTH0_CONFIG
 *   5. auth0-integration.js → window.auth0Client, runs onAuthenticated
 *   6. THIS file
 */
(function () {
  'use strict';

  // Current Auth0 user object (populated on auth)
  let currentUser = null;
  // Current Supabase farmer profile (populated after fetch)
  let currentProfile = null;

  // ══════════════════════════════════════════
  // BOOT — listen for Auth0 auth state
  // ══════════════════════════════════════════

  function tr(key, fallback) {
    if (window.AgriI18n && typeof window.AgriI18n.t === 'function') {
      return window.AgriI18n.t(key, fallback);
    }
    return fallback;
  }

  function trf(key, params, fallback) {
    if (window.AgriI18n && typeof window.AgriI18n.tf === 'function') {
      return window.AgriI18n.tf(key, params, fallback);
    }
    return fallback;
  }

  let isEditingProfile = false;

  function boot() {
    // Initialize Supabase client
    if (window.FarmerDB) {
      window.FarmerDB.init();
    }

    // Listen for Auth0 lifecycle events dispatched by auth0-integration.js
    hookIntoAuth0();

    // Re-render / re-apply translated labels when language changes.
    if (window.AgriI18n && typeof window.AgriI18n.onChange === 'function') {
      window.AgriI18n.onChange(function () {
        var container = document.getElementById('dashboard-content');
        if (!container) return;
        if (isGuestBrowsing()) {
          renderGuestDashboardGate();
          return;
        }
        if (isEditingProfile) {
          window.AgriI18n.apply(container);
          updateIncompleteProfileBanner(currentProfile, true);
          return;
        }
        if (currentProfile) {
          renderDashboardView(container);
        }
      });
    }

    // Keep My Crop Schedule summary card synced when tasks are checked off or created
    window.addEventListener('cropScheduleUpdated', function () {
      var container = document.getElementById('dashboard-content');
      if (container && currentProfile && !isEditingProfile && !isGuestBrowsing()) {
        renderDashboardView(container);
      }
    });
  }

  function refreshLucideIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  /**
   * Hook into Auth0 custom events dispatched by auth0-integration.js.
   */
  function hookIntoAuth0() {
    const profileNav = document.getElementById('user-profile-nav');
    const authButtons = document.getElementById('auth-buttons');

    // Guest browsing: render the locked card, never query Supabase.
    window.addEventListener('auth0:guest', function () {
      onGuestMode();
    });

    window.addEventListener('auth0:authenticated', function () {
      onUserAuthenticated();
    });

    window.addEventListener('auth0:unauthenticated', function () {
      onUserLoggedOut();
    });

    // If auth0-integration already completed before this script ran
    if (profileNav && profileNav.style.display === 'flex') {
      onUserAuthenticated();
    } else if (authButtons && authButtons.style.display === 'flex') {
      onUserLoggedOut();
    }

    // Guest mode may already be active before this script finished loading.
    if (window.AgriGuest && window.AgriGuest.isActive() &&
        !sessionStorage.getItem('isLoggedIn')) {
      onGuestMode();
    }

    // Dashboard item inside the profile avatar dropdown
    const dashMenuLink = document.getElementById('profile-menu-dashboard');
    if (dashMenuLink) {
      dashMenuLink.addEventListener('click', function (e) {
        e.preventDefault();
        showSection('farmer-dashboard');
      });
    }
  }

  function getDefaultAvatar() {
    if (window.FarmerDB && window.FarmerDB.DEFAULT_AVATAR) return window.FarmerDB.DEFAULT_AVATAR;
    if (window.DEFAULT_FARMER_AVATAR) return window.DEFAULT_FARMER_AVATAR;
    return '';
  }

  /**
   * Synchronize global farmer state across Header, Welcome Banner,
   * Query Form (Problems section), and Kisan Sathi chatbot.
   */
  function syncFarmerProfileUI(profile) {
    window.currentFarmerProfile = profile || null;
    try {
      if (profile) {
        localStorage.setItem('currentFarmerProfile', JSON.stringify(profile));
      } else {
        localStorage.removeItem('currentFarmerProfile');
      }
    } catch (e) { /* ignore */ }

    // 1. Update Header Avatar
    var headerAvatar = document.getElementById('user-avatar');
    if (headerAvatar) {
      var defaultAvatar = getDefaultAvatar();
      headerAvatar.src = (profile && profile.avatar_url) ? profile.avatar_url : defaultAvatar;
      headerAvatar.alt = (profile && profile.full_name) ? profile.full_name : 'Farmer Profile';
      headerAvatar.style.display = 'block';
      headerAvatar.onerror = function () {
        headerAvatar.onerror = null;
        headerAvatar.src = defaultAvatar;
      };
    }

    // 2. Update Welcome Banner with Supabase full_name (fallback to Auth0 name/email)
    var banner = document.getElementById('welcome-banner');
    if (banner && currentUser) {
      var displayName =
        (profile && profile.full_name) ||
        currentUser.name ||
        currentUser.email ||
        'Farmer';
      banner.textContent = '';
      var bannerIcon = document.createElement('i');
      bannerIcon.setAttribute('data-lucide', 'sparkles');
      bannerIcon.className = 'lucide-icon';
      banner.appendChild(bannerIcon);
      var prefixSpan = document.createElement('span');
      prefixSpan.setAttribute('data-i18n', 'home.welcomePrefix');
      prefixSpan.textContent = tr('home.welcomePrefix', 'Welcome, ');
      banner.appendChild(document.createTextNode(' '));
      banner.appendChild(prefixSpan);
      var strong = document.createElement('strong');
      strong.textContent = displayName;
      banner.appendChild(strong);
      banner.appendChild(document.createTextNode('!'));
      banner.style.display = 'inline-flex';
      refreshLucideIcons();
    }

    // 3. Auto-fill or clear "Submit Your Agricultural Query" form (Problems section)
    var queryNameEl = document.getElementById('user-name');
    var queryEmailEl = document.getElementById('user-email');
    var queryLocationEl = document.getElementById('user-location');

    if (profile) {
      if (queryNameEl) {
        queryNameEl.value = profile.full_name || '';
        queryNameEl.classList.remove('error');
      }
      if (queryEmailEl) {
        queryEmailEl.value = profile.email || (currentUser && currentUser.email) || '';
        queryEmailEl.classList.remove('error');
      }
      if (queryLocationEl) {
        var locationParts = [profile.village, profile.district, profile.state]
          .map(function (part) { return (part || '').trim(); })
          .filter(Boolean);
        queryLocationEl.value = locationParts.join(', ');
      }
    } else {
      if (queryNameEl) {
        queryNameEl.value = '';
        queryNameEl.classList.remove('error');
      }
      if (queryEmailEl) {
        queryEmailEl.value = '';
        queryEmailEl.classList.remove('error');
      }
      if (queryLocationEl) {
        queryLocationEl.value = '';
      }
    }

    // 4. Personalize Kisan Sathi chatbot
    window.dispatchEvent(new CustomEvent('farmerProfileUpdated', {
      detail: profile || null
    }));
    if (window.kisanSathi && typeof window.kisanSathi.setFarmerProfile === 'function') {
      window.kisanSathi.setFarmerProfile(profile || null);
    }
  }

  // ══════════════════════════════════════════
  // AUTH EVENTS
  // ══════════════════════════════════════════

  async function onUserAuthenticated() {
    // Read user from Auth0 client
    if (window.auth0Client) {
      try {
        currentUser = await window.auth0Client.getUser();
      } catch (e) {
        console.error('Could not get Auth0 user:', e);
      }
    }

    // Fallback: read from sessionStorage
    if (!currentUser) {
      try {
        var stored = sessionStorage.getItem('currentUser');
        if (stored) currentUser = JSON.parse(stored);
      } catch (e) { /* ignore */ }
    }

    if (!currentUser || !currentUser.sub) {
      console.warn('⚠️ No Auth0 user available for dashboard');
      return;
    }

    // Show the dashboard nav link
    var dashNav = document.getElementById('nav-dashboard');
    if (dashNav) dashNav.style.display = 'inline-flex';

    // Fetch farmer profile from Supabase
    await loadDashboard();
  }

  function onUserLoggedOut() {
    currentUser = null;
    currentProfile = null;
    syncFarmerProfileUI(null);

    var incompleteBanner = document.getElementById('incomplete-profile-banner');
    if (incompleteBanner) {
      incompleteBanner.style.display = 'none';
      incompleteBanner.innerHTML = '';
    }

    // Hide dashboard nav link
    var dashNav = document.getElementById('nav-dashboard');
    if (dashNav) dashNav.style.display = 'none';

    // Hide dashboard section
    var dashSection = document.getElementById('farmer-dashboard');
    if (dashSection) dashSection.classList.remove('active');
  }

  function updateIncompleteProfileBanner(profile, isEditing) {
    var banner = document.getElementById('incomplete-profile-banner');
    if (!banner || !window.FarmerDB || typeof window.FarmerDB.getProfileCompleteness !== 'function') return;

    var completeness = window.FarmerDB.getProfileCompleteness(profile);
    if (completeness.isComplete) {
      banner.style.display = 'none';
      banner.innerHTML = '';
      return;
    }

    var missingChips = completeness.missingFields.map(function (label) {
      return '<span class="dash-missing-chip">' + escapeHtml(label) + '</span>';
    }).join('');

    var actionBtnHtml = (!isEditing && profile)
      ? '<button type="button" class="btn btn--primary dash-incomplete-btn" id="btn-complete-missing">' +
          '<i data-lucide="pencil" class="lucide-icon"></i><span data-i18n="dash.completeMissing">' + escapeHtml(tr('dash.completeMissing', 'Complete Missing Fields')) + '</span>' +
        '</button>'
      : '';

    banner.innerHTML =
      '<div class="dash-incomplete-banner__icon">' +
        '<i data-lucide="alert-circle" class="lucide-icon"></i>' +
      '</div>' +
      '<div class="dash-incomplete-banner__body">' +
        '<h3 class="dash-incomplete-banner__title" data-i18n="dash.incompleteTitle">' + escapeHtml(tr('dash.incompleteTitle', 'Complete your farmer profile to auto-fill Weather, Crop Advisory, and Kisan Sathi recommendations')) + '</h3>' +
        '<p class="dash-incomplete-banner__subtitle">' + escapeHtml(trf('dash.missingDetails', { count: completeness.missingFields.length }, 'Missing details (' + completeness.missingFields.length + ' remaining):')) + '</p>' +
        '<div class="dash-missing-chips">' + missingChips + '</div>' +
      '</div>' +
      actionBtnHtml;

    banner.style.display = 'flex';
    refreshLucideIcons();

    var completeBtn = document.getElementById('btn-complete-missing');
    if (completeBtn) {
      completeBtn.addEventListener('click', function () {
        var container = document.getElementById('dashboard-content');
        if (container) {
          renderProfileForm(container, true, true);
        }
      });
    }
  }

  // ══════════════════════════════════════════
  // DASHBOARD LOADER
  // ══════════════════════════════════════════

  // ════════════════════════════════════════
  // GUEST MODE — locked dashboard gate
  // ════════════════════════════════════════

  function isGuestBrowsing() {
    return Boolean(
      window.AgriGuest &&
      window.AgriGuest.isActive() &&
      !sessionStorage.getItem('isLoggedIn')
    );
  }

  /**
   * Guest view: no Auth0 user, no farmer profile, and NOTHING is fetched from
   * Supabase. The dashboard shows a locked card with Login / Sign Up instead.
   */
  function onGuestMode() {
    currentUser = null;
    currentProfile = null;
    window.currentFarmerProfile = null;
    try { localStorage.removeItem('currentFarmerProfile'); } catch (e) { /* ignore */ }

    var incompleteBanner = document.getElementById('incomplete-profile-banner');
    if (incompleteBanner) {
      incompleteBanner.style.display = 'none';
      incompleteBanner.innerHTML = '';
    }

    // Keep Dashboard reachable so guests can see what a login unlocks.
    var dashNav = document.getElementById('nav-dashboard');
    if (dashNav) dashNav.style.display = 'inline-flex';

    renderGuestDashboardGate();

    window.dispatchEvent(new CustomEvent('farmerProfileUpdated', { detail: null }));
  }

  function renderGuestDashboardGate() {
    isEditingProfile = false;
    var container = document.getElementById('dashboard-content');
    if (!container) return;

    container.innerHTML =
      '<div class="dash-guest-gate">' +
        '<div class="dash-guest-gate__icon">' +
          '<i data-lucide="lock" class="lucide-icon"></i>' +
        '</div>' +
        '<h2 class="dash-guest-gate__title" data-i18n="dash.guestTitle">' + escapeHtml(tr('dash.guestTitle', 'Sign in to open your farm dashboard')) + '</h2>' +
        '<p class="dash-guest-gate__text" data-i18n="dash.guestText">' + escapeHtml(tr('dash.guestText', 'Login or Sign Up to access your saved farm profile, soil intelligence records, personalised weather advisories, and crop recommendations.')) + '</p>' +
        '<div class="dash-guest-gate__actions">' +
          '<button type="button" class="btn btn--primary" id="dash-gate-login">' +
            '<i data-lucide="log-in" class="lucide-icon"></i><span data-i18n="auth.login">' + escapeHtml(tr('auth.login', 'Login')) + '</span>' +
          '</button>' +
          '<button type="button" class="btn btn--secondary" id="dash-gate-signup">' +
            '<i data-lucide="user-plus" class="lucide-icon"></i><span data-i18n="auth.signup">' + escapeHtml(tr('auth.signup', 'Sign Up')) + '</span>' +
          '</button>' +
        '</div>' +
        '<p class="dash-guest-gate__note">' +
          '<i data-lucide="compass" class="lucide-icon"></i>' +
          '<span data-i18n="dash.guestNote">' + escapeHtml(tr('dash.guestNote', 'You are browsing as a Guest. Home, Problems, Weather, Crop Calendar, Donate, Farmer Advisory, Live Mandi Price and Crop Disease & Remedy Analyzer stay open to everyone.')) + '</span>' +
        '</p>' +
      '</div>';

    // One-shot init, not an observer.
    refreshLucideIcons();

    var client = window.auth0Client;
    var loginBtn = document.getElementById('dash-gate-login');
    var signupBtn = document.getElementById('dash-gate-signup');

    if (loginBtn) {
      loginBtn.addEventListener('click', function () {
        if (client) {
          client.loginWithRedirect();
        } else if (window.openAgriAuthModal) {
          window.openAgriAuthModal();
        }
      });
    }

    if (signupBtn) {
      signupBtn.addEventListener('click', function () {
        if (client) {
          client.loginWithRedirect({
            authorizationParams: { screen_hint: 'signup' }
          });
        } else if (window.openAgriAuthModal) {
          window.openAgriAuthModal();
        }
      });
    }
  }

  async function loadDashboard() {
    var container = document.getElementById('dashboard-content');
    if (!container) return;

    // Hard stop: a guest must never trigger a Supabase read.
    if (isGuestBrowsing()) {
      renderGuestDashboardGate();
      return;
    }

    // Show loading state
    container.innerHTML =
      '<div class="dashboard-loading">' +
        '<div class="dashboard-spinner"></div>' +
        '<p>Loading your farm dashboard…</p>' +
      '</div>';

    // Fetch profile
    currentProfile = await window.FarmerDB.getFarmerProfile(currentUser.sub);
    syncFarmerProfileUI(currentProfile);

    var completeness = window.FarmerDB.getProfileCompleteness
      ? window.FarmerDB.getProfileCompleteness(currentProfile)
      : { isComplete: Boolean(currentProfile), missingFields: [], missingKeys: [] };

    var redirectDone = false;
    try {
      redirectDone = sessionStorage.getItem('postLoginProfileRedirectDone') === 'true';
    } catch (e) { /* ignore */ }

    if (!completeness.isComplete && !redirectDone) {
      try {
        sessionStorage.setItem('postLoginProfileRedirectDone', 'true');
      } catch (e) { /* ignore */ }

      renderProfileForm(container, Boolean(currentProfile), true);
      showSection('farmer-dashboard');
      return;
    }

    if (currentProfile) {
      renderDashboardView(container);
    } else {
      renderProfileForm(container, false, true);
    }
  }

  // ══════════════════════════════════════════
  // DASHBOARD VIEW (returning user)
  // ══════════════════════════════════════════

  function renderDashboardView(container) {
    isEditingProfile = false;
    var p = currentProfile;
    updateIncompleteProfileBanner(p, false);
    var defaultAvatar = getDefaultAvatar();
    var avatarSrc = (p && p.avatar_url) ? p.avatar_url : defaultAvatar;

    var html =
      // ── Profile Header Card ───────────────────────
      '<div class="dash-profile-header">' +
        '<div class="dash-profile-avatar-area">' +
          '<img class="dash-profile-avatar" id="dash-profile-avatar" src="' + escapeAttr(avatarSrc) + '" alt="Profile" />' +
          '<div class="dash-profile-info">' +
            '<h2 class="dash-profile-name">' + escapeHtml(p.full_name || currentUser.name || '') + '</h2>' +
            '<p class="dash-profile-email"><i data-lucide="mail" class="lucide-icon"></i> ' + escapeHtml(p.email || currentUser.email || '') + '</p>' +
            (p.phone ? '<p class="dash-profile-phone"><i data-lucide="phone" class="lucide-icon"></i> ' + escapeHtml(p.phone) + '</p>' : '') +
          '</div>' +
        '</div>' +
        '<div class="dash-profile-actions">' +
          '<button class="btn btn--primary" id="btn-edit-profile"><i data-lucide="pencil" class="lucide-icon"></i><span data-i18n="dash.editProfile">' + escapeHtml(tr('dash.editProfile', 'Edit Profile')) + '</span></button>' +
          '<button class="btn btn--danger" id="btn-delete-profile"><i data-lucide="trash-2" class="lucide-icon"></i><span data-i18n="dash.deleteProfile">' + escapeHtml(tr('dash.deleteProfile', 'Delete Profile')) + '</span></button>' +
        '</div>' +
      '</div>' +

      // ── Farm Overview Cards ───────────────────────
      '<h3 class="dash-section-title"><i data-lucide="wheat" class="lucide-icon"></i><span data-i18n="dash.farmOverview">' + escapeHtml(tr('dash.farmOverview', 'Farm Overview')) + '</span></h3>' +
      '<div class="dash-cards-grid">' +

        // Location
        '<div class="dash-card">' +
          '<div class="dash-card__icon"><i data-lucide="map-pin" class="lucide-icon"></i></div>' +
          '<h4 class="dash-card__title" data-i18n="dash.location">' + escapeHtml(tr('dash.location', 'Location')) + '</h4>' +
          '<div class="dash-card__body">' +
            '<p><strong data-i18n="dash.village">' + escapeHtml(tr('dash.village', 'Village')) + '</strong>: ' + escapeHtml(p.village || '—') + '</p>' +
            '<p><strong data-i18n="dash.district">' + escapeHtml(tr('dash.district', 'District')) + '</strong>: ' + escapeHtml(p.district || '—') + '</p>' +
            '<p><strong data-i18n="dash.state">' + escapeHtml(tr('dash.state', 'State')) + '</strong>: ' + escapeHtml(p.state || '—') + '</p>' +
            '<p><strong data-i18n="dash.region">' + escapeHtml(tr('dash.region', 'Region')) + '</strong>: ' + escapeHtml(formatOptionLabel(REGION_OPTIONS, p.region) || '—') + '</p>' +
          '</div>' +
        '</div>' +

        // Land Size
        '<div class="dash-card">' +
          '<div class="dash-card__icon"><i data-lucide="maximize-2" class="lucide-icon"></i></div>' +
          '<h4 class="dash-card__title" data-i18n="dash.landSize">' + escapeHtml(tr('dash.landSize', 'Land Size')) + '</h4>' +
          '<div class="dash-card__body">' +
            '<p class="dash-card__big-value">' + (p.land_size_acres != null ? p.land_size_acres : '—') + '</p>' +
            '<p class="dash-card__unit" data-i18n="dash.acres">' + escapeHtml(tr('dash.acres', 'acres')) + '</p>' +
          '</div>' +
        '</div>' +

        // Soil Type
        '<div class="dash-card">' +
          '<div class="dash-card__icon"><i data-lucide="sprout" class="lucide-icon"></i></div>' +
          '<h4 class="dash-card__title" data-i18n="dash.soilType">' + escapeHtml(tr('dash.soilType', 'Soil Type')) + '</h4>' +
          '<div class="dash-card__body">' +
            '<p class="dash-card__big-value">' + escapeHtml(p.soil_type || '—') + '</p>' +
          '</div>' +
        '</div>' +

        // Primary Crops
        '<div class="dash-card">' +
          '<div class="dash-card__icon"><i data-lucide="leaf" class="lucide-icon"></i></div>' +
          '<h4 class="dash-card__title" data-i18n="dash.primaryCrops">' + escapeHtml(tr('dash.primaryCrops', 'Primary Crops')) + '</h4>' +
          '<div class="dash-card__body">' +
            '<p class="dash-card__big-value">' + escapeHtml(p.primary_crops || '—') + '</p>' +
          '</div>' +
        '</div>' +

        // Water Availability
        '<div class="dash-card">' +
          '<div class="dash-card__icon"><i data-lucide="droplets" class="lucide-icon"></i></div>' +
          '<h4 class="dash-card__title" data-i18n="dash.waterAvail">' + escapeHtml(tr('dash.waterAvail', 'Water Availability')) + '</h4>' +
          '<div class="dash-card__body">' +
            '<p class="dash-card__big-value dash-card__big-value--md">' + escapeHtml(formatOptionLabel(WATER_OPTIONS, p.water_availability) || '—') + '</p>' +
          '</div>' +
        '</div>' +

        // Farming Experience
        '<div class="dash-card">' +
          '<div class="dash-card__icon"><i data-lucide="award" class="lucide-icon"></i></div>' +
          '<h4 class="dash-card__title" data-i18n="dash.experience">' + escapeHtml(tr('dash.experience', 'Farming Experience')) + '</h4>' +
          '<div class="dash-card__body">' +
            '<p class="dash-card__big-value dash-card__big-value--md">' + escapeHtml(formatOptionLabel(EXPERIENCE_OPTIONS, p.farming_experience) || '—') + '</p>' +
          '</div>' +
        '</div>' +

      '</div>' +

      // ── My Crop Schedule Summary Card ───────────
      (function buildScheduleSummaryBanner() {
        var schedSummary = (window.AgriCropSchedule && typeof window.AgriCropSchedule.getSummaryForDashboard === 'function')
          ? window.AgriCropSchedule.getSummaryForDashboard()
          : { totalCrops: 0, overdue: 0, dueToday: 0, dueWeek: 0, totalTasks: 0, completedTasks: 0, topCrop: '' };
        var dueCount = schedSummary.overdue + schedSummary.dueToday;
        var summaryLine = schedSummary.totalCrops > 0
          ? (schedSummary.totalCrops + ' ' + tr('dash.schedActiveCrops', 'active crop schedule(s)') +
             ' • ' + dueCount + ' ' + tr('dash.schedDueNow', 'due today/overdue') +
             ' • ' + schedSummary.completedTasks + '/' + schedSummary.totalTasks + ' ' + tr('dash.schedDone', 'completed'))
          : tr('dash.schedEmptyHint', 'Create a dated sowing-to-harvest schedule with irrigation, manure, fertilizer & pest reminders.');

        return '<div class="dash-schedule-banner">' +
          '<div class="dash-schedule-banner__icon"><i data-lucide="calendar-check" class="lucide-icon"></i></div>' +
          '<div class="dash-schedule-banner__body">' +
            '<h4 class="dash-schedule-banner__title" data-i18n="nav.cropSchedule">' + escapeHtml(tr('nav.cropSchedule', 'My Crop Schedule')) + '</h4>' +
            '<p class="dash-schedule-banner__text">' + escapeHtml(summaryLine) + '</p>' +
          '</div>' +
          '<button type="button" class="btn btn--primary btn--sm" id="btn-open-crop-schedule">' +
            '<i data-lucide="calendar-days" class="lucide-icon"></i>' +
            '<span data-i18n="dash.openSchedule">' + escapeHtml(tr('dash.openSchedule', 'Open My Crop Schedule →')) + '</span>' +
          '</button>' +
        '</div>';
      })() +

      // ── Profile metadata ───────────────────────
      '<div class="dash-meta">' +
        '<p><span data-i18n="dash.memberSince">' + escapeHtml(tr('dash.memberSince', 'Member since:')) + '</span> ' + formatDate(p.created_at) + '</p>' +
        (p.updated_at ? '<p><span data-i18n="dash.lastUpdated">' + escapeHtml(tr('dash.lastUpdated', 'Last updated:')) + '</span> ' + formatDate(p.updated_at) + '</p>' : '') +
      '</div>';

    container.innerHTML = html;
    refreshLucideIcons();

    var dashAvatar = document.getElementById('dash-profile-avatar');
    if (dashAvatar) {
      dashAvatar.onerror = function () {
        dashAvatar.onerror = null;
        dashAvatar.src = getDefaultAvatar();
      };
    }

    // Wire up buttons
    var openScheduleBtn = document.getElementById('btn-open-crop-schedule');
    if (openScheduleBtn) {
      openScheduleBtn.addEventListener('click', function () {
        showSection('crop-schedule');
      });
    }

    document.getElementById('btn-edit-profile').addEventListener('click', function () {
      renderProfileForm(container, true);
    });

    document.getElementById('btn-delete-profile').addEventListener('click', async function () {
      var deleted = await window.FarmerDB.deleteFarmerProfile(currentUser.sub);
      if (deleted) {
        currentProfile = null;
        syncFarmerProfileUI(null);
        renderProfileForm(container, false);
      }
    });
  }

  // ══════════════════════════════════════════
  // PROFILE FORM (first-time + edit mode)
  // ══════════════════════════════════════════

  function renderProfileForm(container, isEdit, highlightForm) {
    isEditingProfile = true;
    var p = isEdit && currentProfile ? currentProfile : {};
    updateIncompleteProfileBanner(currentProfile, true);

    var completeness = window.FarmerDB.getProfileCompleteness
      ? window.FarmerDB.getProfileCompleteness(currentProfile)
      : { isComplete: true, missingKeys: [] };

    var defaultAvatar = getDefaultAvatar();
    var pendingAvatarUrl = p.avatar_url || null;
    var previewSrc = pendingAvatarUrl || defaultAvatar;
    var parsedPhone = (window.FarmerDB && typeof window.FarmerDB.parsePhoneNumber === 'function')
      ? window.FarmerDB.parsePhoneNumber(p.phone || p.phone_normalized || '')
      : { countryCode: '+91', digits: p.phone || '' };
    var countryCodesList = (window.FarmerDB && window.FarmerDB.COUNTRY_CODES) || [
      { code: '+91', label: '🇮🇳 +91 (India)' }
    ];
    var countryCodeOptionsHtml = countryCodesList.map(function (c) {
      var sel = c.code === parsedPhone.countryCode ? ' selected' : '';
      return '<option value="' + escapeAttr(c.code) + '"' + sel + '>' + escapeHtml(c.label) + '</option>';
    }).join('');
    var title = isEdit
      ? '<i data-lucide="pencil" class="lucide-icon"></i><span data-i18n="dash.editFormTitle">' + escapeHtml(tr('dash.editFormTitle', 'Edit Your Farmer Profile')) + '</span>'
      : '<i data-lucide="sprout" class="lucide-icon"></i><span data-i18n="dash.completeFormTitle">' + escapeHtml(tr('dash.completeFormTitle', 'Complete Your Farmer Profile')) + '</span>';
    var subtitle = isEdit
      ? tr('dash.editFormSub', 'Update your farm information below.')
      : tr('dash.completeFormSub', 'Welcome! Please fill in your farm details to get personalised recommendations.');
    var wrapperClass = (highlightForm || !completeness.isComplete)
      ? 'dash-form-wrapper dash-form-wrapper--highlight'
      : 'dash-form-wrapper';

    var html =
      '<div class="' + wrapperClass + '">' +
        '<h2 class="dash-form-title">' + title + '</h2>' +
        '<p class="dash-form-subtitle" data-i18n="' + (isEdit ? 'dash.editFormSub' : 'dash.completeFormSub') + '">' + escapeHtml(subtitle) + '</p>' +

        '<form id="farmer-profile-form" class="dash-form">' +

          '<div class="dash-avatar-upload">' +
            '<img id="fp-avatar-preview" class="dash-avatar-preview" src="' + escapeAttr(previewSrc) + '" alt="Profile picture preview" />' +
            '<div class="dash-avatar-upload-controls">' +
              '<label class="form-label" for="fp-avatar-input" data-i18n="dash.profilePic">' + escapeHtml(tr('dash.profilePic', 'Profile Picture')) + '</label>' +
              '<div class="dash-avatar-upload-buttons">' +
                '<label for="fp-avatar-input" class="btn btn--outline dash-avatar-upload-btn"><i data-lucide="camera" class="lucide-icon"></i><span data-i18n="dash.choosePhoto">' + escapeHtml(tr('dash.choosePhoto', 'Choose Photo')) + '</span></label>' +
                '<input type="file" id="fp-avatar-input" class="dash-avatar-file-input" accept="image/*" />' +
                '<button type="button" id="fp-avatar-remove" class="btn btn--outline dash-avatar-remove-btn" data-i18n="dash.removePhoto"' +
                  (pendingAvatarUrl ? '' : ' style="display:none;"') + '>' + escapeHtml(tr('dash.removePhoto', 'Remove Photo')) + '</button>' +
              '</div>' +
              '<small class="dash-avatar-hint" data-i18n="dash.photoHint">' + escapeHtml(tr('dash.photoHint', 'JPG, PNG or WebP. Resized automatically (max 200×200px).')) + '</small>' +
            '</div>' +
          '</div>' +

          '<div class="dash-form-row">' +
            '<div class="form-group">' +
              '<label class="form-label" for="fp-fullname" data-i18n="dash.fullNameReq">' + escapeHtml(tr('dash.fullNameReq', 'Full Name *')) + '</label>' +
              '<input type="text" id="fp-fullname" class="form-control" required value="' + escapeAttr(p.full_name || currentUser.name || '') + '" />' +
            '</div>' +
            '<div class="form-group">' +
              '<label class="form-label" for="fp-email" data-i18n="dash.emailReq">' + escapeHtml(tr('dash.emailReq', 'Email *')) + '</label>' +
              '<input type="email" id="fp-email" class="form-control" required value="' + escapeAttr(p.email || currentUser.email || '') + '" />' +
            '</div>' +
          '</div>' +

          '<div class="dash-form-row">' +
            '<div class="form-group">' +
              '<label class="form-label" for="fp-phone" data-i18n="dash.phoneLabel">' + escapeHtml(tr('dash.phoneLabel', 'Mobile Number')) + '</label>' +
              '<div class="phone-input-group">' +
                '<select id="phoneCountryCode" class="form-control phone-country-select" aria-label="Country code">' +
                  countryCodeOptionsHtml +
                '</select>' +
                '<input type="tel" id="fp-phone" class="form-control phone-digits-input" inputmode="numeric" maxlength="15" placeholder="99XXXXXXXXX" value="' + escapeAttr(parsedPhone.digits) + '" />' +
              '</div>' +
            '</div>' +
            '<div class="form-group">' +
              '<label class="form-label" for="fp-village" data-i18n="dash.village">' + escapeHtml(tr('dash.village', 'Village')) + '</label>' +
              '<input type="text" id="fp-village" class="form-control" data-i18n-placeholder="dash.villagePlaceholder" placeholder="' + escapeAttr(tr('dash.villagePlaceholder', 'Your village name')) + '" value="' + escapeAttr(p.village || '') + '" />' +
            '</div>' +
          '</div>' +

          '<div class="dash-form-row">' +
            '<div class="form-group">' +
              '<label class="form-label" for="fp-district" data-i18n="dash.district">' + escapeHtml(tr('dash.district', 'District')) + '</label>' +
              '<input type="text" id="fp-district" class="form-control" data-i18n-placeholder="dash.districtPlaceholder" placeholder="' + escapeAttr(tr('dash.districtPlaceholder', 'Your district')) + '" value="' + escapeAttr(p.district || '') + '" />' +
            '</div>' +
            '<div class="form-group">' +
              '<label class="form-label" for="fp-state" data-i18n="dash.state">' + escapeHtml(tr('dash.state', 'State')) + '</label>' +
              '<input type="text" id="fp-state" class="form-control" data-i18n-placeholder="dash.statePlaceholder" placeholder="' + escapeAttr(tr('dash.statePlaceholder', 'Your state')) + '" value="' + escapeAttr(p.state || '') + '" />' +
            '</div>' +
          '</div>' +

          '<div class="dash-form-row">' +
            '<div class="form-group">' +
              '<label class="form-label" for="fp-region" data-i18n="dash.region">' + escapeHtml(tr('dash.region', 'Region')) + '</label>' +
              '<select id="fp-region" class="form-control">' +
                buildSelectOptions(REGION_OPTIONS, p.region || '', '-- Select Region --', 'dash.selectRegion') +
              '</select>' +
            '</div>' +
            '<div class="form-group">' +
              '<label class="form-label" for="fp-landsize" data-i18n="dash.landSizeLabel">' + escapeHtml(tr('dash.landSizeLabel', 'Land Size (acres)')) + '</label>' +
              '<input type="number" id="fp-landsize" class="form-control" step="0.01" min="0" placeholder="e.g. 5.5" value="' + escapeAttr(p.land_size_acres != null ? p.land_size_acres : '') + '" />' +
            '</div>' +
          '</div>' +

          '<div class="dash-form-row">' +
            '<div class="form-group">' +
              '<label class="form-label" for="fp-soiltype" data-i18n="dash.soilType">' + escapeHtml(tr('dash.soilType', 'Soil Type')) + '</label>' +
              '<select id="fp-soiltype" class="form-control">' +
                soilTypeOptions(p.soil_type || '') +
              '</select>' +
            '</div>' +
            '<div class="form-group">' +
              '<label class="form-label" for="fp-water" data-i18n="dash.waterAvail">' + escapeHtml(tr('dash.waterAvail', 'Water Availability')) + '</label>' +
              '<select id="fp-water" class="form-control">' +
                buildSelectOptions(WATER_OPTIONS, p.water_availability || '', '-- Select Water Availability --', 'dash.selectWater') +
              '</select>' +
            '</div>' +
          '</div>' +

          '<div class="dash-form-row">' +
            '<div class="form-group">' +
              '<label class="form-label" for="fp-experience" data-i18n="dash.experience">' + escapeHtml(tr('dash.experience', 'Farming Experience')) + '</label>' +
              '<select id="fp-experience" class="form-control">' +
                buildSelectOptions(EXPERIENCE_OPTIONS, p.farming_experience || '', '-- Select Experience --', 'dash.selectExp') +
              '</select>' +
            '</div>' +
            '<div class="form-group">' +
              '<label class="form-label" for="fp-crops" data-i18n="dash.primaryCrops">' + escapeHtml(tr('dash.primaryCrops', 'Primary Crops')) + '</label>' +
              '<input type="text" id="fp-crops" class="form-control" data-i18n-placeholder="dash.cropsPlaceholder" placeholder="' + escapeAttr(tr('dash.cropsPlaceholder', 'e.g. Rice, Wheat, Sugarcane')) + '" value="' + escapeAttr(p.primary_crops || '') + '" />' +
            '</div>' +
          '</div>' +

          '<div id="fp-form-error" class="dash-form-error" role="alert" style="display:none;"></div>' +

          '<div class="dash-form-actions">' +
            '<button type="submit" class="btn btn--primary" id="btn-save-profile">' +
              '<span class="btn-text" data-i18n="' + (isEdit ? 'dash.updateProfile' : 'dash.saveProfile') + '">' + escapeHtml(isEdit ? tr('dash.updateProfile', 'Update Profile') : tr('dash.saveProfile', 'Save Profile')) + '</span>' +
              '<div class="btn-spinner" style="display:none"></div>' +
            '</button>' +
            (isEdit ? '<button type="button" class="btn btn--outline" id="btn-cancel-edit" data-i18n="common.cancel">' + escapeHtml(tr('common.cancel', 'Cancel')) + '</button>' : '') +
          '</div>' +

        '</form>' +
      '</div>';

    container.innerHTML = html;
    refreshLucideIcons();

    if (highlightForm && completeness.missingKeys && completeness.missingKeys.length > 0) {
      var fieldMap = {
        full_name: 'fp-fullname',
        phone: 'fp-phone',
        village: 'fp-village',
        district: 'fp-district',
        state: 'fp-state',
        region: 'fp-region',
        land_size_acres: 'fp-landsize',
        soil_type: 'fp-soiltype',
        water_availability: 'fp-water',
        farming_experience: 'fp-experience',
        primary_crops: 'fp-crops'
      };
      for (var k = 0; k < completeness.missingKeys.length; k++) {
        var inputId = fieldMap[completeness.missingKeys[k]];
        var missingEl = inputId ? document.getElementById(inputId) : null;
        if (missingEl) {
          missingEl.classList.add('dash-field-missing');
        }
      }
      var firstMissingId = fieldMap[completeness.missingKeys[0]];
      var firstMissingEl = firstMissingId ? document.getElementById(firstMissingId) : null;
      if (firstMissingEl) {
        setTimeout(function () {
          try { firstMissingEl.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
        }, 250);
      }
    }

    var avatarPreview = document.getElementById('fp-avatar-preview');
    var avatarInput = document.getElementById('fp-avatar-input');
    var avatarRemoveBtn = document.getElementById('fp-avatar-remove');

    if (avatarPreview) {
      avatarPreview.onerror = function () {
        avatarPreview.onerror = null;
        avatarPreview.src = defaultAvatar;
      };
    }

    if (avatarInput) {
      avatarInput.addEventListener('change', async function (e) {
        var file = e.target.files && e.target.files[0];
        if (!file) return;

        try {
          var compressedDataUrl = await window.FarmerDB.resizeImageToDataUrl(file, 200, 0.7);
          pendingAvatarUrl = compressedDataUrl;
          if (avatarPreview) avatarPreview.src = compressedDataUrl;
          if (avatarRemoveBtn) avatarRemoveBtn.style.display = 'inline-flex';
        } catch (err) {
          console.error('❌ Avatar resize error:', err);
          window.FarmerDB.showToast(err.message || 'Could not process the selected image.', 'error');
          avatarInput.value = '';
        }
      });
    }

    if (avatarRemoveBtn) {
      avatarRemoveBtn.addEventListener('click', function () {
        pendingAvatarUrl = null;
        if (avatarPreview) avatarPreview.src = defaultAvatar;
        if (avatarInput) avatarInput.value = '';
        avatarRemoveBtn.style.display = 'none';
      });
    }

    // Keep mobile number input digits-only and strip duplicate pasted country codes
    var phoneInput = document.getElementById('fp-phone');
    var phoneCodeSelect = document.getElementById('phoneCountryCode');
    if (phoneInput && phoneCodeSelect) {
      phoneInput.addEventListener('input', function () {
        var raw = phoneInput.value;
        if (raw.trim().startsWith('+') && window.FarmerDB && typeof window.FarmerDB.parsePhoneNumber === 'function') {
          var parsed = window.FarmerDB.parsePhoneNumber(raw);
          if (parsed.countryCode) phoneCodeSelect.value = parsed.countryCode;
          phoneInput.value = parsed.digits;
        } else {
          phoneInput.value = raw.replace(/\D/g, '');
        }
        phoneInput.classList.remove('dash-field-error');
        var errBox = document.getElementById('fp-form-error');
        if (errBox) errBox.style.display = 'none';
      });
    }

    // Wire form submission
    document.getElementById('farmer-profile-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      await handleProfileSave(container, isEdit, pendingAvatarUrl);
    });

    // Wire cancel button (edit mode)
    if (isEdit) {
      document.getElementById('btn-cancel-edit').addEventListener('click', function () {
        renderDashboardView(container);
      });
    }
  }

  async function handleProfileSave(container, isEdit, avatarUrl) {
    var saveBtn = document.getElementById('btn-save-profile');
    var btnText = saveBtn.querySelector('.btn-text');
    var btnSpinner = saveBtn.querySelector('.btn-spinner');

    var formErrorEl = document.getElementById('fp-form-error');
    var phoneEl = document.getElementById('fp-phone');
    var phoneCodeEl = document.getElementById('phoneCountryCode');

    if (formErrorEl) {
      formErrorEl.style.display = 'none';
      formErrorEl.textContent = '';
    }
    if (phoneEl) phoneEl.classList.remove('dash-field-error');

    // Show loading state
    btnText.textContent = 'Saving…';
    btnSpinner.style.display = 'inline-block';
    saveBtn.disabled = true;

    var profileData = {
      auth0_id: currentUser.sub,
      full_name: document.getElementById('fp-fullname').value.trim(),
      email: document.getElementById('fp-email').value.trim(),
      phoneCountryCode: phoneCodeEl ? phoneCodeEl.value : '+91',
      phone: phoneEl ? phoneEl.value.trim() : '',
      village: document.getElementById('fp-village').value.trim(),
      district: document.getElementById('fp-district').value.trim(),
      state: document.getElementById('fp-state').value.trim(),
      region: document.getElementById('fp-region').value || null,
      land_size_acres: document.getElementById('fp-landsize').value ? parseFloat(document.getElementById('fp-landsize').value) : null,
      soil_type: document.getElementById('fp-soiltype').value,
      water_availability: document.getElementById('fp-water').value || null,
      farming_experience: document.getElementById('fp-experience').value || null,
      primary_crops: document.getElementById('fp-crops').value.trim(),
      avatar_url: avatarUrl || null
    };

    var result = await window.FarmerDB.saveFarmerProfile(profileData);

    // Reset button
    btnText.textContent = isEdit ? 'Update Profile' : 'Save Profile';
    btnSpinner.style.display = 'none';
    saveBtn.disabled = false;

    if (result) {
      currentProfile = result;
      syncFarmerProfileUI(result);
      updateIncompleteProfileBanner(result, false);
      renderDashboardView(container);
    } else {
      var lastErr = window.FarmerDB && typeof window.FarmerDB.getLastError === 'function'
        ? window.FarmerDB.getLastError()
        : null;
      if (lastErr && formErrorEl) {
        formErrorEl.textContent = lastErr;
        formErrorEl.style.display = 'flex';
      }
      if (lastErr && lastErr.toLowerCase().indexOf('mobile') !== -1 && phoneEl) {
        phoneEl.classList.add('dash-field-error');
        phoneEl.focus();
      }
    }
  }

  // ══════════════════════════════════════════
  // SECTION NAVIGATION HELPER
  // ══════════════════════════════════════════

  function showSection(sectionId) {
    if (window.AgriTechApp && typeof window.AgriTechApp.showSection === 'function') {
      window.AgriTechApp.showSection(sectionId);
      return;
    }
    // Fallback: Hide all sections
    document.querySelectorAll('.section').forEach(function (sec) {
      sec.classList.remove('active');
      sec.style.opacity = '0';
      sec.style.transform = 'translateY(20px)';
    });
    // Remove active from nav links
    document.querySelectorAll('.nav-link').forEach(function (link) {
      link.classList.remove('active');
    });
    // Show the target section
    var target = document.getElementById(sectionId);
    if (target) {
      target.classList.add('active');
      target.style.opacity = '1';
      target.style.transform = 'translateY(0)';
    }
    // Highlight nav link
    var navLink = document.querySelector('[data-section="' + sectionId + '"]');
    if (navLink) navLink.classList.add('active');
    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ══════════════════════════════════════════
  // HELPERS
  // ══════════════════════════════════════════

  var REGION_OPTIONS = [
    { value: 'north-india', label: 'North India', i18nKey: 'ksp.region.north' },
    { value: 'south-india', label: 'South India', i18nKey: 'ksp.region.south' },
    { value: 'east-india', label: 'East India', i18nKey: 'ksp.region.east' },
    { value: 'west-india', label: 'West India', i18nKey: 'ksp.region.west' }
  ];

  var WATER_OPTIONS = [
    { value: 'abundant', label: 'Abundant (Canal/Bore well)', i18nKey: 'ksp.water.abundant' },
    { value: 'adequate', label: 'Adequate (Well irrigation)', i18nKey: 'ksp.water.adequate' },
    { value: 'limited', label: 'Limited (Rainfall dependent)', i18nKey: 'ksp.water.limited' },
    { value: 'scarce', label: 'Scarce (Drought prone)', i18nKey: 'ksp.water.scarce' }
  ];

  var EXPERIENCE_OPTIONS = [
    { value: 'beginner', label: 'Beginner (0-2 years)', i18nKey: 'ksp.exp.beginner' },
    { value: 'intermediate', label: 'Intermediate (3-10 years)', i18nKey: 'ksp.exp.intermediate' },
    { value: 'experienced', label: 'Experienced (11-20 years)', i18nKey: 'ksp.exp.experienced' },
    { value: 'expert', label: 'Expert (20+ years)', i18nKey: 'ksp.exp.expert' }
  ];

  function buildSelectOptions(options, selected, placeholder, placeholderKey) {
    var phLabel = placeholderKey ? tr(placeholderKey, placeholder) : placeholder;
    var phAttr = placeholderKey ? ' data-i18n="' + escapeAttr(placeholderKey) + '"' : '';
    var html = '<option value=""' + phAttr + '>' + escapeHtml(phLabel) + '</option>';
    return html + options.map(function (opt) {
      var sel = opt.value === selected ? ' selected' : '';
      var lbl = opt.i18nKey ? tr(opt.i18nKey, opt.label) : opt.label;
      var attr = opt.i18nKey ? ' data-i18n="' + escapeAttr(opt.i18nKey) + '"' : '';
      return '<option value="' + escapeAttr(opt.value) + '"' + sel + attr + '>' + escapeHtml(lbl) + '</option>';
    }).join('');
  }

  function formatOptionLabel(options, value) {
    if (!value) return '';
    for (var i = 0; i < options.length; i++) {
      if (options[i].value === value) {
        return options[i].i18nKey ? tr(options[i].i18nKey, options[i].label) : options[i].label;
      }
    }
    return value;
  }

  function soilTypeOptions(selected) {
    var types = [
      '', 'Alluvial', 'Black (Regur)', 'Red', 'Laterite',
      'Desert (Arid)', 'Saline', 'Peaty', 'Forest', 'Clay',
      'Sandy', 'Loamy', 'Silty', 'Other'
    ];
    return types.map(function (t) {
      var isEmpty = !t;
      var label = isEmpty ? tr('dash.selectSoil', '-- Select Soil Type --') : t;
      var attr = isEmpty ? ' data-i18n="dash.selectSoil"' : '';
      var sel = t === selected ? ' selected' : '';
      return '<option value="' + escapeAttr(t) + '"' + sel + attr + '>' + escapeHtml(label) + '</option>';
    }).join('');
  }

  function formatDate(isoStr) {
    if (!isoStr) return '—';
    try {
      return new Date(isoStr).toLocaleDateString('en-IN', {
        day: 'numeric', month: 'short', year: 'numeric'
      });
    } catch (e) {
      return isoStr;
    }
  }

  function escapeHtml(str) {
    if (!str) return '';
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(str));
    return div.innerHTML;
  }

  function escapeAttr(str) {
    if (str == null) return '';
    return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // ══════════════════════════════════════════
  // BOOT
  // ══════════════════════════════════════════

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

})();
