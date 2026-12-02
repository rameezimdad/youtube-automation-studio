"""
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)
"""
import base64, io, json, random, re, sys, threading, time, wave
from pathlib import Path
from google import genai
from .config import cfg, api_key, PROJECTS

RETRY_CODES = {408, 429, 500, 502, 503, 504}
_client, _models, _lock = None, None, threading.Lock()


class NoOutput(Exception):
    """model answered but gave no media (safety block / empty)"""


def client():
    global _client
    with _lock:
        if _client is None:
            _client = genai.Client(api_key=api_key(), http_options={"api_version": "v1beta"})
    return _client


def available_models():
    # cached 24 h so "auto" costs one list call a day
    global _models
    if _models is not None:
        return _models
    cache = PROJECTS / ".models_cache.json"
    if cache.exists() and time.time() - cache.stat().st_mtime < 86400:
        _models = json.loads(cache.read_text())
        return _models
    try:
        _models = sorted(m.name.split("/")[-1] for m in client().models.list())
        cache.write_text(json.dumps(_models))
    except Exception as e:  # listing blocked: fall back to prefer lists
        print(f"(model list failed: {e}; using preferred names)", file=sys.stderr)
        _models = []
    return _models


def model(kind):
    val = cfg(f"models.{kind}", "auto")
    if val != "auto":
        return val
    prefer = cfg(f"models.prefer.{kind}") or cfg("models.prefer.text")
    have = set(available_models())
    return next((m for m in prefer if m in have), prefer[0])


class Rate:
    # spaced calls per kind (requests per minute)
    def __init__(self):
        self.next, self.lk = {}, threading.Lock()

    def wait(self, kind):
        gap = 60.0 / max(1, cfg(f"limits.rpm_{kind}", 30))
        with self.lk:
            t = max(time.time(), self.next.get(kind, 0))
            self.next[kind] = t + gap
        time.sleep(max(0, t - time.time()))


RATE = Rate()


def _code(e):
    return getattr(e, "status_code", None) or getattr(e, "code", None)


def call(kind, **body):
    """interactions.create with rate limit + backoff on 429/5xx/network"""
    tries = cfg("limits.retries", 6)
    for i in range(tries + 1):
        RATE.wait(kind)
        try:
            res = client().interactions.create(**body)
            errs = getattr(res, "errors", None)
            if errs and not (res.output_text or res.output_audio or res.output_image or res.output_video):
                raise NoOutput(str(errs)[:400])
            return res
        except NoOutput:
            raise
        except Exception as e:
            code = _code(e)
            net = code is None and any(w in type(e).__name__.lower() for w in ("timeout", "connect", "network", "remote", "protocol"))
            if i == tries or not (code in RETRY_CODES or net):
                raise
            wait = min(90, 2 ** (i + 1)) + random.random() * 2
            print(f"  ({kind} {code or type(e).__name__}, retry in {wait:.0f}s)", file=sys.stderr)
            time.sleep(wait)


def _usage(res):
    u = getattr(res, "usage", None)
    if not u:
        return 0, 0, 0
    audio = sum((m.tokens or 0) for m in (u.output_tokens_by_modality or []) if "audio" in str(getattr(m, "modality", "")).lower())
    out = (u.total_output_tokens or 0) + (u.total_thought_tokens or 0)
    return u.total_input_tokens or 0, out, audio


def _b64(data):
    return base64.b64decode(data) if isinstance(data, str) else bytes(data)


def _inline_refs(schema):
    # resolve $defs/$ref so the schema is flat
    defs = schema.pop("$defs", {})

    def walk(n):
        if isinstance(n, dict):
            if "$ref" in n:
                return walk(dict(defs[n["$ref"].split("/")[-1]]))
            return {k: walk(v) for k, v in n.items() if k != "title"}
        return [walk(x) for x in n] if isinstance(n, list) else n
    return walk(schema)


def _think(role):
    return cfg(f"thinking.{role}", cfg("thinking.default", "low"))


def _charge_text(proj, role, mdl, res, kind="text"):
    tin, tout, _ = _usage(res)
    pin, pout = cfg(f"prices.text.{mdl}", [0, 0])
    proj and proj.charge({"kind": kind, "role": role, "model": mdl, "in": tin, "out": tout,
                          "usd": round(tin / 1e6 * pin + tout / 1e6 * pout, 5)})


def text(role, prompt, system="", proj=None, kind="text", search=False):
    mdl = model("writer" if role in ("screenwriter", "script_editor") else kind)
    body = dict(model=mdl, input=prompt, generation_config={"thinking_level": _think(role)})
    if system:
        body["system_instruction"] = system
    if search:
        body["tools"] = [{"type": "google_search"}]
    res = call("text", **body)
    _charge_text(proj, role, mdl, res)
    if search and proj:
        proj.charge({"kind": "search", "role": role, "model": mdl, "usd": 0})  # 5k/month free
    return (res.output_text or "").strip(), res


def ask(role, prompt, schema, system="", proj=None, search=False):
    """structured JSON answer validated by a pydantic model; one repair retry"""
    mdl = model("writer" if role in ("screenwriter", "script_editor") else "text")
    fmt = {"type": "text", "mime_type": "application/json", "schema": _inline_refs(schema.model_json_schema())}
    msg = prompt
    for attempt in range(2):
        body = dict(model=mdl, input=msg, response_format=fmt, generation_config={"thinking_level": _think(role)})
        if system:
            body["system_instruction"] = system
        if search:
            body["tools"] = [{"type": "google_search"}]
        res = call("text", **body)
        _charge_text(proj, role, mdl, res)
        raw = (res.output_text or "").strip()
        raw = re.sub(r"^```(?:json)?|```$", "", raw).strip()
        try:
            return schema.model_validate_json(raw)
        except Exception as e:
            if attempt:
                raise
            msg = f"{prompt}\n\nYour last answer failed validation: {str(e)[:600]}\nReturn valid JSON only."


