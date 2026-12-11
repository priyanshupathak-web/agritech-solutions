// Smart Agricultural Advisory System - Complete Version with Extended Crop Database
// Application data
const appData = {
  seasons: {
    kharif: {
      name: "Kharif (Monsoon)",
      months: [6, 7, 8, 9, 10],
      description: "Monsoon season crops sown with arrival of rains"
    },
    rabi: {
      name: "Rabi (Winter)",
      months: [10, 11, 12, 1, 2, 3],
      description: "Winter season crops sown after monsoon"
    },
    zaid: {
      name: "Zaid (Summer)",
      months: [3, 4, 5, 6],
      description: "Summer season crops grown between Rabi and Kharif"
    }
  },
  crops: {
    // ORIGINAL CROPS
    rice: {
      seasons: ["kharif"],
      soilTypes: ["alluvial-sandy", "alluvial-clay", "red-clay", "black-clay"],
      regions: ["north-india", "south-india", "east-india"],
      yield: "4-6 tonnes/hectare",
      duration: "120-150 days",
      waterReq: "1500-2000mm",
      price: "₹25-30/kg",
      sowing: "June-July",
      harvest: "September-October"
    },
    wheat: {
      seasons: ["rabi"],
      soilTypes: ["alluvial-sandy", "alluvial-clay", "black-loamy", "red-loamy"],
      regions: ["north-india", "west-india", "south-india"],
      yield: "3-5 tonnes/hectare",
      duration: "120-150 days",
      waterReq: "450-650mm",
      price: "₹22-26/kg",
      sowing: "October-November",
      harvest: "March-April"
    },
    cotton: {
      seasons: ["kharif"],
      soilTypes: ["black-sandy", "black-clay", "red-sandy", "alluvial-loamy"],
      regions: ["north-india", "south-india", "west-india"],
      yield: "500-800 kg/hectare",
      duration: "180-200 days",
      waterReq: "700-800mm",
      price: "₹55-65/kg",
      sowing: "May-June",
      harvest: "October-December"
    },
    maize: {
      seasons: ["kharif", "rabi"],
      soilTypes: ["alluvial-sandy", "red-sandy", "black-loamy"],
      regions: ["north-india", "south-india", "east-india", "west-india"],
      yield: "6-8 tonnes/hectare",
      duration: "90-120 days",
      waterReq: "500-600mm",
      price: "₹18-22/kg",
      sowing: "June-July (Kharif), October-November (Rabi)",
      harvest: "September-October (Kharif), February-March (Rabi)"
    },
    groundnut: {
      seasons: ["kharif", "rabi"],
      soilTypes: ["red-sandy", "red-loamy", "alluvial-sandy"],
      regions: ["south-india", "west-india", "north-india"],
      yield: "1.5-2.5 tonnes/hectare",
      duration: "100-130 days",
      waterReq: "500-700mm",
      price: "₹50-60/kg",
      sowing: "June-July (Kharif), November-December (Rabi)",
      harvest: "September-October (Kharif), March-April (Rabi)"
    },
    mustard: {
      seasons: ["rabi"],
      soilTypes: ["alluvial-sandy", "red-sandy", "red-loamy"],
      regions: ["north-india", "east-india", "west-india"],
      yield: "1-1.5 tonnes/hectare",
      duration: "120-150 days",
      waterReq: "300-400mm",
      price: "₹45-55/kg",
      sowing: "October-November",
      harvest: "February-March"
    },

    // EXTENDED CROPS DATABASE
    bajra: {
      seasons: ["kharif"],
      soilTypes: ["red-sandy", "black-sandy", "alluvial-sandy"],
      regions: ["north-india", "west-india", "south-india"],
      yield: "2-3 tonnes/hectare",
      duration: "75-90 days",
      waterReq: "400-600mm",
      price: "₹20-25/kg",
      sowing: "June-July",
      harvest: "September-October"
    },
    sorghum: {
      seasons: ["kharif", "rabi"],
      soilTypes: ["red-sandy", "red-loamy", "black-sandy", "black-loamy"],
      regions: ["north-india", "south-india", "west-india"],
      yield: "2-4 tonnes/hectare",
      duration: "90-120 days",
      waterReq: "400-600mm",
      price: "₹18-22/kg",
      sowing: "June-July (Kharif), October-November (Rabi)",
      harvest: "September-October (Kharif), February-March (Rabi)"
    },
    sugarcane: {
      seasons: ["kharif"],
      soilTypes: ["alluvial-clay", "alluvial-loamy", "black-clay", "red-clay"],
      regions: ["north-india", "south-india", "west-india"],
      yield: "70-90 tonnes/hectare",
      duration: "300-365 days",
      waterReq: "1800-2500mm",
      price: "₹280-320/quintal",
      sowing: "February-March",
      harvest: "January-March (next year)"
    },
    jute: {
      seasons: ["kharif"],
      soilTypes: ["alluvial-clay", "alluvial-loamy"],
      regions: ["east-india", "north-india"],
      yield: "25-35 quintals/hectare",
      duration: "120-150 days",
      waterReq: "1200-1500mm",
      price: "₹45-55/kg",
      sowing: "April-June",
      harvest: "August-September"
    },
    sesame: {
      seasons: ["kharif", "rabi"],
      soilTypes: ["red-sandy", "red-loamy", "alluvial-sandy"],
      regions: ["north-india", "south-india", "east-india", "west-india"],
      yield: "400-600 kg/hectare",
      duration: "85-100 days",
      waterReq: "300-500mm",
      price: "₹80-100/kg",
      sowing: "June-July (Kharif), November-December (Rabi)",
      harvest: "September-October (Kharif), February-March (Rabi)"
    },
    turmeric: {
      seasons: ["kharif"],
      soilTypes: ["red-loamy", "alluvial-loamy", "black-loamy"],
      regions: ["south-india", "east-india", "west-india"],
      yield: "20-30 quintals/hectare",
      duration: "240-300 days",
      waterReq: "1000-1200mm",
      price: "₹70-90/kg",
      sowing: "May-June",
      harvest: "February-April (next year)"
    },
    gram: {
      seasons: ["rabi"],
      soilTypes: ["black-loamy", "red-loamy", "alluvial-loamy"],
      regions: ["north-india", "south-india", "west-india"],
      yield: "1-1.5 tonnes/hectare",
      duration: "90-120 days",
      waterReq: "300-400mm",
      price: "₹50-60/kg",
      sowing: "October-November",
      harvest: "February-March"
    },
    barley: {
      seasons: ["rabi"],
      soilTypes: ["alluvial-sandy", "alluvial-loamy", "red-sandy"],
      regions: ["north-india", "west-india"],
      yield: "2-3 tonnes/hectare",
      duration: "100-120 days",
      waterReq: "300-400mm",
      price: "₹18-22/kg",
      sowing: "October-November",
      harvest: "March-April"
    },
    lentil: {
      seasons: ["rabi"],
      soilTypes: ["alluvial-loamy", "black-loamy", "red-loamy"],
      regions: ["north-india", "east-india", "south-india"],
      yield: "800-1200 kg/hectare",
      duration: "100-110 days",
      waterReq: "300-400mm",
      price: "₹60-80/kg",
      sowing: "October-November",
      harvest: "February-March"
    },
    pea: {
      seasons: ["rabi"],
      soilTypes: ["alluvial-sandy", "alluvial-loamy", "red-loamy"],
      regions: ["north-india", "east-india", "west-india"],
      yield: "1-2 tonnes/hectare",
      duration: "90-120 days",
      waterReq: "300-400mm",
      price: "₹35-45/kg",
      sowing: "October-November",
      harvest: "February-March"
    },
    oat: {
      seasons: ["rabi"],
      soilTypes: ["alluvial-sandy", "red-sandy", "black-sandy"],
      regions: ["north-india", "west-india", "east-india"],
      yield: "2-3 tonnes/hectare",
      duration: "100-120 days",
      waterReq: "350-450mm",
      price: "₹25-30/kg",
      sowing: "October-November",
      harvest: "March-April"
    },
    safflower: {
      seasons: ["rabi"],
      soilTypes: ["black-sandy", "black-loamy", "red-sandy"],
      regions: ["south-india", "west-india"],
      yield: "800-1200 kg/hectare",
      duration: "120-150 days",
      waterReq: "300-400mm",
      price: "₹55-65/kg",
      sowing: "October-November",
      harvest: "February-March"
    },
    watermelon: {
      seasons: ["zaid"],
      soilTypes: ["red-sandy", "alluvial-sandy", "black-sandy"],
      regions: ["north-india", "south-india", "west-india"],
      yield: "20-30 tonnes/hectare",
      duration: "90-100 days",
      waterReq: "400-600mm",
      price: "₹8-12/kg",
      sowing: "February-March",
      harvest: "May-June"
    },
    muskmelon: {
      seasons: ["zaid"],
      soilTypes: ["red-sandy", "alluvial-sandy", "black-sandy"],
      regions: ["north-india", "west-india", "south-india"],
      yield: "15-25 tonnes/hectare",
      duration: "90-100 days",
      waterReq: "400-500mm",
      price: "₹15-20/kg",
      sowing: "February-March",
      harvest: "May-June"
    },
    cucumber: {
      seasons: ["zaid"],
      soilTypes: ["alluvial-loamy", "red-loamy", "black-loamy"],
      regions: ["north-india", "south-india", "east-india", "west-india"],
      yield: "10-15 tonnes/hectare",
      duration: "55-70 days",
      waterReq: "350-500mm",
      price: "₹12-18/kg",
      sowing: "February-March",
      harvest: "April-May"
    },
    bitter_gourd: {
      seasons: ["zaid"],
      soilTypes: ["alluvial-loamy", "red-loamy", "black-loamy"],
      regions: ["north-india", "south-india", "east-india", "west-india"],
      yield: "8-12 tonnes/hectare",
      duration: "60-75 days",
      waterReq: "400-500mm",
      price: "₹20-25/kg",
      sowing: "February-March",
      harvest: "April-May"
    },
    green_gram: {
      seasons: ["zaid", "kharif"],
      soilTypes: ["red-sandy", "alluvial-sandy", "black-sandy"],
      regions: ["north-india", "south-india", "east-india", "west-india"],
      yield: "800-1200 kg/hectare",
      duration: "60-90 days",
      waterReq: "300-400mm",
      price: "₹60-80/kg",
      sowing: "March-April (Zaid), June-July (Kharif)",
      harvest: "May-June (Zaid), August-September (Kharif)"
    },
    sunflower: {
      seasons: ["zaid", "kharif", "rabi"],
      soilTypes: ["red-sandy", "red-loamy", "black-sandy", "alluvial-sandy"],
      regions: ["north-india", "south-india", "west-india"],
      yield: "1.5-2.5 tonnes/hectare",
      duration: "90-120 days",
      waterReq: "400-600mm",
      price: "₹55-65/kg",
      sowing: "March-April (Zaid), June-July (Kharif), November-December (Rabi)",
      harvest: "June-July (Zaid), September-October (Kharif), February-March (Rabi)"
    },
    fodder_maize: {
      seasons: ["zaid", "kharif"],
      soilTypes: ["alluvial-sandy", "alluvial-loamy", "red-sandy", "black-loamy"],
      regions: ["north-india", "south-india", "east-india", "west-india"],
      yield: "40-60 tonnes/hectare (green fodder)",
      duration: "65-80 days",
      waterReq: "400-500mm",
      price: "₹3-5/kg (green fodder)",
      sowing: "March-April (Zaid), June-July (Kharif)",
      harvest: "May-June (Zaid), August-September (Kharif)"
    },
    black_gram: {
      seasons: ["kharif", "rabi"],
      soilTypes: ["red-sandy", "black-sandy", "alluvial-sandy"],
      regions: ["north-india", "south-india", "east-india", "west-india"],
      yield: "600-1000 kg/hectare",
      duration: "90-120 days",
      waterReq: "300-500mm",
      price: "₹70-90/kg",
      sowing: "June-July (Kharif), October-November (Rabi)",
      harvest: "September-October (Kharif), January-February (Rabi)"
    },
    finger_millet: {
      seasons: ["kharif"],
      soilTypes: ["red-sandy", "red-loamy", "black-sandy"],
      regions: ["south-india", "east-india", "north-india"],
      yield: "2-3 tonnes/hectare",
      duration: "120-150 days",
      waterReq: "400-600mm",
      price: "₹30-40/kg",
      sowing: "June-July",
      harvest: "October-November"
    },
    castor: {
      seasons: ["kharif", "rabi"],
      soilTypes: ["red-sandy", "black-sandy", "alluvial-sandy"],
      regions: ["west-india", "south-india", "north-india"],
      yield: "1-2 tonnes/hectare",
      duration: "150-240 days",
      waterReq: "500-750mm",
      price: "₹50-60/kg",
      sowing: "June-July (Kharif), November-December (Rabi)",
      harvest: "December-February (Kharif), April-May (Rabi)"
    },
    coriander: {
      seasons: ["rabi"],
      soilTypes: ["alluvial-loamy", "red-loamy", "black-loamy"],
      regions: ["north-india", "south-india", "west-india", "east-india"],
      yield: "800-1500 kg/hectare",
      duration: "90-120 days",
      waterReq: "300-400mm",
      price: "₹80-120/kg",
      sowing: "October-November",
      harvest: "February-March"
    },
    fenugreek: {
      seasons: ["rabi"],
      soilTypes: ["alluvial-sandy", "red-sandy", "black-sandy"],
      regions: ["north-india", "west-india", "south-india"],
      yield: "1-2 tonnes/hectare",
      duration: "120-150 days",
      waterReq: "300-400mm",
      price: "₹60-80/kg",
      sowing: "October-November",
      harvest: "February-March"
    },
    okra: {
      seasons: ["kharif", "zaid"],
      soilTypes: ["alluvial-loamy", "red-loamy", "black-loamy"],
      regions: ["north-india", "south-india", "east-india", "west-india"],
      yield: "10-15 tonnes/hectare",
      duration: "60-90 days",
      waterReq: "400-600mm",
      price: "₹15-25/kg",
      sowing: "June-July (Kharif), February-March (Zaid)",
      harvest: "August-October (Kharif), April-June (Zaid)"
    },
    sweet_potato: {
      seasons: ["kharif"],
      soilTypes: ["red-sandy", "alluvial-sandy", "red-loamy"],
      regions: ["north-india", "south-india", "east-india", "west-india"],
      yield: "20-25 tonnes/hectare",
      duration: "120-150 days",
      waterReq: "500-750mm",
      price: "₹12-18/kg",
      sowing: "June-July",
      harvest: "October-November"
    },
    onion: {
      seasons: ["kharif", "rabi"],
      soilTypes: ["alluvial-loamy", "red-loamy", "black-loamy"],
      regions: ["north-india", "south-india", "east-india", "west-india"],
      yield: "25-40 tonnes/hectare",
      duration: "120-150 days",
      waterReq: "500-700mm",
      price: "₹15-25/kg",
      sowing: "June-July (Kharif), November-December (Rabi)",
      harvest: "October-November (Kharif), March-April (Rabi)"
    },
    tomato: {
      seasons: ["kharif", "rabi"],
      soilTypes: ["alluvial-loamy", "red-loamy", "black-loamy"],
      regions: ["north-india", "south-india", "east-india", "west-india"],
      yield: "40-60 tonnes/hectare",
      duration: "120-150 days",
      waterReq: "600-800mm",
      price: "₹20-30/kg",
      sowing: "June-July (Kharif), November-December (Rabi)",
      harvest: "September-November (Kharif), February-April (Rabi)"
    }
  },

  languages: {
    english: {
      title: "Smart Agricultural Advisory System",
      formTitle: "Agricultural Information",
      getRecommendations: "Get Recommendations",
      currentSeason: "Current Season",
      planningSeason: "Planning Season",
      cropRecommendations: "Crop Recommendations",
      newRecommendation: "New Recommendation"
    },
    hindi: {
      title: "स्मार्ट कृषि सलाहकार प्रणाली",
      formTitle: "कृषि जानकारी",
      getRecommendations: "सिफारिशें प्राप्त करें",
      currentSeason: "वर्तमान मौसम",
      planningSeason: "योजना मौसम",
      cropRecommendations: "फसल सिफारिशें",
      newRecommendation: "नई सिफारिश"
    }
  }
};

