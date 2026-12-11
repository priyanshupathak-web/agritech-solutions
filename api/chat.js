/**
 * POST /api/chat — server-side proxy to Groq.
 *
 * The Groq API key never reaches the browser. It is read from
 * process.env.GROQ_API_KEY, which the host injects at runtime.
 *
 * On Vercel: Project Settings -> Environment Variables -> add
 *   GROQ_API_KEY = <your key>        (Production, Preview, Development)
 * Optional:
 *   ALLOWED_ORIGINS = https://your-site.vercel.app,http://localhost:5500
 * Leave ALLOWED_ORIGINS unset to accept calls from any origin.
 *
 * ⚠️ CORS is wide open (Access-Control-Allow-Origin: *). That lets a local
 * Live Server on :5500 call the deployed function, but it also means any page
 * anywhere can spend this key's quota. Set ALLOWED_ORIGINS in production.
 *
 * Mirrored locally by dev_server.py for dev without Node installed.
 */

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

// Model routing. The Kisan Sathi chatbot stays on CHAT_MODEL so its daily
// quota is never spent on Farmer Advisory generation; advisory requests use
// ADVISORY_MODEL, which has its own separate daily bucket; disease_vision uses
// OpenRouter primary ("openrouter/free") with Groq vision fallback.
const CHAT_MODEL = 'openai/gpt-oss-20b';
const REASONING_MODEL = 'openai/gpt-oss-120b';
const ADVISORY_MODEL = 'llama-3.1-8b-instant';
const OPENROUTER_VISION_MODEL = 'openrouter/free';
const GROQ_VISION_MODEL = 'qwen/qwen3.8-27b';
const CHAT_MODELS = new Set([CHAT_MODEL, REASONING_MODEL]);
const DEFAULT_MODEL = CHAT_MODEL;
const ALLOWED_ROLES = new Set(['system', 'user', 'assistant']);
const MAX_MESSAGES = 40;
const MAX_TOTAL_CHARS = 24000;
const MAX_TOKENS = 1000;
const MAX_ADVISORY_TOKENS = 1400;
const MAX_SCHEDULE_TOKENS = 2600;
const MAX_VISION_TOKENS = 1400;
const MAX_IMAGE_DATA_URL_CHARS = 4 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 30000;
const OPENROUTER_REFERER = 'https://as1-mu.vercel.app';
const OPENROUTER_TITLE = 'AgriTech Solutions - Kisan Sathi';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://as1-navy.vercel.app',
  'https://as1-mu.vercel.app',
  'http://127.0.0.1:5500',
  'http://localhost:5500',
  'http://127.0.0.1:8000',
  'http://localhost:8000'
];

function getAllowedOriginList() {
  const configured = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return configured;
}

