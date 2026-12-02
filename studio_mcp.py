#!/usr/bin/env python3
"""
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)

MCP server (stdio) for the history video studio. Same tools for Claude Code and Codex.
Long work (run, intro, upload) starts in the background; poll with studio_status / studio_wait.
"""
import json, os, re, signal, subprocess, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
os.chdir(ROOT)

import anyio
from mcp.server.mcpserver import MCPServer
from studio.config import PROJECTS, cfg
from studio.project import Project, STEPS

PY = str(ROOT / ".venv" / "bin" / "python")
SLUG = re.compile(r"^[a-z0-9][a-z0-9-]{0,80}$")
NAME = re.compile(r"^[A-Za-z0-9_.-]{1,60}\.(json|md|srt|log|jsonl)$")
EDITABLE = {"script_final.json": "Script", "brief.json": "Brief", "bible.json": "Bible", "casting.json": "Casting",
            "shots.json": None, "prompts.json": None, "upload.json": None}
NEXT_AFTER_EDIT = {"script_final.json": "scenes", "brief.json": "research", "bible.json": "cast", "casting.json": "voice",
                   "shots.json": "prompts", "prompts.json": "images", "upload.json": "upload"}

mcp = MCPServer("yt-studio", instructions=(
    "Film-crew studio that makes faceless biblical / history documentaries (History Unfolded style) with Gemini "
    "and uploads them to YouTube. Flow: studio_new -> studio_run(until='edit') -> review + studio_write script_final.json "
    "-> studio_run(until='prompts') -> review -> studio_run() -> studio_wait until done -> studio_preview. "
    "Read AGENTS.md in the studio folder for the accuracy gates."))


def _proj(slug):
    if not SLUG.match(slug or ""):
        raise ValueError("bad slug")
    return Project(slug)


def _dir(slug):
    d = PROJECTS / slug
    d.mkdir(parents=True, exist_ok=True)
    return d


def _alive(pid):
    try:
        st = Path(f"/proc/{pid}/stat").read_text().split(") ")[-1][0]
        return st not in ("Z", "X")
    except OSError:
        return False


def _job(slug):
    f = _dir(slug) / "job.json"
    return json.loads(f.read_text()) if f.exists() else None


def _tail(f, n=30):
    if not f.exists():
        return ""
    return "\n".join(f.read_text(errors="replace").splitlines()[-n:])