let currentLang = 'english';
let lastAdvisoryFormData = null;
let lastAdvisoryLiveResult = null;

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

// Initialize application
function initApp() {
  console.log('Initializing Smart Agricultural Advisory System');
  console.log(`Total crops available: ${Object.keys(appData.crops).length}`);

  // Adopt the language chosen on any page (localStorage) and follow the
  // navbar picker when it changes.
  if (window.AgriI18n) {
    currentLang = window.AgriI18n.lang();
    if (typeof window.AgriI18n.onChange === 'function') {
      window.AgriI18n.onChange(detail => {
        currentLang = detail.lang;
        const resultSection = document.getElementById('resultSection');
        if (resultSection && resultSection.style.display !== 'none') {
          if (lastAdvisoryLiveResult) {
            renderLiveRecommendations(lastAdvisoryLiveResult);
          } else if (lastAdvisoryFormData) {
            generateRecommendations(lastAdvisoryFormData);
          }
        }
      });
    }
  }

  // Set current date
  const today = new Date().toISOString().split('T')[0];
  const currentDateEl = document.getElementById('currentDate');
  const planningDateEl = document.getElementById('planningDate');

  if (currentDateEl) currentDateEl.value = today;
  if (planningDateEl) {
    planningDateEl.min = today;
    const nextMonth = new Date();
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    planningDateEl.value = nextMonth.toISOString().split('T')[0];
  }

  // Setup language buttons
  document.querySelectorAll('.language-btn').forEach(btn => {
    btn.onclick = function() {
      const lang = this.getAttribute('data-lang');
      switchLanguage(lang);
    };
  });

  // Setup form
  const form = document.getElementById('agriculturalForm');
  if (form) {
    form.onsubmit = function(e) {
      e.preventDefault();
      handleSubmit();
    };
  }

  // Setup buttons
  const newBtn = document.getElementById('newRecommendationBtn');
  if (newBtn) {
    newBtn.onclick = function() {
      showForm();
    };
  }

  const printBtn = document.getElementById('printBtn');
  if (printBtn) {
    printBtn.onclick = function() {
      window.print();
    };
  }

  // Initialize Lucide icons once on DOMContentLoaded
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }

  // Sync farmer profile from localStorage / Auth0 / Supabase
  initFarmerProfileSync();

  console.log('Initialization complete');
}

