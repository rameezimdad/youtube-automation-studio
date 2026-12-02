"""
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)
"""
import json, shutil, subprocess
from .config import cfg, PROJECTS, ROOT
from .project import Project, log, now

QUEUE = PROJECTS / "queue.json"


def load():
    return json.loads(QUEUE.read_text()) if QUEUE.exists() else []


def save(q):
    QUEUE.write_text(json.dumps(q, indent=2, ensure_ascii=False))


def add(topic, minutes=None):
    q = load()
    if any(x["topic"].lower() == topic.lower() for x in q):
        return q
    q.append({"topic": topic, "minutes": minutes, "status": "pending", "added": now()})
    save(q)
    return q


def fill(n=5):
    from .crew import ideas
    for x in ideas(n):
        add(x.title)
    return load()


def take():
    q = load()
    item = next((x for x in q if x["status"] == "pending"), None)
    if not item and cfg("autopilot.fill_from_ideas", True):
        fill(3)
        q = load()
        item = next((x for x in q if x["status"] == "pending"), None)
    if item:
        item.update(status="taken", taken=now())
        save(q)
    return item


def finish(topic, slug, ok):
    q = load()
    for x in q:
        if x["topic"] == topic:
            x.update(status="done" if ok else "failed", slug=slug, finished=now())
    save(q)


AGENT_TASK = """Produce one YouTube video end to end with the yt-studio MCP tools, following AGENTS.md in {root}.
Topic: "{topic}" ({minutes} minutes). Project slug: {slug} (already created).
1. studio_run(slug, until="edit"), then studio_wait until it stops.
2. Gate 1: studio_read edit_notes.md and script_final.json (research.md when a claim looks doubtful). Fix wrong or
   unsupported names, dates, numbers and quotes; tighten the hook. Save with studio_write("script_final.json", ...).
   If you changed it: studio_run(slug, redo="scenes", until="prompts"), else studio_run(slug, until="prompts").
3. Gate 2: studio_read bible.json and shots.json; fix anything off-era or not matching the line. studio_estimate.
   If the estimate is above the budget, stop and report.
4. studio_run(slug) for everything else (images, voice, clips, music, render, thumbnail, seo, qa, upload);
   call studio_wait repeatedly until it finishes. On an error, read the log, fix the input, re-run that step.
5. studio_preview(slug) and look at the frames and thumbnail. End with a short report: video url, length,
   spent, anything not clean."""


def autopilot(agent=None, topic=None, minutes=None):
    agent = agent or cfg("autopilot.agent", "claude")
    item = {"topic": topic, "minutes": minutes} if topic else take()
    if not item:
        raise SystemExit("queue empty")
    mins = item.get("minutes") or cfg("autopilot.minutes", 10)
    p = Project.create(item["topic"], mins)
    log("Autopilot", f"{agent}: {item['topic']} -> {p.slug}")
    ok = False
    try:
        if agent == "none":
            from .pipeline import run
            run(p)
            ok = True
        else:
            task = AGENT_TASK.format(root=ROOT, topic=item["topic"], minutes=mins, slug=p.slug)
            if agent == "claude":
                cmd = [shutil.which("claude") or "claude", "-p", task, "--allowedTools", "mcp__yt-studio,Read"]
            elif agent == "codex":
                cmd = [shutil.which("codex") or "codex", "exec", "--skip-git-repo-check", "-C", str(ROOT), task]
            else:
                raise SystemExit(f"unknown agent {agent}")
            with open(p.path("agent.log"), "w") as f:
                ok = subprocess.run(cmd, cwd=ROOT, stdout=f, stderr=subprocess.STDOUT).returncode == 0
            ok = ok and p.done("qa")
    finally:
        finish(item["topic"], p.slug, ok)
    log("Autopilot", f"{'done' if ok else 'FAILED'}: {p.slug}")
    return p.slug, ok
