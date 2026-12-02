"""
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)
"""
import shutil
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from . import gemini as g, crew, audio as A
from .config import cfg, ASSETS
from .project import h8, log


def _style(bible):
    return f"Style: {bible['style']}. Palette: {bible['palette']}. Lighting: {bible['lighting']}. Never show: {bible['avoid']}, text, letters, captions, watermarks, logos."


def estimate(p):
    """USD before media spend (images + voice + clips + music)"""
    sc = p.load("scenes.json")["scenes"]
    shots = p.load("shots.json", [])
    img_m, vid_m = g.model("image"), g.model("video")
    img = cfg(f"prices.image.{img_m}", {}).get(cfg("images.size", "2K"), 0.05)
    secs = sum(len(s["text"].split()) for s in sc) / cfg("video.wpm") * 60
    full = cfg("omni.enabled") and cfg("omni.mode") == "full"
    clips = len(sc) if full else sum(1 for s in shots if s.get("motion")) if cfg("omni.enabled") else 0
    vps = cfg(f"prices.video.{vid_m}", {}).get(cfg("omni.resolution"), 0.1)
    clip_secs = secs / max(1, len(sc)) + cfg("video.crossfade", 0.6) + 0.5
    tts = cfg(f"prices.tts.{g.model('tts')}", [0.5, 9])[1]
    rows = {"images": len(sc) * img, "cast": len(p.load("bible.json", {"characters": []})["characters"]) * 0.034,
            "voice": secs * 25 / 1e6 * tts * 1.3, "clips": clips * min(15, max(3, clip_secs)) * vps,
            "music": cfg("music.cues", 3) * 0.08 if cfg("music.mode") == "lyria" else 0, "thumbnail": img}
    return round(sum(rows.values()), 2), {k: round(v, 2) for k, v in rows.items()}, round(secs / 60, 1)


def budget_gate(p):
    est, rows, mins = estimate(p)
    spent = p.spent()[0]
    log("Producer", f"estimate ${est} for a ~{mins} min video {rows}; spent so far ${spent}")
    if est + spent > cfg("budget.max_usd", 25):
        raise SystemExit(f"Budget stop: ${est + spent:.2f} > max_usd ${cfg('budget.max_usd')} (settings.toml [budget]).")


def step_cast(p):
    bible = p.load("bible.json")
    out = {}
    for c in bible["characters"]:
        f = p.path(f"cast/{c['id']}_{h8(c['look'], bible['style'])}.jpg")
        if not f.exists():
            log("Concept Artist", f"reference portrait: {c['name']}")
            g.image(f"Character reference portrait, head and shoulders, plain dark background, looking slightly off camera. "
                    f"{c['name']}: {c['look']}. {_style(bible)}", f, aspect="3:4", size="1K", proj=p, role="concept_artist")
        out[c["id"]] = f.name
    p.save("cast.json", out)


def step_images(p):
    bible, shots, prompts = p.load("bible.json"), p.load("shots.json"), p.load("prompts.json")
    cast = p.load("cast.json", {})
    man = p.load("images.json", {})
    style = _style(bible)

    def one(s):
        sid, base = s["id"], prompts.get(str(s["id"])) or s["subject"]
        refs = [p.path(f"cast/{cast[c]}") for c in s["characters"] if c in cast][:4]
        names = [c for c in s["characters"] if c in cast][:4]
        lead = f"Use the attached reference portraits for {', '.join(names)} (same face, hair and costume). " if refs else ""
        prompt = f"{lead}{base}\n{style}"
        f = p.path(f"images/s{sid:03d}_{h8(prompt, [r.name for r in refs])}.jpg")
        if f.exists():
            return sid, {"file": f.name, "prompt": base, "status": "ok"}
        try:
            g.image(prompt, f, refs, proj=p)
            return sid, {"file": f.name, "prompt": base, "status": "ok"}
        except g.NoOutput:
            soft = crew.soften(base, p)
            prompt2 = f"{lead}{soft}\n{style}"
            f2 = p.path(f"images/s{sid:03d}_{h8(prompt2, [r.name for r in refs])}.jpg")
            try:
                f2.exists() or g.image(prompt2, f2, refs, proj=p)
                return sid, {"file": f2.name, "prompt": soft, "status": "softened"}
            except g.NoOutput:
                return sid, {"file": None, "prompt": soft, "status": "blocked"}

    todo = [s for s in shots]
    log("Illustrator", f"{len(todo)} images ({g.model('image')}, {cfg('images.size')})")
    done = 0
    with ThreadPoolExecutor(cfg("images.workers", 4)) as ex:
        for fut in as_completed([ex.submit(one, s) for s in todo]):
            sid, row = fut.result()
            man[str(sid)] = row
            done += 1
            if done % 10 == 0 or done == len(todo):
                p.save("images.json", man)
                log("Illustrator", f"{done}/{len(todo)}")
    # blocked twice -> reuse the nearest earlier image
    last = None
    for s in shots:
        r = man[str(s["id"])]
        if r["file"]:
            last = r["file"]
        elif last:
            r.update(file=last, status="reused")
    p.save("images.json", man)
    bad = [k for k, v in man.items() if v["status"] != "ok"]
    bad and log("Illustrator", f"not clean: {bad}")