// ========================================
// FARMER PROFILE & AUTH SYNC
// ========================================

function getAdvisoryDefaultAvatar() {
  if (window.DEFAULT_FARMER_AVATAR) return window.DEFAULT_FARMER_AVATAR;
  if (window.FarmerDB && window.FarmerDB.DEFAULT_AVATAR) return window.FarmerDB.DEFAULT_AVATAR;
  return "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 128 128'%3E%3Ccircle cx='64' cy='64' r='64' fill='%23e6f4ea'/%3E%3Ccircle cx='64' cy='46' r='22' fill='%232d7a3a'/%3E%3Cpath d='M24 114c0-22.1 17.9-38 40-38s40 15.9 40 38' fill='%232d7a3a'/%3E%3C/svg%3E";
}

function setAdvisoryNavbarAuth(isLoggedIn, profile) {
  const authButtons = document.getElementById('auth-buttons');
  const guestNav = document.getElementById('guest-nav-area');
  const profileNav = document.getElementById('user-profile-nav');
  const navDashboard = document.getElementById('nav-dashboard');
  const avatar = document.getElementById('user-avatar');

  let isGuest = false;
  try {
    isGuest = !isLoggedIn && localStorage.getItem('agritech_guest_mode') === 'true';
  } catch (e) { /* ignore */ }

  if (authButtons) authButtons.style.display = (isLoggedIn || isGuest) ? 'none' : 'flex';
  if (guestNav) guestNav.style.display = isGuest ? 'flex' : 'none';
  if (profileNav) profileNav.style.display = isLoggedIn ? 'flex' : 'none';
  if (navDashboard) navDashboard.style.display = isLoggedIn ? 'inline-flex' : 'none';

  if (isLoggedIn && avatar) {
    const fallback = getAdvisoryDefaultAvatar();
    avatar.src = (profile && profile.avatar_url) ? profile.avatar_url : fallback;
    avatar.alt = (profile && profile.full_name) ? profile.full_name : 'Farmer Profile';
    avatar.onerror = function () {
      avatar.onerror = null;
      avatar.src = fallback;
    };
  }
}

function mapSoilTypeOption(soilType) {
  if (!soilType) return '';
  const s = String(soilType).toLowerCase().trim();
  const exactOptions = [
    'alluvial-sandy', 'alluvial-clay', 'alluvial-loamy',
    'red-sandy', 'red-clay', 'red-loamy',
    'black-sandy', 'black-clay', 'black-loamy'
  ];
  const normalized = s.replace(/\s+/g, '-');
  if (exactOptions.includes(normalized)) return normalized;

  const texture = s.includes('sandy') || s.includes('desert') || s.includes('arid')
    ? 'sandy'
    : s.includes('clay')
      ? 'clay'
      : 'loamy';

  if (s.includes('alluvial')) return `alluvial-${texture}`;
  if (s.includes('black') || s.includes('regur')) return s.includes('sandy') ? 'black-sandy' : s.includes('loamy') ? 'black-loamy' : 'black-clay';
  if (s.includes('red') || s.includes('laterite')) return `red-${texture}`;
  if (s.includes('clay')) return 'alluvial-clay';
  if (s.includes('sandy') || s.includes('desert') || s.includes('arid')) return 'red-sandy';
  if (s.includes('loam') || s.includes('silt') || s.includes('forest') || s.includes('peat')) return 'alluvial-loamy';
  return '';
}