/** CORS headers, applied to every response including errors. */
function applyCors(res, req) {
  const origin = req && req.headers ? String(req.headers.origin || '').trim() : '';
  const configured = getAllowedOriginList();
  if (configured.length) {
    const allowedSet = new Set([...DEFAULT_ALLOWED_ORIGINS, ...configured]);
    if (origin && allowedSet.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else {
      res.setHeader('Access-Control-Allow-Origin', configured[0]);
      res.setHeader('Vary', 'Origin');
    }
  } else if (origin && DEFAULT_ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
}

function send(res, status, payload, req) {
  const body = JSON.stringify(payload);
  applyCors(res, req);
  res.status(status);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.send(body);
}

/**
 * Pick the model for this request.
 *
 *   mode: 'advisory' -> ADVISORY_MODEL (separate quota bucket)
 *   mode: 'crop_schedule' -> ADVISORY_MODEL (structured stage schedule JSON)
 *   mode absent/'chat' -> a chat model from CHAT_MODELS (default CHAT_MODEL)
 *
 * Advisory callers cannot reach the chat models and vice versa, so a busy
 * advisory page can never drain the chatbot's quota.
 * Returns null for an unrecognised mode.
 */
function resolveModel(body) {
  const mode = typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : '';
  if (mode === 'advisory') return { model: ADVISORY_MODEL, mode: 'advisory' };
  if (mode === 'crop_schedule') return { model: ADVISORY_MODEL, mode: 'crop_schedule' };
  if (mode === 'disease_vision') return { model: OPENROUTER_VISION_MODEL, mode: 'disease_vision' };
  if (mode && mode !== 'chat') return null;
  return {
    model: CHAT_MODELS.has(body.model) ? body.model : DEFAULT_MODEL,
    mode: 'chat'
  };
}

/**
 * Response-language labels for the ten supported Indian languages.
 *
 * Clients send a short code ('mr') or a name ('Marathi'); both resolve here.
 * The script hint matters: without it the model will happily answer Marathi in
 * Latin letters.
 */
const LANGUAGE_LABELS = {
  en: 'English',
  hi: 'Hindi (Devanagari script)',
  mr: 'Marathi (Devanagari script)',
  bn: 'Bengali (Bengali script)',
  pa: 'Punjabi (Gurmukhi script)',
  gu: 'Gujarati (Gujarati script)',
  ta: 'Tamil (Tamil script)',
  te: 'Telugu (Telugu script)',
  kn: 'Kannada (Kannada script)',
  ur: 'Urdu (Arabic Nastaliq script)'
};

const LANGUAGE_ALIASES = {
  english: 'en', hindi: 'hi', marathi: 'mr', bengali: 'bn', punjabi: 'pa',
  gujarati: 'gu', tamil: 'ta', telugu: 'te', kannada: 'kn', urdu: 'ur'
};

/** Any accepted spelling -> label, defaulting to English. */
function resolveLanguageLabel(value) {
  // Drop a "(script)" suffix first, so this is idempotent over its own output:
  // "Hindi (Devanagari script)" resolves back to itself.
  const raw = String(value == null ? '' : value).split('(')[0].trim().toLowerCase();
  if (!raw) return LANGUAGE_LABELS.en;
  const base = raw.split(/[-_]/)[0];
  const code = LANGUAGE_LABELS[raw] ? raw
    : (LANGUAGE_ALIASES[raw] || (LANGUAGE_LABELS[base] ? base : ''));
  return LANGUAGE_LABELS[code] || LANGUAGE_LABELS.en;
}

function badRequest(res, status, message, req) {
  return send(res, status, { error: { message } }, req);
}

const VALID_SCHEDULE_CATEGORIES = new Set([
  'soil_prep',
  'irrigation',
  'fertilizer',
  'pest_care',
  'harvest'
]);

function addDaysIso(baseDateStr, daysOffset) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(baseDateStr || '').trim());
  const base = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    : new Date();
  const offset = Number.isFinite(Number(daysOffset)) ? Math.round(Number(daysOffset)) : 0;
  base.setUTCDate(base.getUTCDate() + offset);
  return base.toISOString().slice(0, 10);
}

