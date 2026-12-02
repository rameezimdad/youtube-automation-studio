"""
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)
"""
import time
from .project import STEPS, log

CREW = [  # step, role, job, model kind
    ("brief", "Producer", "angle, central question, story beats", "text"),
    ("research", "Researcher", "fact dossier with Google Search sources", "text"),
    ("script", "Screenwriter", "hook, chapters, outro at target length", "writer"),
    ("edit", "Script Editor", "fact check against research, polish, flag unverified", "writer"),
    ("scenes", "Script Supervisor", "splits narration into ~6 s scenes + branded intro", None),
    ("design", "Production Designer", "visual bible: photoreal film look, era, characters, places", "text"),
    ("casting", "Casting Director", "narrator voice + delivery", "text"),
    ("shots", "Director", "shot type, camera, movement per scene", "text"),
    ("prompts", "Cinematographer", "first-frame prompt per shot", "text"),
    ("cast", "Concept Artist", "character reference portraits", "image"),
    ("images", "Illustrator", "first frame per scene, characters kept consistent", "image"),
    ("voice", "Narrator", "voice-over in long steady blocks", "tts"),
    ("timeline", "Editor", "aligns scenes + captions to the voice", None),
    ("clips", "Cinematographer", "Omni video clip per scene", "video"),
    ("music", "Composer", "original instrumental score", "music"),
    ("mix", "Sound Mixer", "voice + ducked music, -14 LUFS", None),
    ("render", "Editor", "clips, crossfades, word captions, grain, intro, final.mp4", None),
    ("thumbnail", "Thumbnail Designer", "HDR thumbnail with question text, text checked", "image"),
    ("seo", "Marketing", "title, description, chapters, tags", "text"),
    ("qa", "Showrunner", "final checks + cost report", None),
    ("upload", "Distribution", "YouTube upload, schedule, thumbnail, captions", None),
]


def runner(step):
    from . import crew, media, audio, render, publish, youtube
    return {"brief": crew.step_brief, "research": crew.step_research, "script": crew.step_script,
            "edit": crew.step_edit, "scenes": crew.step_scenes, "design": crew.step_design,
            "casting": crew.step_casting, "shots": crew.step_shots, "prompts": crew.step_prompts,
            "cast": media.step_cast, "images": media.step_images, "voice": media.step_voice,
            "timeline": audio.step_timeline, "clips": media.step_clips, "music": media.step_music,
            "mix": audio.step_mix, "render": render.step_render, "thumbnail": publish.step_thumbnail,
            "seo": publish.step_seo, "qa": publish.step_qa, "upload": youtube.step_upload}[step]


def run(p, until=None, only=None, redo=None):
    if redo:
        p.reset_from(redo)
    steps = [only] if only else STEPS[:STEPS.index(until) + 1] if until else STEPS
    for st in steps:
        if p.done(st) and not only:
            continue
        if st == "cast":
            from .media import budget_gate
            budget_gate(p)
        t = time.time()
        log("Studio", f"▶ {st}")
        runner(st)(p)
        p.mark(st)
        log("Studio", f"{st} done in {time.time() - t:.0f}s")
    spent, by, _ = p.spent()
    log("Studio", f"spent ${spent} {by}")


def summary(p):
    done = p.state()["done"]
    nxt = next((s for s in STEPS if s not in done), None)
    spent, by, _ = p.spent()
    return {"slug": p.slug, "topic": p.topic["topic"], "done": [s for s in STEPS if s in done], "next": nxt,
            "spent_usd": spent, "spent_by": by, "published": p.load("published.json", {}), "folder": str(p.dir)}
