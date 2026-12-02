"""
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)
"""
import hashlib, json, re, sys, threading, time
from datetime import datetime, timezone
from pathlib import Path
from .config import PROJECTS

# step order = production order
STEPS = ["brief", "research", "script", "edit", "scenes", "design", "casting", "shots",
         "prompts", "cast", "images", "voice", "timeline", "clips", "music", "mix",
         "render", "thumbnail", "seo", "qa", "upload"]

_lock = threading.Lock()


def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def slugify(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:60] or "video"


def h8(*parts):
    return hashlib.sha1(json.dumps(parts, sort_keys=True, default=str).encode()).hexdigest()[:8]


def log(role, msg):
    print(f"{time.strftime('%H:%M:%S')} [{role}] {msg}", file=sys.stderr, flush=True)  # stdout stays clean for MCP


class Project:
    def __init__(self, slug):
        self.slug, self.dir = slug, PROJECTS / slug
        if not self.dir.exists():
            raise SystemExit(f"No project '{slug}'. Make one: python studio.py new \"<topic>\"")

    @classmethod
    def create(cls, topic, minutes=None, slug=None):
        slug = slug or slugify(topic)
        d = PROJECTS / slug
        if d.exists():
            raise SystemExit(f"Project '{slug}' already exists.")
        for sub in ("images", "cast", "audio", "clips", "music", "build"):
            (d / sub).mkdir(parents=True)
        p = cls(slug)
        p.save("topic.json", {"topic": topic, "minutes": minutes, "created": now()})
        p.save("state.json", {"done": {}})
        return p

    def path(self, name):
        return self.dir / name

    def has(self, name):
        return self.path(name).exists()

    def load(self, name, default=None):
        f = self.path(name)
        if not f.exists():
            if default is not None:
                return default
            raise SystemExit(f"{self.slug}: {name} missing, run the earlier step first.")
        return json.loads(f.read_text(encoding="utf-8")) if name.endswith(".json") else f.read_text(encoding="utf-8")

    def save(self, name, data):
        f = self.path(name)
        f.parent.mkdir(parents=True, exist_ok=True)
        tmp = f.with_suffix(f.suffix + ".tmp")
        tmp.write_text(data if isinstance(data, str) else json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
        tmp.replace(f)  # atomic swap

    @property
    def topic(self):
        return self.load("topic.json")

    def minutes(self, cfg_minutes):
        return self.topic.get("minutes") or cfg_minutes

    # step state
    def state(self):
        return self.load("state.json", {"done": {}})

    def done(self, step):
        return step in self.state()["done"]

    def mark(self, step):
        with _lock:
            s = self.state()
            s["done"][step] = now()
            self.save("state.json", s)

    def reset_from(self, step):
        # redo a step = it and every later step run again (cached media is reused by hash)
        idx = STEPS.index(step)
        s = self.state()
        s["done"] = {k: v for k, v in s["done"].items() if k in STEPS and STEPS.index(k) < idx}
        self.save("state.json", s)

    # cost ledger
    def charge(self, entry):
        entry = {"ts": now(), **entry}
        with _lock, open(self.path("ledger.jsonl"), "a", encoding="utf-8") as f:
            f.write(json.dumps(entry) + "\n")

    def spent(self):
        f = self.path("ledger.jsonl")
        rows = [json.loads(l) for l in f.read_text().splitlines() if l.strip()] if f.exists() else []
        tot, by = 0.0, {}
        for r in rows:
            tot += r.get("usd", 0)
            by[r["kind"]] = by.get(r["kind"], 0) + r.get("usd", 0)
        return round(tot, 4), {k: round(v, 4) for k, v in by.items()}, rows
