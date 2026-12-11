/**
 * ksp/disease-analyzer.js — Crop Disease & Remedy Analyzer (OpenRouter vision + Groq fallback via /api/chat)
 *
 * Compresses the farmer's plant photo in-browser using HTML5 <canvas>
 * (maxWidth = 1024, maxHeight = 1024, image/jpeg, quality = 0.8), sends it to
 * /api/chat (mode: "disease_vision"), and renders a structured 4-part diagnostic
 * report in English or Hindi.
 *
 * No MutationObserver — icons are refreshed once via lucide.createIcons().
 */
(function () {
  'use strict';

  var REMOTE_CHAT_URL = 'https://as1-mu.vercel.app/api/chat';
  var LOCAL_HOSTNAMES = ['localhost', '127.0.0.1', ''];
  var MAX_WIDTH = 1024;
  var MAX_HEIGHT = 1024;
  var JPEG_QUALITY = 0.8;

  var state = {
    compressedDataUrl: '',
    fileName: '',
    lastResult: null,
    isAnalyzing: false
  };

  var el = {};

  var COPY = {
    english: {
      cardTitle: 'Crop Disease & Remedy Analyzer',
      pageTitle: 'Crop Disease & Remedy Analyzer',
      pageSubtitle: 'Upload or capture a photo of an affected leaf to get an instant diagnosis with home remedies, recommended medicines, and prevention tips.',
      badge: 'AI Vision',
      dropTitle: 'Drag & drop a leaf or plant photo here, or tap to upload',
      dropHint: 'Supports mobile camera capture or gallery photos (JPG, PNG, WEBP — auto-compressed)',
      chooseBtn: 'Upload / Take Photo',
      removeBtn: 'Remove Photo',
      cropLabel: 'Crop Name (Optional)',
      cropPlaceholder: 'e.g. Wheat, Rice, Tomato, Coriander',
      symptomsLabel: 'Observed Symptoms (Optional)',
      symptomsPlaceholder: 'e.g. Yellow spots on lower leaves, white powder, wilting',
      analyzeBtn: 'Analyze Crop Disease',
      analyzingBtn: 'Analyzing Plant Photo…',
      statusCompressing: 'Optimizing photo for analysis…',
      statusAnalyzing: 'Inspecting leaf & stem patterns with AgriTech Vision AI…',
      statusNeedPhoto: 'Please upload or capture a clear photo of the affected crop first.',
      statusInvalidFile: 'Please select a valid image file (JPG, PNG, or WEBP).',
      statusErrorPrefix: 'Could not complete analysis: ',
      reportHeading: 'Crop Diagnostic & Remedy Report',
      sec1Title: '1. Identified Problem',
      sec2Title: '2. Home & Organic Remedies',
      sec3Title: '3. Recommended Crop Medicines',
      sec4Title: '4. Prevention Tips',
      labelConfidence: 'Confidence',
      labelSeverity: 'Severity',
      labelSymptoms: 'Visible Symptoms Detected',
      labelTarget: 'Targets',
      labelTiming: 'Application Timing',
      defaultSafetyNote: 'Safety Note: Confirm the exact dosage, dilution, and pre-harvest waiting period with your local Krishi Vigyan Kendra (KVK) or agronomist before spraying.'
    },
    hindi: {
      cardTitle: 'फसल रोग एवं उपचार विश्लेषक',
      pageTitle: 'फसल रोग एवं उपचार विश्लेषक',
      pageSubtitle: 'प्रभावित फसल की पत्ती की फोटो अपलोड करें या कैमरा से खींचें और घरेलू उपाय, अनुशंसित दवाइयाँ तथा रोकथाम के सुझावों के साथ तुरंत निदान प्राप्त करें।',
      badge: 'AI विज़न',
      dropTitle: 'पत्ती या पौधे की फोटो यहाँ खींचें और छोड़ें, या अपलोड करने के लिए टैप करें',
      dropHint: 'मोबाइल कैमरा या गैलरी फोटो समर्थित (JPG, PNG, WEBP — स्वतः संपीड़ित)',
      chooseBtn: 'फोटो अपलोड / कैमरा खोलें',
      removeBtn: 'फोटो हटाएँ',
      cropLabel: 'फसल का नाम (वैकल्पिक)',
      cropPlaceholder: 'जैसे गेहूँ, धान, टमाटर, धनिया',
      symptomsLabel: 'दिखाई देने वाले लक्षण (वैकल्पिक)',
      symptomsPlaceholder: 'जैसे निचली पत्तियों पर पीले धब्बे, सफेद पाउडर, मुरझाना',
      analyzeBtn: 'फसल रोग की जांच करें',
      analyzingBtn: 'फोटो का विश्लेषण हो रहा है…',
      statusCompressing: 'विश्लेषण के लिए फोटो तैयार की जा रही है…',
      statusAnalyzing: 'AgriTech विज़न AI द्वारा पत्तियों और लक्षणों की जांच हो रही है…',
      statusNeedPhoto: 'कृपया पहले प्रभावित फसल की एक स्पष्ट फोटो अपलोड करें या खींचें।',
      statusInvalidFile: 'कृपया एक मान्य छवि फ़ाइल (JPG, PNG, या WEBP) चुनें।',
      statusErrorPrefix: 'विश्लेषण पूरा नहीं हो सका: ',
      reportHeading: 'फसल रोग निदान एवं उपचार रिपोर्ट',
      sec1Title: '1. पहचानी गई समस्या',
      sec2Title: '2. घरेलू एवं जैविक उपाय',
      sec3Title: '3. अनुशंसित फसल दवाइयाँ',
      sec4Title: '4. रोकथाम के सुझाव',
      labelConfidence: 'विश्वसनीयता',
      labelSeverity: 'गंभीरता',
      labelSymptoms: 'फोटो में दिखे लक्षण',
      labelTarget: 'लक्ष्य',
      labelTiming: 'छिड़काव / उपयोग समय',
      defaultSafetyNote: 'सुरक्षा निर्देश: छिड़काव से पहले अपने नजदीकी कृषि विज्ञान केंद्र (KVK) या कृषि विशेषज्ञ से सटीक मात्रा और प्रतीक्षा अवधि की पुष्टि अवश्य करें।'
    }
  };

  /**
   * 'en' | 'hi' | 'mr' | … — the site-wide selection owned by /i18n.js.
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
   * Key into this module's COPY table, which carries English and Hindi only.
   * Every other Indian language falls back to English for the in-card labels;
   * the diagnostic report itself is generated in the selected language (see
   * payloadLanguage()).
   */
  function currentLanguage() {
    return langCode() === 'hi' ? 'hindi' : 'english';
  }

  /** Language code sent to /api/chat so the report is written in it. */
  function payloadLanguage() {
    return langCode();
  }

  // All keys live in the site-wide dictionary (/i18n.js) across all 9 languages.
  var SHARED_KEYS = {
    cardTitle: 'ksp.analyzerTitle',
    pageTitle: 'ksp.analyzerTitle',
    pageSubtitle: 'ksp.analyzerSubtitle',
    badge: 'disease.badge',
    dropTitle: 'disease.dropTitle',
    dropHint: 'disease.dropHint',
    chooseBtn: 'disease.chooseBtn',
    removeBtn: 'disease.removeBtn',
    cropLabel: 'disease.cropLabel',
    cropPlaceholder: 'disease.cropPlaceholder',
    symptomsLabel: 'disease.symptomsLabel',
    symptomsPlaceholder: 'disease.symptomsPlaceholder',
    analyzeBtn: 'disease.analyzeBtn',
    analyzingBtn: 'disease.analyzingBtn',
    statusCompressing: 'disease.statusCompressing',
    statusAnalyzing: 'disease.statusAnalyzing',
    statusNeedPhoto: 'disease.statusNeedPhoto',
    statusInvalidFile: 'disease.statusInvalidFile',
    statusErrorPrefix: 'disease.statusErrorPrefix',
    reportHeading: 'disease.reportHeading',
    sec1Title: 'disease.sec1Title',
    sec2Title: 'disease.sec2Title',
    sec3Title: 'disease.sec3Title',
    sec4Title: 'disease.sec4Title',
    labelConfidence: 'disease.labelConfidence',
    labelSeverity: 'disease.labelSeverity',
    labelSymptoms: 'disease.labelSymptoms',
    labelTarget: 'disease.labelTarget',
    labelTiming: 'disease.labelTiming',
    defaultSafetyNote: 'disease.defaultSafetyNote'
  };

  function t(key) {
    if (window.AgriI18n && SHARED_KEYS[key]) {
      var shared = window.AgriI18n.t(SHARED_KEYS[key], '');
      if (shared) return shared;
    }
    var lang = currentLanguage();
    return (COPY[lang] && COPY[lang][key]) || COPY.english[key] || key;
  }

  function resolveChatUrl() {
    if (window.CHAT_API_URL) return window.CHAT_API_URL;
    var host = (window.location && window.location.hostname) || '';
    return LOCAL_HOSTNAMES.indexOf(host) !== -1 ? REMOTE_CHAT_URL : '/api/chat';
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function setStatus(message, type) {
    if (!el.status) return;
    el.status.textContent = message || '';
    el.status.className = 'disease-status' + (type ? ' disease-status--' + type : '');
    el.status.style.display = message ? 'block' : 'none';
  }

  function applyLanguageCopy() {
    if (el.title) el.title.textContent = t('cardTitle');
    // The analyzer view's page title/subtitle are markup-owned by /i18n.js
    // (data-i18n="ksp.analyzerTitle" / "ksp.analyzerSubtitle"), so this module
    // must not write them or it would undo the site-wide translation.
    if (el.badge) el.badge.textContent = t('badge');
    if (el.dropTitle) el.dropTitle.textContent = t('dropTitle');
    if (el.dropHint) el.dropHint.textContent = t('dropHint');
    if (el.chooseBtnText) el.chooseBtnText.textContent = t('chooseBtn');
    if (el.removeBtnText) el.removeBtnText.textContent = t('removeBtn');
    if (el.cropLabel) el.cropLabel.textContent = t('cropLabel');
    if (el.cropInput) el.cropInput.placeholder = t('cropPlaceholder');
    if (el.symptomsLabel) el.symptomsLabel.textContent = t('symptomsLabel');
    if (el.symptomsInput) el.symptomsInput.placeholder = t('symptomsPlaceholder');
    if (el.analyzeText && !state.isAnalyzing) el.analyzeText.textContent = t('analyzeBtn');
    if (state.lastResult) renderReport(state.lastResult);
  }

  function populateCropSuggestions() {
    var list = document.getElementById('diseaseCropList');
    if (!list) return;

    var names = [];
    try {
      if (typeof appData !== 'undefined' && appData && appData.crops) {
        Object.keys(appData.crops).forEach(function (k) {
          names.push(k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' '));
        });
      }
    } catch (e) { /* ignore */ }

    ['Chilli', 'Brinjal', 'Cabbage', 'Cauliflower', 'Mango', 'Banana', 'Soyabean', 'Potato'].forEach(function (extra) {
      if (names.indexOf(extra) === -1) names.push(extra);
    });

    list.textContent = '';
    names.sort().forEach(function (name) {
      var opt = document.createElement('option');
      opt.value = name;
      list.appendChild(opt);
    });
  }

  /**
   * Compresses an uploaded image file via HTML5 <canvas> to max 1024x1024 JPEG
   * at quality 0.8 before sending to /api/chat.
   */
  function compressImageFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !file.type || file.type.indexOf('image/') !== 0) {
        reject(new Error(t('statusInvalidFile')));
        return;
      }

      var objectUrl = URL.createObjectURL(file);
      var img = new Image();

      img.onload = function () {
        try {
          var width = img.naturalWidth || img.width;
          var height = img.naturalHeight || img.height;

          var ratio = Math.min(MAX_WIDTH / width, MAX_HEIGHT / height, 1);
          var targetWidth = Math.max(1, Math.round(width * ratio));
          var targetHeight = Math.max(1, Math.round(height * ratio));

          var canvas = document.createElement('canvas');
          canvas.width = targetWidth;
          canvas.height = targetHeight;

          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

          var dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
          var approxKb = Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));

          URL.revokeObjectURL(objectUrl);
          resolve({
            dataUrl: dataUrl,
            width: targetWidth,
            height: targetHeight,
            approxKb: approxKb
          });
        } catch (err) {
          URL.revokeObjectURL(objectUrl);
          reject(err);
        }
      };

      img.onerror = function () {
        URL.revokeObjectURL(objectUrl);
        reject(new Error(t('statusInvalidFile')));
      };

      img.src = objectUrl;
    });
  }

  async function handleFileSelection(file) {
    if (!file) return;
    setStatus(t('statusCompressing'), 'loading');

    try {
      var result = await compressImageFile(file);
      state.compressedDataUrl = result.dataUrl;
      state.fileName = file.name || 'plant-photo.jpg';
      state.lastResult = null;

      if (el.previewImg) el.previewImg.src = result.dataUrl;
      if (el.previewMeta) {
        el.previewMeta.textContent = state.fileName + ' · ' +
          result.width + '×' + result.height + 'px · ~' + result.approxKb + ' KB';
      }
      if (el.dropZone) el.dropZone.style.display = 'none';
      if (el.previewWrap) el.previewWrap.style.display = 'flex';
      if (el.report) el.report.style.display = 'none';
      if (el.analyzeBtn) el.analyzeBtn.disabled = false;
      setStatus('');
    } catch (err) {
      clearSelectedPhoto();
      setStatus(err && err.message ? err.message : t('statusInvalidFile'), 'error');
    }
  }

  function clearSelectedPhoto() {
    state.compressedDataUrl = '';
    state.fileName = '';
    state.lastResult = null;

    if (el.fileInput) el.fileInput.value = '';
    if (el.previewImg) el.previewImg.removeAttribute('src');
    if (el.previewMeta) el.previewMeta.textContent = '';
    if (el.previewWrap) el.previewWrap.style.display = 'none';
    if (el.dropZone) el.dropZone.style.display = 'flex';
    if (el.report) {
      el.report.style.display = 'none';
      el.report.innerHTML = '';
    }
    if (el.analyzeBtn) el.analyzeBtn.disabled = true;
    setStatus('');
  }

  function parseDiagnosticResponse(rawText) {
    var text = String(rawText || '').trim();
    var cleaned = text
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    var jsonCandidate = cleaned;
    var firstBrace = cleaned.indexOf('{');
    var lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      jsonCandidate = cleaned.slice(firstBrace, lastBrace + 1);
    }

    try {
      var parsed = JSON.parse(jsonCandidate);
      if (parsed && typeof parsed === 'object') {
        return {
          diseaseName: parsed.diseaseName || 'Unidentified Condition',
          confidence: parsed.confidence || 'Medium',
          severity: parsed.severity || 'Moderate',
          observedSymptoms: parsed.observedSymptoms || text,
          homeRemedies: Array.isArray(parsed.homeRemedies) ? parsed.homeRemedies : [],
          recommendedMedicines: Array.isArray(parsed.recommendedMedicines) ? parsed.recommendedMedicines : [],
          safetyNote: parsed.safetyNote || t('defaultSafetyNote'),
          preventionControl: Array.isArray(parsed.preventionControl) ? parsed.preventionControl : []
        };
      }
    } catch (e) {
      /* fallback to prose layout below */
    }

    return {
      diseaseName: 'Visual Assessment',
      confidence: 'Medium',
      severity: 'See notes',
      observedSymptoms: text,
      homeRemedies: [],
      recommendedMedicines: [],
      safetyNote: t('defaultSafetyNote'),
      preventionControl: []
    };
  }

  function renderList(items) {
    if (!items || !items.length) return '';
    return '<ul class="disease-list">' + items.map(function (item) {
      return '<li>' + escapeHtml(item) + '</li>';
    }).join('') + '</ul>';
  }

  function renderReport(reportData) {
    if (!el.report || !reportData) return;

    var medicinesHtml = '';
    if (reportData.recommendedMedicines && reportData.recommendedMedicines.length) {
      medicinesHtml = '<div class="disease-meds-list">' +
        reportData.recommendedMedicines.map(function (m) {
          if (typeof m === 'string') {
            return '<div class="disease-med-item"><strong>' + escapeHtml(m) + '</strong></div>';
          }
          return '<div class="disease-med-item">' +
            '<strong>' + escapeHtml(m.name || '') + '</strong>' +
            (m.purpose ? '<span><em>' + escapeHtml(t('labelTarget')) + ':</em> ' + escapeHtml(m.purpose) + '</span>' : '') +
            (m.timing ? '<span><em>' + escapeHtml(t('labelTiming')) + ':</em> ' + escapeHtml(m.timing) + '</span>' : '') +
          '</div>';
        }).join('') +
      '</div>';
    }

    var providerTag = reportData.provider
      ? '<span class="disease-provider-pill">' +
          escapeHtml(reportData.provider === 'openrouter' ? 'Vision AI' : 'Vision AI (Groq Fallback)') +
        '</span>'
      : '';

    el.report.innerHTML =
      '<div class="disease-report__head">' +
        '<div class="disease-report__title">' +
          '<i data-lucide="clipboard-check" class="lucide-icon"></i>' +
          '<h4>' + escapeHtml(t('reportHeading')) + '</h4>' +
        '</div>' +
        providerTag +
      '</div>' +

      '<div class="disease-sections-grid">' +
        '<div class="disease-section disease-section--diagnosis">' +
          '<h5><i data-lucide="bug" class="lucide-icon"></i><span>' + escapeHtml(t('sec1Title')) + '</span></h5>' +
          '<p class="disease-diagnosis-name">' + escapeHtml(reportData.diseaseName) + '</p>' +
          '<div class="disease-meta-badges">' +
            '<span class="disease-meta-badge"><strong>' + escapeHtml(t('labelConfidence')) + ':</strong> ' + escapeHtml(reportData.confidence) + '</span>' +
            '<span class="disease-meta-badge"><strong>' + escapeHtml(t('labelSeverity')) + ':</strong> ' + escapeHtml(reportData.severity) + '</span>' +
          '</div>' +
          '<p class="disease-symptoms-copy"><strong>' + escapeHtml(t('labelSymptoms')) + ':</strong> ' +
            escapeHtml(reportData.observedSymptoms) + '</p>' +
        '</div>' +

        '<div class="disease-section">' +
          '<h5><i data-lucide="leaf" class="lucide-icon"></i><span>' + escapeHtml(t('sec2Title')) + '</span></h5>' +
          (renderList(reportData.homeRemedies) || '<p class="disease-muted">—</p>') +
        '</div>' +

        '<div class="disease-section">' +
          '<h5><i data-lucide="flask-conical" class="lucide-icon"></i><span>' + escapeHtml(t('sec3Title')) + '</span></h5>' +
          (medicinesHtml || '<p class="disease-muted">—</p>') +
          '<div class="disease-safety-note">' +
            '<i data-lucide="shield-alert" class="lucide-icon"></i>' +
            '<span>' + escapeHtml(reportData.safetyNote || t('defaultSafetyNote')) + '</span>' +
          '</div>' +
        '</div>' +

        '<div class="disease-section">' +
          '<h5><i data-lucide="shield-check" class="lucide-icon"></i><span>' + escapeHtml(t('sec4Title')) + '</span></h5>' +
          (renderList(reportData.preventionControl) || '<p class="disease-muted">—</p>') +
        '</div>' +
      '</div>';

    el.report.style.display = 'block';
    refreshIcons();
  }

  async function analyzeCropDisease() {
    if (state.isAnalyzing) return;
    if (!state.compressedDataUrl) {
      setStatus(t('statusNeedPhoto'), 'error');
      return;
    }

    state.isAnalyzing = true;
    if (el.analyzeBtn) el.analyzeBtn.disabled = true;
    if (el.spinner) el.spinner.style.display = 'inline-block';
    if (el.analyzeText) el.analyzeText.textContent = t('analyzingBtn');
    setStatus(t('statusAnalyzing'), 'loading');

    try {
      var res = await fetch(resolveChatUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'disease_vision',
          imageDataUrl: state.compressedDataUrl,
          cropName: el.cropInput ? el.cropInput.value.trim() : '',
          symptoms: el.symptomsInput ? el.symptomsInput.value.trim() : '',
          language: payloadLanguage()
        })
      });

      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) {
        var errMsg = (data && data.error && data.error.message) || ('HTTP ' + res.status);
        throw new Error(errMsg);
      }

      var rawContent = data && data.choices && data.choices[0] &&
        data.choices[0].message && data.choices[0].message.content;
      if (!rawContent) throw new Error('Empty diagnostic response from AI service.');

      var parsed = parseDiagnosticResponse(rawContent);
      parsed.provider = data.provider || '';
      state.lastResult = parsed;
      renderReport(parsed);
      setStatus('');
    } catch (err) {
      setStatus(t('statusErrorPrefix') + (err && err.message ? err.message : 'Unknown error'), 'error');
    } finally {
      state.isAnalyzing = false;
      if (el.analyzeBtn) el.analyzeBtn.disabled = !state.compressedDataUrl;
      if (el.spinner) el.spinner.style.display = 'none';
      if (el.analyzeText) el.analyzeText.textContent = t('analyzeBtn');
    }
  }

  function init() {
    el.card = document.getElementById('diseaseAnalyzerCard');
    if (!el.card) return;

    el.title = document.getElementById('diseaseCardTitle');
    el.badge = document.getElementById('diseaseVisionBadge');
    el.dropZone = document.getElementById('diseaseDropZone');
    el.dropTitle = document.getElementById('diseaseDropTitle');
    el.dropHint = document.getElementById('diseaseDropHint');
    el.chooseBtn = document.getElementById('diseaseChooseBtn');
    el.chooseBtnText = document.getElementById('diseaseChooseBtnText');
    el.fileInput = document.getElementById('diseaseImageInput');
    el.previewWrap = document.getElementById('diseasePreviewWrap');
    el.previewImg = document.getElementById('diseasePreviewImg');
    el.previewMeta = document.getElementById('diseaseImageMeta');
    el.removeBtn = document.getElementById('diseaseRemoveBtn');
    el.removeBtnText = document.getElementById('diseaseRemoveBtnText');
    el.cropLabel = document.getElementById('diseaseCropLabel');
    el.cropInput = document.getElementById('diseaseCropName');
    el.symptomsLabel = document.getElementById('diseaseSymptomsLabel');
    el.symptomsInput = document.getElementById('diseaseSymptoms');
    el.analyzeBtn = document.getElementById('diseaseAnalyzeBtn');
    el.spinner = document.getElementById('diseaseSpinner');
    el.analyzeText = document.getElementById('diseaseAnalyzeText');
    el.status = document.getElementById('diseaseStatus');
    el.report = document.getElementById('diseaseReport');

    populateCropSuggestions();
    applyLanguageCopy();

    if (el.chooseBtn && el.fileInput) {
      el.chooseBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        el.fileInput.click();
      });
    }

    if (el.dropZone && el.fileInput) {
      el.dropZone.addEventListener('click', function () {
        el.fileInput.click();
      });
      el.dropZone.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          el.fileInput.click();
        }
      });

      ['dragenter', 'dragover'].forEach(function (evtName) {
        el.dropZone.addEventListener(evtName, function (e) {
          e.preventDefault();
          e.stopPropagation();
          el.dropZone.classList.add('is-dragover');
        });
      });

      ['dragleave', 'drop'].forEach(function (evtName) {
        el.dropZone.addEventListener(evtName, function (e) {
          e.preventDefault();
          e.stopPropagation();
          el.dropZone.classList.remove('is-dragover');
        });
      });

      el.dropZone.addEventListener('drop', function (e) {
        var files = e.dataTransfer && e.dataTransfer.files;
        if (files && files.length) {
          handleFileSelection(files[0]);
        }
      });
    }

    if (el.fileInput) {
      el.fileInput.addEventListener('change', function () {
        if (el.fileInput.files && el.fileInput.files.length) {
          handleFileSelection(el.fileInput.files[0]);
        }
      });
    }

    if (el.removeBtn) {
      el.removeBtn.addEventListener('click', clearSelectedPhoto);
    }

    if (el.analyzeBtn) {
      el.analyzeBtn.addEventListener('click', analyzeCropDisease);
    }

    // The navbar picker owns the selection; this module only reacts to it.
    if (window.AgriI18n && typeof window.AgriI18n.onChange === 'function') {
      window.AgriI18n.onChange(function () {
        applyLanguageCopy();
      });
    }

    // View switching between Farmer Advisory and the analyzer, the navbar
    // active state and the location hash are all owned by
    // /ksp/view-switcher.js — there must be exactly one hash handler, or the
    // two views fight each other on load.
    refreshIcons();
  }

  window.AgriDiseaseAnalyzer = {
    compressImageFile: compressImageFile,
    analyze: analyzeCropDisease,
    clear: clearSelectedPhoto
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
