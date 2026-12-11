/**
 * crop-schedule.js — Smart Farming Schedule & Task Tracker ("My Crop Schedule")
 *
 * Features:
 *   - 34-crop catalog + custom crop input, Sowing Date, State/District (with
 *     Delhi -> Uttar Pradesh / Haryana helper), Soil Type, Farm Area, Irrigation Method
 *   - Auto-fills location/soil/area/irrigation from saved Supabase farmer profile
 *   - Accepts ?scheduleCrop=<CropName> deep links from Farmer Advisory
 *   - Generates stage-by-stage dated schedule via /api/chat (mode: "crop_schedule")
 *     covering Manure & Soil Prep, Irrigation, Fertilizer, Pest Care & Harvest
 *     in all 10 site languages (en, hi, mr, bn, pa, gu, ta, te, kn, ur)
 *   - Persists active plans & tasks in Supabase (farmer_crops + crop_schedule_tasks)
 *     for Auth0-authenticated farmers, or localStorage in Guest mode
 *   - Fetches Open-Meteo 3-day rain forecast for the farmer's district and
 *     displays "Rain Forecasted — Skip/Delay Irrigation" alerts on upcoming irrigation tasks
 *   - No MutationObserver — calls lucide.createIcons() once after rendering
 */
(function () {
  'use strict';

  var REMOTE_CHAT_URL = 'https://as1-mu.vercel.app/api/chat';
  var GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
  var FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

  var ALL_CROPS = [
    { key: 'rice', label: 'Rice' },
    { key: 'wheat', label: 'Wheat' },
    { key: 'cotton', label: 'Cotton' },
    { key: 'maize', label: 'Maize' },
    { key: 'groundnut', label: 'Groundnut' },
    { key: 'mustard', label: 'Mustard' },
    { key: 'bajra', label: 'Bajra' },
    { key: 'sorghum', label: 'Sorghum' },
    { key: 'sugarcane', label: 'Sugarcane' },
    { key: 'jute', label: 'Jute' },
    { key: 'sesame', label: 'Sesame' },
    { key: 'turmeric', label: 'Turmeric' },
    { key: 'gram', label: 'Gram' },
    { key: 'barley', label: 'Barley' },
    { key: 'lentil', label: 'Lentil' },
    { key: 'pea', label: 'Pea' },
    { key: 'oat', label: 'Oat' },
    { key: 'safflower', label: 'Safflower' },
    { key: 'watermelon', label: 'Watermelon' },
    { key: 'muskmelon', label: 'Muskmelon' },
    { key: 'cucumber', label: 'Cucumber' },
    { key: 'bitter_gourd', label: 'Bitter Gourd' },
    { key: 'green_gram', label: 'Green Gram' },
    { key: 'sunflower', label: 'Sunflower' },
    { key: 'fodder_maize', label: 'Fodder Maize' },
    { key: 'black_gram', label: 'Black Gram' },
    { key: 'finger_millet', label: 'Finger Millet' },
    { key: 'castor', label: 'Castor' },
    { key: 'coriander', label: 'Coriander' },
    { key: 'fenugreek', label: 'Fenugreek' },
    { key: 'okra', label: 'Okra' },
    { key: 'sweet_potato', label: 'Sweet Potato' },
    { key: 'onion', label: 'Onion' },
    { key: 'tomato', label: 'Tomato' }
  ];

  var INDIAN_STATES = [
    'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
    'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand',
    'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
    'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan',
    'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
    'Uttarakhand', 'West Bengal', 'Jammu and Kashmir', 'Chandigarh', 'Puducherry'
  ];

  var STATE_HUBS = {
    'andhra pradesh': 'Vijayawada',
    'arunachal pradesh': 'Itanagar',
    'assam': 'Guwahati',
    'bihar': 'Patna',
    'chhattisgarh': 'Raipur',
    'delhi': 'New Delhi',
    'new delhi': 'New Delhi',
    'goa': 'Panaji',
    'gujarat': 'Ahmedabad',
    'haryana': 'Karnal',
    'himachal pradesh': 'Shimla',
    'jharkhand': 'Ranchi',
    'karnataka': 'Bengaluru',
    'kerala': 'Kochi',
    'madhya pradesh': 'Bhopal',
    'maharashtra': 'Pune',
    'manipur': 'Imphal',
    'meghalaya': 'Shillong',
    'mizoram': 'Aizawl',
    'nagaland': 'Kohima',
    'odisha': 'Bhubaneswar',
    'punjab': 'Ludhiana',
    'rajasthan': 'Jaipur',
    'sikkim': 'Gangtok',
    'tamil nadu': 'Chennai',
    'telangana': 'Hyderabad',
    'tripura': 'Agartala',
    'uttar pradesh': 'Lucknow',
    'uttarakhand': 'Dehradun',
    'west bengal': 'Kolkata',
    'jammu and kashmir': 'Srinagar',
    'chandigarh': 'Chandigarh',
    'puducherry': 'Puducherry'
  };

  var SOIL_OPTIONS = [
    { value: 'Alluvial Loamy', i18n: 'ksp.soil.alluvialLoamy', label: 'Alluvial Loamy' },
    { value: 'Alluvial Sandy', i18n: 'ksp.soil.alluvialSandy', label: 'Alluvial Sandy' },
    { value: 'Alluvial Clay', i18n: 'ksp.soil.alluvialClay', label: 'Alluvial Clay' },
    { value: 'Black Loamy', i18n: 'ksp.soil.blackLoamy', label: 'Black Loamy (Regur)' },
    { value: 'Black Clay', i18n: 'ksp.soil.blackClay', label: 'Black Clay' },
    { value: 'Black Sandy', i18n: 'ksp.soil.blackSandy', label: 'Black Sandy' },
    { value: 'Red Loamy', i18n: 'ksp.soil.redLoamy', label: 'Red Loamy' },
    { value: 'Red Sandy', i18n: 'ksp.soil.redSandy', label: 'Red Sandy' },
    { value: 'Red Clay', i18n: 'ksp.soil.redClay', label: 'Red Clay' },
    { value: 'Laterite', i18n: '', label: 'Laterite' },
    { value: 'Desert (Arid)', i18n: '', label: 'Desert (Arid)' },
    { value: 'Saline', i18n: '', label: 'Saline' },
    { value: 'Clay', i18n: '', label: 'Clay' },
    { value: 'Sandy', i18n: '', label: 'Sandy' },
    { value: 'Loamy', i18n: '', label: 'Loamy' }
  ];

  var IRRIGATION_OPTIONS = [
    { value: 'Canal / Borewell', i18n: 'sched.irrCanal', label: 'Canal / Borewell' },
    { value: 'Drip', i18n: 'sched.irrDrip', label: 'Drip Irrigation' },
    { value: 'Sprinkler', i18n: 'sched.irrSprinkler', label: 'Sprinkler' },
    { value: 'Rainfed', i18n: 'sched.irrRainfed', label: 'Rainfed' }
  ];

  var CATEGORY_META = {
    soil_prep: { icon: 'layers', color: 'amber', i18n: 'sched.catSoilPrep', label: 'Manure & Soil Prep' },
    irrigation: { icon: 'droplets', color: 'blue', i18n: 'sched.catIrrigation', label: 'Irrigation' },
    fertilizer: { icon: 'flask-conical', color: 'emerald', i18n: 'sched.catFertilizer', label: 'Fertilizer' },
    pest_care: { icon: 'shield-check', color: 'purple', i18n: 'sched.catPestCare', label: 'Pest & Care' },
    harvest: { icon: 'wheat', color: 'gold', i18n: 'sched.catHarvest', label: 'Harvest & Storage' }
  };

  var state = {
    auth0Id: null,
    isGuest: false,
    plans: [],
    selectedPlanId: null,
    activeFilter: 'all',
    showCreateForm: false,
    isGenerating: false,
    weatherCache: {},
    activeRainInfo: null,
    schemaMissing: false,
    fromLocalFallback: false,
    pendingScheduleCrop: ''
  };

  function tr(key, fallback) {
    if (window.AgriI18n && typeof window.AgriI18n.t === 'function') {
      return window.AgriI18n.t(key, fallback);
    }
    return fallback;
  }

  function activeLang() {
    if (window.AgriI18n && typeof window.AgriI18n.lang === 'function') {
      return window.AgriI18n.lang();
    }
    return 'en';
  }

  function escapeHtml(str) {
    if (str == null) return '';
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(String(str)));
    return div.innerHTML;
  }

  function escapeAttr(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function todayIso() {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function addDaysIso(baseIso, delta) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(baseIso || ''));
    var d = m
      ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
      : new Date();
    d.setUTCDate(d.getUTCDate() + Number(delta || 0));
    return d.toISOString().slice(0, 10);
  }

  function formatDisplayDate(iso) {
    if (!iso) return '—';
    try {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
      var d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(iso);
      return d.toLocaleDateString(activeLang() === 'en' ? 'en-IN' : activeLang() + '-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
    } catch (e) {
      return iso;
    }
  }

  function getCachedProfile() {
    if (window.currentFarmerProfile) return window.currentFarmerProfile;
    try {
      var raw = localStorage.getItem('currentFarmerProfile');
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function resolveAuthState() {
    var isGuest = Boolean(
      window.AgriGuest &&
      typeof window.AgriGuest.isActive === 'function' &&
      window.AgriGuest.isActive() &&
      !sessionStorage.getItem('isLoggedIn')
    );

    var userSub = null;
    if (!isGuest) {
      try {
        var uRaw = sessionStorage.getItem('currentUser');
        if (uRaw) {
          var u = JSON.parse(uRaw);
          if (u && u.sub) userSub = u.sub;
        }
      } catch (e) { /* ignore */ }
      if (!userSub) {
        var prof = getCachedProfile();
        if (prof && prof.auth0_id) userSub = prof.auth0_id;
      }
    }
    state.isGuest = isGuest || !userSub;
    state.auth0Id = userSub || null;
  }

  // ── Deep link (?scheduleCrop=...) ────────────────────────────────────────

  function readScheduleCropParam() {
    try {
      var params = new URLSearchParams(window.location.search || '');
      var crop = params.get('scheduleCrop') || '';
      return crop.trim();
    } catch (e) {
      return '';
    }
  }

  function clearScheduleCropParam() {
    try {
      var url = new URL(window.location.href);
      if (url.searchParams.has('scheduleCrop')) {
        url.searchParams.delete('scheduleCrop');
        window.history.replaceState(null, '', url.pathname + url.search + '#crop-schedule');
      }
    } catch (e) { /* ignore */ }
  }

  function normalizeCropSelection(rawName) {
    var q = String(rawName || '').trim();
    if (!q) return { selectVal: '', customVal: '' };
    var cleaned = q.replace(/\(.*?\)/g, '').replace(/[_-]+/g, ' ').trim().toLowerCase();
    for (var i = 0; i < ALL_CROPS.length; i++) {
      var c = ALL_CROPS[i];
      if (c.key === cleaned.replace(/\s+/g, '_') || c.label.toLowerCase() === cleaned) {
        return { selectVal: c.label, customVal: '' };
      }
    }
    for (var j = 0; j < ALL_CROPS.length; j++) {
      if (cleaned.indexOf(ALL_CROPS[j].label.toLowerCase()) !== -1) {
        return { selectVal: ALL_CROPS[j].label, customVal: '' };
      }
    }
    return { selectVal: '__custom__', customVal: q };
  }

  // ── Profile Auto-Fill Helpers ────────────────────────────────────────────

  function mapProfileSoil(rawSoil) {
    var s = String(rawSoil || '').trim().toLowerCase();
    if (!s) return 'Alluvial Loamy';
    for (var i = 0; i < SOIL_OPTIONS.length; i++) {
      if (SOIL_OPTIONS[i].value.toLowerCase() === s) return SOIL_OPTIONS[i].value;
    }
    if (s.indexOf('alluvial') !== -1) return 'Alluvial Loamy';
    if (s.indexOf('black') !== -1 || s.indexOf('regur') !== -1) return 'Black Loamy';
    if (s.indexOf('red') !== -1) return 'Red Loamy';
    if (s.indexOf('laterite') !== -1) return 'Laterite';
    if (s.indexOf('desert') !== -1 || s.indexOf('arid') !== -1) return 'Desert (Arid)';
    if (s.indexOf('saline') !== -1) return 'Saline';
    if (s.indexOf('clay') !== -1) return 'Clay';
    if (s.indexOf('sandy') !== -1) return 'Sandy';
    if (s.indexOf('loamy') !== -1) return 'Loamy';
    return 'Alluvial Loamy';
  }

  function mapProfileIrrigation(waterAvail) {
    var w = String(waterAvail || '').trim().toLowerCase();
    if (w === 'scarce') return 'Drip';
    if (w === 'limited') return 'Rainfed';
    if (w === 'adequate') return 'Sprinkler';
    if (w === 'abundant') return 'Canal / Borewell';
    return 'Canal / Borewell';
  }

  function isDelhiState(st) {
    var s = String(st || '').trim().toLowerCase();
    return s === 'delhi' || s === 'new delhi' || s === 'delhi ncr' || s === 'nct of delhi';
  }

  // ── Chat API + Deterministic Agronomic Fallback ──────────────────────────

  async function postCropScheduleApi(payload) {
    var host = (window.location && window.location.hostname) || '';
    var port = (window.location && window.location.port) || '';
    var isLocal = ['localhost', '127.0.0.1', ''].indexOf(host) !== -1;

    var candidates = [];
    if (isLocal && host !== '' && port !== '5500') {
      candidates.push('/api/chat');
    }
    if (window.CHAT_API_URL && candidates.indexOf(window.CHAT_API_URL) === -1) {
      candidates.push(window.CHAT_API_URL);
    }
    if (candidates.indexOf(REMOTE_CHAT_URL) === -1) {
      candidates.push(REMOTE_CHAT_URL);
    }
    if (!isLocal && candidates.indexOf('/api/chat') === -1) {
      candidates.unshift('/api/chat');
    }

    var lastErr = null;
    for (var i = 0; i < candidates.length; i++) {
      var url = candidates[i];
      try {
        var res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        var data = await res.json().catch(function () { return null; });
        if (res.ok && data && Array.isArray(data.tasks) && data.tasks.length) {
          return data;
        }
        var msg = (data && data.error && data.error.message) ? data.error.message : ('HTTP ' + res.status);
        lastErr = new Error(msg);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Could not generate schedule.');
  }

  function buildAgronomyFallback(input) {
    var areaNum = Math.max(0.25, parseFloat(input.farmArea) || 1);
    var unit = input.areaUnit === 'hectares' ? 'ha' : 'acre';
    var fymQty = input.areaUnit === 'hectares'
      ? Math.round(areaNum * 10) + ' tonnes FYM'
      : Math.round(areaNum * 4) + ' tonnes FYM';
    var neemDose = Math.round(areaNum * 2) + ' L neem oil (1500 ppm)';
    var isDrip = String(input.irrigationMethod || '').toLowerCase().indexOf('drip') !== -1;
    var isRainfed = String(input.irrigationMethod || '').toLowerCase().indexOf('rainfed') !== -1;

    var irrNote = isDrip
      ? 'Run drip lateral for 45–60 min in morning hours; maintain 60% field capacity.'
      : (isRainfed
        ? 'Check soil moisture at 10 cm depth; conserve moisture with straw mulching between rows.'
        : 'Give light irrigation (4–5 cm) or alternate-furrow irrigation to save ~30% water.');

    var templates = [
      {
        stage: 'Land & Soil Preparation',
        category: 'soil_prep',
        title: 'Apply FYM / Vermicompost & Deep Ploughing',
        days_from_sowing: -5,
        instructions: 'Incorporate ' + fymQty + ' (or 1.5 t/' + unit + ' vermicompost) uniformly into ' + input.soilType + ' soil 5–7 days before sowing ' + input.cropName + '.',
        efficiency_tip: 'Mix Trichoderma viride (2.5 kg/' + unit + ') with moist compost to suppress soil-borne wilt.',
        is_irrigation: false
      },
      {
        stage: 'Sowing & Basal Nutrition',
        category: 'fertilizer',
        title: 'Seed Treatment & Basal NPK Application',
        days_from_sowing: 0,
        instructions: 'Treat seed with bio-fungicide/Rhizobium, sow at optimal spacing, and apply basal DAP + MOP (approx. 50% N, 100% P & K) in furrows.',
        efficiency_tip: 'Place basal fertilizer 3–4 cm below seed to minimize volatilization and boost root uptake.',
        is_irrigation: false
      },
      {
        stage: 'Germination Support',
        category: 'irrigation',
        title: 'First Light Irrigation (Crown / Emergence Stage)',
        days_from_sowing: 7,
        instructions: 'Provide a gentle life-saving irrigation if topsoil is dry to ensure uniform germination of ' + input.cropName + '. ' + irrNote,
        efficiency_tip: 'Avoid waterlogging during emergence; irrigate early morning or late evening.',
        is_irrigation: true
      },
      {
        stage: 'Early Vegetative',
        category: 'pest_care',
        title: 'Preventive Neem Oil Spray & Weeding',
        days_from_sowing: 18,
        instructions: 'Perform shallow hand weeding / inter-cultivation and spray ' + neemDose + ' diluted at 3 ml/L water to deter sucking pests.',
        efficiency_tip: 'Use yellow sticky traps (6–8/' + unit + ') to monitor whitefly/aphids before any chemical spray.',
        is_irrigation: false
      },
      {
        stage: 'Active Vegetative',
        category: 'irrigation',
        title: 'Vegetative Growth Irrigation',
        days_from_sowing: 24,
        instructions: 'Irrigate ' + input.cropName + ' at active tillering/branching stage. ' + irrNote,
        efficiency_tip: 'Skip irrigation if rainfall exceeds 10 mm in the past 48 hours.',
        is_irrigation: true
      },
      {
        stage: 'Top Dressing 1',
        category: 'fertilizer',
        title: 'First Nitrogen Top-Dressing (Urea + Zinc)',
        days_from_sowing: 28,
        instructions: 'Apply first split nitrogen dose (neem-coated Urea ~25–30 kg/' + unit + ') after light irrigation or moist soil.',
        efficiency_tip: 'Split nitrogen doses prevent leaching loss and improve fertilizer efficiency by 15–20%.',
        is_irrigation: false
      },
      {
        stage: 'Pre-Flowering',
        category: 'irrigation',
        title: 'Pre-Flowering Moisture Management',
        days_from_sowing: 45,
        instructions: 'Critical moisture stage before bud/panicle initiation. ' + irrNote,
        efficiency_tip: 'Organic mulch between rows cuts soil evaporation by up to 35%.',
        is_irrigation: true
      },
      {
        stage: 'Flowering Protection',
        category: 'pest_care',
        title: 'Pest & Fungal Scouting (Threshold-Based)',
        days_from_sowing: 55,
        instructions: 'Inspect undersides of leaves for aphids, borers, or blight. Spray neem extract first; apply targeted recommended fungicide/pesticide only if pest crosses ETL.',
        efficiency_tip: 'Never spray broad-spectrum insecticides during peak bee pollination hours.',
        is_irrigation: false
      },
      {
        stage: 'Flowering & Pod/Grain Set',
        category: 'fertilizer',
        title: 'Final Split Top-Dressing / Micronutrient Foliar',
        days_from_sowing: 60,
        instructions: 'Apply remaining nitrogen/potash split or foliar 19:19:19 + Boron (if flowering) to strengthen grain/fruit setting.',
        efficiency_tip: 'Foliar spray in cool evening hours maximizes absorption without leaf scorch.',
        is_irrigation: false
      },
      {
        stage: 'Grain / Fruit Filling',
        category: 'irrigation',
        title: 'Grain / Pod Filling Critical Irrigation',
        days_from_sowing: 75,
        instructions: 'Maintain steady root-zone moisture during grain/fruit bulking. ' + irrNote,
        efficiency_tip: 'Avoid excess nitrogen or late heavy flooding to prevent lodging.',
        is_irrigation: true
      },
      {
        stage: 'Maturity & Harvest',
        category: 'harvest',
        title: 'Stop Irrigation & Harvest at Physiological Maturity',
        days_from_sowing: 110,
        instructions: 'Withhold irrigation 10–14 days before harvest. Harvest ' + input.cropName + ' when grain/produce reaches dry-down maturity, dry to safe moisture (<12% for grains), and store in clean gunny/hermetic bags.',
        efficiency_tip: 'Check Live Mandi Price on AgriTech Solutions before selling to pick the highest-paying local market.',
        is_irrigation: false
      }
    ];

    var tasks = templates.map(function (t) {
      return Object.assign({}, t, {
        due_date: addDaysIso(input.sowingDate, t.days_from_sowing)
      });
    });

    return {
      mode: 'crop_schedule',
      isFallbackTemplate: true,
      expected_harvest_date: addDaysIso(input.sowingDate, 110),
      summary: 'Stage-by-stage ' + input.cropName + ' plan for ' + (input.district ? input.district + ', ' : '') + input.state + ' (' + input.soilType + ', ' + input.irrigationMethod + ').',
      tasks: tasks
    };
  }

  // ── Open-Meteo District Rain Forecast ────────────────────────────────────

  async function fetchThreeDayRainForecast(district, stateName) {
    var cleanDistrict = String(district || '').trim();
    var cleanState = String(stateName || '').trim();
    if (!cleanDistrict && !cleanState) return null;

    var cacheKey = (cleanDistrict + '|' + cleanState).toLowerCase();
    if (state.weatherCache[cacheKey]) return state.weatherCache[cacheKey];

    var queries = [];
    if (cleanDistrict && cleanState) {
      queries.push(cleanDistrict + ', ' + cleanState + ', India');
      queries.push(cleanDistrict + ', India');
    } else if (cleanDistrict) {
      queries.push(cleanDistrict + ', India');
    }

    var stateKey = cleanState.toLowerCase();
    if (isDelhiState(stateKey)) {
      queries.push('New Delhi, India');
      queries.push('Noida, Uttar Pradesh, India');
      queries.push('Gurugram, Haryana, India');
    } else if (STATE_HUBS[stateKey]) {
      queries.push(STATE_HUBS[stateKey] + ', India');
    } else if (cleanState) {
      queries.push(cleanState + ', India');
    }

    var geo = null;
    for (var i = 0; i < queries.length; i++) {
      try {
        var gUrl = GEOCODE_URL + '?name=' + encodeURIComponent(queries[i]) + '&count=3&language=en&format=json';
        var gRes = await fetch(gUrl);
        if (!gRes.ok) continue;
        var gData = await gRes.json();
        if (gData && Array.isArray(gData.results) && gData.results.length) {
          var indiaMatch = gData.results.find(function (r) { return r.country_code === 'IN'; }) || gData.results[0];
          geo = indiaMatch;
          break;
        }
      } catch (e) { /* try next query */ }
    }

    if (!geo) return null;

    try {
      var fUrl = FORECAST_URL +
        '?latitude=' + encodeURIComponent(geo.latitude) +
        '&longitude=' + encodeURIComponent(geo.longitude) +
        '&daily=precipitation_sum,precipitation_probability_max&timezone=auto&forecast_days=4';
      var fRes = await fetch(fUrl);
      if (!fRes.ok) return null;
      var fData = await fRes.json();
      var daily = (fData && fData.daily) || {};
      var dates = daily.time || [];
      var sums = daily.precipitation_sum || [];
      var probs = daily.precipitation_probability_max || [];

      var nextThreeDays = [];
      var totalRainMm = 0;
      for (var d = 0; d < Math.min(3, dates.length); d++) {
        var mm = Number(sums[d]) || 0;
        totalRainMm += mm;
        nextThreeDays.push({
          date: dates[d],
          mm: Math.round(mm * 10) / 10,
          prob: probs[d] != null ? Number(probs[d]) : null
        });
      }
      totalRainMm = Math.round(totalRainMm * 10) / 10;
      var maxDayMm = nextThreeDays.reduce(function (mx, item) { return Math.max(mx, item.mm); }, 0);
      var hasRainAlert = totalRainMm >= 5 || maxDayMm >= 3;

      var result = {
        place: [geo.name, geo.admin1].filter(Boolean).join(', '),
        totalRainMm: totalRainMm,
        maxDayMm: maxDayMm,
        hasRainAlert: hasRainAlert,
        days: nextThreeDays
      };
      state.weatherCache[cacheKey] = result;
      return result;
    } catch (e) {
      return null;
    }
  }

  // ── Task Classification & Stats ──────────────────────────────────────────

  function classifyTaskStatus(task, todayStr) {
    if (task.is_completed) return 'completed';
    var due = String(task.due_date || '');
    if (!due) return 'upcoming';
    if (due < todayStr) return 'overdue';
    if (due === todayStr) return 'today';
    var weekEnd = addDaysIso(todayStr, 7);
    if (due <= weekEnd) return 'week';
    return 'later';
  }

  function computePlanStats(plan) {
    var tasks = (plan && plan.tasks) || [];
    var today = todayIso();
    var completed = 0;
    var overdue = 0;
    var dueToday = 0;
    var dueWeek = 0;

    tasks.forEach(function (t) {
      var bucket = classifyTaskStatus(t, today);
      if (bucket === 'completed') completed++;
      else if (bucket === 'overdue') overdue++;
      else if (bucket === 'today') dueToday++;
      else if (bucket === 'week') dueWeek++;
    });

    var total = tasks.length;
    var percent = total ? Math.round((completed / total) * 100) : 0;
    return {
      total: total,
      completed: completed,
      overdue: overdue,
      dueToday: dueToday,
      dueWeek: dueWeek,
      percent: percent
    };
  }

  function getSummaryForDashboard() {
    var activePlans = state.plans || [];
    var totalCrops = activePlans.length;
    var overdue = 0;
    var dueToday = 0;
    var dueWeek = 0;
    var totalTasks = 0;
    var completedTasks = 0;
    activePlans.forEach(function (p) {
      var st = computePlanStats(p);
      overdue += st.overdue;
      dueToday += st.dueToday;
      dueWeek += st.dueWeek;
      totalTasks += st.total;
      completedTasks += st.completed;
    });
    return {
      totalCrops: totalCrops,
      overdue: overdue,
      dueToday: dueToday,
      dueWeek: dueWeek,
      totalTasks: totalTasks,
      completedTasks: completedTasks,
      topCrop: activePlans[0] ? activePlans[0].crop_name : ''
    };
  }

  // ── Rendering ────────────────────────────────────────────────────────────

  function getSelectedPlan() {
    if (!state.plans.length) return null;
    for (var i = 0; i < state.plans.length; i++) {
      if (state.plans[i].id === state.selectedPlanId) return state.plans[i];
    }
    state.selectedPlanId = state.plans[0].id;
    return state.plans[0];
  }

  function render() {
    var root = document.getElementById('crop-schedule-root');
    if (!root) return;

    var prof = getCachedProfile() || {};
    var selectedPlan = getSelectedPlan();
    var showForm = state.showCreateForm || !selectedPlan;

    var html = '';

    // Guest sync banner
    if (state.isGuest) {
      html +=
        '<div class="sched-banner sched-banner--guest">' +
          '<div class="sched-banner__icon"><i data-lucide="compass" class="lucide-icon"></i></div>' +
          '<div class="sched-banner__body">' +
            '<strong data-i18n="sched.guestTitle">' + escapeHtml(tr('sched.guestTitle', 'Guest Mode — Saved Locally on This Device')) + '</strong>' +
            '<p data-i18n="sched.guestDesc">' + escapeHtml(tr('sched.guestDesc', 'You can generate and track schedules right now. Login or Sign Up to sync your crop schedules to Supabase across all your devices.')) + '</p>' +
          '</div>' +
          '<button type="button" class="btn btn--secondary btn--sm" id="sched-guest-login-btn">' +
            '<i data-lucide="log-in" class="lucide-icon"></i>' +
            '<span data-i18n="auth.loginSignup">' + escapeHtml(tr('auth.loginSignup', 'Login / Sign Up')) + '</span>' +
          '</button>' +
        '</div>';
    } else if (state.schemaMissing) {
      html +=
        '<div class="sched-banner sched-banner--warn">' +
          '<div class="sched-banner__icon"><i data-lucide="database" class="lucide-icon"></i></div>' +
          '<div class="sched-banner__body">' +
            '<strong data-i18n="sched.schemaWarnTitle">' + escapeHtml(tr('sched.schemaWarnTitle', 'Local Backup Active (Cloud Tables Pending)')) + '</strong>' +
            '<p data-i18n="sched.schemaWarnDesc">' + escapeHtml(tr('sched.schemaWarnDesc', 'Run supabase-crop-schedule-schema.sql in your Supabase SQL Editor to enable cross-device sync for farmer_crops and crop_schedule_tasks.')) + '</p>' +
          '</div>' +
        '</div>';
    }

    // Active Crops Selector Strip + "New Schedule" button
    if (state.plans.length > 0) {
      html += '<div class="sched-tabs-bar">';
      html += '<div class="sched-crop-tabs" role="tablist" aria-label="Saved crop schedules">';
      state.plans.forEach(function (plan) {
        var st = computePlanStats(plan);
        var activeCls = (!showForm && selectedPlan && selectedPlan.id === plan.id) ? ' is-active' : '';
        var urgentCount = st.overdue + st.dueToday;
        html +=
          '<button type="button" class="sched-crop-tab' + activeCls + '" data-plan-id="' + escapeAttr(plan.id) + '">' +
            '<i data-lucide="sprout" class="lucide-icon"></i>' +
            '<span class="sched-crop-tab__name">' + escapeHtml(plan.crop_name) + '</span>' +
            '<span class="sched-crop-tab__pct">' + st.percent + '%</span>' +
            (urgentCount > 0 ? '<span class="sched-crop-tab__due">' + urgentCount + '</span>' : '') +
          '</button>';
      });
      html += '</div>';

      html +=
        '<button type="button" class="btn ' + (showForm ? 'btn--outline' : 'btn--primary') + ' btn--sm" id="sched-toggle-form-btn">' +
          '<i data-lucide="' + (showForm ? 'arrow-left' : 'plus') + '" class="lucide-icon"></i>' +
          '<span>' + escapeHtml(showForm
            ? tr('sched.backToPlans', 'Back to My Schedules')
            : tr('sched.newCropBtn', 'Add Crop Schedule')) + '</span>' +
        '</button>';
      html += '</div>';
    }

    // Setup Form
    if (showForm) {
      html += renderSetupFormHtml(prof);
    }

    // Active Plan Tracker View
    if (!showForm && selectedPlan) {
      html += renderPlanTrackerHtml(selectedPlan);
    }

    root.innerHTML = html;
    refreshIcons();
    wireEvents(root, prof);

    // Sync rain forecast automatically for active plan
    if (!showForm && selectedPlan) {
      syncWeatherAlertForPlan(selectedPlan);
    }
  }

  function renderSetupFormHtml(prof) {
    var preCrop = normalizeCropSelection(state.pendingScheduleCrop);
    var cropSelectOpts = '<option value="" data-i18n="sched.selectCrop">' + escapeHtml(tr('sched.selectCrop', 'Select a Crop (34 crops)')) + '</option>';
    ALL_CROPS.forEach(function (c) {
      var sel = preCrop.selectVal === c.label ? ' selected' : '';
      cropSelectOpts += '<option value="' + escapeAttr(c.label) + '" data-i18n="crop.' + escapeAttr(c.key) + '"' + sel + '>' + escapeHtml(tr('crop.' + c.key, c.label)) + '</option>';
    });
    cropSelectOpts += '<option value="__custom__" data-i18n="sched.customCropOpt"' + (preCrop.selectVal === '__custom__' ? ' selected' : '') + '>' + escapeHtml(tr('sched.customCropOpt', 'Other (Custom Crop Name)')) + '</option>';

    var defaultState = prof.state || '';
    var defaultDistrict = prof.district || '';
    var defaultSoil = mapProfileSoil(prof.soil_type);
    var defaultArea = prof.land_size_acres != null && prof.land_size_acres !== '' ? String(prof.land_size_acres) : '2';
    var defaultIrr = mapProfileIrrigation(prof.water_availability);
    var hasProfileFill = Boolean(defaultState || defaultDistrict || prof.soil_type || prof.land_size_acres);

    var stateListOpts = INDIAN_STATES.map(function (st) {
      return '<option value="' + escapeAttr(st) + '">';
    }).join('');

    var soilOptsHtml = SOIL_OPTIONS.map(function (s) {
      var sel = s.value === defaultSoil ? ' selected' : '';
      var lbl = s.i18n ? tr(s.i18n, s.label) : s.label;
      return '<option value="' + escapeAttr(s.value) + '"' + sel + '>' + escapeHtml(lbl) + '</option>';
    }).join('');

    var irrOptsHtml = IRRIGATION_OPTIONS.map(function (ir) {
      var sel = ir.value === defaultIrr ? ' selected' : '';
      var lbl = ir.i18n ? tr(ir.i18n, ir.label) : ir.label;
      return '<option value="' + escapeAttr(ir.value) + '"' + sel + '>' + escapeHtml(lbl) + '</option>';
    }).join('');

    var showDelhiHelper = isDelhiState(defaultState);

    return (
      '<div class="sched-card sched-form-card">' +
        '<div class="sched-card__header">' +
          '<div class="sched-card__title-wrap">' +
            '<span class="feature-icon-box feature-icon-box--sm"><i data-lucide="calendar-plus" class="lucide-icon"></i></span>' +
            '<div>' +
              '<h3 class="sched-card__title" data-i18n="sched.formTitle">' + escapeHtml(tr('sched.formTitle', 'Create Personalized Crop Schedule')) + '</h3>' +
              '<p class="sched-card__sub" data-i18n="sched.formSub">' + escapeHtml(tr('sched.formSub', 'Get a dated stage-by-stage action plan from sowing to harvest tailored to your field and local weather.')) + '</p>' +
            '</div>' +
          '</div>' +
          (hasProfileFill
            ? '<span class="sched-sync-badge"><i data-lucide="check-circle-2" class="lucide-icon"></i><span data-i18n="ksp.profileSynced">' + escapeHtml(tr('ksp.profileSynced', 'Auto-filled from your profile')) + '</span></span>'
            : '') +
        '</div>' +

        '<form id="crop-schedule-form" class="sched-form">' +
          '<div class="sched-form-grid">' +
            '<div class="form-group">' +
              '<label class="form-label" for="sched-crop-select"><i data-lucide="sprout" class="lucide-icon"></i><span data-i18n="sched.cropNameLabel">' + escapeHtml(tr('sched.cropNameLabel', 'Crop Name *')) + '</span></label>' +
              '<select id="sched-crop-select" class="form-control" required>' + cropSelectOpts + '</select>' +
            '</div>' +

            '<div class="form-group" id="sched-custom-crop-group" style="display:' + (preCrop.selectVal === '__custom__' ? 'block' : 'none') + ';">' +
              '<label class="form-label" for="sched-crop-custom"><i data-lucide="pencil" class="lucide-icon"></i><span data-i18n="sched.customCropLabel">' + escapeHtml(tr('sched.customCropLabel', 'Custom Crop Name *')) + '</span></label>' +
              '<input type="text" id="sched-crop-custom" class="form-control" value="' + escapeAttr(preCrop.customVal) + '" placeholder="' + escapeAttr(tr('sched.customCropPlaceholder', 'e.g. Kinnow, Bajra Hybrid, Potato')) + '" />' +
            '</div>' +

            '<div class="form-group">' +
              '<label class="form-label" for="sched-sowing-date"><i data-lucide="calendar" class="lucide-icon"></i><span data-i18n="sched.sowingDateLabel">' + escapeHtml(tr('sched.sowingDateLabel', 'Sowing Date *')) + '</span></label>' +
              '<input type="date" id="sched-sowing-date" class="form-control" value="' + escapeAttr(todayIso()) + '" required />' +
            '</div>' +

            '<div class="form-group">' +
              '<label class="form-label" for="sched-state"><i data-lucide="map" class="lucide-icon"></i><span data-i18n="sched.stateLabel">' + escapeHtml(tr('sched.stateLabel', 'State *')) + '</span></label>' +
              '<input type="text" id="sched-state" class="form-control" list="sched-state-list" value="' + escapeAttr(defaultState) + '" placeholder="' + escapeAttr(tr('sched.statePlaceholder', 'e.g. Uttar Pradesh, Punjab, Maharashtra')) + '" required />' +
              '<datalist id="sched-state-list">' + stateListOpts + '</datalist>' +
            '</div>' +

            '<div class="form-group">' +
              '<label class="form-label" for="sched-district"><i data-lucide="map-pin" class="lucide-icon"></i><span data-i18n="sched.districtLabel">' + escapeHtml(tr('sched.districtLabel', 'District *')) + '</span></label>' +
              '<input type="text" id="sched-district" class="form-control" value="' + escapeAttr(defaultDistrict) + '" placeholder="' + escapeAttr(tr('sched.districtPlaceholder', 'e.g. Meerut, Karnal, Nashik')) + '" required />' +
            '</div>' +

            '<div class="form-group">' +
              '<label class="form-label" for="sched-soil"><i data-lucide="layers" class="lucide-icon"></i><span data-i18n="sched.soilLabel">' + escapeHtml(tr('sched.soilLabel', 'Soil Type *')) + '</span></label>' +
              '<select id="sched-soil" class="form-control" required>' + soilOptsHtml + '</select>' +
            '</div>' +

            '<div class="form-group">' +
              '<label class="form-label" for="sched-area"><i data-lucide="maximize-2" class="lucide-icon"></i><span data-i18n="sched.areaLabel">' + escapeHtml(tr('sched.areaLabel', 'Farm Area *')) + '</span></label>' +
              '<div class="sched-area-row">' +
                '<input type="number" id="sched-area" class="form-control" min="0.1" max="5000" step="0.1" value="' + escapeAttr(defaultArea) + '" required />' +
                '<select id="sched-area-unit" class="form-control sched-area-unit">' +
                  '<option value="acres" selected data-i18n="dash.acres">' + escapeHtml(tr('dash.acres', 'acres')) + '</option>' +
                  '<option value="hectares" data-i18n="sched.hectares">' + escapeHtml(tr('sched.hectares', 'hectares')) + '</option>' +
                '</select>' +
              '</div>' +
            '</div>' +

            '<div class="form-group">' +
              '<label class="form-label" for="sched-irrigation"><i data-lucide="droplets" class="lucide-icon"></i><span data-i18n="sched.irrigationLabel">' + escapeHtml(tr('sched.irrigationLabel', 'Irrigation Method *')) + '</span></label>' +
              '<select id="sched-irrigation" class="form-control" required>' + irrOptsHtml + '</select>' +
            '</div>' +
          '</div>' +

          '<div id="sched-delhi-helper" class="sched-delhi-helper" style="display:' + (showDelhiHelper ? 'flex' : 'none') + ';">' +
            '<i data-lucide="navigation" class="lucide-icon"></i>' +
            '<div class="sched-delhi-helper__body">' +
              '<span data-i18n="sched.delhiHint">' + escapeHtml(tr('sched.delhiHint', 'Delhi NCR detected: switch regional agronomy & mandi helper to a neighboring farming belt if preferred:')) + '</span>' +
              '<div class="sched-delhi-helper__btns">' +
                '<button type="button" class="btn btn--outline btn--sm" data-delhi-switch="Uttar Pradesh">Delhi → Uttar Pradesh</button>' +
                '<button type="button" class="btn btn--outline btn--sm" data-delhi-switch="Haryana">Delhi → Haryana</button>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div id="sched-form-status" class="sched-status" style="display:none;" role="status" aria-live="polite"></div>' +

          '<div class="sched-form-actions">' +
            '<button type="submit" class="btn btn--primary btn--lg" id="sched-generate-btn"' + (state.isGenerating ? ' disabled' : '') + '>' +
              '<span class="btn-spinner" id="sched-btn-spinner" style="display:' + (state.isGenerating ? 'inline-block' : 'none') + ';"></span>' +
              '<i data-lucide="sparkles" class="lucide-icon"></i>' +
              '<span id="sched-btn-text" data-i18n="' + (state.isGenerating ? 'sched.generatingBtn' : 'sched.generateBtn') + '">' +
                escapeHtml(state.isGenerating
                  ? tr('sched.generatingBtn', 'Generating Stage Schedule…')
                  : tr('sched.generateBtn', 'Generate Crop Schedule')) +
              '</span>' +
            '</button>' +
          '</div>' +
        '</form>' +
      '</div>'
    );
  }

  function renderPlanTrackerHtml(plan) {
    var stats = computePlanStats(plan);
    var today = todayIso();
    var tasks = Array.isArray(plan.tasks) ? plan.tasks : [];

    var filtered = tasks.filter(function (t) {
      var bucket = classifyTaskStatus(t, today);
      if (state.activeFilter === 'all') return true;
      if (state.activeFilter === 'due') return bucket === 'overdue' || bucket === 'today' || bucket === 'week';
      if (state.activeFilter === 'completed') return bucket === 'completed';
      return t.category === state.activeFilter;
    });

    var rainAlertHtml = '<div id="sched-rain-alert-slot"></div>';
    if (state.activeRainInfo) {
      rainAlertHtml = '<div id="sched-rain-alert-slot">' + buildRainBannerHtml(state.activeRainInfo) + '</div>';
    }

    var filterChips = [
      { id: 'all', label: tr('sched.filterAll', 'All Tasks'), count: tasks.length },
      { id: 'due', label: tr('sched.filterDue', 'Due & This Week'), count: stats.overdue + stats.dueToday + stats.dueWeek },
      { id: 'soil_prep', label: tr('sched.catSoilPrep', 'Manure & Soil Prep') },
      { id: 'irrigation', label: tr('sched.catIrrigation', 'Irrigation') },
      { id: 'fertilizer', label: tr('sched.catFertilizer', 'Fertilizer') },
      { id: 'pest_care', label: tr('sched.catPestCare', 'Pest & Care') },
      { id: 'harvest', label: tr('sched.catHarvest', 'Harvest') },
      { id: 'completed', label: tr('sched.filterCompleted', 'Completed'), count: stats.completed }
    ];

    var filtersHtml = filterChips.map(function (fc) {
      var act = state.activeFilter === fc.id ? ' is-active' : '';
      return '<button type="button" class="sched-filter-chip' + act + '" data-sched-filter="' + escapeAttr(fc.id) + '">' +
        escapeHtml(fc.label) + (fc.count != null ? ' <span>(' + fc.count + ')</span>' : '') +
      '</button>';
    }).join('');

    var tasksHtml = '';
    if (!filtered.length) {
      tasksHtml =
        '<div class="sched-empty-filter">' +
          '<i data-lucide="check-circle-2" class="lucide-icon"></i>' +
          '<p>' + escapeHtml(tr('sched.noTasksInFilter', 'No tasks in this view. Switch filters above to inspect other crop stages.')) + '</p>' +
        '</div>';
    } else {
      tasksHtml = '<div class="sched-task-list">' + filtered.map(function (t) {
        return renderTaskRowHtml(t, today, plan.id);
      }).join('') + '</div>';
    }

    return (
      '<div class="sched-tracker">' +
        '<div class="sched-plan-header">' +
          '<div class="sched-plan-header__main">' +
            '<div class="sched-plan-title-row">' +
              '<h3 class="sched-plan-title"><i data-lucide="sprout" class="lucide-icon"></i>' + escapeHtml(plan.crop_name) + '</h3>' +
              '<span class="sched-plan-meta-pill">' + escapeHtml(plan.irrigation_method || 'Canal / Borewell') + '</span>' +
              (plan.soil_type ? '<span class="sched-plan-meta-pill">' + escapeHtml(plan.soil_type) + '</span>' : '') +
            '</div>' +
            '<p class="sched-plan-sub">' +
              '<i data-lucide="map-pin" class="lucide-icon"></i> ' +
              escapeHtml([plan.district, plan.state].filter(Boolean).join(', ') || 'India') +
              '  •  ' + escapeHtml(tr('sched.sownOn', 'Sown:')) + ' ' + escapeHtml(formatDisplayDate(plan.sowing_date)) +
              (plan.expected_harvest_date ? '  •  ' + escapeHtml(tr('sched.harvestWindow', 'Est. Harvest:')) + ' ' + escapeHtml(formatDisplayDate(plan.expected_harvest_date)) : '') +
              (plan.farm_area ? '  •  ' + escapeHtml(plan.farm_area + ' ' + (plan.area_unit || 'acres')) : '') +
            '</p>' +
            (plan.summary ? '<p class="sched-plan-summary">' + escapeHtml(plan.summary) + '</p>' : '') +
          '</div>' +
          '<div class="sched-plan-actions">' +
            '<a href="/mandi.html?crop=' + encodeURIComponent(plan.crop_name) + (plan.state ? '&state=' + encodeURIComponent(plan.state) : '') + '" class="btn btn--outline btn--sm">' +
              '<i data-lucide="trending-up" class="lucide-icon"></i>' +
              '<span data-i18n="sched.checkMandi">' + escapeHtml(tr('sched.checkMandi', 'Mandi Price')) + '</span>' +
            '</a>' +
            '<button type="button" class="btn btn--danger btn--sm" id="sched-delete-plan-btn" data-plan-id="' + escapeAttr(plan.id) + '">' +
              '<i data-lucide="trash-2" class="lucide-icon"></i>' +
              '<span data-i18n="sched.deletePlan">' + escapeHtml(tr('sched.deletePlan', 'Delete')) + '</span>' +
            '</button>' +
          '</div>' +
        '</div>' +

        // Stats + Progress Bar
        '<div class="sched-summary-strip">' +
          '<div class="sched-stat-box sched-stat-box--overdue">' +
            '<span class="sched-stat-num">' + stats.overdue + '</span>' +
            '<span class="sched-stat-lbl" data-i18n="sched.statOverdue">' + escapeHtml(tr('sched.statOverdue', 'Overdue')) + '</span>' +
          '</div>' +
          '<div class="sched-stat-box sched-stat-box--today">' +
            '<span class="sched-stat-num">' + stats.dueToday + '</span>' +
            '<span class="sched-stat-lbl" data-i18n="sched.statToday">' + escapeHtml(tr('sched.statToday', 'Due Today')) + '</span>' +
          '</div>' +
          '<div class="sched-stat-box sched-stat-box--week">' +
            '<span class="sched-stat-num">' + stats.dueWeek + '</span>' +
            '<span class="sched-stat-lbl" data-i18n="sched.statWeek">' + escapeHtml(tr('sched.statWeek', 'This Week')) + '</span>' +
          '</div>' +
          '<div class="sched-progress-box">' +
            '<div class="sched-progress-head">' +
              '<span data-i18n="sched.progressLabel">' + escapeHtml(tr('sched.progressLabel', 'Crop Cycle Progress')) + '</span>' +
              '<strong>' + stats.completed + ' / ' + stats.total + ' (' + stats.percent + '%)</strong>' +
            '</div>' +
            '<div class="sched-progress-track" role="progressbar" aria-valuenow="' + stats.percent + '" aria-valuemin="0" aria-valuemax="100">' +
              '<div class="sched-progress-fill" style="width:' + stats.percent + '%;"></div>' +
            '</div>' +
          '</div>' +
        '</div>' +

        rainAlertHtml +

        '<div class="sched-filters">' + filtersHtml + '</div>' +

        tasksHtml +
      '</div>'
    );
  }

  function buildRainBannerHtml(rainInfo) {
    if (!rainInfo || !rainInfo.hasRainAlert) return '';
    var daysStr = (rainInfo.days || []).map(function (d) {
      return formatDisplayDate(d.date) + ': ' + d.mm + ' mm';
    }).join('  •  ');
    return (
      '<div class="sched-rain-alert" role="alert">' +
        '<div class="sched-rain-alert__icon"><i data-lucide="cloud-rain" class="lucide-icon"></i></div>' +
        '<div class="sched-rain-alert__body">' +
          '<strong data-i18n="sched.rainAlertTitle">' + escapeHtml(tr('sched.rainAlertTitle', 'Rain Forecasted — Skip / Delay Irrigation')) + '</strong>' +
          '<p>' + escapeHtml(rainInfo.place || '') + ' — ' +
            escapeHtml(tr('sched.rainAlertDesc', 'Expected 3-day rainfall:')) + ' <strong>' + escapeHtml(rainInfo.totalRainMm + ' mm') + '</strong>' +
            (daysStr ? ' (' + escapeHtml(daysStr) + ')' : '') +
          '</p>' +
        '</div>' +
      '</div>'
    );
  }

  function renderTaskRowHtml(task, today, planId) {
    var bucket = classifyTaskStatus(task, today);
    var catMeta = CATEGORY_META[task.category] || CATEGORY_META.soil_prep;
    var catLabel = tr(catMeta.i18n, catMeta.label);

    var statusLabel = '';
    var statusCls = 'sched-due-badge--later';
    if (bucket === 'completed') {
      statusLabel = tr('sched.badgeCompleted', 'Completed');
      statusCls = 'sched-due-badge--done';
    } else if (bucket === 'overdue') {
      statusLabel = tr('sched.badgeOverdue', 'Overdue');
      statusCls = 'sched-due-badge--overdue';
    } else if (bucket === 'today') {
      statusLabel = tr('sched.badgeToday', 'Due Today');
      statusCls = 'sched-due-badge--today';
    } else if (bucket === 'week') {
      statusLabel = tr('sched.badgeWeek', 'This Week');
      statusCls = 'sched-due-badge--week';
    } else {
      statusLabel = tr('sched.badgeUpcoming', 'Upcoming');
    }

    var threeDaysOut = addDaysIso(today, 3);
    var rainSkipBadge = '';
    if (
      state.activeRainInfo &&
      state.activeRainInfo.hasRainAlert &&
      !task.is_completed &&
      (task.is_irrigation || task.category === 'irrigation') &&
      task.due_date <= threeDaysOut
    ) {
      rainSkipBadge =
        '<span class="sched-rain-task-chip">' +
          '<i data-lucide="umbrella" class="lucide-icon"></i>' +
          '<span>' + escapeHtml(tr('sched.rainSkipChip', 'Rain Forecasted — Delay Irrigation')) + '</span>' +
        '</span>';
    }

    var dayBadge = task.days_from_sowing < 0
      ? ('D' + task.days_from_sowing)
      : ('Day ' + task.days_from_sowing);

    return (
      '<article class="sched-task-card sched-task-card--' + bucket + (task.is_completed ? ' is-completed' : '') + '" data-task-id="' + escapeAttr(task.id) + '">' +
        '<label class="sched-task-check">' +
          '<input type="checkbox" class="sched-task-checkbox" data-task-id="' + escapeAttr(task.id) + '" data-plan-id="' + escapeAttr(planId) + '"' + (task.is_completed ? ' checked' : '') + ' />' +
          '<span class="sched-task-checkmark" aria-hidden="true"><i data-lucide="check" class="lucide-icon"></i></span>' +
        '</label>' +
        '<div class="sched-task-body">' +
          '<div class="sched-task-top">' +
            '<div class="sched-task-badges">' +
              '<span class="sched-cat-badge sched-cat-badge--' + catMeta.color + '">' +
                '<i data-lucide="' + catMeta.icon + '" class="lucide-icon"></i>' +
                '<span>' + escapeHtml(catLabel) + '</span>' +
              '</span>' +
              '<span class="sched-stage-pill">' + escapeHtml(dayBadge) + (task.stage ? ' • ' + escapeHtml(task.stage) : '') + '</span>' +
            '</div>' +
            '<div class="sched-task-dates">' +
              '<span class="sched-due-badge ' + statusCls + '">' + escapeHtml(statusLabel) + '</span>' +
              '<span class="sched-due-date">' + escapeHtml(formatDisplayDate(task.due_date)) + '</span>' +
            '</div>' +
          '</div>' +
          '<h4 class="sched-task-title">' + escapeHtml(task.title) + '</h4>' +
          '<p class="sched-task-desc">' + escapeHtml(task.instructions) + '</p>' +
          (task.efficiency_tip
            ? '<p class="sched-task-tip"><i data-lucide="sparkles" class="lucide-icon"></i><span>' + escapeHtml(task.efficiency_tip) + '</span></p>'
            : '') +
          rainSkipBadge +
        '</div>' +
      '</article>'
    );
  }

  async function syncWeatherAlertForPlan(plan) {
    if (!plan) return;
    var rainInfo = await fetchThreeDayRainForecast(plan.district, plan.state);
    state.activeRainInfo = rainInfo;
    var slot = document.getElementById('sched-rain-alert-slot');
    if (slot) {
      slot.innerHTML = buildRainBannerHtml(rainInfo);
      if (rainInfo && rainInfo.hasRainAlert) {
        // Re-render task list badges cleanly if rain alert arrived after initial render
        var list = document.querySelector('#crop-schedule-root .sched-task-list');
        if (list) {
          var current = getSelectedPlan();
          if (current && current.id === plan.id) {
            render();
            return;
          }
        }
      }
      refreshIcons();
    }
  }

  // ── Event Wiring ─────────────────────────────────────────────────────────

  function wireEvents(root) {
    var guestLoginBtn = root.querySelector('#sched-guest-login-btn');
    if (guestLoginBtn) {
      guestLoginBtn.addEventListener('click', function () {
        if (typeof window.openAgriAuthModal === 'function') {
          window.openAgriAuthModal();
        }
      });
    }

    var toggleFormBtn = root.querySelector('#sched-toggle-form-btn');
    if (toggleFormBtn) {
      toggleFormBtn.addEventListener('click', function () {
        state.showCreateForm = !state.showCreateForm;
        state.pendingScheduleCrop = '';
        render();
      });
    }

    root.querySelectorAll('.sched-crop-tab[data-plan-id]').forEach(function (tab) {
      tab.addEventListener('click', function () {
        state.selectedPlanId = tab.getAttribute('data-plan-id');
        state.showCreateForm = false;
        state.activeRainInfo = null;
        render();
      });
    });

    root.querySelectorAll('[data-sched-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.activeFilter = btn.getAttribute('data-sched-filter') || 'all';
        render();
      });
    });

    root.querySelectorAll('.sched-task-checkbox').forEach(function (cb) {
      cb.addEventListener('change', async function () {
        var taskId = cb.getAttribute('data-task-id');
        var planId = cb.getAttribute('data-plan-id');
        var checked = Boolean(cb.checked);

        var plan = state.plans.find(function (p) { return p.id === planId; });
        if (plan) {
          (plan.tasks || []).forEach(function (t) {
            if (t.id === taskId) {
              t.is_completed = checked;
              t.completed_at = checked ? new Date().toISOString() : null;
            }
          });
        }
        render();
        window.dispatchEvent(new CustomEvent('cropScheduleUpdated', { detail: getSummaryForDashboard() }));

        if (window.FarmerDB && typeof window.FarmerDB.toggleCropScheduleTask === 'function') {
          await window.FarmerDB.toggleCropScheduleTask(taskId, planId, state.auth0Id, checked);
        }
      });
    });

    var deleteBtn = root.querySelector('#sched-delete-plan-btn');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', async function () {
        var planId = deleteBtn.getAttribute('data-plan-id');
        var msg = tr('sched.confirmDelete', 'Delete this crop schedule and all its tasks?');
        if (!window.confirm(msg)) return;
        if (window.FarmerDB && typeof window.FarmerDB.deleteCropSchedule === 'function') {
          await window.FarmerDB.deleteCropSchedule(planId, state.auth0Id);
        }
        state.plans = state.plans.filter(function (p) { return p.id !== planId; });
        state.selectedPlanId = state.plans[0] ? state.plans[0].id : null;
        state.activeRainInfo = null;
        render();
        window.dispatchEvent(new CustomEvent('cropScheduleUpdated', { detail: getSummaryForDashboard() }));
      });
    }

    var cropSelect = root.querySelector('#sched-crop-select');
    var customGroup = root.querySelector('#sched-custom-crop-group');
    var customInput = root.querySelector('#sched-crop-custom');
    if (cropSelect && customGroup) {
      cropSelect.addEventListener('change', function () {
        var isCustom = cropSelect.value === '__custom__';
        customGroup.style.display = isCustom ? 'block' : 'none';
        if (isCustom && customInput) customInput.focus();
      });
    }

    var stateInput = root.querySelector('#sched-state');
    var delhiHelper = root.querySelector('#sched-delhi-helper');
    if (stateInput && delhiHelper) {
      stateInput.addEventListener('input', function () {
        delhiHelper.style.display = isDelhiState(stateInput.value) ? 'flex' : 'none';
      });
    }
    root.querySelectorAll('[data-delhi-switch]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var targetState = btn.getAttribute('data-delhi-switch');
        if (stateInput && targetState) {
          stateInput.value = targetState;
          if (delhiHelper) delhiHelper.style.display = 'none';
          var distEl = root.querySelector('#sched-district');
          if (distEl && (!distEl.value.trim() || isDelhiState(distEl.value))) {
            distEl.value = targetState === 'Uttar Pradesh' ? 'Ghaziabad' : 'Gurugram';
          }
        }
      });
    });

    var form = root.querySelector('#crop-schedule-form');
    if (form) {
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        await handleFormSubmit(root);
      });
    }
  }

  async function handleFormSubmit(root) {
    if (state.isGenerating) return;

    var cropSelect = root.querySelector('#sched-crop-select');
    var customInput = root.querySelector('#sched-crop-custom');
    var sowingEl = root.querySelector('#sched-sowing-date');
    var stateEl = root.querySelector('#sched-state');
    var districtEl = root.querySelector('#sched-district');
    var soilEl = root.querySelector('#sched-soil');
    var areaEl = root.querySelector('#sched-area');
    var areaUnitEl = root.querySelector('#sched-area-unit');
    var irrEl = root.querySelector('#sched-irrigation');
    var statusEl = root.querySelector('#sched-form-status');

    var cropName = cropSelect ? cropSelect.value : '';
    if (cropName === '__custom__') {
      cropName = customInput ? customInput.value.trim() : '';
    }
    var sowingDate = sowingEl ? sowingEl.value : todayIso();
    var stateVal = stateEl ? stateEl.value.trim() : '';
    var districtVal = districtEl ? districtEl.value.trim() : '';
    var soilVal = soilEl ? soilEl.value : 'Alluvial Loamy';
    var areaVal = areaEl ? areaEl.value : '1';
    var areaUnit = areaUnitEl ? areaUnitEl.value : 'acres';
    var irrVal = irrEl ? irrEl.value : 'Canal / Borewell';

    if (!cropName || !sowingDate || !stateVal || !districtVal) {
      if (statusEl) {
        statusEl.className = 'sched-status sched-status--error';
        statusEl.textContent = tr('sched.errRequired', 'Please fill in Crop Name, Sowing Date, State, and District.');
        statusEl.style.display = 'block';
      }
      return;
    }

    state.isGenerating = true;
    var genBtn = root.querySelector('#sched-generate-btn');
    var spinner = root.querySelector('#sched-btn-spinner');
    var btnText = root.querySelector('#sched-btn-text');
    if (genBtn) genBtn.disabled = true;
    if (spinner) spinner.style.display = 'inline-block';
    if (btnText) btnText.textContent = tr('sched.generatingBtn', 'Generating Stage Schedule…');
    if (statusEl) statusEl.style.display = 'none';

    var scheduleInput = {
      cropName: cropName,
      sowingDate: sowingDate,
      state: stateVal,
      district: districtVal,
      soilType: soilVal,
      farmArea: areaVal,
      areaUnit: areaUnit,
      irrigationMethod: irrVal
    };

    var apiResult = null;
    var usedFallback = false;
    try {
      apiResult = await postCropScheduleApi({
        mode: 'crop_schedule',
        language: activeLang(),
        scheduleInput: scheduleInput
      });
    } catch (err) {
      console.warn('AI crop_schedule endpoint fallback triggered:', err && err.message);
      apiResult = buildAgronomyFallback(scheduleInput);
      usedFallback = true;
    }

    var cropRecord = {
      crop_name: cropName,
      sowing_date: sowingDate,
      state: stateVal,
      district: districtVal,
      soil_type: soilVal,
      farm_area: parseFloat(areaVal) || 1,
      area_unit: areaUnit,
      irrigation_method: irrVal,
      summary: apiResult.summary || '',
      expected_harvest_date: apiResult.expected_harvest_date || addDaysIso(sowingDate, 110),
      language: activeLang()
    };

    var savedPlan = null;
    if (window.FarmerDB && typeof window.FarmerDB.createCropSchedule === 'function') {
      var saveRes = await window.FarmerDB.createCropSchedule(state.auth0Id, cropRecord, apiResult.tasks || []);
      savedPlan = saveRes && saveRes.plan;
      if (saveRes && saveRes.schemaMissing) state.schemaMissing = true;
    }

    state.isGenerating = false;
    state.showCreateForm = false;
    state.pendingScheduleCrop = '';
    state.activeFilter = 'all';
    state.activeRainInfo = null;

    if (savedPlan) {
      state.plans.unshift(savedPlan);
      state.selectedPlanId = savedPlan.id;
    }

    clearScheduleCropParam();
    render();
    window.dispatchEvent(new CustomEvent('cropScheduleUpdated', { detail: getSummaryForDashboard() }));

    if (window.FarmerDB && typeof window.FarmerDB.showToast === 'function') {
      var toastMsg = usedFallback
        ? tr('sched.savedFallbackToast', 'Crop schedule created using agronomy template!')
        : tr('sched.savedToast', 'Crop schedule generated and saved!');
      window.FarmerDB.showToast(toastMsg, 'success');
    }
  }

  // ── Data Loading & Lifecycle ─────────────────────────────────────────────

  async function refreshPlans() {
    resolveAuthState();
    if (window.FarmerDB && typeof window.FarmerDB.init === 'function') {
      window.FarmerDB.init();
    }
    if (window.FarmerDB && typeof window.FarmerDB.getCropSchedules === 'function') {
      var res = await window.FarmerDB.getCropSchedules(state.auth0Id);
      state.plans = (res && Array.isArray(res.plans)) ? res.plans : [];
      state.schemaMissing = Boolean(res && res.schemaMissing);
      state.fromLocalFallback = Boolean(res && res.fromLocalFallback);
    }
    if (!state.selectedPlanId && state.plans.length) {
      state.selectedPlanId = state.plans[0].id;
    }
    render();
    window.dispatchEvent(new CustomEvent('cropScheduleUpdated', { detail: getSummaryForDashboard() }));
  }

  function openWithCrop(cropName) {
    state.pendingScheduleCrop = String(cropName || '').trim();
    state.showCreateForm = true;
    if (window.AgriTechApp && typeof window.AgriTechApp.showSection === 'function') {
      window.AgriTechApp.showSection('crop-schedule');
    }
    render();
  }

  function boot() {
    var root = document.getElementById('crop-schedule-root');
    if (!root) return;

    var urlCrop = readScheduleCropParam();
    if (urlCrop) {
      state.pendingScheduleCrop = urlCrop;
      state.showCreateForm = true;
      window.setTimeout(function () {
        if (window.AgriTechApp && typeof window.AgriTechApp.showSection === 'function') {
          window.AgriTechApp.showSection('crop-schedule');
        }
      }, 120);
    }

    refreshPlans();

    window.addEventListener('auth0:authenticated', function () {
      window.setTimeout(refreshPlans, 150);
    });
    window.addEventListener('auth0:guest', function () {
      refreshPlans();
    });
    window.addEventListener('auth0:unauthenticated', function () {
      refreshPlans();
    });
    window.addEventListener('farmerProfileUpdated', function () {
      if (state.showCreateForm || !state.plans.length) {
        render();
      }
    });

    if (window.AgriI18n && typeof window.AgriI18n.onChange === 'function') {
      window.AgriI18n.onChange(function () {
        render();
      });
    }
  }

  window.AgriCropSchedule = {
    refresh: refreshPlans,
    openWithCrop: openWithCrop,
    getSummaryForDashboard: getSummaryForDashboard
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
