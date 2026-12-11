#!/usr/bin/env python3
"""Local dev server for AgriTech Solutions / Kisan Sathi.

Serves the static site and proxies POST /api/chat to Groq, so the API key stays
on the server instead of shipping to the browser. Standard library only -- no
pip install, and no Node needed.

    python dev_server.py              # http://localhost:8000
    set PORT=9000 && python dev_server.py

The key is read from the GROQ_API_KEY environment variable, or from a .env file
in this folder (copy .env.example to .env and paste your key in). Never commit
.env -- it is in .gitignore.

In production, Vercel runs api/chat.js instead, with the same validation.

Donations are NOT handled here: the browser calls the Supabase Edge Functions
`create-razorpay-order` and `verify-razorpay-payment` directly, so there is no
local route for them and no Razorpay secret in this file.
"""

import datetime
import json
import os
import re
import sys
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

# Model routing -- keep in step with api/chat.js.
# The Kisan Sathi chatbot stays on CHAT_MODEL so its daily quota is never spent
# on Farmer Advisory generation; advisory requests use ADVISORY_MODEL, which
# has its own separate daily bucket; disease_vision uses OpenRouter primary
# ("openrouter/free") with Groq vision fallback ("qwen/qwen3.8-27b").
CHAT_MODEL = "openai/gpt-oss-20b"
REASONING_MODEL = "openai/gpt-oss-120b"
ADVISORY_MODEL = "llama-3.1-8b-instant"
OPENROUTER_VISION_MODEL = "openrouter/free"
GROQ_VISION_MODEL = "qwen/qwen3.8-27b"
CHAT_MODELS = {CHAT_MODEL, REASONING_MODEL}
DEFAULT_MODEL = CHAT_MODEL
ALLOWED_ROLES = {"system", "user", "assistant"}
MAX_MESSAGES = 40
MAX_TOTAL_CHARS = 24000
MAX_TOKENS = 1000
MAX_ADVISORY_TOKENS = 1400
MAX_SCHEDULE_TOKENS = 2600
MAX_VISION_TOKENS = 1400
UPSTREAM_TIMEOUT = 30
MAX_BODY_BYTES = 4_500_000
OPENROUTER_REFERER = "https://as1-mu.vercel.app"
OPENROUTER_TITLE = "AgriTech Solutions - Kisan Sathi"

# Never served as static files, even if a URL is guessed.
BLOCKED_SUFFIXES = (".env", ".py", ".md", ".txt")

# Response-language labels for the ten supported Indian languages.
# Mirrors LANGUAGE_LABELS in api/chat.js -- change both together.
LANGUAGE_LABELS = {
    "en": "English",
    "hi": "Hindi (Devanagari script)",
    "mr": "Marathi (Devanagari script)",
    "bn": "Bengali (Bengali script)",
    "pa": "Punjabi (Gurmukhi script)",
    "gu": "Gujarati (Gujarati script)",
    "ta": "Tamil (Tamil script)",
    "te": "Telugu (Telugu script)",
    "kn": "Kannada (Kannada script)",
    "ur": "Urdu (Arabic Nastaliq script)",
}
LANGUAGE_ALIASES = {
    "english": "en", "hindi": "hi", "marathi": "mr", "bengali": "bn",
    "punjabi": "pa", "gujarati": "gu", "tamil": "ta", "telugu": "te",
    "kannada": "kn", "urdu": "ur",
}


def resolve_language_label(value):
    """Any accepted spelling ('mr', 'Marathi', 'mr-IN') -> prompt label."""
    # Strip a "(script)" suffix as well, so this is idempotent over its own
    # output: "Hindi (Devanagari script)" resolves back to itself.
    raw = re.split(r"\(", str(value or ""))[0].strip().lower()
    if not raw:
        return LANGUAGE_LABELS["en"]
    base = re.split(r"[-_]", raw)[0]
    if raw in LANGUAGE_LABELS:
        code = raw
    elif raw in LANGUAGE_ALIASES:
        code = LANGUAGE_ALIASES[raw]
    elif base in LANGUAGE_LABELS:
        code = base
    else:
        code = ""
    return LANGUAGE_LABELS.get(code, LANGUAGE_LABELS["en"])


