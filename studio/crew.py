"""
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)
"""
import json
from concurrent.futures import ThreadPoolExecutor
from . import gemini as g, schemas as S, textsplit as ts
from .config import cfg, brief, channel_context, PROJECTS
from .project import log

VOICES = {"Zephyr": "Bright", "Puck": "Upbeat", "Charon": "Informative", "Kore": "Firm", "Fenrir": "Excitable",
          "Leda": "Youthful", "Orus": "Firm", "Aoede": "Breezy", "Callirrhoe": "Easy-going", "Autonoe": "Bright",
          "Enceladus": "Breathy", "Iapetus": "Clear", "Umbriel": "Easy-going", "Algieba": "Smooth", "Despina": "Smooth",
          "Erinome": "Clear", "Algenib": "Gravelly", "Rasalgethi": "Informative", "Laomedeia": "Upbeat",
          "Achernar": "Soft", "Alnilam": "Firm", "Schedar": "Even", "Gacrux": "Mature", "Pulcherrima": "Forward",
          "Achird": "Friendly", "Zubenelgenubi": "Casual", "Vindemiatrix": "Gentle", "Sadachbia": "Lively",
          "Sadaltager": "Knowledgeable", "Sulafat": "Warm"}


def sys(role):
    return f"{brief(role)}\n\n{channel_context()}"


def target_words(p):
    return int(p.minutes(cfg("video.minutes")) * cfg("video.wpm"))


def past_titles():
    out = []
    for f in PROJECTS.glob("*/brief.json"):
        try:
            out.append(json.loads(f.read_text())["working_title"])
        except Exception:
            pass
    return out


def ideas(n=10):
    prev = past_titles()
    r = g.ask("producer", f"Pitch {n} fresh video ideas for this channel. Each must have a clear central question "
              f"and a distinct angle. Do not repeat these existing videos: {prev or 'none yet'}.", S.Ideas, sys("producer"))
    return r.ideas


def step_brief(p):
    t = p.topic
    log("Producer", f"brief for: {t['topic']}")
    b = g.ask("producer", f"Topic: {t['topic']}\nTarget length: {p.minutes(cfg('video.minutes'))} minutes.\n"
              "Write the production brief.", S.Brief, sys("producer"), p)
    p.save("brief.json", b.model_dump())


def step_research(p):
    b = p.load("brief.json")
    log("Researcher", "searching sources (Google Search grounding)")
    q = (f"Research dossier for a documentary: {b['working_title']}\nCentral question: {b['central_question']}\n"
         f"Angle: {b['angle']}\nAnswer these: " + "; ".join(b["research_questions"]) +
         f"\nAlso cover: {b['visual_world']}")
    try:
        txt, res = g.text("researcher", q, sys("researcher"), p, search=True)
        src = g.sources(res)
    except Exception as e:
        log("Researcher", f"search failed ({e}); writing from model knowledge, marked UNVERIFIED")
        txt, _ = g.text("researcher", q, sys("researcher"), p)
        txt, src = "> UNVERIFIED: written without web search.\n\n" + txt, []
    p.save("research.md", txt)
    p.save("sources.json", src)
    log("Researcher", f"{len(txt.split())} words, {len(src)} sources")


def _script_words(s):
    return sum(ts.words(x) for x in [s["hook"], s["outro"], *[c["narration"] for c in s["chapters"]]])


