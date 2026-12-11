/**
 * donate.js — Razorpay donation flow via Supabase Edge Functions.
 *
 * Flow:
 *   1. Browser POSTs { amount, name, email } to RAZORPAY_CREATE_ORDER_URL.
 *      The Edge Function holds RAZORPAY_KEY_SECRET and returns an order.
 *   2. Razorpay Checkout opens with the public key_id + order_id.
 *   3. On success the browser POSTs the payment triple to
 *      RAZORPAY_VERIFY_PAYMENT_URL, which checks the HMAC signature.
 *
 * Every request needs the project's anon key twice — as `apikey` and as a
 * Bearer token — otherwise the Edge Function gateway rejects it (often as 405).
 *
 * Nothing here reads a secret: the anon key is public by design, and the
 * Razorpay key secret never leaves the Edge Function.
 *
 * ⚠️ This is an ES module because config.js is one. Load it with
 * <script type="module" src="donate.js">.
 */

import {
  RAZORPAY_CREATE_ORDER_URL,
  RAZORPAY_VERIFY_PAYMENT_URL,
  SUPABASE_CONFIG
} from './config.js';

const MIN_AMOUNT = 1;
const MAX_AMOUNT = 100000;
const DEFAULT_AMOUNT = 500;
const THEME_COLOR = '#10b981';
const BRAND_NAME = 'AgriTech Solutions';
const BRAND_DESCRIPTION = 'Support Smallholder Farmers';
const BRAND_ICON = 'https://i.ibb.co/HpqP1y01/Whats-App-Image-2026-11-26-at-11-27-50-AM.png';
const CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g;

let els = {};
let amount = DEFAULT_AMOUNT;
let busy = false;
let checkoutPromise = null;

/* ── helpers ─────────────────────────────────────────────── */