function mapRegionOption(state, district) {
  const combined = `${state || ''} ${district || ''}`.toLowerCase();
  if (!combined.trim()) return '';

  if (combined.includes('north')) return 'north-india';
  if (combined.includes('south')) return 'south-india';
  if (combined.includes('east')) return 'east-india';
  if (combined.includes('west')) return 'west-india';

  const northStates = ['uttar pradesh', 'delhi', 'new delhi', 'punjab', 'haryana', 'uttarakhand', 'himachal', 'jammu', 'kashmir', 'ladakh', 'chandigarh', 'madhya pradesh'];
  const southStates = ['tamil nadu', 'kerala', 'karnataka', 'andhra pradesh', 'telangana', 'puducherry', 'pondicherry', 'lakshadweep', 'andaman'];
  const eastStates = ['bihar', 'jharkhand', 'west bengal', 'odisha', 'orissa', 'assam', 'sikkim', 'arunachal', 'manipur', 'meghalaya', 'mizoram', 'nagaland', 'tripura', 'chhattisgarh'];
  const westStates = ['maharashtra', 'gujarat', 'rajasthan', 'goa', 'dadra', 'nagar haveli', 'daman', 'diu'];

  if (northStates.some(st => combined.includes(st))) return 'north-india';
  if (southStates.some(st => combined.includes(st))) return 'south-india';
  if (eastStates.some(st => combined.includes(st))) return 'east-india';
  if (westStates.some(st => combined.includes(st))) return 'west-india';

  // Common short state codes
  if (/\bup\b|\bhr\b|\bpb\b|\bhP\b|\buk\b|\bmp\b/i.test(combined)) return 'north-india';
  if (/\btn\b|\bkl\b|\bka\b|\bap\b|\bts\b/i.test(combined)) return 'south-india';
  if (/\bwb\b|\bbr\b|\bjh\b|\bod\b|\bas\b/i.test(combined)) return 'east-india';
  if (/\bmh\b|\bgj\b|\brj\b|\bga\b/i.test(combined)) return 'west-india';

  return '';
}

function mapPreviousCropOption(primaryCrops) {
  if (!primaryCrops) return '';
  const tokens = String(primaryCrops).toLowerCase().split(/[,;/|]+/);
  const matchToken = (text) => {
    if (text.includes('rice') || text.includes('paddy') || text.includes('dhan') || text.includes('धान') || text.includes('चावल')) return 'rice';
    if (text.includes('wheat') || text.includes('gehu') || text.includes('गेहूं')) return 'wheat';
    if (text.includes('maize') || text.includes('corn') || text.includes('makka') || text.includes('मक्का')) return 'maize';
    if (text.includes('cotton') || text.includes('kapas') || text.includes('कपास')) return 'cotton';
    if (text.includes('groundnut') || text.includes('peanut') || text.includes('moongfali')) return 'groundnut';
    if (text.includes('mustard') || text.includes('sarson') || text.includes('सरसों')) return 'mustard';
    if (text.includes('sugarcane') || text.includes('ganna') || text.includes('गन्ना')) return 'sugarcane';
    return '';
  };

  for (let i = 0; i < tokens.length; i++) {
    const matched = matchToken(tokens[i]);
    if (matched) return matched;
  }
  return tokens.some(t => t.trim().length > 0) ? 'other' : '';
}

function mapFarmSizeHectaresOption(landSizeAcres) {
  if (landSizeAcres === null || landSizeAcres === undefined || landSizeAcres === '') return '';
  const acres = parseFloat(landSizeAcres);
  if (isNaN(acres) || acres <= 0) return '';
  const hectares = acres * 0.4047;
  if (hectares < 1) return 'marginal';
  if (hectares < 2) return 'small';
  if (hectares < 4) return 'semi-medium';
  if (hectares <= 10) return 'medium';
  return 'large';
}

function hasSelectOption(selectEl, value) {
  if (!selectEl || !value) return false;
  return Array.from(selectEl.options).some(opt => opt.value === value);
}

function applyProfileToAdvisoryForm(profile) {
  if (!profile) return;

  let filledCount = 0;

  const soilEl = document.getElementById('soilType');
  const mappedSoil = mapSoilTypeOption(profile.soil_type);
  if (soilEl && mappedSoil && hasSelectOption(soilEl, mappedSoil)) {
    soilEl.value = mappedSoil;
    filledCount++;
  }

  const regionEl = document.getElementById('region');
  const directRegion = profile.region && hasSelectOption(regionEl, profile.region) ? profile.region : '';
  const mappedRegion = directRegion || mapRegionOption(profile.state, profile.district);
  if (regionEl && mappedRegion && hasSelectOption(regionEl, mappedRegion)) {
    regionEl.value = mappedRegion;
    filledCount++;
  }

  const cropEl = document.getElementById('previousCrop');
  const rawCrop = profile.previous_crop || profile.primary_crops;
  const directCrop = rawCrop && hasSelectOption(cropEl, String(rawCrop).toLowerCase()) ? String(rawCrop).toLowerCase() : '';
  const mappedCrop = directCrop || mapPreviousCropOption(rawCrop);
  if (cropEl && mappedCrop && hasSelectOption(cropEl, mappedCrop)) {
    cropEl.value = mappedCrop;
    filledCount++;
  }

  const sizeEl = document.getElementById('farmSize');
  const directSize = profile.farm_size && hasSelectOption(sizeEl, profile.farm_size) ? profile.farm_size : '';
  const mappedSize = directSize || mapFarmSizeHectaresOption(profile.land_size_acres);
  if (sizeEl && mappedSize && hasSelectOption(sizeEl, mappedSize)) {
    sizeEl.value = mappedSize;
    filledCount++;
  }

  const waterEl = document.getElementById('waterAvailability');
  if (waterEl && hasSelectOption(waterEl, profile.water_availability)) {
    waterEl.value = profile.water_availability;
    filledCount++;
  }

  const expEl = document.getElementById('experience');
  if (expEl && hasSelectOption(expEl, profile.farming_experience)) {
    expEl.value = profile.farming_experience;
    filledCount++;
  }

  const syncBadge = document.getElementById('profileSyncBadge');
  if (syncBadge && filledCount > 0) {
    syncBadge.style.display = 'inline-flex';
  }
}

