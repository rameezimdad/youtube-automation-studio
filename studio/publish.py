"""
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)
"""
import json, subprocess
from PIL import Image, ImageDraw, ImageFont
from . import gemini as g, schemas as S
from .config import cfg, font_path
from .crew import sys
from .media import _style
from .project import log


def _mmss(t):
    t = int(t)
    return f"{t // 3600}:{t // 60 % 60:02d}:{t % 60:02d}" if t >= 3600 else f"{t // 60}:{t % 60:02d}"


def chapters(tl):
    rows, last = [("0:00", "Intro", 0.0)], 0.0
    for s in tl["sections"]:
        if s["title"] and s["start"] - last >= 10:
            rows.append((_mmss(s["start"]), s["title"], s["start"]))
            last = s["start"]
    return rows if len(rows) >= 3 else []


def _norm(x):
    return "".join(c for c in x.upper() if c.isalnum())


def _overlay(img, t):
    # fallback: draw the text ourselves on a text-free background
    d, fp = ImageDraw.Draw(img), font_path("thumb")
    words = t.text.upper().split()
    lines = [" ".join(words[:(len(words) + 1) // 2]), " ".join(words[(len(words) + 1) // 2:])] if len(words) > 2 else [" ".join(words)]
    size = 170
    while size > 60:
        f = ImageFont.truetype(fp, size) if fp else ImageFont.load_default()
        if max(d.textlength(l, font=f) for l in lines if l) <= 1280 * 0.46:
            break
        size -= 6
    x0 = 40 if t.side == "left" else 1280 - 40 - max(d.textlength(l, font=f) for l in lines if l)
    y = (720 - len(lines) * size * 1.02) / 2
    hl = {w.strip(".,!?") for w in t.highlight.upper().split()}
    for line in filter(None, lines):
        x = x0
        for wd in line.split():
            col = (255, 196, 0) if wd.strip(".,!?") in hl else (255, 255, 255)
            d.text((x + 6, y + 8), wd, font=f, fill=(0, 0, 0))  # drop shadow
            d.text((x, y), wd, font=f, fill=col, stroke_width=max(5, size // 12), stroke_fill=(0, 0, 0))
            x += d.textlength(wd + " ", font=f)
        y += size * 1.02
    return img


def step_thumbnail(p):
    b, s, bible = p.load("brief.json"), p.load("script_final.json"), p.load("bible.json")
    log("Thumbnail Designer", "concept")
    t = g.ask("thumbnail_designer", f"Title: {s['title']}\nCentral question: {b['central_question']}\n"
              f"Characters: {[c['name'] + ': ' + c['look'] for c in bible['characters']]}", S.Thumb, sys("thumbnail_designer"), p)
    subject_side = "right" if t.side == "left" else "left"
    look = ("hyper-detailed epic biblical and historical digital art, HDR, very saturated, dramatic god rays and glowing "
            "light, deep contrast, fiery orange and gold against dark storm blue, cinematic, sharp, YouTube thumbnail")
    out = p.path("thumbnail.jpg")
    for k in range(2):  # full AI thumbnail with its text, checked by eye
        raw = p.path(f"build/thumb_ai{k}.jpg")
        raw.exists() or g.image(
            f"{t.image_prompt}. Main subject large on the {subject_side} side. On the {t.side} side, huge bold condensed "
            f"uppercase title text exactly: \"{t.text.upper()}\" — white letters, the words \"{t.highlight.upper()}\" in a "
            f"yellow-to-orange gradient, thick black outline and drop shadow, 2-3 lines, fills the {t.side} 45%. "
            f"Spell the text exactly, no other text. {look}", raw, size="1K", proj=p, role="thumbnail_designer")
        seen = g.see(raw, "Write exactly the text visible in this image, nothing else.", p)
        if _norm(seen) == _norm(t.text):
            Image.open(raw).convert("RGB").resize((1280, 720), Image.LANCZOS).save(out, quality=92)
            log("Thumbnail Designer", f"AI thumbnail ok: {t.text}")
            break
        log("Thumbnail Designer", f"text came out as '{seen[:40]}', retry")
    else:
        bg = p.path("build/thumb_bg.jpg")
        bg.exists() or g.image(f"{t.image_prompt}. Main subject large on the {subject_side} side, the {t.side} 45% darker "
                               f"and simple for text. No text, no letters. {look}", bg, size="1K", proj=p, role="thumbnail_designer")
        _overlay(Image.open(bg).convert("RGB").resize((1280, 720), Image.LANCZOS), t).save(out, quality=92)
        log("Thumbnail Designer", "used drawn text over an AI background")
    p.save("thumbnail.json", t.model_dump())


def step_seo(p):
    s, b, tl = p.load("script_final.json"), p.load("brief.json"), p.load("timeline.json")
    log("Marketing", "title, description, tags")
    r = g.ask("marketing", f"Script title: {s['title']}\nLogline: {b['logline']}\nCentral question: {b['central_question']}\n"
              f"Hook: {s['hook']}\nChapters: {[c['title'] for c in s['chapters']]}", S.Seo, sys("marketing"), p)
    ch = chapters(tl)
    tags, size = [], 0
    for t in r.tags:  # YouTube cap 500 chars
        if size + len(t) + 1 > 480:
            break
        tags.append(t)
        size += len(t) + 1
    desc = r.description.strip()
    if ch:
        desc += "\n\nChapters:\n" + "\n".join(f"{a} {t}" for a, t, _ in ch)
    desc += "\n\n" + " ".join(h if h.startswith("#") else f"#{h}" for h in r.hashtags[:3])
    p.save("upload.json", {"title": r.title[:100], "alt_titles": r.alt_titles, "description": desc, "tags": tags,
                           "category_id": "27", "made_for_kids": False, "contains_synthetic_media": True,
                           "video": "final.mp4", "thumbnail": "thumbnail.jpg", "captions": "captions.srt"})


def _probe(f):
    try:
        return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)],
                                    capture_output=True, text=True, check=True).stdout.strip())
    except Exception:
        return 0.0


def step_qa(p):
    tl, up, imgs = p.load("timeline.json"), p.load("upload.json"), p.load("images.json")
    clips, total = p.load("clips.json", {}), _probe(p.path("final.mp4"))
    want = p.minutes(cfg("video.minutes")) * 60
    checks = [
        ("final.mp4 plays and matches the timeline", abs(total - tl["total"]) < 1.5, f"{total:.1f}s vs {tl['total']:.1f}s"),
        ("length near target", 0.8 * want <= total <= 1.3 * want, f"{total / 60:.1f} min vs {want / 60:.0f} min"),
        ("every scene has a picture", all(v.get("file") for v in imgs.values()), f"{len(imgs)} scenes"),
        ("no blocked or reused pictures", all(v["status"] in ("ok", "softened") for v in imgs.values()),
         ", ".join(f"{k}:{v['status']}" for k, v in imgs.items() if v["status"] not in ("ok", "softened")) or "clean"),
        ("captions made", p.has("captions.srt") and p.path("captions.srt").stat().st_size > 100, "captions.srt"),
        ("YouTube chapters valid (3+, 10 s apart)", "0:00" in up["description"], "in description"),
        ("title under 100 chars", len(up["title"]) <= 100, up["title"]),
        ("tags under 500 chars", sum(len(t) + 1 for t in up["tags"]) <= 500, f"{len(up['tags'])} tags"),
        ("thumbnail under 2 MB", p.has("thumbnail.jpg") and p.path("thumbnail.jpg").stat().st_size < 2e6, "thumbnail.jpg"),
    ]
    spent, by, _ = p.spent()
    notes = p.load("edit_notes.md", "")
    rep = [f"# QA report — {up['title']}", "", "| Check | Pass | Detail |", "|---|---|---|"]
    rep += [f"| {a} | {'yes' if ok else 'NO'} | {d} |" for a, ok, d in checks]
    rep += ["", f"**Video clips:** {len(clips)} · **Length:** {total / 60:.1f} min", "",
            f"**Spent:** ${spent} " + json.dumps(by), "", notes.split("## Could not verify")[-1].strip() and
            "## Claims the editor could not verify\n" + notes.split("## Could not verify")[-1].strip()]
    p.save("report.md", "\n".join(rep))
    fails = [a for a, ok, _ in checks if not ok]
    p.save("qa.json", {"fails": fails, "checked": len(checks)})
    log("Showrunner", "all checks pass" if not fails else f"failed: {fails}")
    log("Showrunner", f"total spent ${spent}")
