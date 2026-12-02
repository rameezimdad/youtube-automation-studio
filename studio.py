#!/usr/bin/env python3
"""
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)

Film crew pipeline for faceless history videos (Gemini) + YouTube upload.
  python studio.py new "<topic>" [--minutes 10]
  python studio.py run <slug> [--until STEP] [--only STEP] [--redo STEP]
  python studio.py status|estimate|upload <slug>      ·  ideas [--n 10]  ·  intro [redo]
  python studio.py yt-auth | yt-check                 ·  queue [add "<topic>" | fill] · autopilot [--agent claude|codex|none]
  python studio.py crew | voices | models | list
"""
import argparse, json, sys
from studio.project import Project, STEPS
from studio.config import PROJECTS

CMDS = ["new", "run", "status", "estimate", "upload", "yt-extras", "ideas", "intro", "yt-auth", "yt-check", "queue", "autopilot",
        "crew", "voices", "models", "list"]


def main():
    ap = argparse.ArgumentParser(description="Film crew pipeline for history videos")
    ap.add_argument("cmd", choices=CMDS)
    ap.add_argument("arg", nargs="?")
    ap.add_argument("arg2", nargs="?")
    ap.add_argument("--minutes", type=float)
    ap.add_argument("--slug")
    ap.add_argument("--until", choices=STEPS)
    ap.add_argument("--only", choices=STEPS)
    ap.add_argument("--redo", choices=STEPS)
    ap.add_argument("--n", type=int, default=10)
    ap.add_argument("--privacy", choices=["schedule", "public", "unlisted", "private"])
    ap.add_argument("--at", help="publish time, ISO UTC e.g. 2026-12-01T12:00:00Z")
    ap.add_argument("--force", action="store_true", help="upload again even if already uploaded")
    ap.add_argument("--agent", choices=["claude", "codex", "none"])
    a = ap.parse_args()
    out = lambda x: print(json.dumps(x, indent=1, ensure_ascii=False))

    if a.cmd == "new":
        print(Project.create(a.arg or sys.exit("topic needed"), a.minutes, a.slug).slug)
    elif a.cmd == "run":
        from studio.pipeline import run
        run(Project(a.arg), a.until, a.only, a.redo)
    elif a.cmd == "status":
        from studio.pipeline import summary
        out(summary(Project(a.arg)))
    elif a.cmd == "estimate":
        from studio.media import estimate
        est, rows, mins = estimate(Project(a.arg))
        out({"usd": est, "minutes": mins, "parts": rows})
    elif a.cmd == "upload":
        from studio.youtube import upload
        out(upload(Project(a.arg), a.privacy, a.at, force=a.force))
    elif a.cmd == "yt-extras":
        from studio.youtube import extras
        out(extras(Project(a.arg)))
    elif a.cmd == "ideas":
        from studio.crew import ideas
        for i, x in enumerate(ideas(a.n), 1):
            print(f"{i}. {x.title}\n   angle: {x.angle}\n   hook: {x.hook_question}\n")
    elif a.cmd == "intro":
        from studio.media import make_intro
        make_intro(force=a.arg == "redo")
    elif a.cmd == "yt-auth":
        from studio.youtube import auth
        out(auth(a.arg))
    elif a.cmd == "yt-check":
        from studio.youtube import channel, next_slot
        out({**channel(a.arg), "next_slot": next_slot()})
    elif a.cmd == "queue":
        from studio import autopilot as ap_
        if a.arg == "add":
            ap_.add(a.arg2 or sys.exit("topic needed"), a.minutes)
        elif a.arg == "fill":
            ap_.fill(a.n if a.n != 10 else 5)
        out(ap_.load())
    elif a.cmd == "autopilot":
        from studio.autopilot import autopilot
        slug, ok = autopilot(a.agent, a.arg, a.minutes)
        sys.exit(0 if ok else 1)
    elif a.cmd == "crew":
        from studio import gemini as g
        from studio.pipeline import CREW
        for st, role, job, kind in CREW:
            print(f"{role:20} {st:10} {(g.model(kind) if kind else 'local'):26} {job}")
    elif a.cmd == "voices":
        from studio.crew import VOICES
        print("\n".join(f"{k:14} {v}" for k, v in VOICES.items()))
    elif a.cmd == "models":
        from studio import gemini as g
        print("available:", ", ".join(g.available_models()) or "(list failed)")
        for k in ("text", "writer", "tts", "image", "video", "music"):
            print(f"  {k:7} -> {g.model(k)}")
    elif a.cmd == "list":
        for d in sorted(PROJECTS.iterdir()):
            if (d / "topic.json").exists():
                pub = json.loads((d / "published.json").read_text()) if (d / "published.json").exists() else {}
                print(f"{d.name:40} {json.loads((d / 'topic.json').read_text())['topic'][:50]:52} {pub.get('url', '')}")


if __name__ == "__main__":
    main()