function formatRupees(value) {
  const n = Number(value);
  if (!isFinite(n)) return `\u20b9${value}`;
  return `\u20b9${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function cleanText(value, maxChars) {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim().slice(0, maxChars);
}

/** Returns the trimmed email only when it looks real; '' otherwise. */
function cleanEmail(value) {
  const email = cleanText(value, 120);
  return EMAIL_RE.test(email) ? email : '';
}

function anonKey() {
  const key = SUPABASE_CONFIG && SUPABASE_CONFIG.SUPABASE_ANON_KEY;
  if (!key) {
    throw new Error('The Supabase anon key is missing from config.js.');
  }
  return key;
}

/** Headers Supabase's Edge Function gateway requires on every call. */
function edgeHeaders() {
  const key = anonKey();
  return {
    'Content-Type': 'application/json',
    apikey: key,
    Authorization: `Bearer ${key}`
  };
}

function edgeError(data, status) {
  if (data) {
    if (typeof data.error === 'string' && data.error) return data.error;
    if (data.error && typeof data.error === 'object' && data.error.message) return data.error.message;
    if (typeof data.message === 'string' && data.message) return data.message;
  }
  if (status === 405) {
    return 'The payment function rejected the request (405). Check that both Edge Functions are deployed.';
  }
  return `The payment service failed (HTTP ${status}). Please try again.`;
}

async function postJSON(url, payload) {
  if (!url) {
    throw new Error('The payment endpoint URL is missing from config.js.');
  }
  const res = await fetch(url, {
    method: 'POST',
    headers: edgeHeaders(),
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(edgeError(data, res.status));
  return data;
}

function t(key, fallback) {
  if (window.AgriI18n && typeof window.AgriI18n.t === 'function') {
    return window.AgriI18n.t(key, fallback);
  }
  return fallback;
}

function tf(key, params, fallback) {
  if (window.AgriI18n && typeof window.AgriI18n.tf === 'function') {
    return window.AgriI18n.tf(key, params, fallback);
  }
  return fallback;
}

function setStatus(message, type) {
  if (!els.status) return;
  if (!message) {
    els.status.style.display = 'none';
    els.status.textContent = '';
    return;
  }
  els.status.textContent = message;
  els.status.className = `donate-status donate-status--${type || 'info'}`;
  els.status.style.display = 'flex';
}

function setButtonLabel(text) {
  const label = els.submit && els.submit.querySelector('.btn-text');
  if (label) label.textContent = text;
}

function updateButtonLabel() {
  setButtonLabel(`${t('donate.btnPrefix', 'Donate')} ${formatRupees(amount)}`);
}

function setBusy(value) {
  busy = value;
  if (els.submit) {
    els.submit.disabled = value;
    els.submit.setAttribute('aria-busy', value ? 'true' : 'false');
  }
  els.presets.forEach((btn) => {
    btn.disabled = value;
  });
  if (els.custom) els.custom.disabled = value;
}

function selectPreset(active) {
  els.presets.forEach((btn) => {
    const on = btn === active;
    btn.classList.toggle('is-selected', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

function setAmount(value) {
  amount = value;
  updateButtonLabel();
}

/** The donation amount in rupees, or null when invalid. */
function validAmount() {
  if (!isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) return null;
  return Math.round(amount * 100) / 100;
}

/* ── Razorpay Checkout ───────────────────────────────────── */

/** Resolves once window.Razorpay exists (it is normally loaded by index.html). */
function ensureCheckout() {
  if (window.Razorpay) return Promise.resolve();
  if (checkoutPromise) return checkoutPromise;

  checkoutPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = CHECKOUT_SRC;
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) {
        resolve();
      } else {
        checkoutPromise = null;
        reject(new Error('Razorpay Checkout loaded but is unavailable.'));
      }
    };
    script.onerror = () => {
      checkoutPromise = null;
      reject(new Error('Could not load Razorpay Checkout. Check your connection and try again.'));
    };
    document.head.appendChild(script);
  });

  return checkoutPromise;
}

/**
 * Normalises the Edge Function's order payload. The documented shape is
 * { key_id, amount, currency, order_id }; the nested forms are tolerated so a
 * proxied Razorpay order object also works.
 */
function normalizeOrder(data) {
  const raw = data || {};
  const nested = raw.order && typeof raw.order === 'object' ? raw.order : {};
  const orderId = raw.order_id || raw.orderId || nested.id || '';
  const keyId = raw.key_id || raw.keyId || nested.key_id || '';
  const orderAmount = raw.amount != null ? raw.amount : nested.amount;
  const currency = raw.currency || nested.currency || 'INR';

  if (!orderId || !keyId) {
    throw new Error('The payment service did not return a valid order.');
  }
  return { orderId, keyId, amount: orderAmount, currency };
}

/**
 * Opens Checkout. Resolves with Razorpay's payment response, or null when the
 * donor closes the modal.
 */
function openCheckout(order, prefill) {
  return new Promise((resolve) => {
    const options = {
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      order_id: order.orderId,
      name: BRAND_NAME,
      description: BRAND_DESCRIPTION,
      image: BRAND_ICON,
      prefill,
      theme: { color: THEME_COLOR },
      notes: { purpose: 'AgriTech donation' },
      handler: (response) => {
        resolve(response);
      },
      modal: {
        ondismiss: () => {
          resolve(null);
        }
      }
    };

    try {
      new window.Razorpay(options).open();
    } catch (err) {
      resolve(null);
      setStatus(t('donate.openError', 'Could not open the payment window. Please try again.'), 'error');
    }
  });
}

/* ── the donation flow ───────────────────────────────────── */

async function startDonation() {
  if (busy) return;

  const value = validAmount();
  if (value === null) {
    setStatus(
      tf('donate.invalidAmount', { min: formatRupees(MIN_AMOUNT), max: formatRupees(MAX_AMOUNT) }, `Please enter an amount between ${formatRupees(MIN_AMOUNT)} and ${formatRupees(MAX_AMOUNT)}.`),
      'error'
    );
    return;
  }

  const name = cleanText(els.name ? els.name.value : '', 80);
  const email = cleanEmail(els.email ? els.email.value : '');

  setBusy(true);
  setStatus('', null);
  setButtonLabel(t('donate.starting', 'Starting payment\u2026'));

  try {
    // 1. Create the order server-side (secret stays in the Edge Function).
    const body = { amount: value };
    if (name) body.name = name;
    if (email) body.email = email;

    const data = await postJSON(RAZORPAY_CREATE_ORDER_URL, body);
    const order = normalizeOrder(data);

    // 2. Open Checkout. An invalid email is never passed to Razorpay —
    //    it is simply omitted rather than rejected.
    setButtonLabel(t('donate.opening', 'Opening Razorpay\u2026'));
    await ensureCheckout();
    const prefill = {};
    if (name) prefill.name = name;
    if (email) prefill.email = email;

    setButtonLabel(t('donate.awaiting', 'Awaiting payment\u2026'));
    const response = await openCheckout(order, prefill);

    if (!response) {
      setBusy(false);
      setAmount(value);
      setStatus(t('donate.cancelled', 'Payment cancelled. Nothing was charged.'), 'info');
      return;
    }

    // 3. Verify the signature before telling anyone the money arrived.
    setButtonLabel(t('donate.verifying', 'Verifying payment\u2026'));
    await postJSON(RAZORPAY_VERIFY_PAYMENT_URL, {
      razorpay_order_id: response.razorpay_order_id,
      razorpay_payment_id: response.razorpay_payment_id,
      razorpay_signature: response.razorpay_signature
    });

    setBusy(false);
    setAmount(value);
    setStatus(
      tf('donate.thankYou', { amount: formatRupees(value), id: response.razorpay_payment_id }, `Thank you! Your donation of ${formatRupees(value)} was received. Payment ID: ${response.razorpay_payment_id}`),
      'success'
    );
  } catch (err) {
    setBusy(false);
    setAmount(value);
    setStatus(
      err && err.message ? err.message : t('donate.genericError', 'Something went wrong. Please try again.'),
      'error'
    );
  }
}

/* ── wiring ──────────────────────────────────────────────── */

function init() {
  const section = document.getElementById('donate');
  if (!section) return;

  els.section = section;
  els.submit = document.getElementById('donate-submit');
  els.status = document.getElementById('donate-status');
  els.custom = document.getElementById('donate-custom');
  els.name = document.getElementById('donate-name');
  els.email = document.getElementById('donate-email');
  els.presets = Array.from(section.querySelectorAll('.donate-amount'));

  if (!els.submit) return;

  els.presets.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (busy) return;
      if (els.custom) els.custom.value = '';
      selectPreset(btn);
      setAmount(Number(btn.getAttribute('data-amount')));
      setStatus('', null);
    });
  });

  if (els.custom) {
    els.custom.addEventListener('input', () => {
      if (busy) return;
      selectPreset(null);
      const raw = els.custom.value.trim();
      if (raw === '') {
        setAmount(DEFAULT_AMOUNT);
        return;
      }
      const parsed = Number(raw);
      setAmount(isFinite(parsed) ? parsed : DEFAULT_AMOUNT);
    });
  }

  els.submit.addEventListener('click', startDonation);

  const preselected = section.querySelector('.donate-amount.is-selected');
  setAmount(preselected ? Number(preselected.getAttribute('data-amount')) : DEFAULT_AMOUNT);

  if (window.AgriI18n && typeof window.AgriI18n.onChange === 'function') {
    window.AgriI18n.onChange(() => {
      if (!busy) updateButtonLabel();
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