function extractJsonObject(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return null;
  const cleaned = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    const arrStart = cleaned.indexOf('[');
    const arrEnd = cleaned.lastIndexOf(']');
    if (arrStart !== -1 && arrEnd > arrStart) {
      try {
        const arr = JSON.parse(cleaned.slice(arrStart, arrEnd + 1));
        return Array.isArray(arr) ? { tasks: arr } : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function normalizeScheduleCategory(rawCat, isIrrigation, titleText) {
  const cat = String(rawCat || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (VALID_SCHEDULE_CATEGORIES.has(cat)) return cat;
  if (isIrrigation || /irrigat|water|drip|furrow|moisture/.test(cat + ' ' + titleText)) return 'irrigation';
  if (/manure|fym|compost|soil|prep|plough|tillage|basal_organic/.test(cat + ' ' + titleText)) return 'soil_prep';
  if (/fert|npk|urea|dap|potash|top_dress|zinc|nutrient/.test(cat + ' ' + titleText)) return 'fertilizer';
  if (/pest|neem|spray|fung|insect|weed|disease/.test(cat + ' ' + titleText)) return 'pest_care';
  if (/harvest|post_harvest|thresh|storage|curing/.test(cat + ' ' + titleText)) return 'harvest';
  return 'soil_prep';
}

function normalizeSchedulePayload(parsed, sowingDate) {
  const rawTasks = Array.isArray(parsed)
    ? parsed
    : (parsed && Array.isArray(parsed.tasks) ? parsed.tasks : []);
  const tasks = [];
  for (let i = 0; i < rawTasks.length; i++) {
    const t = rawTasks[i];
    if (!t || typeof t !== 'object') continue;
    const title = String(t.title || '').trim();
    const instructions = String(t.instructions || '').trim();
    if (!title || !instructions) continue;
    const days = Number.isFinite(Number(t.days_from_sowing))
      ? Math.max(-21, Math.min(365, Math.round(Number(t.days_from_sowing))))
      : i * 10;
    const dueDate = addDaysIso(sowingDate, days);
    const isIrr = Boolean(t.is_irrigation) || String(t.category || '').toLowerCase() === 'irrigation';
    const category = normalizeScheduleCategory(t.category, isIrr, title.toLowerCase());
    tasks.push({
      stage: String(t.stage || '').trim() || category,
      category,
      title: title.slice(0, 140),
      days_from_sowing: days,
      due_date: dueDate,
      instructions: instructions.slice(0, 600),
      efficiency_tip: String(t.efficiency_tip || '').trim().slice(0, 320),
      is_irrigation: category === 'irrigation' || isIrr
    });
  }
  tasks.sort((a, b) => a.days_from_sowing - b.days_from_sowing);
  const lastDay = tasks.length ? Math.max(60, tasks[tasks.length - 1].days_from_sowing) : 120;
  const expectedHarvest = (parsed && typeof parsed.expected_harvest_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.expected_harvest_date))
    ? parsed.expected_harvest_date
    : addDaysIso(sowingDate, lastDay);
  const summary = parsed && typeof parsed.summary === 'string' ? parsed.summary.trim() : '';
  return { tasks, expected_harvest_date: expectedHarvest, summary };
}

function buildCropScheduleMessages(scheduleInput, language) {
  const langLabel = resolveLanguageLabel(language);
  const cropName = String(scheduleInput.cropName || 'Wheat').trim().slice(0, 80);
  const sowingDate = /^\d{4}-\d{2}-\d{2}$/.test(String(scheduleInput.sowingDate || '').trim())
    ? String(scheduleInput.sowingDate).trim()
    : new Date().toISOString().slice(0, 10);
  const state = String(scheduleInput.state || 'Uttar Pradesh').trim().slice(0, 80);
  const district = String(scheduleInput.district || '').trim().slice(0, 80);
  const soilType = String(scheduleInput.soilType || 'Alluvial Loamy').trim().slice(0, 80);
  const farmArea = scheduleInput.farmArea != null && scheduleInput.farmArea !== '' ? String(scheduleInput.farmArea).trim() : '1';
  const areaUnit = String(scheduleInput.areaUnit || 'acres').trim().slice(0, 20);
  const irrigationMethod = String(scheduleInput.irrigationMethod || 'Canal / Borewell').trim().slice(0, 60);

  const systemPrompt =
    'You are a senior Indian ICAR/KVK agronomist creating a practical, date-specific crop management schedule for a smallholder Indian farmer. ' +
    `Write all natural-language fields ("stage", "title", "instructions", "efficiency_tip", "summary") strictly in ${langLabel}. ` +
    'Keep chemical/NPK/crop terms clear and recognizable (include NPK ratios or active ingredients alongside local script when helpful). ' +
    'Respond ONLY with valid JSON (no markdown fences, no commentary) using this exact schema:\n' +
    '{\n' +
    '  "expected_harvest_date": "YYYY-MM-DD",\n' +
    '  "summary": "1-2 sentence agronomic overview tailored to soil, region and irrigation method",\n' +
    '  "tasks": [\n' +
    '    {\n' +
    '      "stage": "string (e.g. Soil Preparation, Sowing & Basal, Vegetative, Flowering, Grain Filling, Harvest)",\n' +
    '      "category": "soil_prep | irrigation | fertilizer | pest_care | harvest",\n' +
    '      "title": "concise action title",\n' +
    '      "days_from_sowing": integer (-7 to 180),\n' +
    '      "due_date": "YYYY-MM-DD",\n' +
    '      "instructions": "exact quantity/dosage scaled to the farm area and actionable steps",\n' +
    '      "efficiency_tip": "water-saving, organic/neem-first, or cost-saving tip",\n' +
    '      "is_irrigation": boolean\n' +
    '    }\n' +
    '  ]\n' +
    '}\n' +
    'Generate 10 to 13 well-spaced dated tasks from pre-sowing (-7 to 0 days) through harvest covering ALL FIVE categories:\n' +
    '1. soil_prep: Manure & Soil Prep (FYM / vermicompost / green manure timing & exact quantity)\n' +
    '2. irrigation: Irrigation Schedule (critical growth stages; adapt frequency for Drip / Sprinkler / Rainfed / Canal-Borewell + water-saving alternate-furrow or mulching tips)\n' +
    '3. fertilizer: Fertilizer Schedule (basal NPK + split top-dressing doses scaled to the farm area)\n' +
    '4. pest_care: Pest & Preventive Care (organic neem/biocontrol first, targeted fungicide/pesticide thresholds only when needed)\n' +
    '5. harvest: Harvest & Post-Harvest Window (maturity signs, moisture/drying, safe storage).';

  const userPrompt =
    `Crop: ${cropName}\n` +
    `Sowing Date: ${sowingDate}\n` +
    `Location: ${district ? district + ', ' : ''}${state}, India\n` +
    `Soil Type: ${soilType}\n` +
    `Farm Area: ${farmArea} ${areaUnit}\n` +
    `Irrigation Method: ${irrigationMethod}\n` +
    `Target Language: ${langLabel}`;

  return {
    sowingDate,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ]
  };
}

async function handleCropSchedule(req, res, body) {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  if (!apiKey) {
    return badRequest(res, 503, 'AI service is not configured on the server yet.', req);
  }

  let messages = null;
  let sowingDate = new Date().toISOString().slice(0, 10);

  if (body.scheduleInput && typeof body.scheduleInput === 'object') {
    const built = buildCropScheduleMessages(body.scheduleInput, body.language);
    messages = built.messages;
    sowingDate = built.sowingDate;
  } else if (Array.isArray(body.messages) && body.messages.length > 0) {
    messages = body.messages
      .filter((m) => m && ALLOWED_ROLES.has(m.role) && typeof m.content === 'string' && m.content.trim())
      .map((m) => ({ role: m.role, content: m.content }));
    if (body.sowingDate && /^\d{4}-\d{2}-\d{2}$/.test(String(body.sowingDate).trim())) {
      sowingDate = String(body.sowingDate).trim();
    }
    const languageLabel = resolveLanguageLabel(body.language);
    if (languageLabel !== LANGUAGE_LABELS.en && messages.length < MAX_MESSAGES) {
      messages.unshift({
        role: 'system',
        content: `Reply only in ${languageLabel} with valid JSON.`
      });
    }
  } else {
    return badRequest(res, 400, 'Request must include "scheduleInput" or non-empty "messages".', req);
  }

  try {
    const upstream = await fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: ADVISORY_MODEL,
        messages,
        temperature: 0.35,
        max_tokens: MAX_SCHEDULE_TOKENS,
        top_p: 0.9
      }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
    });

    const data = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      const detail = data && data.error ? data.error.message : null;
      console.error('Groq crop_schedule error', upstream.status, detail || '');
      return badRequest(res, upstream.status, detail || `AI service error ${upstream.status}`, req);
    }

    const rawContent = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    const parsed = extractJsonObject(rawContent);
    if (!parsed) {
      return badRequest(res, 502, 'AI returned an unreadable crop schedule format. Please try again.', req);
    }

    const normalized = normalizeSchedulePayload(parsed, sowingDate);
    if (!normalized.tasks.length) {
      return badRequest(res, 502, 'AI could not generate schedule tasks. Please try again.', req);
    }

    return send(res, 200, {
      mode: 'crop_schedule',
      model: ADVISORY_MODEL,
      language: resolveLanguageLabel(body.language),
      expected_harvest_date: normalized.expected_harvest_date,
      summary: normalized.summary,
      tasks: normalized.tasks,
      choices: data && data.choices ? data.choices : []
    }, req);
  } catch (err) {
    const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
    console.error('Crop schedule proxy failure:', err && err.message);
    return badRequest(
      res,
      timedOut ? 504 : 502,
      timedOut ? 'The AI service timed out. Please try again.' : 'Could not reach the AI service.',
      req
    );
  }
}

