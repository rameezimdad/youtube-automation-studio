"""
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)

Web panel for the video studio: login, videos, topic queue, ideas, settings, YouTube connect, autopilot timer.
Run: .venv/bin/uvicorn web.server:app --host 127.0.0.1 --port 8090   (Caddy in front for HTTPS)
"""
import contextlib, hashlib, hmac, json, os, re, secrets, shutil, sys, threading, time, tomllib
from datetime import datetime, timezone, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo, available_timezones

WEB = Path(__file__).resolve().parent
ROOT = WEB.parent
sys.path.insert(0, str(ROOT))

import studio_mcp as M                      # job spawn / state / read / write helpers (chdir ROOT)
from studio import config as C
from studio import autopilot as AP
from studio.project import Project, STEPS, slugify
from studio.pipeline import summary, CREW
from starlette.applications import Starlette
from starlette.concurrency import run_in_threadpool
from starlette.requests import Request
from starlette.responses import FileResponse, HTMLResponse, JSONResponse, PlainTextResponse
from starlette.routing import Route
from mcp.server.streamable_http_manager import StreamableHTTPSessionManager, StreamableHTTPASGIApp
from mcp.server.transport_security import TransportSecuritySettings

DATA = WEB / "data"
DATA.mkdir(mode=0o700, exist_ok=True)
DBF, LOGF, SESF = DATA / "panel.json", DATA / "logs.jsonl", DATA / "sessions.json"
ENVF, TOMLF = ROOT / ".env", ROOT / "settings.toml"
CONF = Path.home() / ".config" / "yt-studio"
SECRET = CONF / "client_secret.json"
SESSION_TTL, LOGIN_MAX, LOGIN_LOCK = 12 * 3600, 5, 900
PAGES = ["dashboard", "videos", "queue", "ideas", "logs", "settings"]
PERMS = {p: {"v": 1, "a": 1, "e": 1, "d": 1} for p in PAGES}
DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
_lk = threading.RLock()
_fails, _flows = {}, {}


class Auth(Exception):
    pass


class Refuse(Exception):
    def __init__(self, msg, help=None):
        super().__init__(msg)
        self.help = help