def step_script(p):
    b, res, want = p.load("brief.json"), p.load("research.md"), target_words(p)
    ch = max(4, round(want / 230))
    base = (f"BRIEF:\n{json.dumps(b, indent=1)}\n\nRESEARCH DOSSIER:\n{res[:24000]}\n\n"
            f"Write the full narration: about {want} words in total, {ch - 1}-{ch + 1} chapters.\n"
            "Do not write a channel intro or subscribe line after the hook (the edit adds the branded intro).\n"
            f"End the outro with: \"{cfg('channel.cta')}\"")
    log("Screenwriter", f"writing ~{want} words")
    s = g.ask("screenwriter", base, S.Script, sys("screenwriter"), p).model_dump()
    for _ in range(2):  # length fix
        n = _script_words(s)
        if 0.85 * want <= n <= 1.2 * want:
            break
        fix = "Expand with more specific detail and story" if n < want else "Tighten, cut repetition"
        log("Screenwriter", f"{n} words, target {want}: rewriting")
        s = g.ask("screenwriter", f"{base}\n\nCURRENT DRAFT ({n} words):\n{json.dumps(s)}\n\n{fix}. "
                  f"Return the full script at about {want} words.", S.Script, sys("screenwriter"), p).model_dump()
    p.save("script.json", s)
    log("Screenwriter", f"{_script_words(s)} words, {len(s['chapters'])} chapters")


def step_edit(p):
    s, res = p.load("script.json"), p.load("research.md")
    log("Script Editor", "fact check + polish")
    e = g.ask("script_editor", f"RESEARCH DOSSIER:\n{res[:24000]}\n\nDRAFT SCRIPT:\n{json.dumps(s, indent=1)}\n\n"
              f"Target about {target_words(p)} words. Return notes, unverified claims and the corrected full script.",
              S.Edit, sys("script_editor"), p)
    p.save("script_final.json", e.script.model_dump())
    p.save("edit_notes.md", "# Edit notes\n\n" + "\n".join(f"- {n}" for n in e.notes) +
           "\n\n## Could not verify\n\n" + ("\n".join(f"- {u}" for u in e.unverified) or "- none"))
    log("Script Editor", f"{len(e.notes)} notes, {len(e.unverified)} unverified")


def step_scenes(p):
    s = p.load("script_final.json")
    intro = cfg("channel.intro_line", "")
    sc = ts.scenes(s, cfg("video.scene_seconds"), cfg("video.wpm"), intro)
    secs = [{"index": i, "title": x["title"], "intro": bool(x.get("intro"))} for i, x in enumerate(ts.sections(s, intro))]
    p.save("scenes.json", {"sections": secs, "scenes": sc})
    log("Script Supervisor", f"{len(sc)} scenes in {len(secs)} sections")


def step_design(p):
    b, s = p.load("brief.json"), p.load("script_final.json")
    log("Production Designer", "visual bible")
    outline = "\n".join(f"- {c['title']}: {c['narration'][:400]}" for c in s["chapters"])
    d = g.ask("production_designer", f"BRIEF:\n{json.dumps(b)}\n\nSCRIPT OUTLINE:\n{outline}\n\n"
              f"RESEARCH (visual details):\n{p.load('research.md')[:8000]}", S.Bible, sys("production_designer"), p)
    p.save("bible.json", d.model_dump())


def step_casting(p):
    want = cfg("voice.voice", "auto")
    if want != "auto":
        p.save("casting.json", {"voice": want, "style": "" if cfg("voice.style") == "auto" else cfg("voice.style"), "why": "set in settings"})
        return
    b = p.load("brief.json")
    log("Casting Director", "choosing the narrator")
    c = g.ask("casting_director", f"Tone: {b['tone']}\nLogline: {b['logline']}\nVoices: {json.dumps(VOICES)}",
              S.Casting, sys("casting_director"), p)
    if c.voice not in VOICES:
        c.voice = "Charon"
    if cfg("voice.style") != "auto":
        c.style = cfg("voice.style")
    p.save("casting.json", c.model_dump())
    log("Casting Director", f"{c.voice} — {c.style}")


def _by_section(p):
    sc = p.load("scenes.json")
    out = {}
    for s in sc["scenes"]:
        s.get("intro") or out.setdefault(s["section"], []).append(s)  # intro plays the channel clip
    return sc["sections"], out


