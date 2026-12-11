/**
 * supabase-db.js — Supabase Database Management Layer
 *
 * Provides CRUD operations for the `farmers` table in Supabase,
 * linked to Auth0 users via `auth0_id` (= Auth0 `user.sub`).
 *
 * Dependencies (load before this script):
 *   1. Supabase JS v2 CDN  — sets window.supabase
 *   2. supabase-config.js  — sets window.SUPABASE_CONFIG = { url, anonKey }
 *
 * Exposes on `window.FarmerDB`:
 *   - init()                      → initializes the Supabase client
 *   - getFarmerProfile(auth0Id)   → fetch one farmer row
 *   - saveFarmerProfile(data)     → upsert (create / update)
 *   - deleteFarmerProfile(auth0Id)→ delete with confirmation
 *   - showToast(message, type)    → user-friendly notification
 */
(function () {
  'use strict';

  let supabaseClient = null;
  let lastSaveError = null;

  var COUNTRY_CODES = [
    { code: '+91', label: '🇮🇳 +91 (India)' },
    { code: '+1', label: '🇺🇸 +1 (US / Canada)' },
    { code: '+44', label: '🇬🇧 +44 (UK)' },
    { code: '+977', label: '🇳🇵 +977 (Nepal)' },
    { code: '+971', label: '🇦🇪 +971 (UAE)' },
    { code: '+966', label: '🇸🇦 +966 (Saudi Arabia)' },
    { code: '+61', label: '🇦🇺 +61 (Australia)' },
    { code: '+49', label: '🇩🇪 +49 (Germany)' },
    { code: '+65', label: '🇸🇬 +65 (Singapore)' },
    { code: '+81', label: '🇯🇵 +81 (Japan)' }
  ];

  function getLastError() {
    return lastSaveError;
  }

  /**
   * Combine countryCode + local digits into formatted `phone` and E.164 `phone_normalized`.
   * Strips non-digits and prevents duplicate country codes if pasted.
   */
  function normalizePhoneNumber(countryCode, rawDigits) {
    var codeDigits = String(countryCode || '+91').replace(/\D/g, '') || '91';
    var code = '+' + codeDigits;
    var rawStr = String(rawDigits || '').trim();
    var digits = rawStr.replace(/\D/g, '');

    if (!digits) {
      return { phone: '', phone_normalized: '', countryCode: code, digits: '' };
    }

    // Prevent duplicate country code if user pasted "+91 8840..." or "0091..."
    if (rawStr.startsWith('+') && digits.startsWith(codeDigits)) {
      digits = digits.slice(codeDigits.length);
    } else if (digits.startsWith('00' + codeDigits) && digits.length > codeDigits.length + 6) {
      digits = digits.slice(2 + codeDigits.length);
    } else if (digits.startsWith(codeDigits) && digits.length > 10 && codeDigits !== '1') {
      digits = digits.slice(codeDigits.length);
    }

    // Strip single leading trunk zero (e.g. 08840763219 -> 8840763219)
    if (digits.startsWith('0') && digits.length === 11) {
      digits = digits.slice(1);
    }

    if (!digits) {
      return { phone: '', phone_normalized: '', countryCode: code, digits: '' };
    }

    return {
      countryCode: code,
      digits: digits,
      phone_normalized: code + digits,
      phone: code + ' ' + digits
    };
  }

  /**
   * Split a stored phone string (e.g. "+91 8840763219" or "+918840763219") into { countryCode, digits }.
   */
  function parsePhoneNumber(storedPhone) {
    var raw = String(storedPhone || '').trim();
    if (!raw) {
      return { countryCode: '+91', digits: '' };
    }

    // Sort longest code first so +977 / +971 / +966 match before +91 / +1
    var sortedCodes = COUNTRY_CODES.slice().sort(function (a, b) {
      return b.code.length - a.code.length;
    });

    var compact = raw.replace(/[\s\-()]/g, '');
    if (compact.startsWith('00')) {
      compact = '+' + compact.slice(2);
    }

    for (var i = 0; i < sortedCodes.length; i++) {
      var code = sortedCodes[i].code;
      if (compact.startsWith(code)) {
        return {
          countryCode: code,
          digits: compact.slice(code.length).replace(/\D/g, '')
        };
      }
    }

    var allDigits = raw.replace(/\D/g, '');
    if (allDigits.startsWith('91') && allDigits.length === 12) {
      return { countryCode: '+91', digits: allDigits.slice(2) };
    }

    return { countryCode: '+91', digits: allDigits };
  }

  // ══════════════════════════════════════════
  // INITIALIZATION
  // ══════════════════════════════════════════

  function init() {
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      console.error('❌ Supabase JS v2 SDK not found. Ensure the Supabase CDN script loads before supabase-config.js and supabase-db.js.');
      return null;
    }

    const cfg = window.SUPABASE_CONFIG;
    if (!cfg || !cfg.url || !cfg.anonKey) {
      console.error('❌ Supabase configuration missing. Check supabase-config.js for SUPABASE_CONFIG.');
      return null;
    }

    if (supabaseClient) return supabaseClient; // already initialised

    supabaseClient = window.supabase.createClient(cfg.url, cfg.anonKey);
    console.log('✅ Supabase client initialized');
    return supabaseClient;
  }

  // ══════════════════════════════════════════
  // CRUD OPERATIONS
  // ══════════════════════════════════════════

  /**
   * Fetch a farmer profile by Auth0 ID.
   * @param {string} auth0Id  — the Auth0 `user.sub` value
   * @returns {Object|null}   — the farmer row, or null if not found
   */
  async function getFarmerProfile(auth0Id) {
    try {
      if (!supabaseClient) init();
      if (!supabaseClient) throw new Error('Supabase client not available');

      const { data, error } = await supabaseClient
        .from('farmers')
        .select('*')
        .eq('auth0_id', auth0Id)
        .maybeSingle();

      if (error) {
        if (error.code === 'PGRST116') {
          console.log('ℹ️ No farmer profile found for auth0_id:', auth0Id);
          return null;
        }
        console.error('❌ Error fetching farmer profile:', error);
        showToast('Failed to load your profile. Please try again.', 'error');
        return null;
      }

      if (data) {
        console.log('✅ Farmer profile loaded:', data.full_name);
        window.currentFarmerProfile = data;
        try { localStorage.setItem('currentFarmerProfile', JSON.stringify(data)); } catch (e) { /* ignore */ }
      } else {
        console.log('ℹ️ No farmer profile found for auth0_id:', auth0Id);
        window.currentFarmerProfile = null;
        try { localStorage.removeItem('currentFarmerProfile'); } catch (e) { /* ignore */ }
      }

      return data;
    } catch (err) {
      console.error('❌ getFarmerProfile exception:', err);
      showToast('An unexpected error occurred while loading your profile.', 'error');
      return null;
    }
  }

  /**
   * Create or update a farmer profile (upsert on `auth0_id`).
   * Automatically sets `updated_at` to the current timestamp.
   *
   * @param {Object} profileData — must include `auth0_id`; all other farmer columns optional
   * @returns {Object|null}      — the saved row, or null on failure
   */
  async function saveFarmerProfile(profileData) {
    lastSaveError = null;
    try {
      if (!supabaseClient) init();
      if (!supabaseClient) throw new Error('Supabase client not available');

      if (!profileData || !profileData.auth0_id) {
        console.error('❌ saveFarmerProfile: auth0_id is required');
        lastSaveError = 'Profile save failed — missing user identity.';
        showToast(lastSaveError, 'error');
        return null;
      }

      // Normalize phone + phone_normalized
      var phoneInfo;
      if (profileData.phoneCountryCode) {
        phoneInfo = normalizePhoneNumber(profileData.phoneCountryCode, profileData.phone);
      } else {
        var parsedPhone = parsePhoneNumber(profileData.phone);
        phoneInfo = normalizePhoneNumber(parsedPhone.countryCode, parsedPhone.digits);
      }

      // Enforce one mobile number per account before saving
      if (phoneInfo.phone_normalized) {
        const { data: existingOwners, error: lookupError } = await supabaseClient
          .from('farmers')
          .select('id, auth0_id, email')
          .eq('phone_normalized', phoneInfo.phone_normalized)
          .limit(5);

        if (lookupError) {
          console.error('❌ Error checking phone uniqueness:', lookupError);
        } else if (Array.isArray(existingOwners) && existingOwners.length > 0) {
          var normalizedEmail = (profileData.email || '').trim().toLowerCase();
          var ownedByAnother = existingOwners.some(function (row) {
            if (profileData.auth0_id && row.auth0_id) {
              return row.auth0_id !== profileData.auth0_id;
            }
            if (normalizedEmail) {
              return (row.email || '').trim().toLowerCase() !== normalizedEmail;
            }
            return true;
          });

          if (ownedByAnother) {
            lastSaveError = 'This mobile number is already connected to an account.';
            console.warn('⚠️ Duplicate phone blocked:', phoneInfo.phone_normalized);
            showToast(lastSaveError, 'error');
            return null;
          }
        }
      }

      // Stamp updated_at and normalize optional fields (excluding transient phoneCountryCode)
      const payload = Object.assign({}, profileData, {
        phone: phoneInfo.phone || null,
        phone_normalized: phoneInfo.phone_normalized || null,
        region: profileData.region || null,
        water_availability: profileData.water_availability || null,
        farming_experience: profileData.farming_experience || null,
        updated_at: new Date().toISOString()
      });
      delete payload.phoneCountryCode;

      const { data, error } = await supabaseClient
        .from('farmers')
        .upsert(payload, { onConflict: 'auth0_id' })
        .select()
        .single();

      if (error) {
        console.error('❌ Error saving farmer profile:', error);
        if (error.code === '23505' || String(error.message || '').indexOf('23505') !== -1) {
          lastSaveError = 'This mobile number is already connected to an account.';
          showToast(lastSaveError, 'error');
          return null;
        }
        lastSaveError = 'Failed to save your profile. Please try again.';
        showToast(lastSaveError, 'error');
        return null;
      }

      console.log('✅ Farmer profile saved successfully:', data.full_name);
      window.currentFarmerProfile = data;
      try { localStorage.setItem('currentFarmerProfile', JSON.stringify(data)); } catch (e) { /* ignore */ }
      showToast('Profile saved successfully! 🌾', 'success');
      return data;
    } catch (err) {
      console.error('❌ saveFarmerProfile exception:', err);
      lastSaveError = 'An unexpected error occurred while saving your profile.';
      showToast(lastSaveError, 'error');
      return null;
    }
  }

  /**
   * Delete a farmer profile after user confirmation.
   * @param {string} auth0Id
   * @returns {boolean} true if deleted
   */
  async function deleteFarmerProfile(auth0Id) {
    try {
      if (!supabaseClient) init();
      if (!supabaseClient) throw new Error('Supabase client not available');

      const confirmed = window.confirm(
        'Are you sure you want to delete your farmer profile?\n\nThis action cannot be undone and all your farm data will be permanently removed.'
      );

      if (!confirmed) {
        console.log('ℹ️ Profile deletion cancelled by user');
        showToast('Profile deletion cancelled.', 'info');
        return false;
      }

      const { error } = await supabaseClient
        .from('farmers')
        .delete()
        .eq('auth0_id', auth0Id);

      if (error) {
        console.error('❌ Error deleting farmer profile:', error);
        showToast('Failed to delete your profile. Please try again.', 'error');
        return false;
      }

      console.log('✅ Farmer profile deleted for auth0_id:', auth0Id);
      window.currentFarmerProfile = null;
      try { localStorage.removeItem('currentFarmerProfile'); } catch (e) { /* ignore */ }
      showToast('Your profile has been deleted.', 'success');
      return true;
    } catch (err) {
      console.error('❌ deleteFarmerProfile exception:', err);
      showToast('An unexpected error occurred while deleting your profile.', 'error');
      return false;
    }
  }

  // Clean default user/farmer SVG avatar (used when avatar_url is not set)
  var DEFAULT_AVATAR =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 128 128'%3E" +
    "%3Ccircle cx='64' cy='64' r='64' fill='%23e6f4ea'/%3E" +
    "%3Ccircle cx='64' cy='46' r='22' fill='%232d7a3a'/%3E" +
    "%3Cpath d='M24 114c0-22.1 17.9-38 40-38s40 15.9 40 38' fill='%232d7a3a'/%3E" +
    "%3C/svg%3E";

  window.DEFAULT_FARMER_AVATAR = DEFAULT_AVATAR;

  // ══════════════════════════════════════════
  // IMAGE COMPRESSION HELPER
  // ══════════════════════════════════════════

  /**
   * Resize and compress an image File client-side using HTML5 Canvas.
   * @param {File} file
   * @param {number} [maxSize=200]
   * @param {number} [quality=0.7]
   * @returns {Promise<string>} Base64 JPEG Data URL
   */
  function resizeImageToDataUrl(file, maxSize, quality) {
    maxSize = maxSize || 200;
    quality = quality != null ? quality : 0.7;

    return new Promise(function (resolve, reject) {
      if (!file || !file.type || file.type.indexOf('image/') !== 0) {
        reject(new Error('Please select a valid image file.'));
        return;
      }

      var reader = new FileReader();
      reader.onload = function (event) {
        var img = new Image();
        img.onload = function () {
          var width = img.width;
          var height = img.height;
          var scale = Math.min(maxSize / width, maxSize / height, 1);
          var targetWidth = Math.max(1, Math.round(width * scale));
          var targetHeight = Math.max(1, Math.round(height * scale));

          var canvas = document.createElement('canvas');
          canvas.width = targetWidth;
          canvas.height = targetHeight;

          var ctx = canvas.getContext('2d');
          // Fill white background so transparent PNGs convert cleanly to JPEG
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, targetWidth, targetHeight);
          ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

          var dataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(dataUrl);
        };
        img.onerror = function () {
          reject(new Error('Could not decode the selected image.'));
        };
        img.src = event.target.result;
      };
      reader.onerror = function () {
        reject(new Error('Could not read the selected file.'));
      };
      reader.readAsDataURL(file);
    });
  }

  // ══════════════════════════════════════════
  // TOAST NOTIFICATION SYSTEM
  // ══════════════════════════════════════════

  function showToast(message, type) {
    type = type || 'info';

    // Remove any existing toast
    var existing = document.getElementById('farmer-toast');
    if (existing) existing.remove();

    var toast = document.createElement('div');
    toast.id = 'farmer-toast';
    toast.className = 'farmer-toast farmer-toast--' + type;

    var icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };

    var iconSpan = document.createElement('span');
    iconSpan.className = 'farmer-toast__icon';
    iconSpan.textContent = icons[type] || 'ℹ️';

    var msgSpan = document.createElement('span');
    msgSpan.className = 'farmer-toast__message';
    msgSpan.textContent = message;

    var closeBtn = document.createElement('button');
    closeBtn.className = 'farmer-toast__close';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.innerHTML = '&times;';

    toast.appendChild(iconSpan);
    toast.appendChild(msgSpan);
    toast.appendChild(closeBtn);

    document.body.appendChild(toast);

    // Wire close button
    closeBtn.addEventListener('click', function () {
      toast.classList.add('farmer-toast--hiding');
      setTimeout(function () { toast.remove(); }, 300);
    });

    // Trigger entrance animation
    requestAnimationFrame(function () {
      toast.classList.add('farmer-toast--visible');
    });

    // Auto-dismiss after 5 seconds
    setTimeout(function () {
      if (toast.parentNode) {
        toast.classList.add('farmer-toast--hiding');
        setTimeout(function () { toast.remove(); }, 300);
      }
    }, 5000);
  }

  // ══════════════════════════════════════════
  // PROFILE COMPLETENESS CHECK
  // ══════════════════════════════════════════

  var REQUIRED_PROFILE_FIELDS = [
    { key: 'full_name', label: 'Full Name' },
    { key: 'phone', label: 'Phone' },
    { key: 'state', label: 'State' },
    { key: 'district', label: 'District' },
    { key: 'village', label: 'Village' },
    { key: 'land_size_acres', label: 'Land Size (acres)' },
    { key: 'soil_type', label: 'Soil Type' },
    { key: 'primary_crops', label: 'Primary Crops' },
    { key: 'region', label: 'Region' },
    { key: 'water_availability', label: 'Water Availability' },
    { key: 'farming_experience', label: 'Farming Experience' }
  ];

  function getProfileCompleteness(profile) {
    if (!profile) {
      return {
        isComplete: false,
        missingKeys: REQUIRED_PROFILE_FIELDS.map(function (f) { return f.key; }),
        missingFields: REQUIRED_PROFILE_FIELDS.map(function (f) { return f.label; })
      };
    }

    var missingKeys = [];
    var missingFields = [];

    REQUIRED_PROFILE_FIELDS.forEach(function (field) {
      var val = profile[field.key];
      var isEmpty = val === null || val === undefined || String(val).trim() === '';
      if (!isEmpty && field.key === 'land_size_acres') {
        var num = Number(val);
        if (isNaN(num) || num <= 0) {
          isEmpty = true;
        }
      }
      if (isEmpty) {
        missingKeys.push(field.key);
        missingFields.push(field.label);
      }
    });

    return {
      isComplete: missingFields.length === 0,
      missingKeys: missingKeys,
      missingFields: missingFields
    };
  }

  // ══════════════════════════════════════════
  // CROP SCHEDULE CRUD (farmer_crops & crop_schedule_tasks)
  // ══════════════════════════════════════════

  function scheduleCacheKey(auth0Id) {
    return 'agritech_crop_schedules::' + String(auth0Id || 'guest');
  }

  function readScheduleCache(auth0Id) {
    try {
      var raw = localStorage.getItem(scheduleCacheKey(auth0Id));
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function writeScheduleCache(auth0Id, plans) {
    try {
      localStorage.setItem(scheduleCacheKey(auth0Id), JSON.stringify(Array.isArray(plans) ? plans : []));
    } catch (e) { /* ignore */ }
  }

  function isSchemaMissingError(error) {
    if (!error) return false;
    var code = String(error.code || '');
    var msg = String(error.message || '').toLowerCase();
    return code === 'PGRST205' || code === '42P01' || msg.indexOf('does not exist') !== -1 || msg.indexOf('could not find the table') !== -1;
  }

  async function getCropSchedules(auth0Id) {
    if (!auth0Id) {
      return { plans: readScheduleCache('guest'), fromLocalFallback: true, schemaMissing: false };
    }
    try {
      if (!supabaseClient) init();
      if (!supabaseClient) throw new Error('Supabase client not available');

      const { data: crops, error: cropsErr } = await supabaseClient
        .from('farmer_crops')
        .select('*')
        .eq('auth0_id', auth0Id)
        .order('created_at', { ascending: false });

      if (cropsErr) {
        if (isSchemaMissingError(cropsErr)) {
          console.warn('⚠️ farmer_crops table not found in Supabase; using local cache fallback.');
          return { plans: readScheduleCache(auth0Id), fromLocalFallback: true, schemaMissing: true };
        }
        throw cropsErr;
      }

      const cropList = Array.isArray(crops) ? crops : [];
      if (!cropList.length) {
        writeScheduleCache(auth0Id, []);
        return { plans: [], fromLocalFallback: false, schemaMissing: false };
      }

      const cropIds = cropList.map(function (c) { return c.id; });
      const { data: tasks, error: tasksErr } = await supabaseClient
        .from('crop_schedule_tasks')
        .select('*')
        .in('crop_id', cropIds)
        .order('due_date', { ascending: true })
        .order('sort_order', { ascending: true });

      if (tasksErr) {
        if (isSchemaMissingError(tasksErr)) {
          return { plans: readScheduleCache(auth0Id), fromLocalFallback: true, schemaMissing: true };
        }
        throw tasksErr;
      }

      const byCrop = {};
      (tasks || []).forEach(function (t) {
        if (!byCrop[t.crop_id]) byCrop[t.crop_id] = [];
        byCrop[t.crop_id].push(t);
      });

      const plans = cropList.map(function (c) {
        return Object.assign({}, c, { tasks: byCrop[c.id] || [] });
      });

      writeScheduleCache(auth0Id, plans);
      return { plans: plans, fromLocalFallback: false, schemaMissing: false };
    } catch (err) {
      console.error('❌ getCropSchedules exception:', err);
      return { plans: readScheduleCache(auth0Id), fromLocalFallback: true, schemaMissing: false, error: err };
    }
  }

  async function createCropSchedule(auth0Id, cropData, taskList) {
    var nowIso = new Date().toISOString();
    var localCropId = 'local_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    var normalizedTasks = (Array.isArray(taskList) ? taskList : []).map(function (t, idx) {
      return {
        stage: t.stage || '',
        category: t.category || 'soil_prep',
        title: t.title || 'Farm Task',
        days_from_sowing: Number.isFinite(Number(t.days_from_sowing)) ? Math.round(Number(t.days_from_sowing)) : idx * 7,
        due_date: t.due_date || cropData.sowing_date,
        instructions: t.instructions || '',
        efficiency_tip: t.efficiency_tip || '',
        is_irrigation: Boolean(t.is_irrigation || t.category === 'irrigation'),
        is_completed: false,
        completed_at: null,
        sort_order: idx
      };
    });

    if (!auth0Id) {
      var guestPlan = Object.assign({
        id: localCropId,
        auth0_id: 'guest',
        status: 'active',
        created_at: nowIso,
        updated_at: nowIso
      }, cropData, {
        tasks: normalizedTasks.map(function (t, idx) {
          return Object.assign({ id: localCropId + '_t' + idx, crop_id: localCropId, auth0_id: 'guest' }, t);
        })
      });
      var existingGuest = readScheduleCache('guest');
      existingGuest.unshift(guestPlan);
      writeScheduleCache('guest', existingGuest);
      return { plan: guestPlan, fromLocalFallback: true, schemaMissing: false };
    }

    try {
      if (!supabaseClient) init();
      if (!supabaseClient) throw new Error('Supabase client not available');

      var cropPayload = {
        auth0_id: auth0Id,
        crop_name: cropData.crop_name,
        sowing_date: cropData.sowing_date,
        state: cropData.state || null,
        district: cropData.district || null,
        soil_type: cropData.soil_type || null,
        farm_area: cropData.farm_area != null && cropData.farm_area !== '' ? Number(cropData.farm_area) : null,
        area_unit: cropData.area_unit || 'acres',
        irrigation_method: cropData.irrigation_method || null,
        summary: cropData.summary || null,
        expected_harvest_date: cropData.expected_harvest_date || null,
        language: cropData.language || 'en',
        status: 'active',
        updated_at: nowIso
      };

      const { data: insertedCrop, error: cropErr } = await supabaseClient
        .from('farmer_crops')
        .insert(cropPayload)
        .select()
        .single();

      if (cropErr) {
        if (isSchemaMissingError(cropErr)) {
          var localPlan = Object.assign({ id: localCropId, created_at: nowIso }, cropPayload, {
            tasks: normalizedTasks.map(function (t, idx) {
              return Object.assign({ id: localCropId + '_t' + idx, crop_id: localCropId, auth0_id: auth0Id }, t);
            })
          });
          var existingLocal = readScheduleCache(auth0Id);
          existingLocal.unshift(localPlan);
          writeScheduleCache(auth0Id, existingLocal);
          return { plan: localPlan, fromLocalFallback: true, schemaMissing: true };
        }
        throw cropErr;
      }

      var taskPayloads = normalizedTasks.map(function (t) {
        return Object.assign({ crop_id: insertedCrop.id, auth0_id: auth0Id }, t);
      });

      let insertedTasks = [];
      if (taskPayloads.length) {
        const { data: tData, error: tErr } = await supabaseClient
          .from('crop_schedule_tasks')
          .insert(taskPayloads)
          .select();
        if (tErr) throw tErr;
        insertedTasks = Array.isArray(tData) ? tData : [];
      }

      insertedTasks.sort(function (a, b) {
        return (a.sort_order || 0) - (b.sort_order || 0);
      });

      var savedPlan = Object.assign({}, insertedCrop, { tasks: insertedTasks });
      var cached = readScheduleCache(auth0Id);
      cached.unshift(savedPlan);
      writeScheduleCache(auth0Id, cached);
      return { plan: savedPlan, fromLocalFallback: false, schemaMissing: false };
    } catch (err) {
      console.error('❌ createCropSchedule exception:', err);
      var fallbackPlan = Object.assign({
        id: localCropId,
        auth0_id: auth0Id,
        status: 'active',
        created_at: nowIso,
        updated_at: nowIso
      }, cropData, {
        tasks: normalizedTasks.map(function (t, idx) {
          return Object.assign({ id: localCropId + '_t' + idx, crop_id: localCropId, auth0_id: auth0Id }, t);
        })
      });
      var existing = readScheduleCache(auth0Id);
      existing.unshift(fallbackPlan);
      writeScheduleCache(auth0Id, existing);
      return { plan: fallbackPlan, fromLocalFallback: true, schemaMissing: false, error: err };
    }
  }

  async function toggleCropScheduleTask(taskId, cropId, auth0Id, isCompleted) {
    var key = auth0Id || 'guest';
    var completedAt = isCompleted ? new Date().toISOString() : null;

    var plans = readScheduleCache(key);
    plans.forEach(function (plan) {
      if (cropId && plan.id !== cropId) return;
      (plan.tasks || []).forEach(function (t) {
        if (t.id === taskId) {
          t.is_completed = Boolean(isCompleted);
          t.completed_at = completedAt;
        }
      });
    });
    writeScheduleCache(key, plans);

    if (!auth0Id || String(taskId).indexOf('local_') === 0) {
      return { ok: true, fromLocalFallback: true };
    }

    try {
      if (!supabaseClient) init();
      if (!supabaseClient) throw new Error('Supabase client not available');

      const { error } = await supabaseClient
        .from('crop_schedule_tasks')
        .update({ is_completed: Boolean(isCompleted), completed_at: completedAt })
        .eq('id', taskId)
        .eq('auth0_id', auth0Id);

      if (error) {
        if (isSchemaMissingError(error)) {
          return { ok: true, fromLocalFallback: true, schemaMissing: true };
        }
        throw error;
      }
      return { ok: true, fromLocalFallback: false };
    } catch (err) {
      console.error('❌ toggleCropScheduleTask exception:', err);
      return { ok: false, error: err };
    }
  }

  async function deleteCropSchedule(cropId, auth0Id) {
    var key = auth0Id || 'guest';
    var plans = readScheduleCache(key).filter(function (p) { return p.id !== cropId; });
    writeScheduleCache(key, plans);

    if (!auth0Id || String(cropId).indexOf('local_') === 0) {
      return { ok: true, fromLocalFallback: true };
    }

    try {
      if (!supabaseClient) init();
      if (!supabaseClient) throw new Error('Supabase client not available');

      await supabaseClient
        .from('crop_schedule_tasks')
        .delete()
        .eq('crop_id', cropId)
        .eq('auth0_id', auth0Id);

      const { error } = await supabaseClient
        .from('farmer_crops')
        .delete()
        .eq('id', cropId)
        .eq('auth0_id', auth0Id);

      if (error && !isSchemaMissingError(error)) throw error;
      return { ok: true, fromLocalFallback: false };
    } catch (err) {
      console.error('❌ deleteCropSchedule exception:', err);
      return { ok: false, error: err };
    }
  }

  // ══════════════════════════════════════════
  // PUBLIC API
  // ══════════════════════════════════════════

  window.FarmerDB = {
    DEFAULT_AVATAR: DEFAULT_AVATAR,
    COUNTRY_CODES: COUNTRY_CODES,
    init: init,
    getFarmerProfile: getFarmerProfile,
    saveFarmerProfile: saveFarmerProfile,
    deleteFarmerProfile: deleteFarmerProfile,
    getProfileCompleteness: getProfileCompleteness,
    normalizePhoneNumber: normalizePhoneNumber,
    parsePhoneNumber: parsePhoneNumber,
    getLastError: getLastError,
    resizeImageToDataUrl: resizeImageToDataUrl,
    showToast: showToast,
    getCropSchedules: getCropSchedules,
    createCropSchedule: createCropSchedule,
    toggleCropScheduleTask: toggleCropScheduleTask,
    deleteCropSchedule: deleteCropSchedule
  };

})();