ok = lambda **o: {"success": True, **o}
now_iso = lambda: datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _write(f, data, text=False):
    tmp = f.with_suffix(f.suffix + ".tmp")
    tmp.write_text(data if text else json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")
    os.chmod(tmp, 0o600)
    tmp.replace(f)


# panel store: users, autopilot timer, last ideas, youtube channel cache
def _hash(pwd, salt=None):
    salt = salt or os.urandom(16)
    return "scrypt$" + salt.hex() + "$" + hashlib.scrypt(pwd.encode(), salt=salt, n=2 ** 14, r=8, p=1).hex()


def _pwd_ok(pwd, stored):
    try:
        _, s, h = stored.split("$")
        return hmac.compare_digest(_hash(pwd, bytes.fromhex(s)).split("$")[2], h)
    except ValueError:
        return False


def db():
    with _lk:
        if DBF.exists():
            return json.loads(DBF.read_text(encoding="utf-8"))
        d = {"users": [{"username": "admin", "email": "", "pwd": _hash("admin123"), "role": "Admin", "themeMode": "light",
                        "customColors": "", "created": now_iso()}],
             "autopilot": {"enabled": False, "days": ["Mon", "Wed", "Fri"], "time": "10:00", "tz": "Asia/Karachi", "last": ""},
             "ideas": [], "yt": {}}
        _write(DBF, d)
        return d


def db_put(fn):
    with _lk:
        d = db()
        out = fn(d)
        _write(DBF, d)
        return out


def add_log(user, action, details="", slug=""):
    with _lk, open(LOGF, "a", encoding="utf-8") as f:
        f.write(json.dumps({"Timestamp": now_iso(), "User": user, "Action": action, "Details": details, "Slug": slug}) + "\n")


def logs(slug=None, n=3000):
    if not LOGF.exists():
        return []
    rows = [json.loads(l) for l in LOGF.read_text(encoding="utf-8").splitlines()[-n:] if l.strip()]
    return [r for r in rows if not slug or r.get("Slug") == slug][::-1]


# sessions: token -> user, 12 h absolute, kept on disk so a restart keeps people signed in
def _sessions():
    try:
        s = json.loads(SESF.read_text())
    except (OSError, ValueError):
        s = {}
    t = time.time()
    return {k: v for k, v in s.items() if v["exp"] > t}


def who(tok):
    if not isinstance(tok, str) or len(tok) < 20:
        raise Auth()
    with _lk:
        s = _sessions().get(tok)
    if not s:
        raise Auth()
    u = next((u for u in db()["users"] if u["username"] == s["u"]), None)
    if not u:
        raise Auth()
    return {"u": u["username"], "role": u["role"], "tok": tok}


def boot_of(u):
    return {"username": u["username"], "email": u.get("email", ""), "role": u["role"], "permissions": PERMS, "canEditRbac": True,
            "themeMode": u.get("themeMode", "light"), "customColors": u.get("customColors", ""), "profileImage": "",
            "nav": nav_counts(), "stamps": {}}


# settings.toml: read fresh, write one key in place (comments and layout stay)
def toml():
    return tomllib.loads(TOMLF.read_text(encoding="utf-8"))


def _tval(v):
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return str(v)
    return json.dumps(v, ensure_ascii=False)


def toml_set(section, key, value):
    lines, sec, done = TOMLF.read_text(encoding="utf-8").splitlines(), None, False
    for i, l in enumerate(lines):
        m = re.match(r"^\[([\w.]+)\]", l)
        if m:
            sec = m.group(1)
            continue
        m = re.match(rf"^({re.escape(key)}\s*=\s*)(\"(?:[^\"\\]|\\.)*\"|\[[^\]]*\]|[^#\s]+)(\s*#.*)?$", l)
        if sec == section and m:
            lines[i] = m.group(1) + _tval(value) + (m.group(3) or "")
            done = True
            break
    if not done:
        raise Refuse(f"Setting {section}.{key} not found in settings.toml")
    text = "\n".join(lines) + "\n"
    tomllib.loads(text)                                          # never save a broken file
    _write(TOMLF, text, text=True)


def reload_cfg():
    C.CFG.clear()
    C.CFG.update(toml())


def env_key():
    if not ENVF.exists():
        return ""
    m = re.search(r"^GEMINI_API_KEY=(.*)$", ENVF.read_text(), re.M)
    return m.group(1).strip() if m else ""


def need_key():
    if not env_key():
        raise Refuse("Gemini API key is missing", {"title": "Add your Gemini key first", "steps": [
            "Open aistudio.google.com/apikey and create a key on a project with billing on.",
            "Go to Settings › Gemini API and paste the key, then press Save.",
            "Come back here and start the video again."], "acts": [{"label": "Open Settings", "icon": "fa-gear", "fn": "goPage", "arg": "settings"}]})


def yt_ready():
    return (CONF / f"token_{toml().get('youtube', {}).get('account', 'default')}.json").exists()


# videos: status words from state + job + log
def _alive_job(slug):
    j = M._job(slug)
    return j if j and M._alive(j["pid"]) else None


def _ap_slug():
    j = _alive_job("_autopilot")
    if not j:
        return None
    best = None
    for d in C.PROJECTS.iterdir():
        t = d / "topic.json"
        if t.exists() and t.stat().st_mtime >= j["started"] - 5 and (not best or t.stat().st_mtime > best[1]):
            best = (d.name, t.stat().st_mtime)
    return best and best[0]


def vrow(slug, ap=None):
    p = Project(slug)
    s, t = summary(p), p.topic
    tail = M._tail(p.dir / "run.log", 6)
    ex = re.findall(r"^EXIT (\d+)$", tail, re.M)
    running = bool(_alive_job(slug)) or slug == ap
    pub = s["published"] or {}
    last_exit = int(ex[-1]) if ex and not running else None
    st = ("running" if running else "published" if pub.get("url") or pub.get("id") else "failed" if last_exit
          else "draft" if not s["done"] else "ready" if s["next"] == "upload" else "done" if not s["next"] else "paused")
    return {"slug": slug, "topic": t["topic"], "minutes": t.get("minutes") or C.cfg("video.minutes"), "created": t.get("created", ""),
            "status": st, "done": len(s["done"]), "total": len(STEPS), "pct": round(len(s["done"]) * 100 / len(STEPS)),
            "next": s["next"] or "", "spent": round(s["spent_usd"], 2), "url": pub.get("url", ""), "publishAt": pub.get("publish_at", "")}


def vlist():
    ap = _ap_slug()
    out = []
    for d in sorted(C.PROJECTS.iterdir()):
        if (d / "topic.json").exists() and not d.name.startswith("_"):
            try:
                out.append(vrow(d.name, ap))
            except (SystemExit, Exception) as e:
                print("vrow", d.name, e, file=sys.stderr)
    return out


WAIT = {"draft", "paused", "ready", "failed"}


def nav_counts():
    v = vlist()
    return {"videos": sum(r["status"] in WAIT for r in v), "running": sum(r["status"] == "running" for r in v)}


def _slug(slug):
    if not isinstance(slug, str) or not M.SLUG.match(slug) or not (C.PROJECTS / slug / "topic.json").exists():
        raise Refuse("Video not found")
    return slug


def _topic(t):
    t = re.sub(r"\s+", " ", str(t or "")).strip()
    if not 5 <= len(t) <= 200:
        raise Refuse("Topic: 5 to 200 characters")
    return t


def _mins(m):
    if m in (None, ""):
        return None
    try:
        m = float(m)
    except (TypeError, ValueError):
        raise Refuse("Minutes must be a number")
    if not 1 <= m <= 60:
        raise Refuse("Minutes: 1 to 60")
    return m


def _spend():
    by_m, tot = {}, 0.0
    for d in C.PROJECTS.iterdir():
        f = d / "ledger.jsonl"
        if not f.exists():
            continue
        for l in f.read_text().splitlines():
            if l.strip():
                r = json.loads(l)
                by_m[r.get("ts", "")[:7]] = by_m.get(r.get("ts", "")[:7], 0) + r.get("usd", 0)
                tot += r.get("usd", 0)
    return by_m, tot


# ============== endpoints (me = signed-in user; args after the token) ==============
def authenticateUser(req, username=None, password=None):
    name = str(username or "").strip()[:80]
    key = (req.client.host if req.client else "-") + "|" + name.lower()
    f = _fails.get(key, [0, 0])
    if f[0] >= LOGIN_MAX and f[1] > time.time():
        add_log(name, "Login Blocked", "Too many failed attempts")
        return {"success": False, "message": "Too many failed attempts. Try again in 15 minutes."}
    u = next((u for u in db()["users"] if u["username"].lower() == name.lower() or (u.get("email") and u["email"].lower() == name.lower())), None)
    if not u or not _pwd_ok(str(password or ""), u["pwd"]):
        _fails[key] = [f[0] + 1 if f[1] > time.time() else 1, time.time() + LOGIN_LOCK]
        add_log(name, "Login Failed", "Wrong username or password")
        return {"success": False, "message": "Invalid username or password"}
    _fails.pop(key, None)
    tok = secrets.token_urlsafe(32)
    with _lk:
        s = _sessions()
        s[tok] = {"u": u["username"], "exp": time.time() + SESSION_TTL}
        _write(SESF, s)
    add_log(u["username"], "Login Success", "Signed in")
    return ok(token=tok, **boot_of(u))


def logout(me):
    with _lk:
        s = _sessions()
        s.pop(me["tok"], None)
        _write(SESF, s)
    return ok()


def getBoot(me, have=None):
    return ok(**boot_of(next(u for u in db()["users"] if u["username"] == me["u"])))


def getNavCounts(me):
    return ok(nav=nav_counts())


def batch(me, calls=None):
    out = []
    for c in (calls or [])[:12]:
        f = API.get(str(c[0])) if isinstance(c, list) and c else None
        out.append(call(f, me, c[1] if len(c) > 1 and isinstance(c[1], list) else []) if f and c[0] in READS
                   else {"success": False, "message": "Not a batchable read"})
    return ok(out=out)


def updateUserSettings(me, d=None):
    d = d or {}

    def put(db_):
        u = next(u for u in db_["users"] if u["username"] == me["u"])
        if d.get("themeMode") in ("light", "dark"):
            u["themeMode"] = d["themeMode"]
        if isinstance(d.get("customColors"), str) and len(d["customColors"]) < 4000:
            u["customColors"] = d["customColors"]
    db_put(put)
    return ok()


def changePassword(me, old=None, new=None):
    new = str(new or "")
    if len(new) < 8:
        raise Refuse("New password: at least 8 characters")
    u = next(u for u in db()["users"] if u["username"] == me["u"])
    if not _pwd_ok(str(old or ""), u["pwd"]):
        raise Refuse("Current password is wrong")

    def put(db_):
        next(x for x in db_["users"] if x["username"] == me["u"])["pwd"] = _hash(new)
    db_put(put)
    with _lk:                                                     # sign out every other session
        s = {k: v for k, v in _sessions().items() if v["u"] != me["u"] or k == me["tok"]}
        _write(SESF, s)
    add_log(me["u"], "Password Changed", "Other sessions signed out")
    return ok(message="Password changed")


def getDashboardStats(me):
    v, (by_m, tot), d = vlist(), _spend(), db()
    mon = datetime.now(timezone.utc)
    months = [(mon.replace(day=1) - timedelta(days=31 * i)).strftime("%Y-%m") for i in range(5, -1, -1)]
    q = AP.load()
    return ok(data={
        "videos": len(v), "published": sum(r["status"] == "published" for r in v), "running": sum(r["status"] == "running" for r in v),
        "waiting": sum(r["status"] in WAIT for r in v), "queue": sum(x["status"] == "pending" for x in q),
        "spentMonth": round(by_m.get(mon.strftime("%Y-%m"), 0), 2), "spentTotal": round(tot, 2),
        "spend6": [[m, round(by_m.get(m, 0), 2)] for m in months],
        "byStatus": {k: sum(r["status"] == k for r in v) for k in ("draft", "running", "paused", "failed", "ready", "done", "published")},
        "key": bool(env_key()), "youtube": yt_ready(), "channel": d.get("yt", {}).get("title", ""),
        "autopilot": d["autopilot"], "budget": toml().get("budget", {}).get("max_usd"), "mcp": mcp_state(d),
        "defaultPwd": any(_pwd_ok("admin123", u["pwd"]) for u in d["users"] if u["username"] == me["u"]),
        "recent": sorted(v, key=lambda r: r["created"], reverse=True)[:6], "activity": logs(n=400)[:8]})


def getVideos(me):
    return ok(data=vlist())


def getVideo(me, slug=None):
    slug = _slug(slug)
    p = Project(slug)
    s, row = summary(p), vrow(slug, _ap_slug())
    est = None
    if p.done("scenes"):
        try:
            from studio.media import estimate
            e, parts, mins = estimate(p)
            est = {"usd": e, "minutes": mins}
        except (SystemExit, Exception) as e:
            print("estimate", slug, e, file=sys.stderr)
    roles = {st: (r, j) for st, r, j, _ in CREW}
    steps = [{"step": st, "role": roles[st][0], "job": roles[st][1], "done": p.state()["done"].get(st, "")} for st in STEPS]
    files = sorted(f.name for f in p.dir.iterdir() if f.is_file() and M.NAME.match(f.name))
    _, _, ledger = p.spent()
    return ok(data={**row, "steps": steps, "estimate": est, "spentBy": s["spent_by"], "budget": toml().get("budget", {}).get("max_usd"),
                    "files": files, "published": s["published"], "hasFinal": p.has("final.mp4"), "hasThumb": p.has("thumbnail.jpg"),
                    "hasPreview": p.has("build/preview.jpg"), "ledger": ledger[-300:][::-1], "activity": logs(slug)[:200],
                    "job": (M._job(slug) or {}).get("label", ""), "ytReady": yt_ready()})


def getVideoLog(me, slug=None, n=200):
    slug = _slug(slug)
    j = _alive_job(slug) or (_alive_job("_autopilot") if slug == _ap_slug() else None)
    f = C.PROJECTS / slug / "run.log"
    if j and slug == _ap_slug() and not _alive_job(slug):
        f = C.PROJECTS / "_autopilot" / "run.log"
    return ok(data={"log": M._tail(f, min(int(n or 200), 1000)), "running": bool(j)})


def getVideoFile(me, slug=None, name=None):
    slug = _slug(slug)
    try:
        return ok(data=M.studio_read(slug, str(name or "")))
    except ValueError as e:
        raise Refuse(str(e))


def saveVideoFile(me, slug=None, name=None, content=None):
    slug = _slug(slug)
    try:
        r = M.studio_write(slug, str(name or ""), str(content or ""))
    except (ValueError, Exception) as e:
        raise Refuse("Not saved: " + str(e)[:400])
    add_log(me["u"], "File Saved", f"{slug} · {name}", slug)
    return ok(message=f"{name} saved" + (f" — redo from '{r['redo']}' to use it" if r.get("redo") else ""), redo=r.get("redo"))


def _start(slug, until=None, only=None, redo=None):
    need_key()
    if _alive_job("_autopilot") and _ap_slug() == slug:
        raise Refuse("Autopilot is making this video right now")
    for v in (until, only, redo):
        if v and v not in STEPS:
            raise Refuse(f"Unknown step {v}")
    r = M.studio_run(slug, until or None, only or None, redo or None)
    if not r.get("started"):
        raise Refuse(r.get("reason", "Could not start"))
    return r


def createVideo(me, d=None):
    d = d or {}
    topic, mins = _topic(d.get("topic")), _mins(d.get("minutes"))
    if (C.PROJECTS / slugify(topic) / "topic.json").exists():
        raise Refuse("A video with this topic already exists")
    start = d.get("start") or "none"
    if start != "none":
        need_key()
    p = Project.create(topic, mins)
    add_log(me["u"], "Video Added", topic, p.slug)
    if start != "none":
        _start(p.slug, until={"edit": "edit", "prompts": "prompts"}.get(start))
        add_log(me["u"], "Video Started", f"{p.slug} · {start}", p.slug)
    return ok(message="Video created" + (" and started" if start != "none" else ""), slug=p.slug, row=vrow(p.slug))


def runVideo(me, slug=None, d=None):
    slug, d = _slug(slug), d or {}
    r = _start(slug, d.get("until"), d.get("only"), d.get("redo"))
    add_log(me["u"], "Video Started", f"{slug} · {r['job']}", slug)
    return ok(message="Started: " + (r["job"].replace("run " + slug, "").replace("--", "").strip() or "all steps"))


def stopVideo(me, slug=None):
    slug = _slug(slug)
    r = M.studio_stop(slug)
    if not r.get("stopped") and slug == _ap_slug():
        r = M.studio_stop("_autopilot")
    if not r.get("stopped"):
        raise Refuse("Nothing is running for this video")
    add_log(me["u"], "Video Stopped", slug, slug)
    return ok(message="Stopped. Files made so far are kept.")


def uploadVideo(me, slug=None, d=None):
    slug, d = _slug(slug), d or {}
    if not yt_ready():
        raise Refuse("YouTube is not connected", {"title": "Connect YouTube first", "steps": [
            "Settings › YouTube: upload the OAuth client JSON from Google Cloud.",
            "Press Connect, sign in with the channel's Google account, then paste the address you land on.",
            "Come back and press Upload again."], "acts": [{"label": "Open Settings", "icon": "fa-gear", "fn": "goPage", "arg": "settings"}]})
    if not Project(slug).has("final.mp4"):
        raise Refuse("The video is not rendered yet — run all steps first")
    pv = d.get("privacy") or None
    if pv and pv not in ("schedule", "public", "unlisted", "private"):
        raise Refuse("Bad privacy")
    at = d.get("publishAt") or None
    if at and not re.match(r"^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?Z$", at):
        raise Refuse("Publish time must be ISO UTC, e.g. 2026-12-01T12:00:00Z")
    r = M.youtube_upload(slug, pv, at, bool(d.get("force")))
    if not r.get("started"):
        raise Refuse(r.get("reason", "Could not start the upload"))
    add_log(me["u"], "Upload Started", f"{slug} · {pv or 'default'}", slug)
    return ok(message="Upload started — it runs in the background")


def previewVideo(me, slug=None):
    slug = _slug(slug)
    r = M.studio_preview(slug)
    if not r.get("preview"):
        raise Refuse(r.get("reason", "Nothing to preview yet"))
    return ok(url=f"/media/{slug}/build/preview.jpg?t={int(time.time())}")


def bulkImportVideos(me, rows=None):
    made, bad = [], []
    for i, r in enumerate((rows or [])[:200]):
        try:
            t, m = _topic((r or {}).get("topic")), _mins((r or {}).get("minutes"))
            if (C.PROJECTS / slugify(t) / "topic.json").exists() or any(slugify(t) == slugify(x) for x in made):
                raise Refuse("already exists")
            Project.create(t, m)
            made.append(t)
        except (Refuse, SystemExit) as e:
            bad.append(f"row {i + 2}: {e}")
    add_log(me["u"], "Videos Imported", f"{len(made)} added, {len(bad)} skipped")
    return ok(message=f"{len(made)} imported, {len(bad)} skipped", errors=bad)


# topic queue
def getQueue(me):
    v = {r["slug"]: r["status"] for r in vlist()}
    return ok(data=[{**x, "minutes": x.get("minutes") or "", "video": v.get(x.get("slug", ""), "")} for x in AP.load()])


def addQueue(me, d=None):
    d = d or {}
    t, m = _topic(d.get("topic")), _mins(d.get("minutes"))
    if any(x["topic"].lower() == t.lower() for x in AP.load()):
        raise Refuse("This topic is already in the queue")
    AP.add(t, m)
    add_log(me["u"], "Topic Added", t)
    return ok(message="Topic added")


def bulkImportQueue(me, rows=None):
    have, n, bad = {x["topic"].lower() for x in AP.load()}, 0, []
    for i, r in enumerate((rows or [])[:500]):
        try:
            t, m = _topic((r or {}).get("topic")), _mins((r or {}).get("minutes"))
            if t.lower() in have:
                raise Refuse("already in the queue")
            AP.add(t, m)
            have.add(t.lower())
            n += 1
        except Refuse as e:
            bad.append(f"row {i + 2}: {e}")
    add_log(me["u"], "Topics Imported", f"{n} added, {len(bad)} skipped")
    return ok(message=f"{n} imported, {len(bad)} skipped", errors=bad)


def deleteQueue(me, topics=None):
    ts = {str(t) for t in (topics or [])}
    q = AP.load()
    keep = [x for x in q if not (x["topic"] in ts and x["status"] == "pending")]
    if len(keep) == len(q):
        raise Refuse("Only waiting topics can be removed")
    AP.save(keep)
    add_log(me["u"], "Topics Removed", f"{len(q) - len(keep)} removed")
    return ok(message=f"{len(q) - len(keep)} removed")


def startQueueItem(me, topic=None):
    need_key()
    q = AP.load()
    x = next((x for x in q if x["topic"] == topic and x["status"] == "pending"), None)
    if not x:
        raise Refuse("Topic not waiting in the queue")
    if (C.PROJECTS / slugify(x["topic"]) / "topic.json").exists():
        raise Refuse("A video with this topic already exists")
    p = Project.create(x["topic"], x.get("minutes") or toml().get("autopilot", {}).get("minutes"))
    x.update(status="taken", slug=p.slug, taken=now_iso())
    AP.save(q)
    _start(p.slug)
    add_log(me["u"], "Video Started", f"{p.slug} · from queue", p.slug)
    return ok(message="Video started from the queue", slug=p.slug)


def fillQueue(me, n=5):
    need_key()
    AP.fill(max(1, min(int(n or 5), 10)))
    add_log(me["u"], "Queue Filled", "Producer pitched new topics")
    return ok(message="New topics added")


def runAutopilotNow(me):
    need_key()
    if _alive_job("_autopilot"):
        raise Refuse("Autopilot is already making a video")
    r = M._spawn("_autopilot", ["autopilot", "--agent", "none"], "autopilot")
    add_log(me["u"], "Autopilot Run", "Started by hand")
    return ok(message="Autopilot started: it takes the next queue topic and makes the whole video")


# ideas
def getIdeas(me):
    return ok(data=db().get("ideas", []))


def makeIdeas(me, n=10):
    need_key()
    from studio.crew import ideas
    got = [{"title": x.title, "angle": getattr(x, "angle", ""), "hook": getattr(x, "hook_question", ""), "at": now_iso()}
           for x in ideas(max(3, min(int(n or 10), 20)))]
    db_put(lambda d: d.__setitem__("ideas", got + d.get("ideas", [])[:40]))
    add_log(me["u"], "Ideas Generated", f"{len(got)} ideas")
    return ok(message=f"{len(got)} new ideas", data=got)


# settings
FIELDS = {  # section.key: (type, rule)
    "channel.name": ("str", 60), "channel.niche": ("str", 500), "channel.audience": ("str", 300), "channel.language": ("str", 40),
    "channel.speech_language": ("str", 12), "channel.intro_line": ("str", 300), "channel.cta": ("str", 300),
    "video.minutes": ("num", (1, 60)), "omni.mode": ("pick", ("full", "hybrid")), "omni.clips": ("int", (1, 300)),
    "omni.resolution": ("pick", ("720p", "1080p")), "budget.max_usd": ("num", (1, 2000)),
    "youtube.auto_upload": ("bool", None), "youtube.privacy": ("pick", ("schedule", "public", "unlisted", "private")),
    "youtube.days": ("days", None), "youtube.times": ("times", None), "youtube.timezone": ("tz", None),
    "youtube.min_lead_hours": ("int", (0, 168)), "youtube.playlist_id": ("str", 64),
    "autopilot.fill_from_ideas": ("bool", None), "autopilot.minutes": ("num", (1, 60)),
}


def _clean(t, rule, v, label):
    if t == "str":
        v = str(v or "").strip()
        if len(v) > rule:
            raise Refuse(f"{label}: at most {rule} characters")
        return v
    if t in ("num", "int"):
        try:
            v = int(v) if t == "int" else float(v)
        except (TypeError, ValueError):
            raise Refuse(f"{label} must be a number")
        if not rule[0] <= v <= rule[1]:
            raise Refuse(f"{label}: {rule[0]} to {rule[1]}")
        return v
    if t == "pick":
        if v not in rule:
            raise Refuse(f"{label}: pick one of {', '.join(rule)}")
        return v
    if t == "bool":
        return bool(v)
    if t == "days":
        v = [x for x in DAYS if x in (v or [])]
        if not v:
            raise Refuse("Pick at least one day")
        return v
    if t == "times":
        v = sorted({str(x).strip() for x in (v or []) if re.match(r"^([01]\d|2[0-3]):[0-5]\d$", str(x).strip())})
        if not v:
            raise Refuse("Add at least one time as HH:MM")
        return v
    if t == "tz":
        if v not in available_timezones():
            raise Refuse("Unknown time zone")
        return v


def getSettings(me):
    t, d = toml(), db()
    vals = {k: t.get(k.split(".")[0], {}).get(k.split(".")[1]) for k in FIELDS}
    k = env_key()
    du = shutil.disk_usage(ROOT)
    return ok(data={"values": vals, "key": {"set": bool(k), "tail": k[-4:] if k else ""}, "secret": SECRET.exists(), "youtube": yt_ready(), "mcp": mcp_state(d),
                    "channel": d.get("yt", {}), "autopilot": d["autopilot"], "intro": (C.ASSETS / "intro" / "intro.mp4").exists(),
                    "timezones": sorted(z for z in available_timezones() if "/" in z and not z.startswith(("Etc", "SystemV", "posix", "right"))),
                    "server": {"disk_free_gb": round(du.free / 1e9, 1), "disk_total_gb": round(du.total / 1e9, 1), "python": sys.version.split()[0],
                               "ffmpeg": bool(shutil.which("ffmpeg")), "folder": str(ROOT)}})


def saveSettings(me, values=None):
    values, out = values or {}, []
    for k, v in values.items():
        if k not in FIELDS:
            raise Refuse(f"Unknown setting {k}")
        t, rule = FIELDS[k]
        out.append((k, _clean(t, rule, v, k.split(".")[1].replace("_", " ").capitalize())))
    for k, v in out:
        toml_set(*k.split("."), v)
    reload_cfg()
    add_log(me["u"], "Settings Updated", ", ".join(k for k, _ in out))
    return ok(message="Settings saved")


def saveGeminiKey(me, key=None):
    key = str(key or "").strip()
    if not re.match(r"^[A-Za-z0-9_\-]{30,80}$", key):
        raise Refuse("That does not look like a Gemini API key")
    txt = ENVF.read_text() if ENVF.exists() else ""
    txt = re.sub(r"^GEMINI_API_KEY=.*$", "GEMINI_API_KEY=" + key, txt, flags=re.M) if re.search(r"^GEMINI_API_KEY=", txt, re.M) \
        else txt.rstrip("\n") + ("\n" if txt else "") + "GEMINI_API_KEY=" + key + "\n"
    _write(ENVF, txt, text=True)
    os.environ["GEMINI_API_KEY"] = key
    add_log(me["u"], "Gemini Key Saved", "…" + key[-4:])
    return ok(message="Key saved")


def testGemini(me):
    need_key()
    from studio import gemini as g
    cache = C.PROJECTS / ".models_cache.json"
    if cache.exists():
        cache.unlink()
    g._models = None
    ms = g.available_models()
    if not ms:
        raise Refuse("The key did not work — check it is active and billing is on")
    return ok(message=f"Key works — {len(ms)} models available")


def saveAutopilot(me, d=None):
    d = d or {}
    a = {"enabled": bool(d.get("enabled")), "days": _clean("days", None, d.get("days"), "Days"),
         "time": _clean("times", None, [d.get("time")], "Time")[0], "tz": _clean("tz", None, d.get("tz"), "Time zone")}
    if a["enabled"]:
        need_key()
    db_put(lambda x: x["autopilot"].update(a))
    add_log(me["u"], "Autopilot Updated", ("On · " + ", ".join(a["days"]) + " " + a["time"] + " " + a["tz"]) if a["enabled"] else "Off")
    return ok(message="Autopilot " + ("on" if a["enabled"] else "off"))


def saveClientSecret(me, text=None):
    try:
        j = json.loads(str(text or ""))
    except ValueError:
        raise Refuse("That file is not JSON")
    c = j.get("installed") or {}
    if not c.get("client_id") or not c.get("client_secret"):
        raise Refuse("Use the OAuth client of type Desktop app (the JSON has an \"installed\" block)")
    CONF.mkdir(parents=True, exist_ok=True)
    os.chmod(CONF, 0o700)
    _write(SECRET, j)
    add_log(me["u"], "YouTube Client Saved", c["client_id"][:12] + "…")
    return ok(message="OAuth client saved — now press Connect")


def youtubeAuthStart(me):
    if not SECRET.exists():
        raise Refuse("Upload the OAuth client JSON first")
    from google_auth_oauthlib.flow import Flow
    from studio.youtube import SCOPES
    fl = Flow.from_client_secrets_file(str(SECRET), SCOPES, redirect_uri="http://localhost:8765/")
    url, state = fl.authorization_url(access_type="offline", prompt="consent")
    _flows.clear()
    _flows[state] = (fl, time.time())
    return ok(url=url)


def youtubeAuthFinish(me, pasted=None):
    from urllib.parse import urlparse, parse_qs
    q = parse_qs(urlparse(str(pasted or "").strip()).query)
    code, state = (q.get("code") or [""])[0], (q.get("state") or [""])[0]
    if not code:
        raise Refuse("Paste the whole address from the browser bar (it starts with http://localhost:8765/?state=…)")
    fl = _flows.get(state) or next(iter(_flows.values()), None)
    if not fl or time.time() - fl[1] > 900:
        raise Refuse("This sign-in expired — press Connect again")
    try:
        fl[0].fetch_token(code=code)
    except Exception as e:
        raise Refuse("Google refused the code: " + str(e)[:200] + " — press Connect again")
    from studio.youtube import _token, channel
    t = _token()
    t.write_text(fl[0].credentials.to_json())
    os.chmod(t, 0o600)
    _flows.clear()
    ch = channel()
    db_put(lambda d: d.__setitem__("yt", {**ch, "checked": now_iso()}))
    add_log(me["u"], "YouTube Connected", ch.get("title") or "no channel on this login")
    return ok(message="Connected: " + (ch.get("title") or "this login has no channel"), channel=ch)


def youtubeCheck(me):
    if not yt_ready():
        raise Refuse("YouTube is not connected")
    from studio.youtube import channel, next_slot
    ch = {**channel(), "next_slot": next_slot(), "checked": now_iso()}
    db_put(lambda d: d.__setitem__("yt", ch))
    return ok(message="Connected: " + (ch.get("title") or "?"), channel=ch)


def makeIntro(me):
    need_key()
    r = M.studio_intro(redo=(C.ASSETS / "intro" / "intro.mp4").exists())
    if not r.get("started"):
        raise Refuse(r.get("reason", "Could not start"))
    add_log(me["u"], "Intro Started", "Branded channel intro (~$0.9)")
    return ok(message="Intro is being made in the background (a few minutes)")


def getLogs(me):
    return ok(data=logs())


# MCP over HTTP: Claude Code / Codex drive the studio with one bearer token (only its hash is kept)
def mcp_state(d):
    m = d.get("mcp") or {}
    return {"hasToken": bool(m.get("hash")), "created": m.get("created", ""), "lastUsed": m.get("last_used", ""), "client": m.get("client", "")}


def makeMcpToken(me):
    tok = "yts_" + secrets.token_urlsafe(32)
    db_put(lambda d: d.__setitem__("mcp", {"hash": hashlib.sha256(tok.encode()).hexdigest(), "created": now_iso(), "last_used": "", "client": ""}))
    add_log(me["u"], "MCP Token Created", "Old token stops working")
    return ok(message="Token created — copy it now, it is shown only once", token=tok)


def revokeMcpToken(me):
    db_put(lambda d: d.pop("mcp", None))
    add_log(me["u"], "MCP Token Revoked", "AI clients disconnected")
    return ok(message="Token removed — AI clients are disconnected")


_mcp_seen = {"t": 0}


def mcp_ok(tok, ua):
    m = db().get("mcp") or {}
    if not tok or not m.get("hash") or not hmac.compare_digest(hashlib.sha256(tok.encode()).hexdigest(), m["hash"]):
        return False
    if time.time() - _mcp_seen["t"] > 60:                         # last-used stamp, at most once a minute
        _mcp_seen["t"] = time.time()
        db_put(lambda d: d["mcp"].update(last_used=now_iso(), client=ua[:80]) if d.get("mcp") else None)
    return True


READS = {"getBoot", "getNavCounts", "getDashboardStats", "getVideos", "getQueue", "getIdeas", "getLogs", "getSettings"}
API = {f.__name__: f for f in (authenticateUser, logout, getBoot, getNavCounts, batch, updateUserSettings, changePassword,
                               getDashboardStats, getVideos, getVideo, getVideoLog, getVideoFile, saveVideoFile, createVideo, runVideo,
                               stopVideo, uploadVideo, previewVideo, bulkImportVideos, getQueue, addQueue, bulkImportQueue, deleteQueue,
                               startQueueItem, fillQueue, runAutopilotNow, getIdeas, makeIdeas, getSettings, saveSettings, saveGeminiKey,
                               testGemini, saveAutopilot, saveClientSecret, youtubeAuthStart, youtubeAuthFinish, youtubeCheck,
                               makeIntro, getLogs, makeMcpToken, revokeMcpToken)}


def call(f, me, args):
    try:
        return f(me, *args)
    except Refuse as e:
        return {"success": False, "message": str(e), **({"help": e.help} if e.help else {})}
    except Auth:
        raise
    except TypeError as e:
        print("api args", f.__name__, e, file=sys.stderr)
        return {"success": False, "message": "Bad request"}
    except SystemExit as e:
        return {"success": False, "message": str(e)}
    except Exception as e:
        print("api", f.__name__, repr(e), file=sys.stderr)
        return {"success": False, "message": "Error: " + str(e)[:300]}


# ============== autopilot timer: one video at the set days + time (owner's time zone) ==============
def _tick():
    a = db()["autopilot"]
    if not a.get("enabled"):
        return
    t = datetime.now(ZoneInfo(a.get("tz") or "UTC"))
    key = t.strftime("%Y-%m-%d ") + a["time"]
    hh, mm = map(int, a["time"].split(":"))
    due = t.replace(hour=hh, minute=mm, second=0, microsecond=0)
    if t.strftime("%a") not in a["days"] or a.get("last") == key or not due <= t < due + timedelta(hours=2) or _alive_job("_autopilot"):
        return
    db_put(lambda d: d["autopilot"].__setitem__("last", key))
    if not env_key():
        return add_log("autopilot", "Autopilot Skipped", "No Gemini key")
    M._spawn("_autopilot", ["autopilot", "--agent", "none"], "autopilot")
    add_log("autopilot", "Autopilot Run", "Timer " + key + " " + a.get("tz", ""))


def _timer():
    while True:
        try:
            _tick()
        except Exception as e:
            print("timer", repr(e), file=sys.stderr)
        time.sleep(30)


# ============== HTTP ==============
_page = {"key": None, "html": ""}


def page_html():
    parts = [WEB / "index.html", WEB / "app.css", WEB / "app.jsx"]
    key = tuple(p.stat().st_mtime for p in parts)
    if _page["key"] != key:
        idx, css, jsx = (p.read_text(encoding="utf-8") for p in parts)
        _page.update(key=key, html=idx.replace("/*@@CSS@@*/", css).replace("//@@JSX@@", jsx))
    return _page["html"]


HDRS = {"X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()"}


async def index(req):
    return HTMLResponse(page_html(), headers={**HDRS, "Cache-Control": "no-cache"})


async def api(req: Request):
    fn = req.path_params["fn"]
    f = API.get(fn)
    if not f:
        return JSONResponse({"success": False, "message": "Unknown call"}, 404)
    try:
        body = await req.json()
    except ValueError:
        body = {}
    args = body.get("args") if isinstance(body, dict) and isinstance(body.get("args"), list) else []
    try:
        if fn == "authenticateUser":
            r = await run_in_threadpool(f, req, *args[:2])
        else:
            me = await run_in_threadpool(who, args[0] if args else None)
            r = await run_in_threadpool(call, f, me, args[1:])
    except Auth:
        r = {"success": False, "code": "AUTH", "message": "Session expired. Please login again."}
    res = JSONResponse(r, headers={**HDRS, "Cache-Control": "no-store"})
    secure = req.url.scheme == "https" or req.headers.get("x-forwarded-proto") == "https"
    if fn == "authenticateUser" and r.get("success"):
        res.set_cookie("yts", r["token"], max_age=SESSION_TTL, httponly=True, secure=secure, samesite="strict")
    if fn == "logout":
        res.delete_cookie("yts")
    return res


MEDIA_OK = {".mp4", ".jpg", ".jpeg", ".png", ".wav", ".mp3", ".srt"}


async def media(req: Request):
    try:
        await run_in_threadpool(who, req.cookies.get("yts"))
    except Auth:
        return PlainTextResponse("Sign in first", 401)
    slug = req.path_params["slug"]
    if not M.SLUG.match(slug):
        return PlainTextResponse("Not found", 404)
    base = (C.PROJECTS / slug).resolve()
    f = (base / req.path_params["path"]).resolve()
    if base not in f.parents or f.suffix.lower() not in MEDIA_OK or not f.is_file():
        return PlainTextResponse("Not found", 404)
    return FileResponse(f, headers={**HDRS, "Cache-Control": "private, max-age=60"})


async def health(req):
    return PlainTextResponse("ok")


_mcp_mgr = StreamableHTTPSessionManager(app=M.mcp._lowlevel_server, json_response=True, stateless=True,
                                        security_settings=TransportSecuritySettings(enable_dns_rebinding_protection=False))
_mcp_asgi = StreamableHTTPASGIApp(_mcp_mgr)


class McpEntry:
    # bearer token first; the token is what stops other sites, so the host check stays off
    async def __call__(self, scope, receive, send):
        h = {k.decode().lower(): v.decode() for k, v in scope.get("headers", [])}
        a = h.get("authorization", "")
        tok = a[7:].strip() if a.lower().startswith("bearer ") else ""
        if not await run_in_threadpool(mcp_ok, tok, h.get("user-agent", "")):
            return await JSONResponse({"error": "unauthorized", "hint": "Settings › MCP: create a token"}, 401,
                                      headers={"WWW-Authenticate": "Bearer"})(scope, receive, send)
        await _mcp_asgi(scope, receive, send)


@contextlib.asynccontextmanager
async def lifespan(app):
    db()
    threading.Thread(target=_timer, daemon=True).start()
    async with _mcp_mgr.run():
        yield


app = Starlette(routes=[Route("/", index), Route("/api/{fn}", api, methods=["POST"]),
                        Route("/media/{slug}/{path:path}", media), Route("/healthz", health),
                        Route("/mcp", McpEntry(), methods=["GET", "POST", "DELETE"])], lifespan=lifespan, max_body_size=2_000_000)
