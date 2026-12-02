"""
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)
"""
import os, tomllib
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
PROJECTS = ROOT / "projects"
PROMPTS = ROOT / "prompts"
ASSETS = ROOT / "assets"

load_dotenv(ROOT / ".env")
CFG = tomllib.loads((ROOT / "settings.toml").read_text(encoding="utf-8"))


def cfg(path, default=None):
    # dotted lookup: cfg("video.fps")
    cur = CFG
    for k in path.split("."):
        if not isinstance(cur, dict) or k not in cur:
            return default
        cur = cur[k]
    return cur


def api_key():
    key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not key:
        raise SystemExit("GEMINI_API_KEY missing: copy .env.example to .env and paste the key.")
    return key


def brief(role):
    # role brief from prompts/<role>.md
    f = PROMPTS / f"{role}.md"
    return f.read_text(encoding="utf-8") if f.exists() else ""


def channel_context():
    c = CFG["channel"]
    return (f"Channel: {c['name']}\nNiche: {c['niche']}\nAudience: {c['audience']}\n"
            f"Language: {c['language']}")


FONTS = {
    "title": ["/mnt/c/Windows/Fonts/georgiab.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"],
    "thumb": ["/mnt/c/Windows/Fonts/impact.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"],
    "caption": ["/mnt/c/Windows/Fonts/arialbd.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"],
}


def font_path(kind):
    local = sorted((ASSETS / "fonts").glob(f"{kind}*.tt[fc]")) if (ASSETS / "fonts").exists() else []
    for p in [*map(str, local), *FONTS[kind]]:
        if Path(p).exists():
            return p
    return None
