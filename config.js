/**
 * config.js - Public Client Configuration
 *
 * Server-side secrets (GROQ_API_KEY, OPENROUTER_API_KEY) MUST NOT be stored here;
 * they belong in `.env` (locally) and Vercel Environment Variables (in production),
 * and are read by `/api/chat` (`api/chat.js` / `dev_server.py`).
 */

export const GROQ_API_KEY =
  (typeof process !== 'undefined' && process.env && process.env.GROQ_API_KEY) || '';

export const API_CONFIG = {
  // Server-side only; kept empty in browser builds
  GROQ_API_KEY,
  apiKey: GROQ_API_KEY,

  // Client requests go through the /api/chat serverless proxy
  apiUrl: '/api/chat',

  // Model to use (or 'openai/gpt-oss-120b' for heavier reasoning)
  model: 'openai/gpt-oss-20b',

  // Application settings
  appName: 'Kisan Sathi',
  environment: 'development'
};
export const AUTH0_CONFIG = {
  domain: 'priyanshupathak.us.auth0.com',
  clientId: 'xrD0If7RPxu98M8SAUlyt44hfM620R65'
  // Note: Auth0 credentials are also loaded via auth0-config.js (non-module script)
  // for the Auth0 SPA integration. Keep both files in sync.
};

export const SUPABASE_CONFIG = {
  SUPABASE_URL: 'https://dfcynkcorwomkhwaohls.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_4i2t62xwjDafOlaGMKx0_Q_IPj5Bs2k'
  // Note: Supabase credentials are also loaded via supabase-config.js (non-module script)
  // for the Supabase database layer. Keep both files in sync.
};

/**
 * Donations — Supabase Edge Functions (Razorpay).
 *
 * The browser calls these two functions directly. They hold RAZORPAY_KEY_SECRET
 * as a Supabase secret; only the public key id comes back here. Every request
 * must carry the project's anon key twice: as `apikey` and as a Bearer token.
 *
 * Project ref must match SUPABASE_URL above — a wrong ref fails DNS outright
 * (dtfqnkonwomkhwaohls, for example, does not resolve).
 */
export const RAZORPAY_CREATE_ORDER_URL =
  'https://dfcynkcorwomkhwaohls.supabase.co/functions/v1/create-razorpay-order';

export const RAZORPAY_VERIFY_PAYMENT_URL =
  'https://dfcynkcorwomkhwaohls.supabase.co/functions/v1/verify-razorpay-payment';

/**
 * Live AGMARKNET mandi prices (Supabase Edge Function).
 *
 * POST { state, district, market, commodity } -> { records: [...] }
 * The data.gov.in API key lives in the Edge Function, never here.
 *
 * This is a classic-script consumer too, so the same URL is exported to
 * `window.MANDI_PRICES_URL` in supabase-config.js. Keep both in sync.
 */
export const MANDI_PRICES_URL =
  'https://dfcynkcorwomkhwaohls.supabase.co/functions/v1/get-mandi-prices';

/**
 * /api/chat endpoint used for AI calls from this origin.
 *
 * On localhost there is usually no serverless function behind /api/chat (a
 * static Live Server on :5500 answers 404), so we call the deployed Vercel
 * function instead. Once deployed, the same-origin path is used.
 *
 * `''` is the file:// case — window.location.hostname is empty there, and a
 * relative /api/chat cannot resolve, so treat it as local too.
 *
 * Mirrored as `window.CHAT_API_URL` in supabase-config.js for classic scripts
 * (ksp/live-market.js). Keep both in sync.
 */
const LOCAL_HOSTNAMES = ['localhost', '127.0.0.1', ''];
const REMOTE_CHAT_URL = 'https://as1-mu.vercel.app/api/chat';

export const CHAT_API_URL = (function resolveChatApiUrl() {
  try {
    var host = window.location.hostname;
    return LOCAL_HOSTNAMES.indexOf(host) !== -1 ? REMOTE_CHAT_URL : '/api/chat';
  } catch (e) {
    return '/api/chat';
  }
})();

export default API_CONFIG;