async function initFarmerProfileSync() {
  let cachedProfile = null;
  try {
    const raw = localStorage.getItem('currentFarmerProfile');
    if (raw) cachedProfile = JSON.parse(raw);
  } catch (e) { /* ignore */ }

  const isSessionLoggedIn = sessionStorage.getItem('isLoggedIn') === 'true';

  if (cachedProfile) {
    setAdvisoryNavbarAuth(true, cachedProfile);
    applyProfileToAdvisoryForm(cachedProfile);
  } else if (isSessionLoggedIn) {
    setAdvisoryNavbarAuth(true, null);
  } else {
    setAdvisoryNavbarAuth(false, null);
  }

  let auth0Client = null;
  if (window.auth0 && window.AUTH0_CONFIG && window.AUTH0_CONFIG.domain && window.AUTH0_CONFIG.clientId) {
    try {
      auth0Client = await window.auth0.createAuth0Client({
        domain: window.AUTH0_CONFIG.domain,
        clientId: window.AUTH0_CONFIG.clientId,
        authorizationParams: { redirect_uri: window.location.origin },
        cacheLocation: 'localstorage'
      });

      const isAuthenticated = await auth0Client.isAuthenticated();
      if (isAuthenticated) {
        const user = await auth0Client.getUser();
        setAdvisoryNavbarAuth(true, cachedProfile);

        // Refresh latest profile from Supabase if available
        if (user && user.sub && window.FarmerDB && typeof window.FarmerDB.getFarmerProfile === 'function') {
          window.FarmerDB.init();
          const freshProfile = await window.FarmerDB.getFarmerProfile(user.sub);
          if (freshProfile) {
            setAdvisoryNavbarAuth(true, freshProfile);
            applyProfileToAdvisoryForm(freshProfile);
          }
        }
      } else {
        setAdvisoryNavbarAuth(false, null);
      }
    } catch (err) {
      console.warn('Auth0 check on advisory page skipped:', err);
      if (cachedProfile && cachedProfile.auth0_id && window.FarmerDB && typeof window.FarmerDB.getFarmerProfile === 'function') {
        try {
          window.FarmerDB.init();
          const fallbackProfile = await window.FarmerDB.getFarmerProfile(cachedProfile.auth0_id);
          if (fallbackProfile) {
            setAdvisoryNavbarAuth(true, fallbackProfile);
            applyProfileToAdvisoryForm(fallbackProfile);
          }
        } catch (dbErr) {
          console.warn('Supabase fallback refresh skipped:', dbErr);
        }
      }
    }
  } else if (cachedProfile && cachedProfile.auth0_id && window.FarmerDB && typeof window.FarmerDB.getFarmerProfile === 'function') {
    try {
      window.FarmerDB.init();
      const freshProfile = await window.FarmerDB.getFarmerProfile(cachedProfile.auth0_id);
      if (freshProfile) {
        setAdvisoryNavbarAuth(true, freshProfile);
        applyProfileToAdvisoryForm(freshProfile);
      }
    } catch (err) {
      console.warn('Supabase refresh on advisory page skipped:', err);
    }
  }

  function performAdvisoryLogout() {
    try { localStorage.removeItem('currentFarmerProfile'); } catch (e) { /* ignore */ }
    sessionStorage.removeItem('isLoggedIn');
    sessionStorage.removeItem('isLockedIn');
    sessionStorage.removeItem('currentUser');

    if (auth0Client) {
      auth0Client.logout({
        logoutParams: { returnTo: window.location.origin }
      });
    } else {
      window.location.href = '/index.html';
    }
  }

  if (window.AgriAccountMenu && typeof window.AgriAccountMenu.registerLogout === 'function') {
    window.AgriAccountMenu.registerLogout(performAdvisoryLogout);
  }

  const logoutBtn = document.getElementById('btn-logout');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', performAdvisoryLogout);
  }
}

// Switch language
//
// The language now belongs to /i18n.js — nine Indian languages, persisted in
// localStorage under `agritech_lang`, reflected in <html lang>, and written
// onto every [data-i18n] node in one place. This function stays as the single
// entry point so nothing that already calls switchLanguage('hindi') breaks; it
// never writes text itself, or it would fight i18n.js for the same nodes.
function switchLanguage(lang) {
  if (window.AgriI18n && typeof window.AgriI18n.setLang === 'function') {
    window.AgriI18n.setLang(lang);
    currentLang = window.AgriI18n.lang();
    return;
  }

  // i18n.js missing (offline copy of the old page): keep the two-language
  // behaviour rather than throwing.
  currentLang = (lang === 'hindi' || lang === 'hi') ? 'hindi' : 'english';
}

// Handle form submission
function handleSubmit() {
  console.log('Processing form submission');

  // Show loading
  const submitText = document.getElementById('submitText');
  const spinner = document.getElementById('loadingSpinner');
  const submitBtn = document.getElementById('submitBtn');

  if (submitText) submitText.style.display = 'none';
  if (spinner) spinner.style.display = 'inline-block';
  if (submitBtn) submitBtn.disabled = true;

  // Collect form data
  const formData = {
    soilType: document.getElementById('soilType')?.value,
    region: document.getElementById('region')?.value,
    previousCrop: document.getElementById('previousCrop')?.value,
    currentDate: document.getElementById('currentDate')?.value,
    planningDate: document.getElementById('planningDate')?.value,
    farmSize: document.getElementById('farmSize')?.value,
    waterAvailability: document.getElementById('waterAvailability')?.value,
    experience: document.getElementById('experience')?.value
  };

  console.log('Form data:', formData);

  // Validate form
  const required = ['soilType', 'region', 'previousCrop', 'currentDate', 'planningDate', 'farmSize', 'waterAvailability', 'experience'];
  const missing = required.filter(field => !formData[field]);

  if (missing.length > 0) {
    alert(tr('ksp.fillRequired', 'Please fill in all required fields.'));
    // Hide loading
    if (submitText) submitText.style.display = 'inline';
    if (spinner) spinner.style.display = 'none';
    if (submitBtn) submitBtn.disabled = false;
    return;
  }

  lastAdvisoryFormData = formData;
  lastAdvisoryLiveResult = null;

  var restoreSubmitButton = function () {
    if (submitText) submitText.style.display = 'inline';
    if (spinner) spinner.style.display = 'none';
    if (submitBtn) submitBtn.disabled = false;
  };

  // Live pipeline only runs when #liveMarketCard is mounted on this page;
  // Farmer Advisory focuses on Agricultural Information & Crop Recommendations.
  var live = window.AgriLiveMarket;
  if (live && typeof live.runAdvisory === 'function' && document.getElementById('liveMarketCard')) {
    live.runAdvisory(formData)
      .then(function (result) {
        renderLiveRecommendations(result);
        showResults();
        restoreSubmitButton();
      })
      .catch(function (err) {
        // Any failure (no network, no selection, AI down) -> static rule engine.
        console.warn('Live advisory unavailable, using local engine:', err);
        generateRecommendations(formData);
        showResults();
        restoreSubmitButton();
      });
    return;
  }

  // Render crop recommendations cleanly.
  setTimeout(function () {
    generateRecommendations(formData);
    showResults();
    restoreSubmitButton();
  }, 300);
}

