/**
 * ksp/live-market.js — live AGMARKNET mandi prices, live weather, AI advisory.
 *
 * Classic script (the advisory / live mandi page has no module loader). It reads:
 *   window.MANDI_PRICES_URL   — from supabase-config.js
 *   window.SUPABASE_CONFIG    — { url, anonKey } for the apikey / Bearer headers
 *
 * Flow, whenever Commodity / State / District / Market changes:
 *   1. POST { state, district, market, commodity } to the get-mandi-prices
 *      Edge Function. Retries commodity aliases if 0 records, falls back to
 *      state-wide if district/market filter has 0 records, and walks nearest
 *      neighboring states in order if the selected state has 0 records.
 *   2. Geocode the district (falling back to the state capital/hub) with
 *      Open-Meteo and fetch live temperature / humidity / wind / rain.
 *   3. Ask /api/chat with mode:"advisory" (llama-3.1-8b-instant — a separate
 *      Groq quota bucket, so the Kisan Sathi chatbot is untouched) to turn the
 *      live prices + weather into guidance.
 *
 * The advisory text is cached in sessionStorage under
 * crop + state + language + arrival_date, so re-picking the same
 * combination never spends another token.
 *
 * No MutationObserver — icons are refreshed with a single createIcons() call.
 */
(function () {
  'use strict';

  // A static Live Server on localhost has no /api/chat, so local runs call the
  // deployed function instead. Resolved per request (not at load) so a host set
  // later — window.CHAT_API_URL from supabase-config.js — still wins.
  var REMOTE_CHAT_URL = 'https://as1-mu.vercel.app/api/chat';
  var LOCAL_HOSTNAMES = ['localhost', '127.0.0.1', ''];

  function resolveChatUrl() {
    if (window.CHAT_API_URL) return window.CHAT_API_URL;
    var host = (window.location && window.location.hostname) || '';
    return LOCAL_HOSTNAMES.indexOf(host) !== -1 ? REMOTE_CHAT_URL : '/api/chat';
  }

  var GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
  var FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
  var CACHE_PREFIX = 'agri_advisory::';
  var DEBOUNCE_MS = 450;
  var MAX_ROWS = 8;
  var EMPTY_TEXT = 'No live mandi report available for this selection';

  var el = {};
  var timer = null;
  var inFlight = 0;
  var lastContext = null;
  var lastRecords = [];
  var lastMandiResult = null;
  var lastWeather = null;
  var lastRecommendations = [];

  var TEXT = {
    english: {
      loadingMandi: 'Loading live mandi prices…',
      loadingWeather: 'Loading live weather…',
      loadingAdvisory: 'Preparing your AI advisory…',
      mandiTitle: 'Live Mandi Prices (AGMARKNET)',
      weatherTitle: 'Live Weather',
      advisoryTitle: 'AI Advisory (live prices + weather)',
      noWeather: 'Live weather unavailable for this location.',
      advisoryFailed: 'AI advisory is unavailable right now. Live prices and weather above are still current.',
      needSelection: 'Choose a commodity and state to load live AGMARKNET prices.',
      stateWide: 'No mandi matched your district/market filter — showing state-wide prices.',
      tableMarket: 'Market',
      tableDistrict: 'District',
      tableVariety: 'Variety',
      tableModal: 'Modal Price',
      tableMinMax: 'Min–Max',
      tableArrival: 'Arrival Date',
      perQuintal: '₹/quintal',
      scopeDistrict: 'District',
      scopeState: 'State-wide',
      temp: 'Temperature',
      humidity: 'Humidity',
      wind: 'Wind',
      rain: 'Rain today',
      forecast: 'Rain next 3 days',
      asOf: 'as of'
    },
    hindi: {
      loadingMandi: 'लाइव मंडी भाव लोड हो रहे हैं…',
      loadingWeather: 'लाइव मौसम लोड हो रहा है…',
      loadingAdvisory: 'आपकी AI सलाह तैयार हो रही है…',
      mandiTitle: 'लाइव मंडी भाव (AGMARKNET)',
      weatherTitle: 'लाइव मौसम',
      advisoryTitle: 'AI सलाह (लाइव भाव + मौसम)',
      noWeather: 'इस स्थान के लिए लाइव मौसम उपलब्ध नहीं है।',
      advisoryFailed: 'AI सलाह अभी उपलब्ध नहीं है। ऊपर दिए लाइव भाव और मौसम अभी भी सही हैं।',
      needSelection: 'लाइव AGMARKNET भाव देखने के लिए फसल और राज्य चुनें।',
      stateWide: 'आपके जिला/मंडी फ़िल्टर से कोई मंडी नहीं मिली — पूरे राज्य के भाव दिखाए जा रहे हैं।',
      tableMarket: 'मंडी',
      tableDistrict: 'जिला',
      tableVariety: 'किस्म',
      tableModal: 'मॉडल भाव',
      tableMinMax: 'न्यूनतम–अधिकतम',
      tableArrival: 'आवक तिथि',
      perQuintal: '₹/क्विंटल',
      scopeDistrict: 'जिला',
      scopeState: 'राज्यव्यापी',
      temp: 'तापमान',
      humidity: 'आर्द्रता',
      wind: 'हवा',
      rain: 'आज वर्षा',
      forecast: 'अगले 3 दिन वर्षा',
      asOf: 'अद्यतन'
    }
  };

  /**
   * 'en' | 'hi' | 'mr' | … — the site-wide selection owned by /i18n.js.
   * This is what the cache key and the AI prompt use, so switching language
   * really does fetch a new advisory instead of replaying the cached one.
   */
  function langCode() {
    if (window.AgriI18n && typeof window.AgriI18n.lang === 'function') {
      return window.AgriI18n.lang();
    }
    var btn = document.querySelector('.language-btn.active');
    var legacy = btn ? btn.getAttribute('data-lang') : 'english';
    return legacy === 'hindi' ? 'hi' : 'en';
  }

  /**
   * Key into this module's own TEXT table, which carries English and Hindi
   * only: the other Indian languages fall back to English for these static
   * labels, while the advisory prose is generated in the selected language.
   */
  function currentLanguage() {
    return langCode() === 'hi' ? 'hindi' : 'english';
  }

  /** Model-facing label, e.g. "Marathi (Devanagari script)". */
  function langLabel() {
    if (window.AgriI18n && typeof window.AgriI18n.promptLabel === 'function') {
      return window.AgriI18n.promptLabel();
    }
    return currentLanguage() === 'hindi' ? 'Hindi (Devanagari)' : 'English';
  }

  // All UI strings live in the site-wide /i18n.js dictionary across all 9 languages.
  var SHARED_KEYS = {
    loadingMandi: 'mandi.loadingMandi',
    loadingWeather: 'mandi.loadingWeather',
    loadingAdvisory: 'mandi.loadingAdvisory',
    mandiTitle: 'mandi.mandiTitle',
    weatherTitle: 'mandi.weatherTitle',
    advisoryTitle: 'mandi.advisoryTitle',
    noWeather: 'mandi.noWeather',
    advisoryFailed: 'mandi.advisoryFailed',
    needSelection: 'mandi.needSelection',
    stateWide: 'mandi.stateWide',
    noRecords: 'mandi.noRecords',
    tableMarket: 'mandi.market',
    tableDistrict: 'mandi.district',
    tableVariety: 'mandi.variety',
    tableModal: 'mandi.modalPrice',
    tableMinMax: 'mandi.tableMinMax',
    tableArrival: 'mandi.arrivalDate',
    perQuintal: 'mandi.perQuintal',
    scopeDistrict: 'mandi.scopeDistrict',
    scopeState: 'mandi.scopeState',
    temp: 'mandi.temp',
    humidity: 'mandi.humidity',
    wind: 'mandi.wind',
    rain: 'mandi.rain',
    forecast: 'mandi.forecast',
    asOf: 'mandi.asOf',
    cached: 'mandi.cached'
  };

  function t(key) {
    if (window.AgriI18n && SHARED_KEYS[key]) {
      var shared = window.AgriI18n.t(SHARED_KEYS[key], '');
      if (shared) return shared;
    }
    var lang = currentLanguage();
    return (TEXT[lang] && TEXT[lang][key]) || TEXT.english[key] || key;
  }

  function refreshIcons() {
    // One shot, never an observer.
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function money(value) {
    var n = Number(value);
    if (!isFinite(n) || n === 0) return '—';
    return '₹' + n.toLocaleString('en-IN');
  }

  function show(node, visible) {
    if (node) node.style.display = visible ? 'block' : 'none';
  }

  function setStatus(message, type) {
    if (!el.status) return;
    el.status.textContent = message;
    el.status.className = 'live-market-status' + (type ? ' live-market-status--' + type : '');
    el.status.style.display = message ? 'block' : 'none';
  }

  // ───────────────────────────── selections ─────────────────────────────

  function selection() {
    var districtEl = el.district || document.getElementById('advDistrict') || document.getElementById('liveDistrict');
    var marketEl = el.market || document.getElementById('advMarket') || document.getElementById('liveMarket');
    return {
      commodity: el.commodity ? el.commodity.value.trim() : '',
      state: el.state ? el.state.value.trim() : '',
      district: districtEl ? districtEl.value.trim() : '',
      market: marketEl ? marketEl.value.trim() : ''
    };
  }

  function hasMinimum() {
    var s = selection();
    return Boolean(s.commodity && s.state);
  }

  function setSelectValue(selectEl, value) {
    if (!selectEl || !value) return false;
    var target = String(value).trim().toLowerCase();
    for (var i = 0; i < selectEl.options.length; i++) {
      if (String(selectEl.options[i].value).trim().toLowerCase() === target) {
        selectEl.value = selectEl.options[i].value;
        return true;
      }
    }
    return false;
  }

  // ───────────────────────────── mandi prices ───────────────────────────

  function edgeHeaders() {
    var cfg = window.SUPABASE_CONFIG || {};
    var key = cfg.anonKey || '';
    var headers = { 'Content-Type': 'application/json' };
    if (key) {
      // Supabase's gateway wants the anon key twice or it answers 405.
      headers.apikey = key;
      headers.Authorization = 'Bearer ' + key;
    }
    return headers;
  }

  async function postMandi(payload) {
    var url = window.MANDI_PRICES_URL;
    if (!url) throw new Error('MANDI_PRICES_URL is not configured (see supabase-config.js)');

    var res = await fetch(url, {
      method: 'POST',
      headers: edgeHeaders(),
      body: JSON.stringify(payload)
    });

    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      var detail = (data && data.error) || ('HTTP ' + res.status);
      throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
    }
    return Array.isArray(data.records) ? data.records : [];
  }

  function normalizeStateName(state) {
    return String(state || '')
      .trim()
      .toLowerCase()
      .replace(/^nct of\s+/, '')
      .replace(/&/g, 'and')
      .replace(/\borissa\b/g, 'odisha')
      .replace(/\bpondicherry\b/g, 'puducherry')
      .replace(/\s+/g, ' ');
  }

  function sameState(a, b) {
    var na = normalizeStateName(a);
    var nb = normalizeStateName(b);
    if (!na || !nb) return false;
    if (na === nb) return true;
    if ((na === 'delhi' || na === 'new delhi') && (nb === 'delhi' || nb === 'new delhi')) return true;
    return false;
  }

  function buildNearestBanner(originalState, originalCommodity, resolvedState) {
    if (window.AgriI18n && typeof window.AgriI18n.tf === 'function') {
      return window.AgriI18n.tf('mandi.nearestBanner', {
        resolvedState: resolvedState,
        commodity: originalCommodity,
        originalState: originalState
      });
    }
    return 'No live mandi report in ' + originalState + ' for ' + originalCommodity +
      ' — showing nearest available mandi prices from ' + resolvedState;
  }

  function matchesFilterText(recordVal, filterVal) {
    if (!filterVal) return true;
    var r = String(recordVal || '').trim().toLowerCase();
    var f = String(filterVal || '').trim().toLowerCase();
    if (!r || !f) return false;
    return r === f || r.indexOf(f) !== -1 || f.indexOf(r) !== -1;
  }

  /**
   * Queries the selected state first (respecting District / Market filters if
   * given, falling back to state-wide if filters return 0, then trying any
   * AGMARKNET commodity aliases), then walks nearest neighboring states in order.
   */
  async function loadMandi(wanted) {
    var s = wanted || selection();
    var candidates = stateCandidates(s.state);
    var commodities = commodityCandidates(s.commodity);
    var hasSubFilter = Boolean(s.district || s.market);
    var lastError = null;
    var anySucceeded = false;

    for (var i = 0; i < candidates.length; i++) {
      var candidateState = candidates[i];
      for (var j = 0; j < commodities.length; j++) {
        var candidateCommodity = commodities[j];

        // Try District / Market filtered query first for the selected state.
        if (i === 0 && hasSubFilter) {
          try {
            var filteredPayload = { state: candidateState, commodity: candidateCommodity };
            if (s.district) filteredPayload.district = s.district;
            if (s.market) filteredPayload.market = s.market;

            var filteredRecords = await postMandi(filteredPayload);
            anySucceeded = true;
            var filteredUsable = filteredRecords.filter(function (r) {
              return isActiveRecord(r) &&
                sameState(r.state, candidateState) &&
                (!candidateCommodity || normKey(r.commodity) === normKey(candidateCommodity)) &&
                matchesFilterText(r.district, s.district) &&
                matchesFilterText(r.market, s.market);
            });
            if (filteredUsable.length) {
              return {
                records: filteredRecords,
                resolvedState: candidateState,
                resolvedCommodity: candidateCommodity,
                usedNeighbour: false,
                usedAlias: j > 0,
                usedFallback: false,
                originalState: s.state,
                originalCommodity: s.commodity
              };
            }
          } catch (err) {
            lastError = err;
          }
        }

        // State-wide query (for this state and commodity/alias).
        try {
          var records = await postMandi({ state: candidateState, commodity: candidateCommodity });
          anySucceeded = true;

          var usable = records.filter(function (r) {
            return isActiveRecord(r) &&
              sameState(r.state, candidateState) &&
              (!candidateCommodity || normKey(r.commodity) === normKey(candidateCommodity));
          });
          if (usable.length) {
            var localMatch = (i === 0 && hasSubFilter)
              ? usable.filter(function (r) {
                  return matchesFilterText(r.district, s.district) &&
                    matchesFilterText(r.market, s.market);
                })
              : [];
            return {
              records: records,
              resolvedState: candidateState,
              resolvedCommodity: candidateCommodity,
              usedNeighbour: i > 0,
              usedAlias: j > 0,
              usedFallback: i === 0 && hasSubFilter && localMatch.length === 0,
              originalState: s.state,
              originalCommodity: s.commodity
            };
          }
        } catch (err) {
          lastError = err;
        }
      }
    }

    if (!anySucceeded && lastError) {
      throw lastError;
    }

    return {
      records: [],
      resolvedState: s.state,
      resolvedCommodity: s.commodity,
      usedNeighbour: false,
      usedAlias: false,
      usedFallback: false,
      originalState: s.state,
      originalCommodity: s.commodity
    };
  }

  // AGMARKNET names -> appData crop keys. Specific/compound keys come before
  // shorter substrings so "greengram" / "foddermaize" / "sweetpotato" win first.
  var CROP_ALIASES = {
    arhar: 'arhar', redgram: 'arhar',
    greengram: 'green_gram', moong: 'green_gram',
    blackgram: 'black_gram', urd: 'black_gram',
    bengalgram: 'gram', gram: 'gram', chana: 'gram',
    foddermaize: 'fodder_maize', fodder: 'fodder_maize',
    sweetpotato: 'sweet_potato',
    bittergourd: 'bitter_gourd',
    fingermillet: 'finger_millet', ragi: 'finger_millet',
    watermelon: 'watermelon', muskmelon: 'muskmelon', karbuja: 'muskmelon',
    paddy: 'rice', dhan: 'rice', basmati: 'rice', rice: 'rice',
    wheat: 'wheat', maize: 'maize', cotton: 'cotton',
    groundnut: 'groundnut', mustard: 'mustard', rapeseed: 'mustard',
    bajra: 'bajra', jowar: 'sorghum', sorghum: 'sorghum',
    sugarcane: 'sugarcane', jute: 'jute',
    sesamum: 'sesame', sesame: 'sesame', turmeric: 'turmeric',
    barley: 'barley', masur: 'lentil', lentil: 'lentil',
    peas: 'pea', pea: 'pea',
    oat: 'oat', safflower: 'safflower',
    cucumber: 'cucumber',
    sunflower: 'sunflower',
    castor: 'castor', coriander: 'coriander', fenugreek: 'fenugreek',
    methi: 'fenugreek', bhindi: 'okra', ladiesfinger: 'okra', okra: 'okra',
    chillired: 'chilli', greenchilli: 'chilli', chilli: 'chilli',
    onion: 'onion', tomato: 'tomato', potato: 'potato'
  };

  // appData crop key -> the name AGMARKNET actually publishes.
  var AGMARKNET_NAMES = {
    rice: 'Rice',
    wheat: 'Wheat',
    cotton: 'Cotton',
    maize: 'Maize',
    groundnut: 'Groundnut',
    mustard: 'Mustard',
    bajra: 'Bajra(Pearl Millet/Cumbu)',
    sorghum: 'Jowar(Sorghum)',
    sugarcane: 'Sugarcane',
    jute: 'Jute',
    sesame: 'Sesamum(Sesame,Gingelly,Til)',
    turmeric: 'Turmeric',
    gram: 'Bengal Gram(Gram)(Whole)',
    barley: 'Barley',
    lentil: 'Lentil (Masur)(Whole)',
    pea: 'Peas Wet',
    oat: 'Oats',
    safflower: 'Safflower',
    watermelon: 'Water Melon',
    muskmelon: 'Musk Melon',
    cucumber: 'Cucumber',
    bitter_gourd: 'Bitter Gourd',
    green_gram: 'Green Gram (Moong)(Whole)',
    sunflower: 'Sunflower',
    fodder_maize: 'Fodder (Maize)',
    black_gram: 'Black Gram (Urd Beans)(Whole)',
    finger_millet: 'Ragi (Finger Millet)',
    castor: 'Castor Seed',
    coriander: 'Coriander(Leaves)',
    fenugreek: 'Methi(Seeds)',
    okra: 'Bhindi(Ladies Finger)',
    sweet_potato: 'Sweet Potato',
    onion: 'Onion',
    tomato: 'Tomato'
  };

  // Alternate AGMARKNET commodity names to retry when the primary name returns
  // 0 records in a state.
  var COMMODITY_ALIASES = {
    'coriander(leaves)': ['Coriander(Seeds)', 'Coriander'],
    'coriander(seeds)': ['Coriander(Leaves)', 'Coriander'],
    coriander: ['Coriander(Leaves)', 'Coriander(Seeds)'],
    rice: ['Paddy(Dhan)(Common)', 'Paddy(Dhan)(Basmati)'],
    'paddy(dhan)(common)': ['Rice', 'Paddy(Dhan)(Basmati)'],
    'chilli red': ['Green Chilli', 'Dry Chillies'],
    'green chilli': ['Chilli Red', 'Dry Chillies'],
    'methi(seeds)': ['Methi(Leaves)'],
    'methi(leaves)': ['Methi(Seeds)'],
    'peas wet': ['Peas(Dry)', 'Green Peas'],
    'peas(dry)': ['Peas Wet', 'Green Peas'],
    'musk melon': ['Karbuja(Musk Melon)'],
    'karbuja(musk melon)': ['Musk Melon'],
    'green gram (moong)(whole)': ['Green Gram(Moong)(Whole)'],
    'green gram(moong)(whole)': ['Green Gram (Moong)(Whole)'],
    'black gram (urd beans)(whole)': ['Black Gram(Urd Beans)(Whole)'],
    'black gram(urd beans)(whole)': ['Black Gram (Urd Beans)(Whole)'],
    'lentil (masur)(whole)': ['Lentil(Masur)(Whole)'],
    'lentil(masur)(whole)': ['Lentil (Masur)(Whole)'],
    'ragi (finger millet)': ['Ragi(Finger Millet)'],
    'ragi(finger millet)': ['Ragi (Finger Millet)'],
    'bajra(pearl millet/cumbu)': ['Bajra'],
    'jowar(sorghum)': ['Jowar'],
    'bengal gram(gram)(whole)': ['Bengal Gram(Gram)'],
    'bhindi(ladies finger)': ['Ladies Finger'],
    'ladies finger': ['Bhindi(Ladies Finger)']
  };

  function commodityCandidates(commodity) {
    var raw = String(commodity || '').trim();
    if (!raw) return [''];
    var list = [raw];
    var seen = {};
    seen[raw.toLowerCase()] = true;

    var aliases = COMMODITY_ALIASES[raw.toLowerCase()] || [];
    for (var i = 0; i < aliases.length; i++) {
      var a = String(aliases[i] || '').trim();
      if (a && !seen[a.toLowerCase()]) {
        seen[a.toLowerCase()] = true;
        list.push(a);
      }
    }
    return list;
  }

  // Neighboring states/UTs in nearest-first order for every Indian state/UT.
  var NEIGHBOUR_STATES = {
    'andhra pradesh': ['Telangana', 'Tamil Nadu', 'Karnataka', 'Odisha', 'Chhattisgarh'],
    'arunachal pradesh': ['Assam', 'Nagaland', 'West Bengal'],
    assam: ['West Bengal', 'Meghalaya', 'Arunachal Pradesh', 'Nagaland', 'Manipur', 'Tripura', 'Mizoram'],
    bihar: ['Uttar Pradesh', 'Jharkhand', 'West Bengal', 'Madhya Pradesh'],
    chandigarh: ['Punjab', 'Haryana', 'Himachal Pradesh', 'Uttar Pradesh'],
    chhattisgarh: ['Madhya Pradesh', 'Odisha', 'Jharkhand', 'Uttar Pradesh', 'Maharashtra', 'Telangana'],
    delhi: ['Uttar Pradesh', 'Haryana', 'Rajasthan', 'Punjab'],
    'new delhi': ['Uttar Pradesh', 'Haryana', 'Rajasthan', 'Punjab'],
    goa: ['Maharashtra', 'Karnataka', 'Gujarat'],
    gujarat: ['Maharashtra', 'Rajasthan', 'Madhya Pradesh'],
    haryana: ['Punjab', 'Uttar Pradesh', 'Rajasthan', 'Himachal Pradesh'],
    'himachal pradesh': ['Punjab', 'Haryana', 'Uttarakhand', 'Uttar Pradesh', 'Jammu and Kashmir'],
    'jammu and kashmir': ['Himachal Pradesh', 'Punjab', 'Haryana', 'Uttarakhand'],
    jharkhand: ['Bihar', 'West Bengal', 'Odisha', 'Chhattisgarh', 'Uttar Pradesh'],
    karnataka: ['Maharashtra', 'Telangana', 'Andhra Pradesh', 'Tamil Nadu', 'Kerala', 'Goa'],
    kerala: ['Tamil Nadu', 'Karnataka', 'Maharashtra'],
    ladakh: ['Himachal Pradesh', 'Jammu and Kashmir', 'Punjab', 'Uttarakhand'],
    'madhya pradesh': ['Uttar Pradesh', 'Rajasthan', 'Gujarat', 'Maharashtra', 'Chhattisgarh'],
    maharashtra: ['Madhya Pradesh', 'Gujarat', 'Telangana', 'Karnataka', 'Chhattisgarh', 'Goa'],
    manipur: ['Nagaland', 'Assam', 'Mizoram'],
    meghalaya: ['Assam', 'West Bengal', 'Tripura'],
    mizoram: ['Tripura', 'Assam', 'Manipur'],
    nagaland: ['Assam', 'Manipur', 'Arunachal Pradesh'],
    odisha: ['West Bengal', 'Jharkhand', 'Chhattisgarh', 'Andhra Pradesh', 'Telangana'],
    puducherry: ['Tamil Nadu', 'Andhra Pradesh', 'Kerala'],
    punjab: ['Haryana', 'Himachal Pradesh', 'Rajasthan', 'Uttar Pradesh'],
    rajasthan: ['Haryana', 'Uttar Pradesh', 'Madhya Pradesh', 'Gujarat', 'Punjab'],
    sikkim: ['West Bengal', 'Bihar', 'Assam'],
    'tamil nadu': ['Karnataka', 'Andhra Pradesh', 'Kerala', 'Telangana'],
    telangana: ['Andhra Pradesh', 'Maharashtra', 'Karnataka', 'Chhattisgarh', 'Odisha'],
    tripura: ['Assam', 'Mizoram', 'Meghalaya', 'West Bengal'],
    'uttar pradesh': ['Uttarakhand', 'Bihar', 'Madhya Pradesh', 'Haryana', 'Rajasthan'],
    uttarakhand: ['Uttar Pradesh', 'Himachal Pradesh', 'Haryana', 'Punjab'],
    'west bengal': ['Bihar', 'Jharkhand', 'Odisha', 'Assam', 'Sikkim'],
    'andaman and nicobar islands': ['Tamil Nadu', 'Andhra Pradesh', 'Odisha', 'West Bengal'],
    'dadra and nagar haveli and daman and diu': ['Gujarat', 'Maharashtra', 'Madhya Pradesh'],
    lakshadweep: ['Kerala', 'Karnataka', 'Tamil Nadu']
  };

  // Capital / major agricultural hub for each Indian state/UT so weather
  // always resolves via Open-Meteo Geocoding even when District is blank.
  var STATE_WEATHER_HUBS = {
    'andhra pradesh': 'Vijayawada',
    'arunachal pradesh': 'Itanagar',
    assam: 'Guwahati',
    bihar: 'Patna',
    chandigarh: 'Chandigarh',
    chhattisgarh: 'Raipur',
    delhi: 'New Delhi',
    'new delhi': 'New Delhi',
    goa: 'Panaji',
    gujarat: 'Ahmedabad',
    haryana: 'Chandigarh',
    'himachal pradesh': 'Shimla',
    'jammu and kashmir': 'Srinagar',
    jharkhand: 'Ranchi',
    karnataka: 'Bengaluru',
    kerala: 'Thiruvananthapuram',
    ladakh: 'Leh',
    'madhya pradesh': 'Bhopal',
    maharashtra: 'Pune',
    manipur: 'Imphal',
    meghalaya: 'Shillong',
    mizoram: 'Aizawl',
    nagaland: 'Kohima',
    odisha: 'Bhubaneswar',
    puducherry: 'Puducherry',
    punjab: 'Chandigarh',
    rajasthan: 'Jaipur',
    sikkim: 'Gangtok',
    'tamil nadu': 'Chennai',
    telangana: 'Hyderabad',
    tripura: 'Agartala',
    'uttar pradesh': 'Lucknow',
    uttarakhand: 'Dehradun',
    'west bengal': 'Kolkata',
    'andaman and nicobar islands': 'Port Blair',
    'dadra and nagar haveli and daman and diu': 'Daman',
    lakshadweep: 'Kavaratti'
  };

  /** States worth querying for a selection, nearest first. */
  function stateCandidates(state) {
    var raw = String(state || '').trim();
    if (!raw) return [];
    var key = normalizeStateName(raw);
    var neighbours = NEIGHBOUR_STATES[key] || [];
    return [raw].concat(neighbours.filter(function (s) {
      return !sameState(s, raw);
    }));
  }

  /** "Paddy(Dhan)(Common)" -> "rice"; unknown names stay as a compact slug. */
  function normKey(name) {
    var compact = String(name || '').toLowerCase().replace(/[^a-z]+/g, '');
    if (!compact) return '';
    for (var alias in CROP_ALIASES) {
      if (CROP_ALIASES.hasOwnProperty(alias) && compact.indexOf(alias) !== -1) {
        return CROP_ALIASES[alias];
      }
    }
    return compact;
  }

  /** Human label: first name segment, minus the parenthetical AGMARKNET noise. */
  function displayName(name) {
    var clean = String(name || '').split('/')[0]
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return clean || String(name || '');
  }

  // Processed/derived goods appear in AGMARKNET but cannot be sown, so they
  // must not become crop recommendations. Word boundaries keep "Sugarcane" in.
  var NON_SOWABLE = /\b(dal|flour|wood|bamboo|husk|bran|oil|sugar|jaggery|gur|cake)\b/;

  function isSowable(name) {
    var raw = String(name || '').toLowerCase();
    return Boolean(raw) && !NON_SOWABLE.test(raw);
  }

  /** Only rows that are actually trading: a real price and an arrival date. */
  function isActiveRecord(r) {
    var modal = r && (r.modal_price != null ? r.modal_price : r.modal);
    return Number(modal) > 0 && Boolean(r.arrival_date);
  }

  /** The crop database lives in ksp/app.js (const appData), not on window. */
  function cropDb() {
    try {
      if (typeof appData !== 'undefined' && appData && appData.crops) return appData.crops;
    } catch (e) { /* not loaded yet */ }
    return null;
  }

  function seasonFor(dateStr) {
    var d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    var m = d.getMonth() + 1;
    if (m >= 6 && m <= 10) return 'kharif';
    if (m >= 11 || m <= 3) return 'rabi';
    return 'zaid';
  }

  /**
   * Rows that are actively traded and deduped by market+variety, with no
   * commodity filter. Used for recommendations, which span many crops.
   */
  function activeRows(records) {
    var seen = {};
    return (records || []).filter(isActiveRecord).filter(function (r) {
      var k = (r.market || '') + '|' + (r.variety || '');
      if (seen[k]) return false;
      seen[k] = 1;
      return true;
    });
  }

  /**
   * Rows for the price table: this state AND this commodity only.
   * Filters out the broad feed the function sometimes returns.
   */
  function pickDisplayRecords(records, wanted) {
    var active = activeRows(records);
    var state = wanted && wanted.state ? String(wanted.state).trim() : '';
    var commodity = normKey(wanted && wanted.commodity);
    var district = wanted && !wanted.usedFallback ? String(wanted.district || '').trim() : '';
    var market = wanted && !wanted.usedFallback ? String(wanted.market || '').trim() : '';

    var inState = state
      ? active.filter(function (r) { return sameState(r.state, state); })
      : active;

    var matching = commodity
      ? inState.filter(function (r) { return normKey(r.commodity) === commodity; })
      : inState;

    if (district || market) {
      var sub = matching.filter(function (r) {
        return matchesFilterText(r.district, district) && matchesFilterText(r.market, market);
      });
      if (sub.length) matching = sub;
    }

    return matching.slice(0, MAX_ROWS);
  }

  /**
   * State-wide feed (no commodity): which crops actually trade here?
   * The single-commodity feed can only ever yield one crop group, which is not
   * enough for 2-3 recommendation cards. Best-effort — never throws.
   */
  async function loadStateWide(wanted) {
    if (!wanted || !wanted.state) return [];
    var candidates = stateCandidates(wanted.state);

    for (var i = 0; i < candidates.length; i++) {
      try {
        var records = await postMandi({ state: candidates[i] });
        var usable = records.filter(function (r) {
          return isActiveRecord(r) && sameState(r.state, candidates[i]);
        });
        if (usable.length) return usable;
      } catch (e) {
        // try the next candidate
      }
    }
    return [];
  }

  /** Soil / date context from the Agricultural Information form, if present. */
  function formSnapshot() {
    var soil = document.getElementById('soilType');
    var planning = document.getElementById('planningDate');
    var current = document.getElementById('currentDate');
    return {
      soilType: soil ? soil.value : '',
      planningDate: planning ? planning.value : '',
      currentDate: current ? current.value : ''
    };
  }

  /**
   * Top 2-3 actively traded crops for this state, ranked by agronomic fit
   * (soil, then season) and then by the best modal price.
   */
  function buildRecommendations(records, formData) {
    var db = cropDb();
    var soil = formData && formData.soilType ? formData.soilType : '';
    var season = formData && formData.planningDate ? seasonFor(formData.planningDate) : '';
    var groups = {};

    (records || []).filter(isActiveRecord).forEach(function (r) {
      if (!isSowable(r.commodity)) return;   // dal, flour, wood: not a crop
      var key = normKey(r.commodity);
      if (!key) return;
      var modal = Number(r.modal_price != null ? r.modal_price : r.modal);
      var g = groups[key];

      if (!g) {
        groups[key] = {
          key: key,
          name: displayName(r.commodity),
          variety: r.variety || '',
          market: r.market || '',
          district: r.district || '',
          state: r.state || '',
          modal: modal,
          min: r.min_price,
          max: r.max_price,
          arrival: r.arrival_date || ''
        };
      } else if (modal > g.modal) {
        // Keep the best-paying mandi for each crop.
        g.modal = modal;
        g.variety = r.variety || g.variety;
        g.market = r.market || g.market;
        g.district = r.district || g.district;
        g.min = r.min_price;
        g.max = r.max_price;
        g.arrival = r.arrival_date || g.arrival;
      }
    });

    var list = Object.keys(groups).map(function (k) {
      var g = groups[k];
      var info = db && db[g.key] ? db[g.key] : null;
      g.soilMatch = info && soil ? info.soilTypes.indexOf(soil) !== -1 : null;
      g.seasonMatch = info && season ? info.seasons.indexOf(season) !== -1 : null;
      g.yield = info ? info.yield : '';
      g.duration = info ? info.duration : '';
      g.waterReq = info ? info.waterReq : '';
      g.sowing = info ? info.sowing : '';
      g.harvest = info ? info.harvest : '';
      return g;
    });

    list.sort(function (a, b) {
      var as = (a.soilMatch ? 2 : 0) + (a.seasonMatch ? 1 : 0);
      var bs = (b.soilMatch ? 2 : 0) + (b.seasonMatch ? 1 : 0);
      if (bs !== as) return bs - as;   // best agronomic fit first
      return b.modal - a.modal;        // then the best price
    });

    return list.slice(0, 3);
  }

  function renderMandi(result, wanted) {
    if (!el.mandi) return;

    var records = (result && result.records) || [];
    var effectiveWanted = {
      state: (result && result.resolvedState) || (wanted && wanted.state) || '',
      commodity: (result && result.resolvedCommodity) || (wanted && wanted.commodity) || '',
      district: (wanted && wanted.district) || '',
      market: (wanted && wanted.market) || '',
      usedFallback: Boolean(result && result.usedFallback)
    };
    var rows = pickDisplayRecords(records, effectiveWanted);

    if (!rows.length) {
      el.mandi.innerHTML =
        '<div class="live-mandi__empty">' +
          '<i data-lucide="info" class="lucide-icon"></i>' +
          '<span>' + escapeHtml(t('noRecords') || EMPTY_TEXT) + '</span>' +
        '</div>';
      show(el.mandi, true);
      refreshIcons();
      return;
    }

    var first = rows[0];
    var scope = t('scopeState');
    var place = first.state || effectiveWanted.state;

    var head =
      '<div class="live-mandi__head">' +
        '<h4>' +
          '<i data-lucide="store" class="lucide-icon"></i>' +
          '<span>' + escapeHtml(t('mandiTitle')) + '</span>' +
        '</h4>' +
        '<span class="live-mandi__scope">' + escapeHtml(effectiveWanted.commodity || scope) +
          ' · ' + escapeHtml(place) + '</span>' +
      '</div>';

    var banner = '';
    if (result && result.usedNeighbour) {
      banner = '<p class="live-mandi__note">' +
        escapeHtml(buildNearestBanner(
          result.originalState || (wanted && wanted.state) || '',
          result.originalCommodity || (wanted && wanted.commodity) || '',
          result.resolvedState || place
        )) +
      '</p>';
    } else if (result && result.usedFallback) {
      banner = '<p class="live-mandi__note">' + escapeHtml(t('stateWide')) + '</p>';
    }

    var body = rows.map(function (r) {
      var min = r.min_price;
      var max = r.max_price;
      var modal = r.modal_price != null ? r.modal_price : r.modal;
      return '<tr>' +
        '<td data-label="' + escapeHtml(t('tableMarket')) + '">' +
          '<strong>' + escapeHtml(r.market || '—') + '</strong>' +
        '</td>' +
        '<td data-label="' + escapeHtml(t('tableDistrict')) + '">' + escapeHtml(r.district || '—') + '</td>' +
        '<td data-label="' + escapeHtml(t('tableVariety')) + '">' + escapeHtml(r.variety || '—') + '</td>' +
        '<td data-label="' + escapeHtml(t('tableModal')) + '" class="live-mandi__num">' +
          (modal != null ? escapeHtml(money(modal)) : '—') +
        '</td>' +
        '<td data-label="' + escapeHtml(t('tableMinMax')) + '" class="live-mandi__num">' +
          escapeHtml(money(min)) + ' – ' + escapeHtml(money(max)) +
        '</td>' +
        '<td data-label="' + escapeHtml(t('tableArrival')) + '">' + escapeHtml(r.arrival_date || '—') + '</td>' +
      '</tr>';
    }).join('');

    el.mandi.innerHTML = head + banner +
      '<div class="live-mandi__table-wrap">' +
        '<table class="live-mandi__table">' +
          '<thead><tr>' +
            '<th>' + escapeHtml(t('tableMarket')) + '</th>' +
            '<th>' + escapeHtml(t('tableDistrict')) + '</th>' +
            '<th>' + escapeHtml(t('tableVariety')) + '</th>' +
            '<th>' + escapeHtml(t('tableModal')) + ' <small>' + escapeHtml(t('perQuintal')) + '</small></th>' +
            '<th>' + escapeHtml(t('tableMinMax')) + '</th>' +
            '<th>' + escapeHtml(t('tableArrival')) + '</th>' +
          '</tr></thead>' +
          '<tbody>' + body + '</tbody>' +
        '</table>' +
      '</div>' +
      (first.arrival_date
        ? '<p class="live-mandi__asof">' + escapeHtml(t('asOf')) + ' ' + escapeHtml(first.arrival_date) + '</p>'
        : '');

    show(el.mandi, true);
    refreshIcons();
  }

  // ───────────────────────────── live weather ───────────────────────────

  async function geocode(place) {
    if (!place) return null;
    var url = GEOCODE_URL + '?name=' + encodeURIComponent(place) +
              '&count=5&language=en&format=json';
    var res = await fetch(url);
    if (!res.ok) return null;
    var data = await res.json().catch(function () { return {}; });
    var results = Array.isArray(data.results) ? data.results : [];
    var hit = results.filter(function (r) {
      return r && r.country_code === 'IN' && r.latitude != null;
    })[0] || results.filter(function (r) {
      return r && r.latitude != null;
    })[0];
    if (!hit || hit.latitude == null) return null;
    return { lat: hit.latitude, lon: hit.longitude, name: hit.name };
  }

  /** Records with no price/date would render a blank table — treat as empty. */
  function hasDisplayableRows(result, wanted) {
    return pickDisplayRecords((result && result.records) || [], wanted).length > 0;
  }

  async function loadWeather(wanted) {
    var w = wanted || {};
    var district = String(w.district || '').trim();
    var state = String(w.state || '').trim();
    var place = null;

    if (district) {
      if (state) place = await geocode(district + ', ' + state);
      if (!place) place = await geocode(district);
    }

    if (!place && state) {
      var hub = STATE_WEATHER_HUBS[normalizeStateName(state)];
      if (hub) place = await geocode(hub);
      if (!place) place = await geocode(state);
    }

    if (!place) return null;

    var url = FORECAST_URL +
      '?latitude=' + place.lat + '&longitude=' + place.lon +
      '&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation' +
      '&daily=precipitation_sum&timezone=auto&forecast_days=4';

    var res = await fetch(url);
    if (!res.ok) return null;
    var data = await res.json().catch(function () { return {}; });
    if (!data.current) return null;

    return {
      place: place.name,
      current: data.current,
      daily: data.daily || {}
    };
  }

  function renderWeather(weather) {
    if (!el.weather) return;

    if (!weather) {
      el.weather.innerHTML =
        '<p class="live-weather__empty">' + escapeHtml(t('noWeather')) + '</p>';
      show(el.weather, true);
      return;
    }

    var c = weather.current;
    var daily = weather.daily || {};
    var rainToday = daily.precipitation_sum && daily.precipitation_sum.length
      ? daily.precipitation_sum[0]
      : c.precipitation;
    var rainNext = (daily.precipitation_sum || []).slice(1).reduce(function (sum, v) {
      return sum + (Number(v) || 0);
    }, 0);

    function chip(icon, label, value, unit) {
      return '<div class="live-weather__chip">' +
        '<i data-lucide="' + icon + '" class="lucide-icon"></i>' +
        '<div><span class="live-weather__label">' + escapeHtml(label) + '</span>' +
        '<strong>' + escapeHtml(value) + (unit ? ' ' + unit : '') + '</strong></div>' +
      '</div>';
    }

    el.weather.innerHTML =
      '<div class="live-weather__head">' +
        '<h4>' +
          '<i data-lucide="cloud-sun" class="lucide-icon"></i>' +
          '<span>' + escapeHtml(t('weatherTitle')) + '</span>' +
        '</h4>' +
        '<span class="live-weather__place">' + escapeHtml(weather.place) + '</span>' +
      '</div>' +
      '<div class="live-weather__grid">' +
        chip('thermometer', t('temp'), c.temperature_2m != null ? c.temperature_2m : '—', '°C') +
        chip('droplets', t('humidity'), c.relative_humidity_2m != null ? c.relative_humidity_2m : '—', '%') +
        chip('wind', t('wind'), c.wind_speed_10m != null ? c.wind_speed_10m : '—', 'km/h') +
        chip('cloud-rain', t('rain'), rainToday != null ? rainToday : '—', 'mm') +
        chip('umbrella', t('forecast'), Math.round(rainNext * 10) / 10, 'mm') +
      '</div>';

    show(el.weather, true);
    refreshIcons();
  }

  // ───────────────────────────── AI advisory ────────────────────────────

  function cacheKey(wanted, arrivalDate, formSig) {
    return CACHE_PREFIX + [
      wanted.commodity,
      wanted.state,
      langCode(),
      arrivalDate || 'na',
      formSig || 'na'
    ].join('|').toLowerCase();
  }

  /** Short stable signature of the farm-profile inputs, or 'na'. */
  function formSignature(formData) {
    if (!formData) return 'na';
    return [
      formData.soilType, formData.farmSize, formData.waterAvailability,
      formData.experience, formData.previousCrop,
      formData.currentDate, formData.planningDate
    ].map(function (v) { return v || '-'; }).join(',');
  }

  function readCache(key) {
    try {
      return sessionStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function writeCache(key, text) {
    try {
      sessionStorage.setItem(key, text);
    } catch (e) { /* ignore quota errors */ }
  }

  function buildPrompt(wanted, records, weather, formData, crops) {
    var lines = [];
    lines.push('Farmer context:');
    lines.push('- Commodity: ' + wanted.commodity);
    lines.push('- State: ' + wanted.state);

    // Seed the model with the crops that actually trade in this state, so it
    // recommends from live data instead of inventing a crop list.
    if (crops && crops.length) {
      lines.push('');
      lines.push('Crops actively traded in this state, ranked for this farm:');
      crops.forEach(function (c) {
        var fit = c.soilMatch === true ? 'soil matches'
          : c.soilMatch === false ? 'soil may need care'
          : 'soil fit unknown';
        lines.push('- ' + c.name + (c.variety ? ' (' + c.variety + ')' : '') +
          ' @ ' + (c.market || 'mandi') + ', ' + (c.district || c.state || '') +
          ' | modal Rs ' + c.modal + '/quintal' +
          ' | min Rs ' + c.min + ' max Rs ' + c.max +
          ' | arrival ' + (c.arrival || 'n/a') +
          ' | ' + fit);
      });
      lines.push('');
      lines.push('Recommend only from that list: those crops have live trade here.');
    }

    if (formData) {
      var profile = [];
      if (formData.soilType) profile.push('- Soil type: ' + formData.soilType);
      if (formData.farmSize) profile.push('- Farm size: ' + formData.farmSize);
      if (formData.waterAvailability) profile.push('- Water availability: ' + formData.waterAvailability);
      if (formData.experience) profile.push('- Farming experience: ' + formData.experience);
      if (formData.previousCrop) profile.push('- Previous crop: ' + formData.previousCrop);
      if (formData.currentDate) profile.push('- Current date: ' + formData.currentDate);
      if (formData.planningDate) profile.push('- Planning date: ' + formData.planningDate);
      if (profile.length) {
        lines.push('');
        lines.push('Farm profile:');
        lines = lines.concat(profile);
      }
    }

    if (records.length) {
      lines.push('');
      lines.push('Live AGMARKNET mandi prices (₹ per quintal):');
      records.slice(0, 5).forEach(function (r) {
        lines.push(
          '- ' + (r.market || 'market') + ' (' + (r.district || '') + '), ' +
          (r.commodity || '') + ' / ' + (r.variety || 'variety') +
          ' | modal ' + (r.modal_price != null ? r.modal_price : 'n/a') +
          ' | min ' + (r.min_price != null ? r.min_price : 'n/a') +
          ' | max ' + (r.max_price != null ? r.max_price : 'n/a') +
          ' | arrival ' + (r.arrival_date || 'n/a')
        );
      });
    } else {
      lines.push('');
      lines.push('No live mandi report is available for this selection.');
    }

    if (weather) {
      var c = weather.current;
      lines.push('');
      lines.push('Live weather for ' + weather.place + ':');
      lines.push('- Temperature: ' + c.temperature_2m + ' °C');
      lines.push('- Humidity: ' + c.relative_humidity_2m + ' %');
      lines.push('- Wind: ' + c.wind_speed_10m + ' km/h');
      lines.push('- Rain today: ' + c.precipitation + ' mm');
    }

    var langName = langLabel();

    return [
      {
        role: 'system',
        content:
          'You are an agricultural advisor for Indian farmers. Using the supplied live market ' +
          'prices, live weather and farm profile, give practical, specific guidance. ' +
          'The crop list you are given is the set actively traded in this state — recommend ' +
          'only from it, and prefer crops whose soil fit is marked as matching. ' +
          'Cite the market, the modal/min/max price, and the arrival date when you mention a rate. ' +
          'If no price data was supplied, say so plainly and do not invent numbers. ' +
          'Answer in ' + langName + ' in under 200 words, as 4-6 short bullet points, ' +
          'covering: (1) which of the listed crops to sow or keep, (2) what the live weather ' +
          'means for sowing or harvest, (3) whether current mandi rates make selling now ' +
          'attractive, (4) one concrete next action.'
      },
      { role: 'user', content: lines.join('\n') }
    ];
  }

  function renderAdvisory(text, fromCache) {
    if (!el.advisory) return;
    if (!text) {
      show(el.advisory, false);
      return;
    }

    var escaped = escapeHtml(text).replace(/\n/g, '<br>');
    el.advisory.innerHTML =
      '<div class="live-advisory__head">' +
        '<h4>' +
          '<i data-lucide="sparkles" class="lucide-icon"></i>' +
          '<span>' + escapeHtml(t('advisoryTitle')) + '</span>' +
        '</h4>' +
        (fromCache ? '<span class="live-advisory__cached">' + escapeHtml(t('cached')) + '</span>' : '') +
      '</div>' +
      '<div class="live-advisory__body">' + escaped + '</div>';

    show(el.advisory, true);
    refreshIcons();
  }

  /**
   * Advisory text for a context: sessionStorage first, then /api/chat.
   * Returns { text, fromCache } so callers can label a cached answer.
   */
  async function fetchAdvisoryText(wanted, records, weather, formData, crops) {
    var arrival = records.length ? (records[0].arrival_date || 'na') : 'na';
    var key = cacheKey(wanted, arrival, formSignature(formData));

    var cached = readCache(key);
    if (cached) return { text: cached, fromCache: true };

    var res = await fetch(resolveChatUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'advisory',
        language: langCode(),
        messages: buildPrompt(wanted, records, weather, formData, crops)
      })
    });

    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      var detail = data && data.error && data.error.message;
      throw new Error(detail || ('HTTP ' + res.status));
    }

    var content = '';
    try {
      content = data.choices[0].message.content || '';
    } catch (e) {
      content = '';
    }
    if (!content) throw new Error('Empty advisory response');

    writeCache(key, content);
    return { text: content, fromCache: false };
  }

  /** Renders the advisory into the live-market card. */
  async function loadAdvisory(wanted, records, weather, crops) {
    if (!el.advisory) return;

    renderAdvisory(t('loadingAdvisory'), false);
    var result = await fetchAdvisoryText(wanted, records, weather, null, crops);
    renderAdvisory(result.text, result.fromCache);
  }

  // ───────────────────────────── orchestration ──────────────────────────

  async function refreshAll() {
    if (!hasMinimum()) {
      setStatus(t('needSelection'));
      show(el.mandi, false);
      show(el.weather, false);
      renderAdvisory('', false);
      if (el.badge) el.badge.style.display = 'none';
      return;
    }

    var wanted = selection();
    lastContext = wanted;
    var ticket = ++inFlight;

    if (el.badge) el.badge.style.display = 'inline-flex';
    setStatus(t('loadingMandi'), 'loading');

    // 1. Mandi prices (the blocker — everything else builds on them).
    var mandiResult;
    try {
      mandiResult = await loadMandi(wanted);
    } catch (err) {
      if (ticket !== inFlight) return;
      // Offline / gateway error: same message as "no data", never fake numbers.
      renderMandi({ records: [] }, wanted);
      setStatus(EMPTY_TEXT, 'warn');
      show(el.weather, false);
      renderAdvisory('', false);
      return;
    }

    if (ticket !== inFlight) return; // a newer selection already started

    if (mandiResult.usedNeighbour && el.state && mandiResult.resolvedState) {
      setSelectValue(el.state, mandiResult.resolvedState);
    }

    var effectiveWanted = {
      commodity: mandiResult.resolvedCommodity || wanted.commodity,
      state: mandiResult.resolvedState || wanted.state,
      district: wanted.district || '',
      market: wanted.market || '',
      usedFallback: Boolean(mandiResult.usedFallback)
    };

    renderMandi(mandiResult, wanted);
    lastMandiResult = mandiResult;
    lastRecords = mandiResult.records;
    lastContext = effectiveWanted;

    // Actively traded = rows with a real price and an arrival date. A broad
    // feed with no usable rows counts as no report for this selection.
    var displayable = hasDisplayableRows(mandiResult, effectiveWanted);

    var fallbackBanner = (mandiResult.usedNeighbour && displayable)
      ? buildNearestBanner(
          mandiResult.originalState || wanted.state,
          mandiResult.originalCommodity || wanted.commodity,
          mandiResult.resolvedState
        )
      : '';
    var emptyWarn = t('noRecords') || EMPTY_TEXT;
    setStatus(displayable ? fallbackBanner : emptyWarn, displayable ? (fallbackBanner ? 'warn' : '') : 'warn');

    // Top crops from the state-wide feed (a single-commodity feed can only
    // yield one group). Used for the results cards and to seed the AI prompt.
    var stateRecords = await loadStateWide(effectiveWanted);
    var pool = activeRows(stateRecords.length ? stateRecords : mandiResult.records);
    var crops = buildRecommendations(pool, formSnapshot());
    lastRecommendations = crops;

    // 2. Weather (independent — a failure must not hide the prices).
    setStatus(t('loadingWeather'), 'loading');
    var weather = null;
    try {
      weather = await loadWeather(wanted);
      if (!weather && effectiveWanted.state && effectiveWanted.state !== wanted.state) {
        weather = await loadWeather(effectiveWanted);
      }
    } catch (err) {
      weather = null;
    }

    if (ticket !== inFlight) return;
    renderWeather(weather);
    lastWeather = weather;

    // 3. AI advisory, seeded with the live crop list.
    setStatus(t('loadingAdvisory'), 'loading');
    try {
      await loadAdvisory(effectiveWanted, mandiResult.records, weather, crops);
      if (ticket !== inFlight) return;
      setStatus(displayable ? fallbackBanner : EMPTY_TEXT, displayable ? (fallbackBanner ? 'warn' : '') : 'warn');
    } catch (err) {
      if (ticket !== inFlight) return;
      renderAdvisory('', false);
      setStatus(t('advisoryFailed'), 'warn');
    }
  }

  function scheduleRefresh() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () {
      timer = null;
      refreshAll();
    }, DEBOUNCE_MS);
  }

  // ─────────────────────── profile pre-fill (optional) ──────────────────

  function prefillFromProfile() {
    var profile = window.currentFarmerProfile;
    if (!profile) {
      try {
        var raw = localStorage.getItem('currentFarmerProfile');
        if (raw) profile = JSON.parse(raw);
      } catch (e) { /* ignore */ }
    }
    if (!profile) return;

    if (el.state && !el.state.value && profile.state) {
      setSelectValue(el.state, profile.state);
    }

    if (el.district && !el.district.value && profile.district) {
      el.district.value = String(profile.district).trim();
    }

    // Commodity from the farmer's saved crop, so the card can auto-load once a
    // state is known (see init()).
    if (el.commodity && !el.commodity.value && profile.primary_crops) {
      var crop = String(profile.primary_crops).split(',')[0].trim().toLowerCase();
      var map = {
        wheat: 'Wheat', rice: 'Rice', paddy: 'Paddy(Dhan)(Common)',
        coriander: 'Coriander(Leaves)',
        potato: 'Potato', onion: 'Onion', tomato: 'Tomato',
        mustard: 'Mustard', maize: 'Maize'
      };
      var mapped = map[crop] || AGMARKNET_NAMES[crop];
      if (mapped) {
        ensureOption(el.commodity, mapped);
        el.commodity.value = mapped;
        if (el.search) el.search.value = mapped;
      }
    }
  }

  // ─────────────────── searchable crop picker (34 crops + full AGMARKNET) ────────────────

  function ensureOption(select, value) {
    if (!select || !value) return;
    var exists = Array.prototype.some.call(select.options, function (o) {
      return o.value === value;
    });
    if (!exists) {
      var opt = document.createElement('option');
      opt.value = value;
      opt.textContent = value;
      select.appendChild(opt);
    }
  }

  function resolveCommodityOption(cropName) {
    var raw = String(cropName || '').trim();
    if (!raw) return '';
    var select = el.commodity || document.getElementById('advCommodity') || document.getElementById('liveCommodity');
    var lower = raw.toLowerCase();

    if (select) {
      var exact = Array.prototype.filter.call(select.options, function (o) {
        return o.value && o.value.toLowerCase() === lower;
      })[0];
      if (exact) return exact.value;
    }

    var slug = lower.replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '');
    var key = AGMARKNET_NAMES[slug] ? slug : normKey(raw);
    if (key && AGMARKNET_NAMES[key]) {
      return AGMARKNET_NAMES[key];
    }

    if (select) {
      var partial = Array.prototype.filter.call(select.options, function (o) {
        if (!o.value) return false;
        var val = o.value.toLowerCase();
        return val.indexOf(lower) !== -1 ||
          (normKey(o.value) && normKey(o.value) === normKey(raw));
      })[0];
      if (partial) return partial.value;
    }

    return raw;
  }

  /**
   * Syncs both the search box and commodity select to the matching AGMARKNET
   * commodity and immediately triggers the live mandi + weather fetch.
   */
  function syncLiveMarketCrop(cropName) {
    var target = resolveCommodityOption(cropName);
    if (!target) return '';

    var searchEl = el.search || document.getElementById('commoditySearch');
    var selectEl = el.commodity || document.getElementById('advCommodity') || document.getElementById('liveCommodity');
    var liveSelectEl = document.getElementById('liveCommodity');

    if (selectEl) {
      ensureOption(selectEl, target);
      selectEl.value = target;
    }
    if (liveSelectEl && liveSelectEl !== selectEl) {
      ensureOption(liveSelectEl, target);
      liveSelectEl.value = target;
    }
    if (searchEl) {
      searchEl.value = target;
    }

    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    refreshAll();
    return target;
  }

  // Categorized AGMARKNET catalog (covers all 34 advisory crops + major traded
  // AGMARKNET commodities so the Live Mandi page works standalone without app.js).
  var CROP_CATALOG = [
    {
      category: 'Cereals & Millets',
      items: [
        'Wheat', 'Rice', 'Paddy(Dhan)(Common)', 'Maize',
        'Bajra(Pearl Millet/Cumbu)', 'Jowar(Sorghum)', 'Barley', 'Oats',
        'Ragi (Finger Millet)'
      ]
    },
    {
      category: 'Pulses & Legumes',
      items: [
        'Bengal Gram(Gram)(Whole)', 'Lentil (Masur)(Whole)',
        'Green Gram (Moong)(Whole)', 'Black Gram (Urd Beans)(Whole)',
        'Peas Wet', 'Arhar (Tur/Red Gram)(Whole)'
      ]
    },
    {
      category: 'Oilseeds & Commercial Crops',
      items: [
        'Mustard', 'Groundnut', 'Sesamum(Sesame,Gingelly,Til)',
        'Sunflower', 'Safflower', 'Castor Seed', 'Soyabean',
        'Cotton', 'Sugarcane', 'Jute', 'Fodder (Maize)'
      ]
    },
    {
      category: 'Spices & Condiments',
      items: [
        'Coriander(Leaves)', 'Coriander(Seeds)', 'Turmeric',
        'Methi(Seeds)', 'Chilli Red', 'Green Chilli',
        'Garlic', 'Ginger(Green)', 'Cumin Seed(Jeera)'
      ]
    },
    {
      category: 'Vegetables',
      items: [
        'Onion', 'Tomato', 'Potato', 'Bhindi(Ladies Finger)',
        'Cucumber', 'Bitter Gourd', 'Sweet Potato', 'Brinjal',
        'Cabbage', 'Cauliflower', 'Bottle Gourd', 'Carrot', 'Capsicum'
      ]
    },
    {
      category: 'Fruits',
      items: [
        'Water Melon', 'Musk Melon', 'Mango', 'Banana',
        'Apple', 'Pomegranate', 'Papaya', 'Guava'
      ]
    }
  ];

  /**
   * Fills #commodityList (datalist) and categorized #advCommodity (select)
   * from CROP_CATALOG plus any extra crops in appData if loaded.
   */
  function populateCrops() {
    var select = el.commodity;
    if (!select) return;

    var list = document.getElementById('commodityList');
    var existing = {};
    var allItems = [];

    CROP_CATALOG.forEach(function (group) {
      group.items.forEach(function (label) {
        if (!existing[label]) {
          existing[label] = 1;
          allItems.push(label);
        }
      });
    });

    // Include any extra crops from appData if present.
    var db = cropDb();
    var extraItems = [];
    if (db) {
      Object.keys(db).forEach(function (key) {
        var label = AGMARKNET_NAMES[key] || key.replace(/_/g, ' ');
        if (!existing[label]) {
          existing[label] = 1;
          allItems.push(label);
          extraItems.push(label);
        }
      });
    }

    if (list) {
      list.textContent = '';
      allItems.slice().sort().forEach(function (label) {
        var opt = document.createElement('option');
        opt.value = label;
        list.appendChild(opt);
      });
    }

    // Rebuild select with categorized optgroups cleanly.
    var previousVal = select.value;
    select.textContent = '';
    var placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Select Commodity';
    select.appendChild(placeholder);

    CROP_CATALOG.forEach(function (group) {
      var og = document.createElement('optgroup');
      og.label = group.category;
      group.items.forEach(function (label) {
        var opt = document.createElement('option');
        opt.value = label;
        opt.textContent = label;
        og.appendChild(opt);
      });
      select.appendChild(og);
    });

    if (extraItems.length) {
      var extraOg = document.createElement('optgroup');
      extraOg.label = 'Other Crops';
      extraItems.forEach(function (label) {
        var opt = document.createElement('option');
        opt.value = label;
        opt.textContent = label;
        extraOg.appendChild(opt);
      });
      select.appendChild(extraOg);
    }

    if (previousVal) {
      ensureOption(select, previousVal);
      select.value = previousVal;
    }

    el.cropCount = allItems.length;
  }

  /** Typing/choosing in the search box selects the matching commodity. */
  function syncSearchToSelect() {
    if (!el.search || !el.commodity) return;

    var typed = el.search.value.trim();
    if (!typed) {
      el.commodity.value = '';
      return;
    }

    var lower = typed.toLowerCase();

    // Exact match wins.
    var exact = Array.prototype.filter.call(el.commodity.options, function (o) {
      return o.value && o.value.toLowerCase() === lower;
    })[0];
    if (exact) {
      el.commodity.value = exact.value;
      return;
    }

    // Otherwise the first crop whose name contains what was typed (or whose
    // crop key does, so "paddy" finds Paddy(Dhan)(Common)).
    var partial = Array.prototype.filter.call(el.commodity.options, function (o) {
      if (!o.value) return false;
      var value = o.value.toLowerCase();
      return value.indexOf(lower) !== -1 ||
             normKey(o.value).indexOf(lower.replace(/[^a-z]/g, '')) !== -1;
    })[0];

    if (partial) el.commodity.value = partial.value;
  }

  // ─────────────────────────────── wiring ───────────────────────────────

  function init() {
    el.card = document.getElementById('liveMarketCard');
    if (!el.card) return;

    el.commodity = document.getElementById('advCommodity') || document.getElementById('liveCommodity');
    el.state = document.getElementById('advState');
    el.district = document.getElementById('advDistrict') || document.getElementById('liveDistrict');
    el.market = document.getElementById('advMarket') || document.getElementById('liveMarket');
    el.search = document.getElementById('commoditySearch');
    el.status = document.getElementById('liveMarketStatus');
    el.mandi = document.getElementById('liveMandi');
    el.weather = document.getElementById('liveWeather');
    el.advisory = document.getElementById('liveAdvisory');
    el.badge = document.getElementById('liveMarketBadge');

    populateCrops();
    prefillFromProfile();

    // Search box drives the select, then triggers the same refresh.
    if (el.search) {
      el.search.addEventListener('input', function () {
        syncSearchToSelect();
        scheduleRefresh();
      });
      el.search.addEventListener('change', function () {
        syncSearchToSelect();
        scheduleRefresh();
      });
    }

    // Picking from the select mirrors back into the search box.
    if (el.commodity) {
      el.commodity.addEventListener('change', function () {
        if (el.search && el.commodity.value) el.search.value = el.commodity.value;
        scheduleRefresh();
      });
    }

    // State, District, and Market changes reload live mandi & weather.
    if (el.state) el.state.addEventListener('change', scheduleRefresh);
    if (el.district) {
      el.district.addEventListener('input', scheduleRefresh);
      el.district.addEventListener('change', scheduleRefresh);
    }
    if (el.market) {
      el.market.addEventListener('input', scheduleRefresh);
      el.market.addEventListener('change', scheduleRefresh);
    }

    // Re-render in the new language. The cache key includes the language, so a
    // switch costs at most one advisory call, never one per keystroke.
    if (window.AgriI18n && typeof window.AgriI18n.onChange === 'function') {
      window.AgriI18n.onChange(function () {
        if (!hasMinimum()) {
        setStatus(t('needSelection'));
      }
      if (lastMandiResult) renderMandi(lastMandiResult, lastContext);
      if (lastWeather) renderWeather(lastWeather);
      window.setTimeout(scheduleRefresh, 60);
      });
    }

    // Handle ?crop=... (and optional ?state=...) passed from Farmer Advisory.
    var params = new URLSearchParams(window.location.search || '');
    var queryState = params.get('state');
    var queryCrop = params.get('crop');

    if (queryState && el.state) {
      setSelectValue(el.state, queryState);
    }

    if (queryCrop) {
      if (el.state && !el.state.value) {
        setSelectValue(el.state, 'Uttar Pradesh');
      }
      syncLiveMarketCrop(queryCrop);
      return;
    }

    if (hasMinimum()) scheduleRefresh();
  }

  // ─────────────────── public API (used by ksp/app.js) ──────────────────

  /**
   * Best available selection: the live-market card, then the advisory form's
   * Previous Crop, then the farmer profile.
   */
  function resolveSelection(formData) {
    var s = selection();

    if (!s.commodity && formData && formData.previousCrop) {
      var map = {
        wheat: 'Wheat', rice: 'Rice', maize: 'Maize', mustard: 'Mustard',
        coriander: 'Coriander(Leaves)',
        paddy: 'Paddy(Dhan)(Common)', potato: 'Potato', onion: 'Onion', tomato: 'Tomato'
      };
      s.commodity = map[String(formData.previousCrop).toLowerCase()] || '';
    }

    if (!s.state) {
      var profile = window.currentFarmerProfile;
      if (!profile) {
        try {
          profile = JSON.parse(localStorage.getItem('currentFarmerProfile') || 'null');
        } catch (e) {
          profile = null;
        }
      }
      if (profile) {
        if (profile.state) s.state = profile.state;
        if (profile.district && !s.district) s.district = profile.district;
      }
    }

    return s;
  }

  /**
   * Full pipeline for the main "Get Recommendations" form:
   * live mandi prices -> live weather -> cached AI advisory.
   *
   * Throws when no commodity/state is known, so the caller can fall back to
   * the static rule engine.
   */
  async function runAdvisory(formData) {
    var wanted = resolveSelection(formData);
    if (!wanted.commodity || !wanted.state) {
      throw new Error('No crop/state selected for the live advisory');
    }

    var mandiResult = await loadMandi(wanted);
    var effectiveWanted = {
      commodity: mandiResult.resolvedCommodity || wanted.commodity,
      state: mandiResult.resolvedState || wanted.state,
      district: wanted.district || '',
      market: wanted.market || '',
      usedFallback: Boolean(mandiResult.usedFallback)
    };

    var weather = null;
    try {
      weather = await loadWeather(wanted);
      if (!weather && effectiveWanted.state && effectiveWanted.state !== wanted.state) {
        weather = await loadWeather(effectiveWanted);
      }
    } catch (e) {
      weather = null;
    }

    lastContext = effectiveWanted;
    lastRecords = mandiResult.records;
    lastWeather = weather;

    // 2-3 crops from the state-wide trade, ranked against the form's soil.
    var stateRecords = await loadStateWide(effectiveWanted);
    var pool = activeRows(stateRecords.length ? stateRecords : mandiResult.records);
    var crops = buildRecommendations(pool, formData);
    lastRecommendations = crops;

    var advisory = await fetchAdvisoryText(effectiveWanted, mandiResult.records, weather, formData, crops);

    return {
      text: advisory.text,
      fromCache: advisory.fromCache,
      records: pickDisplayRecords(mandiResult.records, effectiveWanted),
      displayable: hasDisplayableRows(mandiResult, effectiveWanted),
      usedNeighbour: mandiResult.usedNeighbour,
      usedAlias: mandiResult.usedAlias,
      usedFallback: Boolean(mandiResult.usedFallback),
      originalState: mandiResult.originalState || wanted.state,
      resolvedState: effectiveWanted.state,
      originalCommodity: mandiResult.originalCommodity || wanted.commodity,
      resolvedCommodity: effectiveWanted.commodity,
      recommendations: crops,
      weather: weather,
      wanted: effectiveWanted
    };
  }

  window.syncLiveMarketCrop = syncLiveMarketCrop;

  window.AgriLiveMarket = {
    selection: selection,
    resolveSelection: resolveSelection,
    syncLiveMarketCrop: syncLiveMarketCrop,
    refreshFromProfile: function () {
      prefillFromProfile();
      if (hasMinimum()) scheduleRefresh();
    },
    runAdvisory: runAdvisory,
    recommendations: function () { return lastRecommendations; },
    stateWide: loadStateWide,
    stateCandidates: stateCandidates,
    commodityCandidates: commodityCandidates,
    agmarknetNames: AGMARKNET_NAMES,
    snapshot: function () {
      return {
        wanted: lastContext,
        records: lastRecords,
        weather: lastWeather,
        recommendations: lastRecommendations
      };
    },
    emptyText: EMPTY_TEXT,
    formatRupees: money,
    chatUrl: resolveChatUrl
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