function buildDiseaseVisionMessages({ imageDataUrl, cropName, symptoms, language }) {
  const langLabel = resolveLanguageLabel(language);
  const cropText = typeof cropName === 'string' && cropName.trim() ? cropName.trim() : 'Not specified (identify from photo if clear)';
  const symptomsText = typeof symptoms === 'string' && symptoms.trim() ? symptoms.trim() : 'Not specified (inspect visible signs from photo)';

  const systemPrompt =
    'You are an expert Indian agricultural plant pathologist and agronomist assisting farmers. ' +
    'Inspect the uploaded crop/plant photo carefully along with the optional crop name and symptoms. ' +
    `Respond ONLY with valid JSON (no markdown code fences) in ${langLabel} using this exact schema:\n` +
    '{\n' +
    '  "diseaseName": "string (probable disease, pest, or nutrient deficiency, or Healthy if no issue)",\n' +
    '  "confidence": "High | Medium | Low (translated to the response language)",\n' +
    '  "severity": "Mild | Moderate | Severe | None (translated to the response language)",\n' +
    '  "observedSymptoms": "string (concise summary of visible spots, lesions, pests, curling, or discoloration)",\n' +
    '  "homeRemedies": ["string (safe, low-cost farm/home remedies and immediate first aid)"],\n' +
    '  "recommendedMedicines": [\n' +
    '    {\n' +
    '      "name": "string (active ingredient / fungicide / insecticide / micronutrient to ask for at a licensed agro-input store)",\n' +
    '      "purpose": "string (what it targets)",\n' +
    '      "timing": "string (when/how to apply)"\n' +
    '    }\n' +
    '  ],\n' +
    '  "safetyNote": "string (clear reminder to confirm exact dosage and pre-harvest interval with a local Krishi Vigyan Kendra or agronomist)",\n' +
    '  "preventionControl": ["string (steps to protect healthy plants and prevent spread next season)"]\n' +
    '}\n' +
    'If the image is unclear or not a plant/crop, state that honestly in diseaseName/observedSymptoms with Low confidence and ask for a clearer close-up photo of the affected leaf/stem.';

  const userText =
    `Crop name: ${cropText}\n` +
    `Farmer-reported symptoms: ${symptomsText}\n` +
    `Response language: ${langLabel}`;

  return [
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: [
        { type: 'text', text: userText },
        { type: 'image_url', image_url: { url: imageDataUrl } }
      ]
    }
  ];
}

