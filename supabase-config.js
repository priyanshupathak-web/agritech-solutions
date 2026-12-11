/**
 * supabase-config.js — Supabase Client Configuration (non-module)
 *
 * Sets window.SUPABASE_CONFIG for use by supabase-db.js.
 *
 * ⚠️ IMPORTANT: Do NOT commit this file to Git!
 * Add 'supabase-config.js' to your .gitignore file.
 */
window.SUPABASE_CONFIG = {
  url: 'https://dfcynkcorwomkhwaohls.supabase.co',
  anonKey: 'sb_publishable_4i2t62xwjDafOlaGMKx0_Q_IPj5Bs2k'
};

// Live AGMARKNET mandi prices (canonical copy is in config.js — keep in sync).
// Read by ksp/live-market.js, which is a classic script and cannot import.
window.MANDI_PRICES_URL =
  'https://dfcynkcorwomkhwaohls.supabase.co/functions/v1/get-mandi-prices';

// /api/chat endpoint (canonical copy is CHAT_API_URL in config.js — keep in
// sync). On localhost there is no serverless function behind /api/chat, so the
// deployed Vercel function is used instead; once deployed, same-origin.
(function resolveChatApiUrl() {
  var localHosts = ['localhost', '127.0.0.1', ''];
  var host = (window.location && window.location.hostname) || '';
  window.CHAT_API_URL = localHosts.indexOf(host) !== -1
    ? 'https://as1-mu.vercel.app/api/chat'
    : '/api/chat';
})();
