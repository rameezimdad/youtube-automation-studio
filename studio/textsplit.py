"""
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)
"""
import re

# spoken forms: no dotted abbreviations (voice + splitter both trip on them)
ABBR = [(r"\bB\.\s?C\.(E\.)?", "BC"), (r"\bA\.\s?D\.", "AD"), (r"\bSt\.", "Saint"), (r"\bMt\.", "Mount"),
        (r"\bDr\.", "Doctor"), (r"\bMr\.", "Mister"), (r"\bMrs\.", "Missus"), (r"\bvs\.", "versus"),
        (r"\be\.g\.", "for example"), (r"\bi\.e\.", "that is"), (r"\betc\.", "and so on"),
        (r"\bc\.\s?(?=\d)", "around "), (r"\bca\.\s?(?=\d)", "around ")]
SENT = re.compile(r"(?<=[.!?…।])[\"”’)]*\s+(?=[\"“‘(]?[A-Z0-9ऀ-ॿ؀-ۿ])")


def normalize(t):
    for pat, rep in ABBR:
        t = re.sub(pat, rep, t)
    return re.sub(r"[ \t]+", " ", t).strip()


def words(t):
    return len(t.split())


def sentences(t):
    out = []
    for para in re.split(r"\n\s*\n", normalize(t)):
        para = " ".join(para.split())
        out += [s.strip() for s in SENT.split(para) if s.strip()]
    return out


def _clauses(s, limit):
    # very long sentence -> split at the punctuation nearest the middle
    if words(s) <= limit:
        return [s]
    cuts = [m.end() for m in re.finditer(r"[,;:—–]\s", s)]
    if not cuts:
        return [s]
    mid = len(s) / 2
    c = min(cuts, key=lambda x: abs(x - mid))
    return _clauses(s[:c].strip(), limit) + _clauses(s[c:].strip(), limit)


def sections(script, intro=""):
    # hook + branded intro + chapters + outro; titles only on chapters
    return ([{"title": None, "text": script["hook"]}]
            + ([{"title": None, "text": intro, "intro": True}] if intro else [])
            + [{"title": c["title"], "text": c["narration"]} for c in script["chapters"]]
            + [{"title": None, "text": script["outro"]}])


def scenes(script, scene_seconds, wpm, intro=""):
    """sentences -> scenes of ~scene_seconds narration; ids are 1-based, stable order"""
    target = scene_seconds * wpm / 60
    out = []
    for si, sec in enumerate(sections(script, intro)):
        if sec.get("intro"):  # intro = one scene, plays the channel intro clip
            out.append({"section": si, "units": [sec["text"]], "intro": True})
            continue
        units = [u for s in sentences(sec["text"]) for u in _clauses(s, int(target * 2))]
        cur = []
        for u in units:
            if cur and words(" ".join(cur)) >= target * 0.8 and words(" ".join(cur + [u])) > target * 1.5:
                out.append({"section": si, "units": cur})
                cur = []
            cur.append(u)
            if words(" ".join(cur)) >= target * 1.25:
                out.append({"section": si, "units": cur})
                cur = []
        if cur:
            # tiny tail joins the previous scene of the same section
            if out and out[-1]["section"] == si and words(" ".join(cur)) < target * 0.4:
                out[-1]["units"] += cur
            else:
                out.append({"section": si, "units": cur})
    for i, s in enumerate(out, 1):
        s["id"], s["text"] = i, " ".join(s["units"])
    return out


def blocks(scns, max_chars):
    """consecutive scenes of one section -> one voice request"""
    out, cur = [], []
    for s in scns:
        if cur and (s["section"] != cur[-1]["section"] or sum(len(x["text"]) for x in cur) + len(s["text"]) > max_chars):
            out.append(cur)
            cur = []
        cur.append(s)
    cur and out.append(cur)
    return [{"id": i, "section": b[0]["section"], "scenes": [s["id"] for s in b],
             "units": [[s["id"], u] for s in b for u in s["units"]],
             "text": " ".join(s["text"] for s in b)} for i, b in enumerate(out, 1)]