async function callVisionUpstream({ url, headers, model, messages }) {
  const upstream = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.3,
      max_tokens: MAX_VISION_TOKENS
    }),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
  });

  const data = await upstream.json().catch(() => null);
  return { ok: upstream.ok, status: upstream.status, data };
}

async function handleDiseaseVision(req, res, body) {
  const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
  if (!imageDataUrl || !imageDataUrl.startsWith('data:image/')) {
    return badRequest(res, 400, 'Please upload a valid plant image (data:image/...).');
  }
  if (imageDataUrl.length > MAX_IMAGE_DATA_URL_CHARS) {
    return badRequest(res, 413, 'Compressed image is too large. Please upload a smaller photo.');
  }

  const openRouterKey = (process.env.OPENROUTER_API_KEY || '').trim();
  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  if (!openRouterKey && !groqKey) {
    return badRequest(res, 503, 'Vision AI service is not configured on the server yet.');
  }

  const messages = buildDiseaseVisionMessages(body);
  const RETRYABLE_STATUSES = new Set([429, 502, 503]);

  if (openRouterKey) {
    try {
      const orRes = await callVisionUpstream({
        url: OPENROUTER_URL,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openRouterKey}`,
          'HTTP-Referer': OPENROUTER_REFERER,
          'X-Title': OPENROUTER_TITLE
        },
        model: OPENROUTER_VISION_MODEL,
        messages
      });

      const content = orRes.data && orRes.data.choices && orRes.data.choices[0] &&
        orRes.data.choices[0].message && orRes.data.choices[0].message.content;

      if (orRes.ok && content) {
        return send(res, 200, { ...orRes.data, provider: 'openrouter' });
      }

      const detail = orRes.data && orRes.data.error ? orRes.data.error.message : '';
      console.warn('OpenRouter vision failed:', orRes.status, detail);

      if (!RETRYABLE_STATUSES.has(orRes.status) || !groqKey) {
        if (!groqKey) {
          return badRequest(res, orRes.status || 502, detail || `OpenRouter vision error ${orRes.status}`);
        }
      }
    } catch (err) {
      console.warn('OpenRouter vision error, falling back to Groq:', err && err.message);
      if (!groqKey) {
        const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
        return badRequest(res, timedOut ? 504 : 502, 'Could not reach the primary vision AI service.');
      }
    }
  }

  // Fallback provider: Groq vision (qwen/qwen3.8-27b)
  if (!groqKey) {
    return badRequest(res, 503, 'Fallback vision AI service is not configured on the server.');
  }

  try {
    const groqRes = await callVisionUpstream({
      url: GROQ_URL,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${groqKey}`
      },
      model: GROQ_VISION_MODEL,
      messages
    });

    if (!groqRes.ok) {
      const detail = groqRes.data && groqRes.data.error ? groqRes.data.error.message : null;
      console.error('Groq vision error', groqRes.status, detail || '');
      return badRequest(res, groqRes.status, detail || `Vision AI service error ${groqRes.status}`);
    }
    if (!groqRes.data) {
      return badRequest(res, 502, 'Empty response from the vision AI service.');
    }
    return send(res, 200, { ...groqRes.data, provider: 'groq' });
  } catch (err) {
    const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
    console.error('Groq vision proxy failure:', err && err.message);
    return badRequest(
      res,
      timedOut ? 504 : 502,
      timedOut ? 'The vision AI service timed out. Please try again.' : 'Could not reach the vision AI service.'
    );
  }
}

