"""
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)
"""
import subprocess, wave
import numpy as np
from .config import cfg
from .project import log

SR_MIX = 48000


def pcm_to_np(pcm):
    return np.frombuffer(pcm, "<i2").copy()


def write_wav(f, x, sr, ch=1):
    with wave.open(str(f), "wb") as w:
        w.setnchannels(ch)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(np.clip(x, -32768, 32767).astype("<i2").tobytes())


def read_wav(f):
    with wave.open(str(f)) as w:
        return pcm_to_np(w.readframes(w.getnframes())), w.getframerate()


def _rms(x, sr, win=0.01):
    hop = max(1, int(sr * win))
    n = len(x) // hop
    return np.sqrt((x[:n * hop].astype(np.float32).reshape(n, hop) ** 2).mean(1) + 1e-9), hop


def trim(x, sr, keep=0.05):
    r, hop = _rms(x, sr)
    on = np.where(r > max(r.max() * 0.03, 60))[0]
    if not len(on):
        return x
    a, b = max(0, on[0] * hop - int(keep * sr)), min(len(x), (on[-1] + 1) * hop + int(keep * sr))
    return x[a:b]


def silences(x, sr, min_len=0.12):
    """(mid, length) of quiet runs"""
    r, hop = _rms(x, sr)
    thr = max(np.percentile(r, 10) * 2.5, r.max() * 0.04)
    q = np.concatenate([[False], r < thr, [False]])
    edges = np.flatnonzero(q[1:] != q[:-1])
    out = []
    for a, b in zip(edges[::2], edges[1::2]):
        ln = (b - a) * hop / sr
        if ln >= min_len:
            out.append(((a + b) / 2 * hop / sr, ln))
    return out


def align(x, sr, texts):
    """start time of each text unit inside one voice block: char-share estimate snapped to the nearest pause"""
    dur = len(x) / sr
    if len(texts) == 1:
        return [0.0]
    w = np.array([len(t) + 6 for t in texts], float)
    est = np.cumsum(w)[:-1] / w.sum() * dur
    cands = silences(x, sr)
    out, prev = [0.0], 0.0
    for i, e in enumerate(est):
        unit = w[i] / w.sum() * dur
        win = max(0.9, 0.3 * unit)
        ok = [c for c in cands if prev + 0.3 < c[0] < dur - 0.2 and abs(c[0] - e) <= win]
        b = min(ok, key=lambda c: abs(c[0] - e) - 0.5 * c[1])[0] if ok else max(e, prev + 0.2)
        out.append(float(b))
        prev = b
    return out


def _fmt(t):
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def _chunks(text, width=42, lines=2):
    out, cur = [], ""
    for wd in text.split():
        if cur and len(cur) + 1 + len(wd) > width * lines:
            out.append(cur)
            cur = wd
        else:
            cur = f"{cur} {wd}".strip()
    cur and out.append(cur)
    return out