def load_dotenv(path=None):
    """Minimal .env reader: KEY=VALUE per line, # comments, optional quotes."""
    path = path or (ROOT / ".env")
    if not path.exists():
        return
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError as exc:
        print(f"warning: could not read {path.name}: {exc}")
        return
    for raw in lines:
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key:
            # A real environment variable always wins over the file.
            os.environ.setdefault(key, value)


class Handler(SimpleHTTPRequestHandler):
    server_version = "AgriTechDev/1.0"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    # ---------- static files ----------
    def do_GET(self):
        path = self.path.split("?")[0].split("#")[0]
        if path.startswith("/api/"):
            # API routes are POST/OPTIONS only; never fall through to static files.
            self.send_response(405)
            self._cors_headers()
            self.send_header("Allow", "POST, OPTIONS")
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", "50")
            self.end_headers()
            self.wfile.write(b'{"error":{"message":"Method not allowed. Use POST."}}')
            return
        segments = [seg for seg in path.split("/") if seg]
        # Blocks "." / ".." / dotfiles (.env, .git) and local-only source files.
        if any(seg.startswith(".") for seg in segments) or path.endswith(BLOCKED_SUFFIXES):
            self.send_error(404, "Not found")
            return
        super().do_GET()

    def list_directory(self, path):
        self.send_error(404, "Not found")  # no directory listings
        return None

    # ---------- proxy ----------
    def do_OPTIONS(self):
        """CORS preflight. Mirrors api/chat.js: answer before anything else."""
        self.send_response(204)
        self._cors_headers()
        self.send_header("Allow", "POST, OPTIONS")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _cors_headers(self):
        origin = (self.headers.get("Origin") or "").strip() if hasattr(self, "headers") and self.headers else ""
        allowed = {
            "https://as1-navy.vercel.app",
            "https://as1-mu.vercel.app",
            "http://127.0.0.1:5500",
            "http://localhost:5500",
            "http://127.0.0.1:8000",
            "http://localhost:8000",
        }
        if origin in allowed:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        else:
            self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Max-Age", "86400")

    def do_POST(self):
        path = self.path.split("?")[0]
        if path == "/api/chat":
            self._chat()
        else:
            self._json(404, {"error": {"message": "Not found"}})

    def _json(self, status, payload):
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self._cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _chat(self):
        api_key = (os.environ.get("GROQ_API_KEY") or "").strip()
        openrouter_key = (os.environ.get("OPENROUTER_API_KEY") or "").strip()

        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0:
            self._json(400, {"error": {"message": "Request body must be JSON."}})
            return
        if length > MAX_BODY_BYTES:
            self._json(413, {"error": {"message": "Request body too large."}})
            return

        try:
            payload = json.loads(self.rfile.read(length) or b"{}")
        except (json.JSONDecodeError, UnicodeDecodeError):
            self._json(400, {"error": {"message": "Request body must be JSON."}})
            return
        if not isinstance(payload, dict):
            self._json(400, {"error": {"message": "Request body must be a JSON object."}})
            return

        requested = payload.get("model")
        mode = payload.get("mode")
        mode = mode.strip().lower() if isinstance(mode, str) else ""

        if mode == "disease_vision":
            self._disease_vision(payload, openrouter_key, api_key)
            return

        if mode == "crop_schedule":
            self._crop_schedule(payload, api_key)
            return

        # Reject an unknown mode before anything else, mirroring the order in
        # api/chat.js (resolveModel() runs before the key check there), so a
        # malformed request gets 400 instead of a misleading 503.
        if mode and mode != "chat" and mode != "advisory":
            self._json(400, {"error": {"message":
                'Unsupported mode. Use "chat", "advisory", "crop_schedule", or "disease_vision".'}})
            return

        if not api_key:
            self._json(503, {"error": {"message":
                "AI service is not configured on the server yet. Add GROQ_API_KEY "
                "to .env (see .env.example) and restart dev_server.py."}})
            return

        raw_messages = payload.get("messages")
        if not isinstance(raw_messages, list) or not raw_messages:
            self._json(400, {"error": {"message": 'Request must include a non-empty "messages" array.'}})
            return
        if len(raw_messages) > MAX_MESSAGES:
            self._json(400, {"error": {"message": f"Too many messages (max {MAX_MESSAGES})."}})
            return

        messages = []
        total_chars = 0
        for msg in raw_messages:
            if not isinstance(msg, dict):
                self._json(400, {"error": {"message": "Each message must be an object with role and content."}})
                return
            role = msg.get("role")
            content = msg.get("content")
            if role not in ALLOWED_ROLES:
                self._json(400, {"error": {"message": f"Unsupported message role: {role}"}})
                return
            if not isinstance(content, str) or not content.strip():
                self._json(400, {"error": {"message": "Each message needs a non-empty string content."}})
                return
            total_chars += len(content)
            messages.append({"role": role, "content": content})
        if total_chars > MAX_TOTAL_CHARS:
            self._json(413, {"error": {"message": f"Conversation too long (max {MAX_TOTAL_CHARS} characters)."}})
            return

        if mode == "advisory":
            model = ADVISORY_MODEL
        elif mode and mode != "chat":
            self._json(400, {"error": {"message": 'Unsupported mode. Use "chat", "advisory", or "disease_vision".'}})
            return
        else:
            model = requested if requested in CHAT_MODELS else DEFAULT_MODEL

        # Answer in the farmer's language, injected server-side so every
        # caller (advisory pipeline, Kisan Sathi) inherits it.
        lang_label = resolve_language_label(payload.get("language"))
        if lang_label != LANGUAGE_LABELS["en"] and len(messages) < MAX_MESSAGES:
            messages.insert(0, {
                "role": "system",
                "content": (
                    f"Reply only in {lang_label}. Keep crop, chemical and brand "
                    "names in Latin script alongside the local script when that "
                    "aids recognition."
                ),
            })

        is_advisory = mode == "advisory"

        body = json.dumps({
            "model": model,
            "messages": messages,
            "temperature": 0.5 if is_advisory else 0.7,
            "max_tokens": MAX_ADVISORY_TOKENS if is_advisory else MAX_TOKENS,
            "top_p": 0.9,
        }).encode("utf-8")

        request = urllib.request.Request(
            GROQ_URL,
            data=body,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
                "User-Agent": "AgriTechDevServer/1.0",
            },
        )

        try:
            with urllib.request.urlopen(request, timeout=UPSTREAM_TIMEOUT) as response:
                raw = response.read()
                status = response.status
        except urllib.error.HTTPError as exc:
            raw = exc.read() or b""
            detail = None
            try:
                parsed = json.loads(raw)
                detail = (parsed.get("error") or {}).get("message")
            except (json.JSONDecodeError, AttributeError):
                pass
            print(f"  groq error {exc.code}: {detail or 'no detail'}")
            self._json(exc.code, {"error": {"message": detail or f"AI service error {exc.code}"}})
            return
        except TimeoutError:
            self._json(504, {"error": {"message": "The AI service timed out. Please try again."}})
            return
        except Exception as exc:  # noqa: BLE001 - report, never crash the server
            self._json(502, {"error": {"message": f"Could not reach the AI service ({exc.__class__.__name__})."}})
            return

        try:
            data = json.loads(raw or b"{}")
        except json.JSONDecodeError:
            self._json(502, {"error": {"message": "Empty or malformed response from the AI service."}})
            return
        self._json(status, data)

    def _disease_vision(self, payload, openrouter_key, groq_key):
        image_data_url = (payload.get("imageDataUrl") or "").strip() if isinstance(payload.get("imageDataUrl"), str) else ""
        if not image_data_url.startswith("data:image/"):
            self._json(400, {"error": {"message": "Please upload a valid plant image (data:image/...)."}})
            return
        if not openrouter_key and not groq_key:
            self._json(503, {"error": {"message": "Vision AI service is not configured on the server yet."}})
            return

        lang_label = resolve_language_label(payload.get("language"))
        crop_name = (payload.get("cropName") or "").strip() if isinstance(payload.get("cropName"), str) else ""
        symptoms = (payload.get("symptoms") or "").strip() if isinstance(payload.get("symptoms"), str) else ""

        system_prompt = (
            "You are an expert Indian agricultural plant pathologist and agronomist assisting farmers. "
            "Inspect the uploaded crop/plant photo carefully along with the optional crop name and symptoms. "
            f"Respond ONLY with valid JSON (no markdown code fences) in {lang_label} using this exact schema:\n"
            "{\n"
            '  "diseaseName": "string",\n'
            '  "confidence": "High | Medium | Low",\n'
            '  "severity": "Mild | Moderate | Severe | None",\n'
            '  "observedSymptoms": "string",\n'
            '  "homeRemedies": ["string"],\n'
            '  "recommendedMedicines": [{"name": "string", "purpose": "string", "timing": "string"}],\n'
            '  "safetyNote": "string",\n'
            '  "preventionControl": ["string"]\n'
            "}"
        )
        user_text = (
            f"Crop name: {crop_name or 'Not specified'}\n"
            f"Farmer-reported symptoms: {symptoms or 'Not specified'}\n"
            f"Response language: {lang_label}"
        )
        messages = [
            {"role": "system", "content": system_prompt},
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": user_text},
                    {"type": "image_url", "image_url": {"url": image_data_url}},
                ],
            },
        ]

        def post_vision(url, headers, model):
            body = json.dumps({
                "model": model,
                "messages": messages,
                "temperature": 0.3,
                "max_tokens": MAX_VISION_TOKENS,
            }).encode("utf-8")
            req = urllib.request.Request(url, data=body, method="POST", headers=headers)
            with urllib.request.urlopen(req, timeout=UPSTREAM_TIMEOUT) as resp:
                return resp.status, json.loads(resp.read() or b"{}")

        if openrouter_key:
            try:
                status, data = post_vision(
                    OPENROUTER_URL,
                    {
                        "Content-Type": "application/json",
                        "Authorization": f"Bearer {openrouter_key}",
                        "HTTP-Referer": OPENROUTER_REFERER,
                        "X-Title": OPENROUTER_TITLE,
                        "User-Agent": "AgriTechDevServer/1.0",
                    },
                    OPENROUTER_VISION_MODEL,
                )
                content = (((data.get("choices") or [{}])[0]).get("message") or {}).get("content")
                if status == 200 and content:
                    data["provider"] = "openrouter"
                    self._json(200, data)
                    return
            except urllib.error.HTTPError as exc:
                print(f"  openrouter vision error {exc.code}, falling back to groq if configured")
                if exc.code not in (429, 502, 503) and not groq_key:
                    self._json(exc.code, {"error": {"message": f"Vision AI error {exc.code}"}})
                    return
            except Exception as exc:  # noqa: BLE001
                print(f"  openrouter vision failed ({exc.__class__.__name__}), falling back to groq")

        if not groq_key:
            self._json(503, {"error": {"message": "Fallback vision AI service is not configured."}})
            return

        try:
            status, data = post_vision(
                GROQ_URL,
                {
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {groq_key}",
                    "User-Agent": "AgriTechDevServer/1.0",
                },
                GROQ_VISION_MODEL,
            )
            data["provider"] = "groq"
            self._json(status, data)
        except urllib.error.HTTPError as exc:
            self._json(exc.code, {"error": {"message": f"Vision AI service error {exc.code}"}})
        except TimeoutError:
            self._json(504, {"error": {"message": "The vision AI service timed out. Please try again."}})
        except Exception as exc:  # noqa: BLE001
            self._json(502, {"error": {"message": f"Could not reach the vision AI service ({exc.__class__.__name__})."}})

    def _crop_schedule(self, payload, api_key):
        if not api_key:
            self._json(503, {"error": {"message":
                "AI service is not configured on the server yet. Add GROQ_API_KEY "
                "to .env (see .env.example) and restart dev_server.py."}})
            return

        def add_days_iso(base_str, offset):
            try:
                base = datetime.date.fromisoformat(str(base_str or "").strip())
            except ValueError:
                base = datetime.date.today()
            return (base + datetime.timedelta(days=int(offset))).isoformat()

        def extract_json_obj(raw_text):
            cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", str(raw_text or "").strip(), flags=re.I)
            try:
                return json.loads(cleaned)
            except json.JSONDecodeError:
                s, e = cleaned.find("{"), cleaned.rfind("}")
                if s != -1 and e > s:
                    try:
                        return json.loads(cleaned[s:e + 1])
                    except json.JSONDecodeError:
                        return None
                as_, ae = cleaned.find("["), cleaned.rfind("]")
                if as_ != -1 and ae > as_:
                    try:
                        arr = json.loads(cleaned[as_:ae + 1])
                        return {"tasks": arr} if isinstance(arr, list) else None
                    except json.JSONDecodeError:
                        return None
                return None

        valid_cats = {"soil_prep", "irrigation", "fertilizer", "pest_care", "harvest"}

        def norm_cat(raw_cat, is_irr, title_lower):
            cat = re.sub(r"[\s-]+", "_", str(raw_cat or "").strip().lower())
            if cat in valid_cats:
                return cat
            blob = f"{cat} {title_lower}"
            if is_irr or re.search(r"irrigat|water|drip|furrow|moisture", blob):
                return "irrigation"
            if re.search(r"manure|fym|compost|soil|prep|plough|tillage", blob):
                return "soil_prep"
            if re.search(r"fert|npk|urea|dap|potash|top_dress|zinc|nutrient", blob):
                return "fertilizer"
            if re.search(r"pest|neem|spray|fung|insect|weed|disease", blob):
                return "pest_care"
            if re.search(r"harvest|post_harvest|thresh|storage|curing", blob):
                return "harvest"
            return "soil_prep"

        lang_label = resolve_language_label(payload.get("language"))
        sched_in = payload.get("scheduleInput")
        sowing_date = datetime.date.today().isoformat()

        if isinstance(sched_in, dict):
            raw_sow = str(sched_in.get("sowingDate") or "").strip()
            if re.match(r"^\d{4}-\d{2}-\d{2}$", raw_sow):
                sowing_date = raw_sow
            crop_name = str(sched_in.get("cropName") or "Wheat").strip()[:80]
            state = str(sched_in.get("state") or "Uttar Pradesh").strip()[:80]
            district = str(sched_in.get("district") or "").strip()[:80]
            soil_type = str(sched_in.get("soilType") or "Alluvial Loamy").strip()[:80]
            farm_area = str(sched_in.get("farmArea") or "1").strip()[:20]
            area_unit = str(sched_in.get("areaUnit") or "acres").strip()[:20]
            irr_method = str(sched_in.get("irrigationMethod") or "Canal / Borewell").strip()[:60]

            system_prompt = (
                "You are a senior Indian ICAR/KVK agronomist creating a practical, date-specific crop management schedule for a smallholder Indian farmer. "
                f'Write all natural-language fields ("stage", "title", "instructions", "efficiency_tip", "summary") strictly in {lang_label}. '
                "Keep chemical/NPK/crop terms clear and recognizable. "
                "Respond ONLY with valid JSON (no markdown fences, no commentary) using this exact schema:\n"
                '{"expected_harvest_date":"YYYY-MM-DD","summary":"string","tasks":[{"stage":"string","category":"soil_prep | irrigation | fertilizer | pest_care | harvest","title":"string","days_from_sowing":0,"due_date":"YYYY-MM-DD","instructions":"string","efficiency_tip":"string","is_irrigation":false}]}\n'
                "Generate 10 to 13 well-spaced dated tasks from pre-sowing (-7 to 0 days) through harvest covering ALL FIVE categories: soil_prep (FYM/vermicompost/green manure), irrigation (critical stages + drip/alternate-furrow tips), fertilizer (basal NPK + split top-dressing scaled to area), pest_care (neem/organic first, targeted chemical thresholds only when needed), harvest (maturity + post-harvest storage)."
            )
            user_prompt = (
                f"Crop: {crop_name}\nSowing Date: {sowing_date}\n"
                f"Location: {district + ', ' if district else ''}{state}, India\n"
                f"Soil Type: {soil_type}\nFarm Area: {farm_area} {area_unit}\n"
                f"Irrigation Method: {irr_method}\nTarget Language: {lang_label}"
            )
            messages = [{"role": "system", "content": system_prompt}, {"role": "user", "content": user_prompt}]
        else:
            raw_msgs = payload.get("messages")
            if not isinstance(raw_msgs, list) or not raw_msgs:
                self._json(400, {"error": {"message": 'Request must include "scheduleInput" or non-empty "messages".'}})
                return
            messages = [
                {"role": m["role"], "content": m["content"]}
                for m in raw_msgs
                if isinstance(m, dict) and m.get("role") in ALLOWED_ROLES and isinstance(m.get("content"), str) and m["content"].strip()
            ]
            if re.match(r"^\d{4}-\d{2}-\d{2}$", str(payload.get("sowingDate") or "").strip()):
                sowing_date = str(payload.get("sowingDate")).strip()
            if lang_label != LANGUAGE_LABELS["en"] and len(messages) < MAX_MESSAGES:
                messages.insert(0, {"role": "system", "content": f"Reply only in {lang_label} with valid JSON."})

        req_body = json.dumps({
            "model": ADVISORY_MODEL,
            "messages": messages,
            "temperature": 0.35,
            "max_tokens": MAX_SCHEDULE_TOKENS,
            "top_p": 0.9,
        }).encode("utf-8")
        request = urllib.request.Request(
            GROQ_URL,
            data=req_body,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
                "User-Agent": "AgriTechDevServer/1.0",
            },
        )
        try:
            with urllib.request.urlopen(request, timeout=UPSTREAM_TIMEOUT) as resp:
                data = json.loads(resp.read() or b"{}")
        except urllib.error.HTTPError as exc:
            self._json(exc.code, {"error": {"message": f"AI service error {exc.code}"}})
            return
        except TimeoutError:
            self._json(504, {"error": {"message": "The AI service timed out. Please try again."}})
            return
        except Exception as exc:  # noqa: BLE001
            self._json(502, {"error": {"message": f"Could not reach the AI service ({exc.__class__.__name__})."}})
            return

        raw_content = (((data.get("choices") or [{}])[0]).get("message") or {}).get("content")
        parsed = extract_json_obj(raw_content)
        if not parsed:
            self._json(502, {"error": {"message": "AI returned an unreadable crop schedule format. Please try again."}})
            return

        raw_tasks = parsed if isinstance(parsed, list) else (parsed.get("tasks") if isinstance(parsed, dict) else [])
        tasks = []
        for idx, item in enumerate(raw_tasks or []):
            if not isinstance(item, dict):
                continue
            title = str(item.get("title") or "").strip()
            instructions = str(item.get("instructions") or "").strip()
            if not title or not instructions:
                continue
            try:
                days = max(-21, min(365, round(float(item.get("days_from_sowing")))))
            except (TypeError, ValueError):
                days = idx * 10
            is_irr = bool(item.get("is_irrigation")) or str(item.get("category") or "").lower() == "irrigation"
            cat = norm_cat(item.get("category"), is_irr, title.lower())
            tasks.append({
                "stage": str(item.get("stage") or "").strip() or cat,
                "category": cat,
                "title": title[:140],
                "days_from_sowing": days,
                "due_date": add_days_iso(sowing_date, days),
                "instructions": instructions[:600],
                "efficiency_tip": str(item.get("efficiency_tip") or "").strip()[:320],
                "is_irrigation": cat == "irrigation" or is_irr,
            })

        tasks.sort(key=lambda t: t["days_from_sowing"])
        if not tasks:
            self._json(502, {"error": {"message": "AI could not generate schedule tasks. Please try again."}})
            return

        last_day = max(60, tasks[-1]["days_from_sowing"])
        exp_harvest = parsed.get("expected_harvest_date") if isinstance(parsed, dict) else None
        if not isinstance(exp_harvest, str) or not re.match(r"^\d{4}-\d{2}-\d{2}$", exp_harvest):
            exp_harvest = add_days_iso(sowing_date, last_day)
        summary = parsed.get("summary", "").strip() if isinstance(parsed, dict) and isinstance(parsed.get("summary"), str) else ""

        self._json(200, {
            "mode": "crop_schedule",
            "model": ADVISORY_MODEL,
            "language": lang_label,
            "expected_harvest_date": exp_harvest,
            "summary": summary,
            "tasks": tasks,
            "choices": data.get("choices") or [],
        })


def main():
    load_dotenv()
    try:
        port = int(os.environ.get("PORT") or 8000)
    except ValueError:
        port = 8000

    key = (os.environ.get("GROQ_API_KEY") or "").strip()
    print(f"AgriTech dev server -> http://localhost:{port}")
    print(f"  GROQ_API_KEY: {'configured' if key else 'NOT SET (.env / environment variable)'}")
    print("  /api/chat proxies to Groq; donations go straight to Supabase Edge Functions.")
    print("  Secrets stay server-side. Ctrl+C to stop.")

    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    sys.exit(main())