def step_shots(p):
    secs, groups = _by_section(p)
    bible = p.load("bible.json")
    total = sum(len(v) for v in groups.values())
    full = cfg("omni.enabled") and cfg("omni.mode") == "full"
    clips = total if full else cfg("omni.clips", 0) if cfg("omni.enabled") else 0
    chars = [{"id": c["id"], "name": c["name"]} for c in bible["characters"]]
    places = [{"id": x["id"], "name": x["name"]} for x in bible["places"]]

    def one(si):
        rows = groups[si]
        quota = round(clips * len(rows) / total) if clips else 0
        rule = ("Every shot becomes a real video clip: motion=true for all, and write the movement in action "
                "(what moves, how: cloth in wind, hand reaching, flame flicker, crowd walking, waves; slow and cinematic)."
                if full else f"Mark at most {quota} shots as motion=true (the strongest moments; never two in a row).")
        r = g.ask("director", f"Section: {secs[si]['title'] or ('Cold open' if si == 0 else 'Outro')}\n"
                  f"Characters: {chars}\nPlaces: {places}\nEra: {bible['era_notes']}\n{rule}\n"
                  f"Scenes (one shot each, same ids):\n" + "\n".join(f"{s['id']}: {s['text']}" for s in rows),
                  S.Shots, sys("director"), p)
        got = {x.id: x.model_dump() for x in r.shots}
        miss = [s["id"] for s in rows if s["id"] not in got]
        if miss:
            raise RuntimeError(f"Director skipped scenes {miss} in section {si}")
        return [got[s["id"]] for s in rows]
    log("Director", f"shot list for {total} scenes, up to {clips} motion clips")
    with ThreadPoolExecutor(4) as ex:
        shots = [x for part in ex.map(one, sorted(groups)) for x in part]
    if full:
        for s in shots:
            s["motion"] = True
    mot = [s for s in shots if s["motion"]]
    for s in mot[clips:]:  # global cap
        s["motion"] = False
    p.save("shots.json", shots)
    log("Director", f"{len(shots)} shots, {min(len(mot), clips)} motion")


def step_prompts(p):
    secs, groups = _by_section(p)
    bible, shots = p.load("bible.json"), {s["id"]: s for s in p.load("shots.json")}
    look = {c["id"]: f"{c['name']}: {c['look']}" for c in bible["characters"]}
    place = {x["id"]: f"{x['name']}: {x['look']}" for x in bible["places"]}

    def one(si):
        rows = [shots[s["id"]] for s in groups[si]]
        ctx = "\n".join(f"{s['id']}: [{s['shot']}] {s['subject']} | chars: {[look.get(c, c) for c in s['characters']]} "
                        f"| place: {place.get(s['place'], s['place'])} | mood: {s['mood']}" for s in rows)
        r = g.ask("cinematographer", f"Era notes: {bible['era_notes']}\nLighting: {bible['lighting']}\n"
                  f"Write one image prompt per shot, same ids:\n{ctx}", S.Prompts, sys("cinematographer"), p)
        got = {x.id: x.prompt for x in r.prompts}
        return {s["id"]: got.get(s["id"]) or s["subject"] for s in rows}
    log("Cinematographer", "image prompts")
    out = {}
    with ThreadPoolExecutor(4) as ex:
        for part in ex.map(one, sorted(groups)):
            out.update(part)
    p.save("prompts.json", {str(k): v for k, v in sorted(out.items())})


def soften(prompt, p=None):
    return g.ask("cinematographer", "This image prompt was blocked by the safety filter. Rewrite it so it shows "
                 "the same historical moment tastefully: no gore, no wounds, no graphic violence, no nudity; "
                 f"suggest instead of show.\n\nPROMPT: {prompt}", S.Soft, sys("cinematographer"), p).prompt


def score_plan(p):
    secs = p.load("scenes.json")["sections"]
    b = p.load("brief.json")
    r = g.ask("composer", f"Tone: {b['tone']}\nSections in order: {[(s['index'], s['title'] or 'open/outro') for s in secs]}\n"
              f"Plan {cfg('music.cues', 3)} cues covering every section once, in order.", S.Score, sys("composer"), p)
    return [c.model_dump() for c in r.cues]