// Escape any AI text before it reaches innerHTML.
function escapeAdvisoryText(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatAdvisoryMoney(value) {
  const n = Number(value);
  if (!isFinite(n) || n === 0) return '—';
  return '₹' + n.toLocaleString('en-IN');
}

/**
 * Renders the live advisory (real prices + live weather) into the main results
 * section. Season cards stay deterministic — they are date arithmetic, not AI.
 */
function renderLiveRecommendations(result) {
  lastAdvisoryLiveResult = result;
  const data = result || {};
  const records = data.records || [];
  const weather = data.weather;
  const wanted = data.wanted || {};

  // ── Season cards ──
  const currentDate = document.getElementById('currentDate');
  const planningDate = document.getElementById('planningDate');
  const currentSeason = getSeason(currentDate && currentDate.value ? currentDate.value : new Date().toISOString());
  const planningSeason = getSeason(planningDate && planningDate.value ? planningDate.value : new Date().toISOString());

  const currentInfo = appData.seasons[currentSeason];
  const planningInfo = appData.seasons[planningSeason];
  const currentSeasonText = document.getElementById('currentSeasonText');
  const planningSeasonText = document.getElementById('planningSeasonText');
  if (currentSeasonText && currentInfo) {
    currentSeasonText.textContent =
      tr('ksp.season.' + currentSeason + 'Name', currentInfo.name) + ' - ' +
      tr('ksp.season.' + currentSeason + 'Desc', currentInfo.description);
  }
  if (planningSeasonText && planningInfo) {
    planningSeasonText.textContent =
      tr('ksp.season.' + planningSeason + 'Name', planningInfo.name) + ' - ' +
      tr('ksp.season.' + planningSeason + 'Desc', planningInfo.description);
  }

  const container = document.getElementById('cropRecommendations');
  if (!container) return;

  let html = '';

  // ── Crop cards from live AGMARKNET trade (2-3, ranked for this soil) ──
  const crops = data.recommendations || [];
  if (crops.length) {
    html += '<h6 class="live-recs__title">' +
      escapeAdvisoryText(trf('ksp.recommendedForState', { state: wanted.state || '' }, 'Recommended for ' + (wanted.state || 'your state') + ' — from live AGMARKNET trade')) +
      '</h6>';

    html += crops.map(function (c, index) {
      const status = index === 0 ? 'success' : index === 1 ? 'warning' : 'info';
      const statusText = index === 0
        ? tr('ksp.bestPrice', 'Best Price')
        : index === 1
          ? tr('ksp.goodOption', 'Good Option')
          : tr('ksp.consider', 'Consider');
      const soilBadge = c.soilMatch === true
        ? ' <span class="live-rec-badge live-rec-badge--ok">' + escapeAdvisoryText(tr('ksp.soilMatch', 'Matches your soil')) + '</span>'
        : c.soilMatch === false
          ? ' <span class="live-rec-badge live-rec-badge--warn">' + escapeAdvisoryText(tr('ksp.soilCare', 'Soil may need care')) + '</span>'
          : '';

      return '<div class="crop-card bg-light p-4 mb-3 rounded border-' + status + '">' +
        '<div class="d-flex justify-content-between align-items-center mb-3">' +
          '<h5 class="text-primary mb-0">' + escapeAdvisoryText(c.name) +
            (c.variety ? ' <small class="text-muted">(' + escapeAdvisoryText(c.variety) + ')</small>' : '') +
            soilBadge +
          '</h5>' +
          '<span class="badge bg-' + status + '">' + escapeAdvisoryText(statusText) + '</span>' +
        '</div>' +
        '<div class="row">' +
          '<div class="col-md-6">' +
            '<p><strong>' + escapeAdvisoryText(tr('mandi.modalPrice', 'Modal Price')) + ':</strong> ' + escapeAdvisoryText(formatAdvisoryMoney(c.modal)) +
              ' <small class="text-muted">' + escapeAdvisoryText(tr('mandi.perQuintal', '₹/quintal').replace(/^₹/, '')) + '</small></p>' +
            '<p><strong>' + escapeAdvisoryText(tr('mandi.tableMinMax', 'Min–Max')) + ':</strong> ' + escapeAdvisoryText(formatAdvisoryMoney(c.min)) + ' – ' +
              escapeAdvisoryText(formatAdvisoryMoney(c.max)) + '</p>' +
            '<p><strong>' + escapeAdvisoryText(tr('mandi.market', 'Market')) + ':</strong> ' + escapeAdvisoryText(c.market || '—') +
              (c.district ? ' <small class="text-muted">(' + escapeAdvisoryText(c.district) + ')</small>' : '') + '</p>' +
          '</div>' +
          '<div class="col-md-6">' +
            (c.yield ? '<p><strong>' + escapeAdvisoryText(tr('crops.expectedYield', 'Expected Yield')) + ':</strong> ' + escapeAdvisoryText(c.yield) + '</p>' : '') +
            (c.sowing ? '<p><strong>' + escapeAdvisoryText(tr('ksp.sowingTime', 'Sowing Time')) + ':</strong> ' + escapeAdvisoryText(c.sowing) + '</p>' : '') +
            (c.harvest ? '<p><strong>' + escapeAdvisoryText(tr('ksp.harvestTime', 'Harvest Time')) + ':</strong> ' + escapeAdvisoryText(c.harvest) + '</p>' : '') +
            '<p><strong>' + escapeAdvisoryText(tr('mandi.arrivalDate', 'Arrival Date')) + ':</strong> ' + escapeAdvisoryText(c.arrival || '—') + '</p>' +
          '</div>' +
        '</div>' +
        '<div class="live-mandi-cta-wrap">' +
          (index === 0
            ? '<a href="/mandi.html?crop=' + encodeURIComponent(c.name) + '" class="btn btn--primary btn--sm live-mandi-cta">' +
                '<i data-lucide="trending-up" class="lucide-icon"></i>' +
                '<span>' + escapeAdvisoryText(tr('ksp.checkLiveMandi', 'Check Live Mandi Price →')) + '</span>' +
              '</a>'
            : '') +
          '<a href="/index.html?scheduleCrop=' + encodeURIComponent(c.name) + '#crop-schedule" class="btn btn--outline btn--sm live-schedule-cta">' +
            '<i data-lucide="calendar-check" class="lucide-icon"></i>' +
            '<span>' + escapeAdvisoryText(tr('ksp.createSchedule', 'Create Crop Schedule →')) + '</span>' +
          '</a>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  // ── Live mandi strip ──
  const activeRecords = records.filter(function (r) {
    const modal = r && (r.modal_price != null ? r.modal_price : r.modal);
    return Number(modal) > 0 && Boolean(r.arrival_date);
  });
  if (activeRecords.length) {
    const rows = activeRecords.slice(0, 5).map(function (r) {
      const modal = r.modal_price != null ? r.modal_price : r.modal;
      return '<tr>' +
        '<td><strong>' + escapeAdvisoryText(r.market || '—') + '</strong>' +
          (r.district ? '<span class="live-mandi__sub">' + escapeAdvisoryText(r.district) + '</span>' : '') +
        '</td>' +
        '<td>' + escapeAdvisoryText(r.variety || '—') + '</td>' +
        '<td class="live-mandi__num">' + (modal != null ? escapeAdvisoryText(formatAdvisoryMoney(modal)) : '—') + '</td>' +
        '<td class="live-mandi__num">' + escapeAdvisoryText(formatAdvisoryMoney(r.min_price)) + ' – ' +
          escapeAdvisoryText(formatAdvisoryMoney(r.max_price)) + '</td>' +
        '<td>' + escapeAdvisoryText(r.arrival_date || '—') + '</td>' +
      '</tr>';
    }).join('');

    const displayState = data.resolvedState || wanted.state || '';
    const displayCommodity = data.resolvedCommodity || wanted.commodity || '';
    let scopeNote = '';
    if (data.usedNeighbour && data.originalState && data.resolvedState) {
      scopeNote = '<p class="live-mandi__note">No live mandi report in ' +
        escapeAdvisoryText(data.originalState) + ' for ' +
        escapeAdvisoryText(data.originalCommodity || wanted.commodity || '') +
        ' — showing nearest available mandi prices from ' +
        escapeAdvisoryText(data.resolvedState) + '.</p>';
    } else if (data.usedFallback) {
      scopeNote = '<p class="live-mandi__note">No mandi matched your district/market filter — showing state-wide prices.</p>';
    }

    html += '<div class="live-mandi">' +
      '<div class="live-mandi__head">' +
        '<h4><i data-lucide="store" class="lucide-icon"></i><span>Live Mandi Prices (AGMARKNET)</span></h4>' +
        '<span class="live-mandi__scope">' + escapeAdvisoryText(displayCommodity) +
          ' · ' + escapeAdvisoryText(displayState) + '</span>' +
      '</div>' + scopeNote +
      '<div class="live-mandi__table-wrap"><table class="live-mandi__table">' +
        '<thead><tr><th>Market</th><th>Variety</th><th>Modal Price <small>₹/quintal</small></th>' +
        '<th>Min–Max</th><th>Arrival Date</th></tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
      '</table></div>' +
    '</div>';
  } else {
    const emptyText = (window.AgriLiveMarket && window.AgriLiveMarket.emptyText)
      ? window.AgriLiveMarket.emptyText
      : 'No live mandi report available for this selection';
    html += '<div class="live-mandi">' +
      '<div class="live-mandi__empty">' +
        '<i data-lucide="info" class="lucide-icon"></i>' +
        '<span>' + escapeAdvisoryText(emptyText) + '</span>' +
      '</div>' +
    '</div>';
  }

  // ── Live weather strip ──
  if (weather && weather.current) {
    const c = weather.current;
    const daily = weather.daily || {};
    const rainToday = daily.precipitation_sum && daily.precipitation_sum.length
      ? daily.precipitation_sum[0]
      : c.precipitation;
    const rainNext = (daily.precipitation_sum || []).slice(1).reduce(function (sum, v) {
      return sum + (Number(v) || 0);
    }, 0);

    const chip = function (icon, label, value, unit) {
      return '<div class="live-weather__chip">' +
        '<i data-lucide="' + icon + '" class="lucide-icon"></i>' +
        '<div><span class="live-weather__label">' + escapeAdvisoryText(label) + '</span>' +
        '<strong>' + escapeAdvisoryText(value) + (unit ? ' ' + unit : '') + '</strong></div>' +
      '</div>';
    };

    html += '<div class="live-weather">' +
      '<div class="live-weather__head">' +
        '<h4><i data-lucide="cloud-sun" class="lucide-icon"></i><span>Live Weather</span></h4>' +
        '<span class="live-weather__place">' + escapeAdvisoryText(weather.place || '') + '</span>' +
      '</div>' +
      '<div class="live-weather__grid">' +
        chip('thermometer', 'Temperature', c.temperature_2m != null ? c.temperature_2m : '—', '°C') +
        chip('droplets', 'Humidity', c.relative_humidity_2m != null ? c.relative_humidity_2m : '—', '%') +
        chip('wind', 'Wind', c.wind_speed_10m != null ? c.wind_speed_10m : '—', 'km/h') +
        chip('cloud-rain', 'Rain today', rainToday != null ? rainToday : '—', 'mm') +
        chip('umbrella', 'Rain next 3 days', Math.round(rainNext * 10) / 10, 'mm') +
      '</div>' +
    '</div>';
  }

  // ── AI advisory ──
  if (data.text) {
    html += '<div class="live-advisory">' +
      '<div class="live-advisory__head">' +
        '<h4><i data-lucide="sparkles" class="lucide-icon"></i>' +
          '<span>AI Advisory (live prices + weather)</span></h4>' +
        (data.fromCache ? '<span class="live-advisory__cached">cached</span>' : '') +
      '</div>' +
      '<div class="live-advisory__body">' +
        escapeAdvisoryText(data.text).replace(/\n/g, '<br>') +
      '</div>' +
    '</div>';
  }

  container.innerHTML = html;

  // One-shot icon pass (never an observer).
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }

  // Sync top recommended crop to the live market widget if commodity isn't set yet
  const liveSelect = document.getElementById('advCommodity') || document.getElementById('liveCommodity');
  if (liveSelect && !liveSelect.value && typeof window.syncLiveMarketCrop === 'function') {
    const topLiveCrop = (crops[0] && crops[0].name) || wanted.commodity;
    if (topLiveCrop) {
      window.syncLiveMarketCrop(topLiveCrop);
    }
  }
}

// Get season from date
function getSeason(dateStr) {
  const month = new Date(dateStr).getMonth() + 1;
  if ([6, 7, 8, 9, 10].includes(month)) return 'kharif';
  if ([10, 11, 12, 1, 2, 3].includes(month)) return 'rabi';
  return 'zaid';
}

// Enhanced generate recommendations function
function generateRecommendations(data) {
  console.log('Generating enhanced recommendations');
  const currentSeason = getSeason(data.currentDate);
  const planningSeason = getSeason(data.planningDate);

  // Update seasonal analysis
  const currentInfo = appData.seasons[currentSeason];
  const planningInfo = appData.seasons[planningSeason];
  const currentSeasonText = document.getElementById('currentSeasonText');
  const planningSeasonText = document.getElementById('planningSeasonText');

  if (currentSeasonText) {
    currentSeasonText.textContent = `${tr('ksp.season.' + currentSeason + 'Name', currentInfo.name)} - ${tr('ksp.season.' + currentSeason + 'Desc', currentInfo.description)}`;
  }
  if (planningSeasonText) {
    planningSeasonText.textContent = `${tr('ksp.season.' + planningSeason + 'Name', planningInfo.name)} - ${tr('ksp.season.' + planningSeason + 'Desc', planningInfo.description)}`;
  }

  // Generate crop recommendations with enhanced logic
  const suitableCrops = [];
  const fallbackCrops = [];

  Object.keys(appData.crops).forEach(cropName => {
    const crop = appData.crops[cropName];

    // Perfect match
    if (crop.seasons.includes(planningSeason) && 
        crop.soilTypes.includes(data.soilType) && 
        crop.regions.includes(data.region)) {
      suitableCrops.push({
        name: cropName.charAt(0).toUpperCase() + cropName.slice(1).replace('_', ' '),
        ...crop,
        matchType: 'perfect'
      });
    }
    // Partial match for fallback (season + soil OR season + region)
    else if (crop.seasons.includes(planningSeason) && 
             (crop.soilTypes.includes(data.soilType) || crop.regions.includes(data.region))) {
      fallbackCrops.push({
        name: cropName.charAt(0).toUpperCase() + cropName.slice(1).replace('_', ' '),
        ...crop,
        matchType: 'partial'
      });
    }
  });

  // Sort recommendations by priority
  suitableCrops.sort((a, b) => {
    // Prioritize based on yield and price
    const aValue = parseFloat(a.price.split('₹')[1].split('-')[0]) || 0;
    const bValue = parseFloat(b.price.split('₹')[1].split('-')[0]) || 0;
    return bValue - aValue; // Higher price first
  });

  // Display crop recommendations
  displayRecommendations(suitableCrops, fallbackCrops, data, planningSeason);
}

// Render recommendation cards and sync top "Highly Recommended" crop to live market
function displayRecommendations(suitableCrops, fallbackCrops, data, planningSeason) {
  const container = document.getElementById('cropRecommendations');
  if (!container) return;

  if (suitableCrops.length === 0 && fallbackCrops.length === 0) {
    container.innerHTML = `
      <div class="alert alert-warning">
        <h6>${escapeAdvisoryText(tr('ksp.noRecsTitle', 'No specific recommendations found'))}</h6>
        <p>${escapeAdvisoryText(tr('ksp.noRecsBody', 'Please consult with local agricultural extension officers or nearby agricultural universities for region-specific crop recommendations.'))}</p>
      </div>
    `;
    return;
  }

  let recommendationsHTML = '';

  // Add perfect matches first
  if (suitableCrops.length > 0) {
    recommendationsHTML += suitableCrops.map((crop, index) => {
      const status = index === 0 ? 'success' : index === 1 ? 'warning' : 'info';
      const statusText = index === 0
        ? tr('ksp.highlyRecommended', 'Highly Recommended')
        : index === 1
          ? tr('ksp.goodOption', 'Good Option')
          : tr('ksp.consider', 'Consider');

      return `
        <div class="crop-card bg-light p-4 mb-3 rounded">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h5 class="text-primary mb-0">${escapeAdvisoryText(crop.name)}</h5>
            <span class="badge bg-${status}" data-rank="${index === 0 ? 'top' : 'other'}">${escapeAdvisoryText(statusText)}</span>
          </div>
          <div class="row">
            <div class="col-md-6">
              <p><strong>${escapeAdvisoryText(tr('crops.expectedYield', 'Expected Yield'))}:</strong> ${escapeAdvisoryText(crop.yield)}</p>
              <p><strong>${escapeAdvisoryText(tr('ksp.duration', 'Duration'))}:</strong> ${escapeAdvisoryText(crop.duration)}</p>
              <p><strong>${escapeAdvisoryText(tr('ksp.waterRequirement', 'Water Requirement'))}:</strong> ${escapeAdvisoryText(crop.waterReq)}</p>
            </div>
            <div class="col-md-6">
              <p><strong>${escapeAdvisoryText(tr('crops.marketPrice', 'Market Price'))}:</strong> ${escapeAdvisoryText(crop.price)}</p>
              <p><strong>${escapeAdvisoryText(tr('ksp.sowingTime', 'Sowing Time'))}:</strong> ${escapeAdvisoryText(crop.sowing)}</p>
              <p><strong>${escapeAdvisoryText(tr('ksp.harvestTime', 'Harvest Time'))}:</strong> ${escapeAdvisoryText(crop.harvest)}</p>
            </div>
          </div>
          <div class="mt-3">
            <h6>${escapeAdvisoryText(tr('ksp.cultivationTips', 'Cultivation Tips:'))}</h6>
            <ul class="list-unstyled">
              <li>✓ ${escapeAdvisoryText(tr('ksp.tip1', 'Use quality seeds from certified dealers'))}</li>
              <li>✓ ${escapeAdvisoryText(tr('ksp.tip2', 'Apply organic manure 2-3 weeks before sowing'))}</li>
              <li>✓ ${escapeAdvisoryText(tr('ksp.tip3', 'Monitor weather conditions regularly'))}</li>
              <li>✓ ${escapeAdvisoryText(tr('ksp.tip4', 'Follow integrated pest management practices'))}</li>
            </ul>
          </div>
          <div class="live-mandi-cta-wrap">
            ${index === 0 ? `
            <a href="/mandi.html?crop=${encodeURIComponent(crop.name)}" class="btn btn--primary btn--sm live-mandi-cta">
              <i data-lucide="trending-up" class="lucide-icon"></i>
              <span>${escapeAdvisoryText(tr('ksp.checkLiveMandi', 'Check Live Mandi Price →'))}</span>
            </a>
            ` : ''}
            <a href="/index.html?scheduleCrop=${encodeURIComponent(crop.name)}#crop-schedule" class="btn btn--outline btn--sm live-schedule-cta">
              <i data-lucide="calendar-check" class="lucide-icon"></i>
              <span>${escapeAdvisoryText(tr('ksp.createSchedule', 'Create Crop Schedule →'))}</span>
            </a>
          </div>
        </div>
      `;
    }).join('');
  }

  // Add partial matches if perfect matches are limited
  if (suitableCrops.length < 3 && fallbackCrops.length > 0) {
    const additionalCrops = fallbackCrops.slice(0, 3 - suitableCrops.length);
    recommendationsHTML += `<h6 class="mt-4 mb-3">${escapeAdvisoryText(tr('ksp.alternativeOptions', 'Alternative Options:'))}</h6>`;
    recommendationsHTML += additionalCrops.map((crop, altIndex) => `
      <div class="crop-card bg-light p-4 mb-3 rounded border-warning">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h5 class="text-warning mb-0">${escapeAdvisoryText(crop.name)}</h5>
          <span class="badge bg-warning">${escapeAdvisoryText(tr('ksp.alternative', 'Alternative'))}</span>
        </div>
        <div class="row">
          <div class="col-md-6">
            <p><strong>${escapeAdvisoryText(tr('crops.expectedYield', 'Expected Yield'))}:</strong> ${escapeAdvisoryText(crop.yield)}</p>
            <p><strong>${escapeAdvisoryText(tr('ksp.duration', 'Duration'))}:</strong> ${escapeAdvisoryText(crop.duration)}</p>
            <p><strong>${escapeAdvisoryText(tr('ksp.waterRequirement', 'Water Requirement'))}:</strong> ${escapeAdvisoryText(crop.waterReq)}</p>
          </div>
          <div class="col-md-6">
            <p><strong>${escapeAdvisoryText(tr('crops.marketPrice', 'Market Price'))}:</strong> ${escapeAdvisoryText(crop.price)}</p>
            <p><strong>${escapeAdvisoryText(tr('ksp.sowingTime', 'Sowing Time'))}:</strong> ${escapeAdvisoryText(crop.sowing)}</p>
            <p><strong>${escapeAdvisoryText(tr('ksp.harvestTime', 'Harvest Time'))}:</strong> ${escapeAdvisoryText(crop.harvest)}</p>
          </div>
        </div>
        <div class="alert alert-info mt-2">
          <small><strong>${escapeAdvisoryText(tr('ksp.noteLabel', 'Note:'))}</strong> ${escapeAdvisoryText(tr('ksp.partialNote', 'This crop may have partial compatibility with your conditions. Consider consulting local experts before planting.'))}</small>
        </div>
        <div class="live-mandi-cta-wrap">
          ${suitableCrops.length === 0 && altIndex === 0 ? `
          <a href="/mandi.html?crop=${encodeURIComponent(crop.name)}" class="btn btn--primary btn--sm live-mandi-cta">
            <i data-lucide="trending-up" class="lucide-icon"></i>
            <span>${escapeAdvisoryText(tr('ksp.checkLiveMandi', 'Check Live Mandi Price →'))}</span>
          </a>
          ` : ''}
          <a href="/index.html?scheduleCrop=${encodeURIComponent(crop.name)}#crop-schedule" class="btn btn--outline btn--sm live-schedule-cta">
            <i data-lucide="calendar-check" class="lucide-icon"></i>
            <span>${escapeAdvisoryText(tr('ksp.createSchedule', 'Create Crop Schedule →'))}</span>
          </a>
        </div>
      </div>
    `).join('');
  }

  container.innerHTML = recommendationsHTML;

  // One-shot icon pass for newly rendered recommendation buttons (no MutationObserver).
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }

  // Auto-select the top "Highly Recommended" (or #1 top recommended) crop in Live Market
  let topCropName = '';
  const cards = container.querySelectorAll('.crop-card');
  for (let i = 0; i < cards.length; i++) {
    const badge = cards[i].querySelector('.badge');
    if (badge && badge.getAttribute('data-rank') === 'top') {
      const titleEl = cards[i].querySelector('h5');
      if (titleEl) {
        topCropName = titleEl.textContent.trim();
        break;
      }
    }
  }
  if (!topCropName) {
    const topCrop = (suitableCrops && suitableCrops[0]) || (fallbackCrops && fallbackCrops[0]);
    if (topCrop && topCrop.name) {
      topCropName = topCrop.name;
    }
  }
  if (topCropName && typeof window.syncLiveMarketCrop === 'function') {
    window.syncLiveMarketCrop(topCropName);
  }
}

// Show results section
function showResults() {
  const formSection = document.getElementById('formSection');
  const resultSection = document.getElementById('resultSection');

  if (formSection) formSection.style.display = 'none';
  if (resultSection) resultSection.style.display = 'block';
}

// Show form section
function showForm() {
  const formSection = document.getElementById('formSection');
  const resultSection = document.getElementById('resultSection');

  if (formSection) formSection.style.display = 'block';
  if (resultSection) resultSection.style.display = 'none';
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', initApp);

console.log('Complete Agricultural Database loaded successfully');
console.log(`Total crops available: ${Object.keys(appData.crops).length}`);