export default async function handler(req, res) {
  applyCors(res, req);

  // CORS preflight. This MUST be answered before the origin allowlist and
  // before any body parsing, or the browser never sends the POST.
  if (req.method === 'OPTIONS') {
    res.status(204);
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return badRequest(res, 405, 'Method not allowed. Use POST.', req);
  }

  const allowedOrigins = getAllowedOriginList();
  const originSet = new Set([...DEFAULT_ALLOWED_ORIGINS, ...allowedOrigins]);
  const reqOrigin = req.headers && req.headers.origin ? String(req.headers.origin).trim() : '';
  if (allowedOrigins.length && reqOrigin && !originSet.has(reqOrigin)) {
    return badRequest(res, 403, 'Origin not allowed.', req);
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }
  if (!body || typeof body !== 'object') {
    return badRequest(res, 400, 'Request body must be JSON.', req);
  }

  const resolved = resolveModel(body);
  if (!resolved) {
    return badRequest(res, 400, 'Unsupported mode. Use "chat", "advisory", "crop_schedule", or "disease_vision".', req);
  }

  if (resolved.mode === 'disease_vision') {
    return handleDiseaseVision(req, res, body);
  }

  if (resolved.mode === 'crop_schedule') {
    return handleCropSchedule(req, res, body);
  }

  // The Groq key is read here, once, from the server environment. It is never
  // accepted from the request body or the URL.
  const apiKey = (process.env.GROQ_API_KEY || '').trim();

  if (!apiKey) {
    console.error('GROQ_API_KEY is not set in the server environment');
    return badRequest(res, 503, 'AI service is not configured on the server yet.');
  }

  const rawMessages = body.messages;
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return badRequest(res, 400, 'Request must include a non-empty "messages" array.');
  }
  if (rawMessages.length > MAX_MESSAGES) {
    return badRequest(res, 400, `Too many messages (max ${MAX_MESSAGES}).`);
  }

  const messages = [];
  let totalChars = 0;
  for (const msg of rawMessages) {
    if (!msg || typeof msg !== 'object') {
      return badRequest(res, 400, 'Each message must be an object with role and content.');
    }
    if (!ALLOWED_ROLES.has(msg.role)) {
      return badRequest(res, 400, `Unsupported message role: ${String(msg.role)}`);
    }
    if (typeof msg.content !== 'string' || !msg.content.trim()) {
      return badRequest(res, 400, 'Each message needs a non-empty string content.');
    }
    totalChars += msg.content.length;
    messages.push({ role: msg.role, content: msg.content });
  }
  if (totalChars > MAX_TOTAL_CHARS) {
    return badRequest(res, 413, `Conversation too long (max ${MAX_TOTAL_CHARS} characters).`);
  }

  // Answer in the farmer's language. Inserted server-side so every caller
  // (advisory pipeline, Kisan Sathi) gets it without rebuilding its prompt.
  const languageLabel = resolveLanguageLabel(body.language);
  if (languageLabel !== LANGUAGE_LABELS.en && messages.length < MAX_MESSAGES) {
    messages.unshift({
      role: 'system',
      content: `Reply only in ${languageLabel}. Keep crop, chemical and brand names in Latin script alongside the local script when that aids recognition.`
    });
  }

  const isAdvisory = resolved.mode === 'advisory';

  try {
    const upstream = await fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: resolved.model,
        messages,
        temperature: isAdvisory ? 0.5 : 0.7,
        max_tokens: isAdvisory ? MAX_ADVISORY_TOKENS : MAX_TOKENS,
        top_p: 0.9
      }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
    });

    const data = await upstream.json().catch(() => null);

    if (!upstream.ok) {
      const detail = data && data.error ? data.error.message : null;
      console.error('Groq error', upstream.status, detail || '');
      return badRequest(res, upstream.status, detail || `AI service error ${upstream.status}`);
    }
    if (!data) {
      return badRequest(res, 502, 'Empty response from the AI service.');
    }
    return send(res, 200, data);
  } catch (err) {
    const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
    console.error('Chat proxy failure:', err && err.message);
    return badRequest(
      res,
      timedOut ? 504 : 502,
      timedOut ? 'The AI service timed out. Please try again.' : 'Could not reach the AI service.'
    );
  }
}
