/**
 * auth0-integration.js
 * Auth0 SPA Integration for AgriTech Solutions
 *
 * Handles:
 *   - Auth0 SDK initialization
 *   - Login via Auth0 Universal Login
 *   - Signup via Auth0 Universal Login (screen_hint: 'signup')
 *   - Logout
 *   - User profile display (name, email, profile picture)
 *   - Redirect callback handling
 *   - Lock overlay / site gating
 *
 * Dependencies (load in this order before this script):
 *   1. Auth0 SPA SDK  — https://cdn.auth0.com/js/auth0-spa-js/2.18/auth0-spa-js.production.js
 *   2. auth0-config.js — sets window.AUTH0_CONFIG = { domain, clientId }
 */
(function () {
  'use strict';

  // ==========================================
  // INITIALIZATION
  // ==========================================

  async function initAuth0() {
    const config = window.AUTH0_CONFIG;

    if (!config || !config.domain || !config.clientId) {
      console.error('❌ Auth0 configuration not found. Check auth0-config.js');
      showError('Authentication configuration missing. Please check auth0-config.js');
      return;
    }

    // Overlay is already visible (HTML default) — apply blur to background
    applyBlur();

    try {
      // Create the Auth0 client
      const client = await auth0.createAuth0Client({
        domain: config.domain,
        clientId: config.clientId,
        authorizationParams: {
          redirect_uri: window.location.origin
        },
        cacheLocation: 'localstorage'
      });

      // Expose globally so other scripts can use it if needed
      window.auth0Client = client;

      // ── Handle error redirect from Auth0 ──────────────────────
      if (window.location.search.includes('error=')) {
        const params = new URLSearchParams(window.location.search);
        console.error('Auth0 error:', params.get('error'), '—', params.get('error_description'));
        window.history.replaceState({}, '', window.location.pathname);
      }

      // ── Handle successful login redirect (code exchange) ──────
      if (window.location.search.includes('code=') && window.location.search.includes('state=')) {
        try {
          await client.handleRedirectCallback();
          window.history.replaceState({}, '', window.location.pathname);
        } catch (err) {
          console.error('Redirect callback error:', err);
        }
      }

      // ── Check authentication state ────────────────────────────
      const isAuthenticated = await client.isAuthenticated();

      if (isAuthenticated) {
        const user = await client.getUser();
        console.log('✅ Authenticated as:', user.email);
        onAuthenticated(user);
      } else {
        console.log('ℹ️ Not authenticated — showing login overlay');
        onUnauthenticated();
      }

      // Wire up all button click handlers
      setupEventListeners(client);

    } catch (error) {
      console.error('❌ Auth0 initialization failed:', error);
      setNavbarAuthState(false);
      showError('Authentication service unavailable. Please try again later.');
    }
  }

  // ==========================================
  // EVENT LISTENERS
  // ==========================================

  function setupEventListeners(client) {
    const loginHandler = function () {
      client.loginWithRedirect();
    };
    const signupHandler = function () {
      client.loginWithRedirect({
        authorizationParams: { screen_hint: 'signup' }
      });
    };
    const logoutHandler = function () {
      setGuestMode(false);
      window.currentFarmerProfile = null;
      try { localStorage.removeItem('currentFarmerProfile'); } catch (e) { /* ignore */ }
      sessionStorage.removeItem('postLoginProfileRedirectDone');
      clearQueryFormFields();
      window.dispatchEvent(new CustomEvent('farmerProfileUpdated', { detail: null }));
      client.logout({
        logoutParams: { returnTo: window.location.origin }
      });
    };

    // Lock-overlay buttons
    bindClick('overlay-login-btn', loginHandler);
    bindClick('overlay-signup-btn', signupHandler);

    // Header nav buttons
    bindClick('btn-login', loginHandler);
    bindClick('btn-signup', signupHandler);
    bindClick('btn-logout', logoutHandler);
    if (window.AgriAccountMenu && typeof window.AgriAccountMenu.registerLogout === 'function') {
      window.AgriAccountMenu.registerLogout(logoutHandler);
    }

    // Welcome-modal "Continue as Guest" and the navbar "Login / Sign Up"
    bindClick('overlay-guest-btn', function () {
      enterGuestMode();
    });
    bindClick('btn-guest-auth', function () {
      openAuthModal();
    });
  }

  // ==========================================
  // GUEST MODE
  // ==========================================

  const GUEST_KEY = 'agritech_guest_mode';

  function isGuestMode() {
    try {
      return localStorage.getItem(GUEST_KEY) === 'true';
    } catch (e) {
      return false;
    }
  }

  function setGuestMode(active) {
    try {
      if (active) {
        localStorage.setItem(GUEST_KEY, 'true');
      } else {
        localStorage.removeItem(GUEST_KEY);
      }
    } catch (e) { /* ignore */ }
  }

  /**
   * Public guest API. Other scripts (and the dashboard) read `isActive()` to
   * decide whether personal data may be loaded.
   */
  window.AgriGuest = {
    isActive: isGuestMode,
    set: setGuestMode,
    clear: function () { setGuestMode(false); },
    isAuthenticated: function () {
      try { return sessionStorage.getItem('isLoggedIn') === 'true'; } catch (e) { return false; }
    },
    openModal: function () { openAuthModal(); }
  };

  /** Re-open the exact Login / Sign Up / Guest modal from anywhere. */
  window.openAgriAuthModal = function () {
    openAuthModal();
  };

  function openAuthModal() {
    const overlay = document.getElementById('lock-overlay');
    if (!overlay) return;

    const loadingEl = document.getElementById('lock-loading');
    const authBtnsEl = document.getElementById('lock-auth-buttons');
    const errorEl = document.getElementById('lock-error');

    if (loadingEl) loadingEl.style.display = 'none';
    if (errorEl) errorEl.style.display = 'none';
    if (authBtnsEl) authBtnsEl.style.display = 'block';

    overlay.style.display = 'block';
    applyBlur();

    const first = document.getElementById('overlay-login-btn');
    if (first && typeof first.focus === 'function') first.focus();
  }

  function closeAuthModal() {
    const overlay = document.getElementById('lock-overlay');
    if (overlay) overlay.style.display = 'none';
    removeBlur();
  }

  function enterGuestMode() {
    setGuestMode(true);
    closeAuthModal();

    // A guest is explicitly not signed in — never leave a stale logged-in flag.
    sessionStorage.removeItem('isLoggedIn');
    sessionStorage.removeItem('isLockedIn');
    sessionStorage.removeItem('currentUser');
    sessionStorage.removeItem('postLoginProfileRedirectDone');

    const banner = document.getElementById('welcome-banner');
    if (banner) banner.style.display = 'none';

    setNavbarAuthState(false);

    window.dispatchEvent(new CustomEvent('auth0:guest'));
    console.log('Guest mode enabled');
  }

  function bindClick(id, handler) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', handler);
  }

  // ==========================================
  // HELPERS — blur / overlay states
  // ==========================================

  function setNavbarAuthState(isLoggedIn) {
    const authButtons = document.getElementById('auth-buttons');
    const profileNav = document.getElementById('user-profile-nav');
    var guestActive = !isLoggedIn && isGuestMode();
    if (authButtons) authButtons.style.display = isLoggedIn || guestActive ? 'none' : 'flex';
    if (profileNav) profileNav.style.display = isLoggedIn ? 'flex' : 'none';

    // Guests get a subtle chip + "Login / Sign Up" instead of the auth buttons.
    const guestNav = document.getElementById('guest-nav-area');
    if (guestNav) guestNav.style.display = guestActive ? 'flex' : 'none';
  }

  function applyBlur() {
    document.querySelectorAll('body > header, body > main, body > footer').forEach(function (el) {
      el.classList.add('blur-content');
    });
  }

  function removeBlur() {
    document.querySelectorAll('.blur-content').forEach(function (el) {
      el.classList.remove('blur-content');
    });
  }

  function showError(message) {
    const loadingEl = document.getElementById('lock-loading');
    const authBtnsEl = document.getElementById('lock-auth-buttons');
    const errorEl = document.getElementById('lock-error');
    const errorMsg = document.getElementById('lock-error-message');

    if (loadingEl) loadingEl.style.display = 'none';
    if (authBtnsEl) authBtnsEl.style.display = 'none';
    if (errorEl) errorEl.style.display = 'block';
    if (errorMsg) errorMsg.textContent = message;
  }

  function clearQueryFormFields() {
    ['user-name', 'user-email', 'user-location'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.value = '';
        el.classList.remove('error');
      }
    });
  }

  function getDefaultAvatarUrl() {
    if (window.DEFAULT_FARMER_AVATAR) return window.DEFAULT_FARMER_AVATAR;
    if (window.FarmerDB && window.FarmerDB.DEFAULT_AVATAR) return window.FarmerDB.DEFAULT_AVATAR;
    return "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 128 128'%3E%3Ccircle cx='64' cy='64' r='64' fill='%23e6f4ea'/%3E%3Ccircle cx='64' cy='46' r='22' fill='%232d7a3a'/%3E%3Cpath d='M24 114c0-22.1 17.9-38 40-38s40 15.9 40 38' fill='%232d7a3a'/%3E%3C/svg%3E";
  }

  // ==========================================
  // AUTHENTICATED STATE
  // ==========================================

  function onAuthenticated(user) {
    // A real Auth0 session always wins over guest browsing.
    setGuestMode(false);

    // Hide the lock overlay entirely
    const overlay = document.getElementById('lock-overlay');
    if (overlay) overlay.style.display = 'none';

    // Remove background blur
    removeBlur();

    // Show welcome banner (Supabase full_name preferred, fallback to Auth0 name/email)
    const banner = document.getElementById('welcome-banner');
    if (banner) {
      const profileName = window.currentFarmerProfile && window.currentFarmerProfile.full_name;
      banner.textContent = '';
      const iconEl = document.createElement('i');
      iconEl.setAttribute('data-lucide', 'sparkles');
      iconEl.className = 'lucide-icon';
      banner.appendChild(iconEl);
      banner.appendChild(document.createTextNode(' Welcome, '));
      const strong = document.createElement('strong');
      strong.textContent = profileName || user.name || user.email || 'Farmer';
      banner.appendChild(strong);
      banner.appendChild(document.createTextNode('!'));
      banner.style.display = 'inline-flex';
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    // ── Header nav: show circular avatar + Logout only, hide login buttons ──
    setNavbarAuthState(true);
    const profileNav = document.getElementById('user-profile-nav');

    if (profileNav) {
      const avatar = document.getElementById('user-avatar');
      const fallbackAvatar = getDefaultAvatarUrl();
      const savedAvatar = window.currentFarmerProfile && window.currentFarmerProfile.avatar_url;

      if (avatar) {
        avatar.src = savedAvatar || fallbackAvatar;
        avatar.alt = 'Farmer Profile';
        avatar.title = 'Go to Farmer Dashboard';
        avatar.style.display = 'block';
        avatar.onerror = function () {
          avatar.onerror = null;
          avatar.src = fallbackAvatar;
        };
      }
    }

    // ── Update the Farmer Login section to show a profile card ──
    updateLoginSection(user);

    // Store auth state for compatibility with existing scripts
    sessionStorage.setItem('isLoggedIn', 'true');
    sessionStorage.setItem('isLockedIn', 'true');
    try {
      sessionStorage.setItem('currentUser', JSON.stringify({
        name: user.name || user.nickname || '',
        email: user.email || '',
        picture: user.picture || ''
      }));
    } catch (e) { /* ignore quota errors */ }

    window.dispatchEvent(new CustomEvent('auth0:authenticated', { detail: user }));
  }

  // ==========================================
  // UNAUTHENTICATED STATE
  // ==========================================

  function onUnauthenticated() {
    window.currentFarmerProfile = null;
    try { localStorage.removeItem('currentFarmerProfile'); } catch (e) { /* ignore */ }
    clearQueryFormFields();
    window.dispatchEvent(new CustomEvent('farmerProfileUpdated', { detail: null }));

    // Guest browsing: skip the gate entirely, never blur the page, never
    // show the modal — the visitor already declined to sign in once.
    if (isGuestMode()) {
      closeAuthModal();

      const guestBanner = document.getElementById('welcome-banner');
      if (guestBanner) guestBanner.style.display = 'none';

      setNavbarAuthState(false);

      sessionStorage.removeItem('isLoggedIn');
      sessionStorage.removeItem('isLockedIn');
      sessionStorage.removeItem('currentUser');
      sessionStorage.removeItem('postLoginProfileRedirectDone');

      window.dispatchEvent(new CustomEvent('auth0:guest'));
      return;
    }

    // Show lock overlay with Auth0 login buttons
    const overlay = document.getElementById('lock-overlay');
    if (overlay) overlay.style.display = 'block';

    // Switch from "Loading…" to login buttons inside the overlay
    const loadingEl = document.getElementById('lock-loading');
    const authBtnsEl = document.getElementById('lock-auth-buttons');
    if (loadingEl) loadingEl.style.display = 'none';
    if (authBtnsEl) authBtnsEl.style.display = 'block';

    // Blur background content
    applyBlur();

    // Hide welcome banner
    const banner = document.getElementById('welcome-banner');
    if (banner) banner.style.display = 'none';

    // Header nav: show login buttons, hide profile
    setNavbarAuthState(false);

    // Clear stored auth state
    sessionStorage.removeItem('isLoggedIn');
    sessionStorage.removeItem('isLockedIn');
    sessionStorage.removeItem('currentUser');
    sessionStorage.removeItem('postLoginProfileRedirectDone');

    window.dispatchEvent(new CustomEvent('auth0:unauthenticated'));
  }

  // ==========================================
  // LOGIN SECTION → PROFILE CARD
  // ==========================================

  function updateLoginSection(user) {
    const authTabs = document.querySelector('.auth-tabs');
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const loginHeader = document.querySelector('.login-header');

    // Hide the Login / Register tabs
    if (authTabs) authTabs.style.display = 'none';

    // Replace the login form with a user profile card
    if (loginForm) {
      const card = document.createElement('div');
      card.className = 'form-card';
      card.style.textAlign = 'center';
      card.style.padding = '30px';

      if (user.picture) {
        const img = document.createElement('img');
        img.src = user.picture;
        img.alt = 'Profile';
        img.style.cssText = 'width:100px; height:100px; border-radius:50%; margin:0 auto 20px; display:block; border:3px solid #2d7a3a;';
        card.appendChild(img);
      }

      const tr = (key, fallback) =>
        window.AgriI18n && typeof window.AgriI18n.t === 'function'
          ? window.AgriI18n.t(key, fallback)
          : fallback;

      const heading = document.createElement('h3');
      heading.style.marginBottom = '15px';
      const welcomePrefixSpan = document.createElement('span');
      welcomePrefixSpan.setAttribute('data-i18n', 'home.welcomePrefix');
      welcomePrefixSpan.textContent = tr('home.welcomePrefix', 'Welcome, ');
      heading.appendChild(welcomePrefixSpan);
      heading.appendChild(document.createTextNode((user.name || user.nickname || 'Farmer') + '! 🌾'));
      card.appendChild(heading);

      const nameP = document.createElement('p');
      nameP.style.margin = '8px 0';
      const nameLabel = document.createElement('strong');
      nameLabel.setAttribute('data-i18n', 'profile.nameColon');
      nameLabel.textContent = tr('profile.nameColon', 'Name: ');
      nameP.appendChild(nameLabel);
      nameP.appendChild(document.createTextNode(user.name || 'N/A'));
      card.appendChild(nameP);

      const emailP = document.createElement('p');
      emailP.style.margin = '8px 0';
      const emailLabel = document.createElement('strong');
      emailLabel.setAttribute('data-i18n', 'profile.emailColon');
      emailLabel.textContent = tr('profile.emailColon', 'Email: ');
      emailP.appendChild(emailLabel);
      emailP.appendChild(document.createTextNode(user.email || 'N/A'));
      card.appendChild(emailP);

      const noteP = document.createElement('p');
      noteP.style.cssText = 'margin-top:20px; color:#666; font-size:14px;';
      noteP.setAttribute('data-i18n', 'profile.signedInNote');
      noteP.textContent = tr('profile.signedInNote', 'Signed in securely via Auth0');
      card.appendChild(noteP);

      const logoutBtn = document.createElement('button');
      logoutBtn.className = 'btn btn--primary';
      logoutBtn.id = 'section-logout-btn';
      logoutBtn.style.marginTop = '20px';
      logoutBtn.setAttribute('data-i18n', 'nav.logout');
      logoutBtn.textContent = tr('nav.logout', 'Logout');
      card.appendChild(logoutBtn);

      loginForm.textContent = '';
      loginForm.appendChild(card);
      loginForm.classList.add('active');
      loginForm.style.display = 'block';

      // Bind logout on the section's logout button
      if (window.auth0Client) {
        logoutBtn.addEventListener('click', function () {
          window.auth0Client.logout({
            logoutParams: { returnTo: window.location.origin }
          });
        });
      }
    }

    // Hide the register form
    if (registerForm) registerForm.style.display = 'none';

    // Update the section header
    if (loginHeader) {
      const tr = (key, fallback) =>
        window.AgriI18n && typeof window.AgriI18n.t === 'function'
          ? window.AgriI18n.t(key, fallback)
          : fallback;
      loginHeader.innerHTML =
        '<h1 data-i18n="profile.heading">' + tr('profile.heading', 'Your Farmer Profile 🌾') + '</h1>' +
        '<p data-i18n="profile.subheading">' + tr('profile.subheading', 'Your AgriTech Solutions account') + '</p>';
    }
  }

  // ==========================================
  // BOOT — wait for DOM if needed, then initialize
  // ==========================================

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAuth0);
  } else {
    initAuth0();
  }

})();
