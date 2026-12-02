"""
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)
"""
import bisect, math, os, shutil, subprocess, zlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from .config import cfg, font_path, ASSETS
from .project import log

PAD = 1.2  # prepared image = 1.2x output, so camera moves never upscale


def _roman(n):
    out = ""
    for v, s in ((10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I")):
        while n >= v:
            out, n = out + s, n - v
    return out


def _cover(img, w, h):
    r = max(w / img.width, h / img.height)
    img = img.resize((math.ceil(img.width * r), math.ceil(img.height * r)), Image.LANCZOS)
    x, y = (img.width - w) // 2, (img.height - h) // 2
    return img.crop((x, y, x + w, y + h))


def _ease(p):
    p = min(1.0, max(0.0, p))
    return 0.7 * p + 0.3 * p * p * (3 - 2 * p)


def _box(cam, p, pw, ph, sid):
    e = _ease(p)
    z = {"zoom_in": 1 + 0.15 * e, "zoom_out": 1.15 - 0.15 * e, "static": 1 + 0.04 * e}.get(cam, 1.12)
    cw, ch = pw / z, ph / z
    mx, my = (pw - cw) / 2, (ph - ch) / 2
    ox = ((zlib.crc32(str(sid).encode()) % 100) / 100 - 0.5) * 0.6  # off-centre zoom target
    cx, cy = pw / 2 + ox * mx, ph / 2
    cx = {"pan_left": pw / 2 + mx * (1 - 2 * e), "pan_right": pw / 2 - mx * (1 - 2 * e)}.get(cam, cx)
    cy = {"pan_up": ph / 2 + my * (1 - 2 * e), "pan_down": ph / 2 - my * (1 - 2 * e)}.get(cam, cy)
    return (cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2)


def _card(title, n, w, h):
    ov = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    band = Image.new("L", (w, h), 0)
    ImageDraw.Draw(band).rectangle((0, int(h * 0.36), w, int(h * 0.64)), fill=150)
    ov.putalpha(band.filter(ImageFilter.GaussianBlur(h * 0.06)))
    d = ImageDraw.Draw(ov)
    fp = font_path("title")
    big = ImageFont.truetype(fp, int(h * 0.075)) if fp else ImageFont.load_default()
    small = ImageFont.truetype(fp, int(h * 0.028)) if fp else ImageFont.load_default()
    label = f"CHAPTER {_roman(n)}"
    d.text((w / 2, h * 0.43), " ".join(label), font=small, fill=(225, 200, 140, 255), anchor="mm")
    d.text((w / 2, h * 0.52), title, font=big, fill=(245, 240, 228, 255), anchor="mm",
           stroke_width=max(1, h // 540), stroke_fill=(0, 0, 0, 200))
    return ov


def _vignette(w, h):
    m = Image.radial_gradient("L").resize((w, h)).point(lambda v: 255 - int(max(0, v - 90) * 0.75))
    return m.filter(ImageFilter.GaussianBlur(w // 40))


def _cap_lines(units, width=48):
    """timeline units -> one-line captions with a time per word (word-by-word reveal)"""
    import re
    out = []
    for u in units:
        ws = [re.sub(r"(?<!\d)[.,!?;:\"“”]|[.,!?;:\"“”](?!\d)", "", w) for w in u["text"].split()]
        ws = [w for w in ws if w]
        if not ws:
            continue
        span, tot = u["end"] - u["start"], sum(len(w) + 1 for w in ws)
        t, times = u["start"], []
        for w in ws:
            times.append(t)
            t += span * (len(w) + 1) / tot
        line = []
        for w, tw in zip(ws, times):
            if line and len(" ".join(x for x, _ in line + [(w, 0)])) > width:
                out.append(line)
                line = []
            line.append((w, tw))
        line and out.append(line)
    rows = []
    for i, ln in enumerate(out):
        end = out[i + 1][0][1] if i + 1 < len(out) else ln[-1][1] + 1.5
        rows.append({"start": ln[0][1], "end": min(end, ln[-1][1] + 2.0), "words": ln})
    return rows


class Frames:
    """everything one worker needs to draw any frame"""

    def __init__(self, plan):
        self.__dict__.update(plan)
        self.starts = [s["start"] for s in self.scenes]
        self.cache, self.cards = {}, {}
        self.vig = None  # vignette + grain run in ffmpeg
        self.black = Image.new("RGB", (self.w, self.h))
        self.cap_starts = [c["start"] for c in self.caps]
        fp = font_path("caption")
        self.cfont = ImageFont.truetype(fp, int(self.h * 0.03)) if fp else ImageFont.load_default()
        tp = font_path("title")
        self.tfont = ImageFont.truetype(tp, int(self.h * 0.085)) if tp else ImageFont.load_default()
        self.sfont = ImageFont.truetype(fp, int(self.h * 0.028)) if fp else ImageFont.load_default()

    def _prep(self, k):
        if k not in self.cache:
            if len(self.cache) > 4:
                self.cache.pop(next(iter(self.cache)))
            s = self.scenes[k]
            if s.get("frames"):
                self.cache[k] = ("clip", sorted(Path(s["frames"]).glob("*.jpg")))
            else:
                img = Image.open(s["image"]).convert("RGB") if s["image"] else self.black
                self.cache[k] = ("img", _cover(img, int(self.w * PAD), int(self.h * PAD)))
        return self.cache[k]

    def scene(self, k, t):
        s, xf = self.scenes[k], self.xf
        kind, src = self._prep(k)
        if kind == "clip":
            u = t - s["start"]
            n = len(src)
            img = Image.open(src[min(n - 1, max(0, int(u * self.fps)))]).convert("RGB")
            if u * self.fps < n:
                return img
            rest = max(0.1, s["end"] + xf / 2 - s["start"] - n / self.fps)  # hold last frame, slow push in
            box = _box("zoom_in", (u - n / self.fps) / rest * 0.4, self.w, self.h, s["id"])
            return img.transform((self.w, self.h), Image.EXTENT, box, Image.BILINEAR)
        p = (t - (s["start"] - xf / 2)) / (s["end"] - s["start"] + xf)
        return src.transform((self.w, self.h), Image.EXTENT, _box(s["camera"], p, src.width, src.height, s["id"]), Image.BILINEAR)

    def frame(self, t):
        k = max(0, bisect.bisect_right(self.starts, t) - 1)
        s, half = self.scenes[k], self.xf / 2
        img = self.scene(k, t)
        if k + 1 < len(self.scenes) and t > s["end"] - half:
            img = Image.blend(img, self.scene(k + 1, t), (t - (s["end"] - half)) / self.xf)
        elif k > 0 and t < s["start"] + half:
            img = Image.blend(self.scene(k - 1, t), img, (t - (s["start"] - half)) / self.xf)
        for c in self.cardlist:  # chapter card 3.6 s
            a = t - c["start"]
            if 0 <= a <= 3.6:
                if c["n"] not in self.cards:
                    self.cards[c["n"]] = _card(c["title"], c["n"], self.w, self.h)
                op = min(1, a / 0.5, (3.6 - a) / 0.7)
                comp = Image.alpha_composite(img.convert("RGBA"), self.cards[c["n"]]).convert("RGB")
                img = Image.blend(img, comp, op)
        if s.get("intro"):
            self._intro(img, t - s["start"], s["end"] - s["start"])
        elif self.caps:
            self._caption(img, t)
        if self.letterbox:
            bar = int(self.h * 0.06)
            d = ImageDraw.Draw(img)
            d.rectangle((0, 0, self.w, bar), fill=0)
            d.rectangle((0, self.h - bar, self.w, self.h), fill=0)
        return img

    def _caption(self, img, t):
        i = bisect.bisect_right(self.cap_starts, t) - 1
        if i < 0 or t > self.caps[i]["end"]:
            return
        ws = self.caps[i]["words"]
        full = " ".join(w for w, _ in ws)
        shown = " ".join(w for w, tw in ws if tw <= t)
        d = ImageDraw.Draw(img)
        x = (self.w - d.textlength(full, font=self.cfont)) / 2  # fixed start, words fill in
        y = self.h * 0.865
        for dx, dy in ((2, 2), (1, 1)):
            d.text((x + dx, y + dy), shown, font=self.cfont, fill=(0, 0, 0))
        d.text((x, y), shown, font=self.cfont, fill=(255, 255, 255))

    def _intro(self, img, u, dur):
        # channel name, then a subscribe pill near the end
        d = ImageDraw.Draw(img, "RGBA")
        a = min(1, max(0, (u - dur * 0.45) / 0.8)) * min(1, max(0, (dur - u) / 0.6))
        if a > 0:
            d.text((self.w / 2, self.h * 0.42), self.channel.upper(), font=self.tfont, anchor="mm",
                   fill=(236, 200, 120, int(255 * a)), stroke_width=max(2, self.h // 360), stroke_fill=(40, 20, 0, int(220 * a)))
        b = min(1, max(0, (u - dur * 0.62) / 0.4)) * min(1, max(0, (dur - u) / 0.5))
        if b > 0:
            pw, ph = self.w * 0.15, self.h * 0.06
            x0, y0 = self.w / 2 - pw / 2, self.h * 0.7
            d.rounded_rectangle((x0, y0, x0 + pw, y0 + ph), radius=ph / 2, fill=(204, 0, 0, int(255 * b)))
            d.text((x0 + pw / 2, y0 + ph / 2), "SUBSCRIBE", font=self.sfont, anchor="mm", fill=(255, 255, 255, int(255 * b)))
            bx, by, r = x0 + pw + ph * 0.8, y0 + ph / 2, ph * 0.28  # bell
            d.pieslice((bx - r, by - r * 1.3, bx + r, by + r * 0.9), 180, 360, fill=(255, 255, 255, int(255 * b)))
            d.rectangle((bx - r, by - r * 0.2, bx + r, by + r * 0.6), fill=(255, 255, 255, int(255 * b)))
            d.ellipse((bx - r * 0.3, by + r * 0.6, bx + r * 0.3, by + r), fill=(255, 255, 255, int(255 * b)))


def _chunk(args):
    plan, f0, f1, out = args
    fr = Frames(plan)
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{fr.w}x{fr.h}",
           "-r", str(fr.fps), "-i", "-", *plan["vf"], "-c:v", "libx264", "-preset", plan["preset"], "-crf", str(plan["crf"]),
           "-pix_fmt", "yuv420p", "-threads", "4", "-g", str(fr.fps * 2), out]
    pr = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(f0, f1):
        pr.stdin.write(fr.frame(i / fr.fps).tobytes())
    pr.stdin.close()
    if pr.wait():
        raise RuntimeError(f"ffmpeg failed on chunk {out}")
    return out


def _clip_frames(p, sid, file, w, h, fps):
    d = p.path(f"build/clipframes/c{sid:03d}")
    if d.exists() and any(d.iterdir()):
        return str(d)
    d.mkdir(parents=True, exist_ok=True)
    src = file if str(file).startswith("/") else str(p.path(f"clips/{file}"))
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", src, "-vf",
                    f"fps={fps},scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}",
                    "-q:v", "2", str(d / "%05d.jpg")], check=True)
    return str(d)


def step_render(p):
    w, h, fps = cfg("video.width"), cfg("video.height"), cfg("video.fps")
    tl, shots = p.load("timeline.json"), {s["id"]: s for s in p.load("shots.json")}
    imgs, clips = p.load("images.json"), p.load("clips.json", {})
    intro_ids = {s["id"] for s in p.load("scenes.json")["scenes"] if s.get("intro")}
    intro_mp4 = ASSETS / "intro" / "intro.mp4"
    scenes = []
    for s in tl["scenes"]:
        im = imgs.get(str(s["id"]), {}).get("file")
        c = clips.get(str(s["id"]))
        if s["id"] in intro_ids:
            fr_dir = _clip_frames(p, s["id"], str(intro_mp4), w, h, fps) if intro_mp4.exists() else None
            fr_dir or log("Editor", "no channel intro yet (python studio.py intro): intro shows the next scene's picture")
            scenes.append({**s, "intro": True, "camera": "zoom_in", "image": None, "frames": fr_dir})
            continue
        scenes.append({**s, "camera": shots[s["id"]]["camera"], "image": str(p.path(f"images/{im}")) if im else None,
                       "frames": _clip_frames(p, s["id"], c["file"], w, h, fps) if c else None})
    for i, s in enumerate(scenes):  # intro without asset borrows a neighbour picture
        if s.get("intro") and not s["frames"]:
            nb = next((x for x in scenes[i + 1:] + scenes[:i][::-1] if x["image"]), None)
            s["image"] = nb and nb["image"]
    vf = [f"noise=alls={cfg('video.grain', 7)}:allf=t"] if cfg("video.grain", 7) else []
    vf += ["vignette=angle=PI/5"] if cfg("video.vignette", True) else []
    titled = [s for s in tl["sections"] if s["title"]]
    cards = [{"title": s["title"], "start": s["start"], "n": i} for i, s in enumerate(titled, 1)] if cfg("video.chapter_cards") else []
    plan = dict(w=w, h=h, fps=fps, xf=cfg("video.crossfade", 0.6), scenes=scenes, cardlist=cards,
                vignette=False, preset=cfg("video.preset", "medium"), crf=cfg("video.crf", 19),
                caps=_cap_lines([u for u in tl["units"] if u["scene"] not in intro_ids]) if cfg("video.captions") == "reveal" else [],
                channel=cfg("channel.name", ""), letterbox=cfg("video.letterbox", False),
                vf=["-vf", ",".join(vf)] if vf else [])
    total = math.ceil(tl["total"] * fps)
    workers = max(1, min(8, (os.cpu_count() or 4) // 4))
    n = workers * 3
    edges = [total * i // n for i in range(n + 1)]
    cdir = p.path("build/chunks")
    shutil.rmtree(cdir, ignore_errors=True)
    cdir.mkdir(parents=True)
    jobs = [(plan, edges[i], edges[i + 1], str(cdir / f"part{i:03d}.mp4")) for i in range(n) if edges[i + 1] > edges[i]]
    log("Editor", f"rendering {total} frames ({tl['total'] / 60:.1f} min) on {workers} workers, {len(clips)} video clips")
    with ProcessPoolExecutor(workers) as ex:
        parts = list(ex.map(_chunk, jobs))
    lst = cdir / "list.txt"
    lst.write_text("".join(f"file '{Path(x).name}'\n" for x in parts))
    out = p.path("final.mp4")
    vcodec = ["-c:v", "copy"]
    if cfg("video.captions") == "srt-burn":
        shutil.copy(p.path("captions.srt"), cdir / "captions.srt")
        style = "FontName=Arial,FontSize=20,Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,Outline=2,Shadow=0,MarginV=40"
        vcodec = ["-vf", f"subtitles=captions.srt:force_style='{style}'", "-c:v", "libx264", "-preset",
                  plan["preset"], "-crf", str(plan["crf"]), "-pix_fmt", "yuv420p"]
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", "list.txt",
                    "-i", str(p.path("build/mix.wav")), "-map", "0:v", "-map", "1:a", *vcodec,
                    "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(out)], check=True, cwd=cdir)
    shutil.rmtree(cdir, ignore_errors=True)
    shutil.rmtree(p.path("build/clipframes"), ignore_errors=True)
    log("Editor", f"final.mp4 ready ({out.stat().st_size / 1e6:.0f} MB)")