def step_voice(p):
    from .textsplit import blocks
    scn, cast = p.load("scenes.json")["scenes"], p.load("casting.json")
    bl = blocks(scn, cfg("voice.max_block_chars", 1500))
    wps = cfg("video.wpm") / 60

    def one(b, depth=0):
        key = h8(b["text"], cast["voice"], cast["style"], g.model("tts"))
        f = p.path(f"audio/b{b['id']:03d}_{key}.wav")
        if f.exists():
            return [{**b, "file": f.name}]
        exp = len(b["text"].split()) / wps
        for _ in range(3):
            pcm, sr = g.tts(b["text"], cast["voice"], cast["style"], p)
            dur = len(pcm) / 2 / sr
            if 0.6 * exp <= dur <= 1.8 * exp:  # truncated / runaway check
                A.write_wav(f, A.trim(A.pcm_to_np(pcm), sr), sr)
                return [{**b, "file": f.name}]
            log("Narrator", f"block {b['id']} came back {dur:.0f}s for ~{exp:.0f}s, retrying")
        if len(b["scenes"]) > 1 and depth < 3:  # split the block and try halves
            half = len(b["scenes"]) // 2
            parts = []
            for k, ids in enumerate((b["scenes"][:half], b["scenes"][half:])):
                us = [u for u in b["units"] if u[0] in ids]
                parts += one({"id": b["id"] * 10 + k + 1, "section": b["section"], "scenes": ids, "units": us,
                              "text": " ".join(u[1] for u in us)}, depth + 1)
            return parts
        raise RuntimeError(f"voice block {b['id']} keeps failing the length check")

    log("Narrator", f"{len(bl)} voice blocks, voice {cast['voice']}")
    with ThreadPoolExecutor(cfg("limits.tts_workers", 3)) as ex:
        res = [x for part in ex.map(one, bl) for x in part]
    p.save("voice.json", res)


def step_clips(p):
    if not cfg("omni.enabled"):
        p.save("clips.json", {})
        return
    shots, imgs, tl = p.load("shots.json"), p.load("images.json"), p.load("timeline.json")
    bible, dur = p.load("bible.json"), {s["id"]: s["end"] - s["start"] for s in tl["scenes"]}
    man = p.load("clips.json", {})
    mot = [s for s in shots if s["motion"] and imgs.get(str(s["id"]), {}).get("file")]
    vps = cfg(f"prices.video.{g.model('video')}", {}).get(cfg("omni.resolution"), 0.1)
    need = sum(min(cfg("omni.max_seconds", 15), max(3, round(dur[s["id"]] + cfg("video.crossfade", 0.6) + 0.4))) for s in mot
               if str(s["id"]) not in man) * vps
    if p.spent()[0] + need > cfg("budget.max_usd", 25):
        raise SystemExit(f"Budget stop: clips need ${need:.2f}, spent ${p.spent()[0]:.2f}, max ${cfg('budget.max_usd')}.")

    def one(s):
        sid = s["id"]
        secs = min(cfg("omni.max_seconds", 15), max(3, round(dur[sid] + cfg("video.crossfade", 0.6) + 0.4)))
        prompt = (f"Bring this exact film still to life as a real cinematic movie shot. Movement: {s['action'] or s['subject']}. "
                  f"Camera: slow {s['camera'].replace('_', ' ')}. Mood: {s['mood']}. Keep the same art style, faces, "
                  f"costumes and colours as the image. {bible['era_notes'][:300]}. No text, no subtitles, no speech, "
                  f"no music; only quiet natural ambient sound. Do not add modern objects.")
        f = p.path(f"clips/c{sid:03d}_{h8(prompt, secs, imgs[str(sid)]['file'], cfg('omni.resolution'))}.mp4")
        if not f.exists():
            try:
                g.video(prompt, f, secs, p.path(f"images/{imgs[str(sid)]['file']}"), p)
            except g.NoOutput as e:
                log("Cinematographer", f"clip {sid} blocked ({e}); scene stays a still")
                return sid, None
        return sid, {"file": f.name, "seconds": secs}

    log("Cinematographer", f"{len(mot)} Omni clips ({g.model('video')}, {cfg('omni.resolution')})")
    with ThreadPoolExecutor(cfg("limits.video_workers", 3)) as ex:
        for sid, row in ex.map(one, mot):
            if row:
                man[str(sid)] = row
                p.save("clips.json", man)
    p.save("clips.json", man)