def _spawn(slug, args, label):
    j = _job(slug)
    if j and _alive(j["pid"]):
        return {"started": False, "reason": f"already running: {j['label']} (pid {j['pid']})"}
    d = _dir(slug)
    log = d / "run.log"
    cmd = " ".join(["'" + PY + "'", "studio.py", *[f"'{a}'" for a in args]])
    with open(log, "a") as f:
        f.write(f"\n=== {time.strftime('%Y-%m-%d %H:%M:%S')} {label}\n")
    pr = subprocess.Popen(["bash", "-c", f'{cmd} >> "{log}" 2>&1; echo "EXIT $?" >> "{log}"'], cwd=ROOT,
                          stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    (d / "job.json").write_text(json.dumps({"pid": pr.pid, "label": label, "started": time.time()}))
    return {"started": True, "job": label, "pid": pr.pid, "log": str(log)}


def _state(slug):
    d, j = _dir(slug), _job(slug)
    tail = _tail(d / "run.log")
    running = bool(j and _alive(j["pid"]))
    m = re.findall(r"^EXIT (\d+)$", tail, re.M)
    out = {"running": running, "job": j and j["label"], "last_exit": int(m[-1]) if m and not running else None,
           "log_tail": tail}
    if (d / "topic.json").exists():
        from studio.pipeline import summary
        out.update(summary(Project(slug)))
    return out


@mcp.tool()
def studio_crew() -> str:
    """Crew roster: each role, its pipeline step, the model it uses and its job."""
    from studio import gemini as g
    from studio.pipeline import CREW
    return "\n".join(f"{r:20} {s:10} {(g.model(k) if k else 'local'):26} {j}" for s, r, j, k in CREW)


@mcp.tool()
def studio_list() -> list[dict]:
    """All video projects with their progress and YouTube link."""
    from studio.pipeline import summary
    return [{k: v for k, v in summary(Project(d.name)).items() if k in ("slug", "topic", "next", "spent_usd", "published")}
            for d in sorted(PROJECTS.iterdir()) if (d / "topic.json").exists()]


@mcp.tool()
def studio_ideas(n: int = 10) -> list[dict]:
    """Producer pitches n fresh video ideas for the channel (skips topics already made)."""
    from studio.crew import ideas
    return [x.model_dump() for x in ideas(n)]


@mcp.tool()
def studio_new(topic: str, minutes: float | None = None) -> dict:
    """Create a video project for a topic. Returns its slug."""
    p = Project.create(topic, minutes)
    return {"slug": p.slug, "minutes": minutes or cfg("video.minutes"), "steps": STEPS}


@mcp.tool()
def studio_run(slug: str, until: str | None = None, only: str | None = None, redo: str | None = None) -> dict:
    """Start pipeline steps in the background. until=stop after that step, only=one step, redo=re-run that step and
    every later one (unchanged media is reused, never paid twice). Steps: brief research script edit scenes design casting
    shots prompts cast images voice timeline clips music mix render thumbnail seo qa upload."""
    _proj(slug)
    args = ["run", slug]
    for k, v in (("until", until), ("only", only), ("redo", redo)):
        if v:
            if v not in STEPS:
                raise ValueError(f"unknown step {v}")
            args += [f"--{k}", v]
    return _spawn(slug, args, " ".join(args))


@mcp.tool()
def studio_status(slug: str) -> dict:
    """Progress of a project: steps done, next step, running job, last log lines, money spent, YouTube result."""
    _proj(slug)
    return _state(slug)


@mcp.tool()
async def studio_wait(slug: str, max_seconds: int = 240) -> dict:
    """Wait (up to max_seconds, cap 540) for the running job of a project to finish, then return its status."""
    _proj(slug)
    end = time.time() + min(540, max(5, max_seconds))
    while time.time() < end:
        j = _job(slug)
        if not (j and _alive(j["pid"])):
            break
        await anyio.sleep(5)
    return _state(slug)


@mcp.tool()
def studio_stop(slug: str) -> dict:
    """Stop the running job of a project (already made files stay)."""
    j = _job(slug)
    if not (j and _alive(j["pid"])):
        return {"stopped": False, "reason": "nothing running"}
    os.killpg(j["pid"], signal.SIGTERM)
    return {"stopped": True, "job": j["label"]}


@mcp.tool()
def studio_estimate(slug: str) -> dict:
    """Cost estimate in USD for the media of a project (needs the scenes step done) plus money already spent."""
    from studio.media import estimate
    p = _proj(slug)
    est, rows, mins = estimate(p)
    return {"estimate_usd": est, "parts": rows, "minutes": mins, "spent_usd": p.spent()[0], "budget_usd": cfg("budget.max_usd")}


@mcp.tool()
def studio_read(slug: str, name: str) -> str:
    """Read a project file: brief.json research.md sources.json script_final.json edit_notes.md bible.json shots.json
    prompts.json images.json timeline.json upload.json report.md published.json run.log agent.log ..."""
    p = _proj(slug)
    if not NAME.match(name) or not p.has(name):
        raise ValueError(f"no file {name}")
    txt = p.path(name).read_text(errors="replace")
    return txt[-60000:] if name.endswith(".log") else txt[:60000]


@mcp.tool()
def studio_write(slug: str, name: str, content: str) -> dict:
    """Save a corrected file (validated): script_final.json brief.json bible.json casting.json shots.json prompts.json
    upload.json. Returns the step to redo so the change reaches the video."""
    from studio import schemas as S
    p = _proj(slug)
    if name not in EDITABLE:
        raise ValueError(f"editable files: {list(EDITABLE)}")
    data = json.loads(content)
    if EDITABLE[name]:
        data = getattr(S, EDITABLE[name]).model_validate(data).model_dump()
    elif name == "shots.json":
        data = [S.Shot.model_validate(x).model_dump() for x in data]
    elif name == "upload.json" and not {"title", "description", "tags"} <= set(data):
        raise ValueError("upload.json needs title, description, tags")
    p.save(name, data)
    nxt = NEXT_AFTER_EDIT[name]
    return {"saved": name, "redo": nxt if p.done(nxt) else None,
            "hint": f"studio_run(slug, redo='{nxt}')" if p.done(nxt) else "continue with studio_run"}


@mcp.tool()
def studio_preview(slug: str) -> dict:
    """Make a contact sheet of the finished video (or of the scene images) and return local image paths to look at."""
    p = _proj(slug)
    out = p.path("build/preview.jpg")
    out.parent.mkdir(exist_ok=True)
    if p.has("final.mp4"):
        src = ["-i", str(p.path("final.mp4")), "-vf", "fps=1/20,scale=480:-1,tile=4x4"]
    elif any(p.path("images").glob("*.jpg")):
        src = ["-pattern_type", "glob", "-i", str(p.path("images")) + "/*.jpg", "-vf", "scale=480:-1,tile=4x4"]
    else:
        return {"preview": None, "reason": "no video or images yet"}
    subprocess.run(["ffmpeg", "-y", "-v", "error", *src, "-frames:v", "1", str(out)], check=True)
    return {"preview": str(out), "thumbnail": str(p.path("thumbnail.jpg")) if p.has("thumbnail.jpg") else None}


@mcp.tool()
def studio_intro(redo: bool = False) -> dict:
    """Make the branded channel intro clip once (assets/intro/intro.mp4), in the background (~$0.9)."""
    return _spawn("_intro", ["intro", "redo"] if redo else ["intro"], "intro")


@mcp.tool()
def youtube_status() -> dict:
    """Is YouTube connected? Channel name, subscribers, and the next free publish slot."""
    from studio.youtube import channel, next_slot, _token
    if not _token().exists():
        return {"connected": False, "how": "owner runs: python studio.py yt-auth (needs ~/.config/yt-studio/client_secret.json)"}
    return {**channel(), "next_slot": next_slot(), "auto_upload": cfg("youtube.auto_upload"), "privacy": cfg("youtube.privacy")}


@mcp.tool()
def youtube_upload(slug: str, privacy: str | None = None, publish_at: str | None = None, force: bool = False) -> dict:
    """Upload a finished project to YouTube in the background (thumbnail, captions, synthetic-media flag).
    privacy: schedule (private until next free slot) | public | unlisted | private. publish_at: ISO UTC.
    Never uploads the same project twice unless force=true."""
    _proj(slug)
    args = ["upload", slug] + (["--privacy", privacy] if privacy else []) + (["--at", publish_at] if publish_at else []) \
        + (["--force"] if force else [])
    return _spawn(slug, args, "upload")


@mcp.tool()
def queue_list() -> list[dict]:
    """Topics waiting for autopilot (pending / taken / done / failed)."""
    from studio.autopilot import load
    return load()


@mcp.tool()
def queue_add(topic: str, minutes: float | None = None) -> list[dict]:
    """Add a topic to the autopilot queue."""
    from studio.autopilot import add
    return add(topic, minutes)


if __name__ == "__main__":
    mcp.run()