def sources(res):
    # every url the search tool cited
    seen, out = set(), []

    def walk(n):
        if isinstance(n, dict):
            u = n.get("url") or n.get("uri")
            if isinstance(u, str) and u.startswith("http") and u not in seen:
                seen.add(u)
                out.append({"url": u, "title": n.get("title", "")})
            for v in n.values():
                walk(v)
        elif isinstance(n, list):
            for v in n:
                walk(v)
    try:
        walk(res.model_dump())
    except Exception:
        pass
    return out


def tts(txt, voice, style="", proj=None, role="narrator"):
    """returns (pcm int16 bytes, sample_rate)"""
    mdl = model("tts")
    item = {"type": "text", "text": txt}
    if style:
        item["annotations"] = [{"type": "speech_metadata", "style": style}]
    sc = {"voice": voice}
    if cfg("channel.speech_language"):
        sc["language"] = cfg("channel.speech_language")
    res = call("tts", model=mdl, input=[{"type": "user_input", "content": [item]}],
               response_format={"type": "audio", "mime_type": "audio/wav"},
               generation_config={"speech_config": [sc]})
    if not (res.output_audio and res.output_audio.data):
        raise NoOutput("no audio")
    raw = _b64(res.output_audio.data)
    if raw[:4] == b"RIFF":
        with wave.open(io.BytesIO(raw)) as w:
            pcm, sr = w.readframes(w.getnframes()), w.getframerate()
            if w.getnchannels() == 2:  # keep left channel
                import numpy as np
                pcm = np.frombuffer(pcm, "<i2")[::2].tobytes()
    else:
        pcm, sr = raw, getattr(res.output_audio, "sample_rate", None) or 24000
    tin, tout, audio = _usage(res)
    pin, pout = cfg(f"prices.tts.{mdl}", [0, 0])
    audio = audio or tout or int(len(pcm) / 2 / sr * 25)
    proj and proj.charge({"kind": "tts", "role": role, "model": mdl, "in": tin, "audio_tokens": audio,
                          "usd": round(tin / 1e6 * pin + audio / 1e6 * pout, 5)})
    return pcm, sr


def _img_item(path):
    p = Path(path)
    mime = "image/png" if p.suffix.lower() == ".png" else "image/jpeg"
    return {"type": "image", "data": base64.b64encode(p.read_bytes()).decode(), "mime_type": mime}


def image(prompt, out, refs=(), aspect="16:9", size=None, proj=None, role="illustrator"):
    mdl, size = model("image"), size or cfg("images.size", "2K")
    inp = [*map(_img_item, refs), {"type": "text", "text": prompt}] if refs else prompt
    res = call("image", model=mdl, input=inp,
               response_format={"type": "image", "mime_type": "image/jpeg", "aspect_ratio": aspect, "image_size": size},
               generation_config={"thinking_level": cfg("images.thinking", "minimal")})
    if not (res.output_image and res.output_image.data):
        raise NoOutput((res.output_text or "image blocked")[:300])
    Path(out).write_bytes(_b64(res.output_image.data))
    proj and proj.charge({"kind": "image", "role": role, "model": mdl, "size": size,
                          "usd": cfg(f"prices.image.{mdl}", {}).get(size, 0)})
    return out


def _fetch_file(vid, out):
    if getattr(vid, "data", None):
        Path(out).write_bytes(_b64(vid.data))
        return
    name = getattr(vid, "name", None) or re.sub(r".*/(files/[^/?:]+).*", r"\1", vid.uri or "")
    for _ in range(120):  # ~10 min
        st = str(getattr(client().files.get(name=name), "state", ""))
        if "ACTIVE" in st:
            break
        if "FAILED" in st:
            raise NoOutput(f"video file {name} failed")
        time.sleep(5)
    client().files.download(file=name, destination=str(out))


def video(prompt, out, seconds, start_image=None, proj=None, role="cinematographer"):
    mdl, res_ = model("video"), cfg("omni.resolution", "1080p")
    secs = int(max(3, min(cfg("omni.max_seconds", 15), round(seconds))))
    inp = [_img_item(start_image), {"type": "text", "text": prompt}] if start_image else prompt
    body = dict(model=mdl, input=inp, response_format={"type": "video", "aspect_ratio": "16:9", "resolution": res_,
                                                        "duration": f"{secs}s", "delivery": "uri"})
    if start_image:
        body["generation_config"] = {"video_config": {"task": "image_to_video"}}
    r = call("video", **body)
    if not r.output_video:
        raise NoOutput((r.output_text or "video blocked")[:300])
    _fetch_file(r.output_video, out)
    proj and proj.charge({"kind": "video", "role": role, "model": mdl, "seconds": secs, "res": res_,
                          "usd": round(secs * cfg(f"prices.video.{mdl}", {}).get(res_, 0), 4)})
    return out, secs


def music(prompt, out, proj=None, role="composer"):
    mdl = model("music")
    r = call("music", model=mdl, input=prompt)
    if not (r.output_audio and r.output_audio.data):
        raise NoOutput("no music")
    Path(out).write_bytes(_b64(r.output_audio.data))
    proj and proj.charge({"kind": "music", "role": role, "model": mdl, "usd": cfg(f"prices.music.{mdl}", 0)})
    return out


def see(image_path, question, proj=None, role="qa"):
    """ask the text model about an image (thumbnail text check)"""
    mdl = model("text")
    res = call("text", model=mdl, input=[_img_item(image_path), {"type": "text", "text": question}],
               generation_config={"thinking_level": "low"})
    _charge_text(proj, role, mdl, res)
    return (res.output_text or "").strip()