def _wrap(t, width=42):
    if len(t) <= width:
        return t
    cut = t.rfind(" ", 0, len(t) // 2 + 6)
    return t[:cut] + "\n" + t[cut + 1:] if cut > 0 else t


def srt(units):
    rows, n = [], 1
    for u in units:
        parts = _chunks(u["text"])
        total = sum(len(x) for x in parts)
        t = u["start"]
        for part in parts:
            d = (u["end"] - u["start"]) * len(part) / total
            rows.append(f"{n}\n{_fmt(t)} --> {_fmt(t + d - 0.04)}\n{_wrap(part)}\n")
            n, t = n + 1, t + d
    return "\n".join(rows)


def step_timeline(p):
    voice, sc = p.load("voice.json"), p.load("scenes.json")
    titled = {s["index"]: bool(s["title"]) for s in sc["sections"]}
    intro = {s["index"] for s in sc["sections"] if s.get("intro")}
    lead, tail = 0.4, 2.5
    pieces, units, sec_start, scene_start = [], [], {}, {}
    t, sr, last_sec = lead, None, None
    for b in voice:
        x, sr0 = read_wav(p.path(f"audio/{b['file']}"))
        sr = sr or sr0
        if b["section"] != last_sec:
            gap_start = t
            t += (1.4 if titled.get(b["section"]) else 0.7) if last_sec is not None else 0
            sec_start[b["section"]] = 0.0 if last_sec is None else gap_start
        else:
            gap_start, t = t, t + 0.25
        starts = align(x, sr, [u[1] for u in b["units"]])
        for k, (sid, txt) in enumerate(b["units"]):
            a = t + starts[k]
            end = t + (starts[k + 1] if k + 1 < len(starts) else len(x) / sr)
            units.append({"scene": sid, "text": txt, "start": round(a, 3), "end": round(end, 3)})
            if sid not in scene_start:
                first_of_sec = b["section"] != last_sec and k == 0
                scene_start[sid] = gap_start if first_of_sec else a
        pieces.append((t, x))
        t += len(x) / sr
        if b["section"] in intro:  # intro clip keeps playing after its line
            t = max(t, sec_start[b["section"]] + cfg("channel.intro_seconds", 12))
        last_sec = b["section"]
    total = t + tail
    nar = np.zeros(int(total * sr) + 1, np.int16)
    for at, x in pieces:
        i = int(at * sr)
        nar[i:i + len(x)] = x[:len(nar) - i]
    write_wav(p.path("build/narration.wav"), nar, sr)
    ids = [s["id"] for s in sc["scenes"]]
    st = [0.0 if i == 0 else round(scene_start[sid], 3) for i, sid in enumerate(ids)]
    scenes = [{"id": sid, "start": st[i], "end": st[i + 1] if i + 1 < len(ids) else round(total, 3)} for i, sid in enumerate(ids)]
    secs = [{"index": s["index"], "title": s["title"], "start": round(sec_start.get(s["index"], 0), 3)} for s in sc["sections"]]
    p.save("timeline.json", {"total": round(total, 3), "scenes": scenes, "units": units, "sections": secs})
    p.save("captions.srt", srt(units))
    short = [s["id"] for s in scenes if s["end"] - s["start"] < 1.5]
    log("Editor", f"timeline {total / 60:.1f} min, {len(scenes)} scenes" + (f", very short scenes {short}" if short else ""))


def decode(f, sr=SR_MIX, ch=2):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-f", "s16le", "-ac", str(ch), "-ar", str(sr), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, "<i2").astype(np.float32).reshape(-1, ch) / 32768


def _fit(x, n, xf):
    # loop a track to n samples with crossfaded seams
    if len(x) >= n:
        return x[:n].copy()
    out, ramp = x.copy(), np.linspace(0, 1, xf)[:, None]
    while len(out) < n:
        k = min(xf, len(x) // 2, len(out))
        seam = out[-k:] * (1 - ramp[:k]) + x[:k] * ramp[:k]
        out = np.concatenate([out[:-k], seam, x[k:]])
    return out[:n]


def step_mix(p):
    tl, bed_rows = p.load("timeline.json"), p.load("music.json", [])
    n = int(tl["total"] * SR_MIX) + 1
    bed = np.zeros((n, 2), np.float32)
    fade, xf = int(3 * SR_MIX), int(2 * SR_MIX)
    for i, r in enumerate(bed_rows):
        a = max(0, int(r["start"] * SR_MIX) - (fade // 2 if i else 0))
        b = min(n, int(r["end"] * SR_MIX) + (fade // 2 if i + 1 < len(bed_rows) else 0))
        seg = _fit(decode(p.path(f"music/{r['file']}")), b - a, xf)
        env = np.ones(len(seg), np.float32)
        k = min(fade, len(seg) // 3)
        env[:k], env[-k:] = np.linspace(0, 1, k), np.linspace(1, 0, k)
        bed[a:b] += seg * env[:, None]
    if cfg("omni.keep_clip_audio"):
        clips, starts = p.load("clips.json", {}), {s["id"]: s["start"] for s in tl["scenes"]}
        for sid, c in clips.items():
            try:
                x = decode(p.path(f"clips/{c['file']}")) * 0.35
            except subprocess.CalledProcessError:
                continue
            a = int(starts[int(sid)] * SR_MIX)
            bed[a:a + len(x)] += x[:n - a]
    write_wav(p.path("build/bed.wav"), (bed * 32767).reshape(-1), SR_MIX, 2)
    db = cfg("music.bed_db", -17)
    fc = (f"[0:a]aresample={SR_MIX},aformat=channel_layouts=stereo,asplit=2[v][sc];"
          f"[1:a]volume={db}dB[m];[m][sc]sidechaincompress=threshold=0.02:ratio=5:attack=60:release=700[md];"
          f"[v][md]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[out]")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(p.path("build/narration.wav")), "-i", str(p.path("build/bed.wav")),
                    "-filter_complex", fc, "-map", "[out]", "-ar", str(SR_MIX), str(p.path("build/mix.wav"))], check=True)
    log("Sound Mixer", f"mix.wav ready ({len(bed_rows)} music cues, bed {db} dB, -14 LUFS)")