def step_music(p):
    mode, bed = cfg("music.mode", "lyria"), []
    if mode == "none":
        p.save("music.json", [])
        return
    tl = p.load("timeline.json")
    starts = {s["index"]: s["start"] for s in tl["sections"]}
    ends = {i: starts.get(i + 1, tl["total"]) for i in starts}
    if mode == "lyria":
        log("Composer", "planning the score")
        for i, c in enumerate(crew.score_plan(p), 1):
            a, b = min(c["sections"]), max(c["sections"])
            span = ends.get(b, tl["total"]) - starts.get(a, 0)
            prompt = (f"{c['prompt']}. Instrumental only, no vocals, no lyrics. Documentary film score, "
                      f"steady, sits under narration, no sudden loud hits. About {max(1, round(span / 60))} minutes long.")
            f = p.path(f"music/m{i}_{h8(prompt)}.mp3")
            try:
                f.exists() or g.music(prompt, f, p)
                bed.append({"file": f.name, "start": starts.get(a, 0), "end": ends.get(b, tl["total"])})
            except Exception as e:
                log("Composer", f"Lyria failed ({e}); using library")
                bed = []
                break
    if not bed:
        lib = sorted(x for x in (ASSETS / "music").iterdir() if x.suffix.lower() in (".mp3", ".wav", ".m4a", ".ogg"))
        if not lib:
            log("Composer", "no music (assets/music empty); narration only")
        else:
            n = len(lib)
            cut = [tl["total"] * k / n for k in range(n + 1)]
            for k, src in enumerate(lib):
                dst = p.path(f"music/{src.name}")
                dst.exists() or shutil.copy(src, dst)
                bed.append({"file": src.name, "start": cut[k], "end": cut[k + 1]})
    p.save("music.json", bed)


INTRO = ASSETS / "intro"


def make_intro(force=False):
    """branded channel intro clip, made once per channel (assets/intro/intro.mp4)"""
    INTRO.mkdir(parents=True, exist_ok=True)
    out = INTRO / "intro.mp4"
    if out.exists() and not force:
        log("Studio", f"intro exists: {out}")
        return out
    secs = int(min(15, max(6, cfg("channel.intro_seconds", 12))))
    still = INTRO / "intro_start.jpg"
    if force or not still.exists():
        g.image("Vast ancient candlelit library at night, towering wooden shelves of old books, golden dust floating in "
                "light beams, a single ancient leather-bound book with gold ornaments resting on a carved wooden table in "
                "the centre, warm amber and deep brown tones, cinematic film still, shallow depth of field, 35mm film grain, "
                "no text, no letters", still, size="1K", role="intro")
    g.video("Slow cinematic dolly forward through the library toward the old book on the table. Golden dust drifts in the "
            "light beams, candles flicker. Near the end the book opens by itself and warm golden light bursts from its "
            "pages. No text, no letters, no people, no speech, no music; soft ambient room sound only.", out, secs, still)
    log("Studio", f"intro made: {out} ({secs}s)")
    return out
