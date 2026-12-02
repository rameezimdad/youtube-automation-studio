"""
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)
"""
import json, os, random, time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
from .config import cfg, PROJECTS
from .project import log, now

SCOPES = ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.force-ssl"]
CONF = Path.home() / ".config" / "yt-studio"
SECRET = CONF / "client_secret.json"
DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def _token(account=None):
    return CONF / f"token_{account or cfg('youtube.account', 'default')}.json"


def auth(account=None, port=8765):
    """one-time browser login; pick the channel's Google account / brand account"""
    from google_auth_oauthlib.flow import InstalledAppFlow
    if not SECRET.exists():
        raise SystemExit(f"Put the OAuth Desktop client JSON at {SECRET} first (see MEMORY.md › YouTube setup).")
    flow = InstalledAppFlow.from_client_secrets_file(str(SECRET), SCOPES)
    creds = flow.run_local_server(host="localhost", port=port, open_browser=False, access_type="offline", prompt="consent",
                                  authorization_prompt_message="Open this link in your browser and pick the channel:\n{url}\n",
                                  success_message="Connected. You can close this tab.")
    t = _token(account)
    t.write_text(creds.to_json())
    os.chmod(t, 0o600)
    return channel(account)


def service(account=None):
    from google.oauth2.credentials import Credentials
    from google.auth.transport.requests import Request
    from googleapiclient.discovery import build
    t = _token(account)
    if not t.exists():
        raise SystemExit("YouTube not connected: run  python studio.py yt-auth")
    creds = Credentials.from_authorized_user_file(str(t), SCOPES)
    if not creds.valid and creds.refresh_token:
        creds.refresh(Request())
        t.write_text(creds.to_json())
        os.chmod(t, 0o600)
    return build("youtube", "v3", credentials=creds, cache_discovery=False)


def channel(account=None):
    r = service(account).channels().list(part="snippet,statistics", mine=True).execute()
    if not r.get("items"):
        return {"connected": True, "channel": None, "note": "this Google login has no YouTube channel"}
    c = r["items"][0]
    return {"connected": True, "id": c["id"], "title": c["snippet"]["title"],
            "subscribers": c["statistics"].get("subscriberCount"), "videos": c["statistics"].get("videoCount")}


def taken_slots():
    out = set()
    for f in PROJECTS.glob("*/published.json"):
        try:
            v = json.loads(f.read_text()).get("publish_at")
            v and out.add(v)
        except Exception:
            pass
    return out


def next_slot():
    """first free day/time from [youtube] days + times, at least min_lead_hours ahead"""
    tz = ZoneInfo(cfg("youtube.timezone", "UTC"))
    days = cfg("youtube.days", DAYS)
    times = cfg("youtube.times", ["12:00"])
    start = datetime.now(tz) + timedelta(hours=cfg("youtube.min_lead_hours", 6))
    taken = taken_slots()
    for d in range(0, 120):
        day = (start + timedelta(days=d)).date()
        if DAYS[day.weekday()] not in days:
            continue
        for hm in sorted(times):
            h, m = map(int, hm.split(":"))
            at = datetime(day.year, day.month, day.day, h, m, tzinfo=tz)
            iso = at.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            if at >= start and iso not in taken:
                return iso
    raise RuntimeError("no free slot in the next 120 days")


def _resumable(req, label):
    from googleapiclient.errors import HttpError
    resp, tries = None, 0
    while resp is None:
        try:
            status, resp = req.next_chunk()
            if status:
                log("YouTube", f"{label} {int(status.progress() * 100)}%")
        except HttpError as e:
            if e.resp.status not in (500, 502, 503, 504) or tries >= 10:
                raise
            tries += 1
        except (ConnectionError, TimeoutError, OSError):
            if tries >= 10:
                raise
            tries += 1
        else:
            continue
        wait = min(120, 2 ** tries) + random.random()
        log("YouTube", f"{label} retry in {wait:.0f}s")
        time.sleep(wait)
    return resp


def upload(p, privacy=None, publish_at=None, account=None, force=False):
    """final.mp4 + thumbnail + captions (+ playlist). Never uploads the same project twice."""
    from googleapiclient.errors import HttpError
    from googleapiclient.http import MediaFileUpload
    pub = p.load("published.json", {})
    if pub.get("video_id") and not force:
        log("YouTube", f"already uploaded: {pub['url']}")
        return pub
    up = p.load("upload.json")
    privacy = privacy or cfg("youtube.privacy", "schedule")
    status = {"selfDeclaredMadeForKids": False, "containsSyntheticMedia": bool(up.get("contains_synthetic_media", True))}
    if privacy == "schedule" or publish_at:
        status.update(privacyStatus="private", publishAt=publish_at or next_slot())
    else:
        status["privacyStatus"] = privacy
    lang = cfg("youtube.language", "en")
    body = {"snippet": {"title": up["title"][:100], "description": up["description"][:5000], "tags": up["tags"],
                        "categoryId": up.get("category_id", "27"), "defaultLanguage": lang, "defaultAudioLanguage": lang},
            "status": status, "paidProductPlacementDetails": {"hasPaidProductPlacement": False}}
    media = MediaFileUpload(str(p.path(up["video"])), mimetype="video/mp4", chunksize=16 * 1024 * 1024, resumable=True)
    yt = service(account)
    log("YouTube", f"uploading '{body['snippet']['title']}' as {status['privacyStatus']}"
                   + (f", goes public {status['publishAt']}" if status.get("publishAt") else ""))
    parts = "snippet,status,paidProductPlacementDetails"
    try:
        res = _resumable(yt.videos().insert(part=parts, body=body, media_body=media, notifySubscribers=True), "video")
    except HttpError as e:
        if e.resp.status != 400 or "paidProductPlacement" not in str(e):
            raise
        body.pop("paidProductPlacementDetails")  # older API surface
        res = _resumable(yt.videos().insert(part="snippet,status", body=body, media_body=media, notifySubscribers=True), "video")
    vid = res["id"]
    pub = {"video_id": vid, "url": f"https://youtu.be/{vid}", "privacy": status["privacyStatus"],
           "publish_at": status.get("publishAt"), "uploaded": now(), "notes": []}
    p.save("published.json", pub)  # saved before extras so a retry never re-uploads
    if p.has(up.get("thumbnail", "thumbnail.jpg")):
        try:
            yt.thumbnails().set(videoId=vid, media_body=MediaFileUpload(str(p.path(up["thumbnail"])), mimetype="image/jpeg")).execute()
        except HttpError as e:
            pub["notes"].append(f"thumbnail not set ({e.resp.status}): verify the channel at youtube.com/verify, then run yt-extras")
    if p.has(up.get("captions", "captions.srt")):
        try:
            yt.captions().insert(part="snippet", body={"snippet": {"videoId": vid, "language": lang, "name": cfg("youtube.caption_name", "English"), "isDraft": False}},
                                 media_body=MediaFileUpload(str(p.path(up["captions"])), mimetype="application/octet-stream")).execute()
        except HttpError as e:
            pub["notes"].append(f"captions not added ({e.resp.status})")
    if cfg("youtube.playlist_id"):
        try:
            yt.playlistItems().insert(part="snippet", body={"snippet": {"playlistId": cfg("youtube.playlist_id"),
                                      "resourceId": {"kind": "youtube#video", "videoId": vid}}}).execute()
        except HttpError as e:
            pub["notes"].append(f"playlist add failed ({e.resp.status})")
    try:
        st = yt.videos().list(part="status,processingDetails", id=vid).execute()["items"][0]
        pub["check"] = {"privacy": st["status"].get("privacyStatus"), "upload": st["status"].get("uploadStatus"),
                        "publish_at": st["status"].get("publishAt"), "processing": st.get("processingDetails", {}).get("processingStatus")}
        if pub["check"]["privacy"] != status["privacyStatus"]:
            pub["notes"].append(f"YouTube set privacy to {pub['check']['privacy']}, asked {status['privacyStatus']}")
    except Exception as e:
        pub["notes"].append(f"status read failed: {e}")
    p.save("published.json", pub)
    log("YouTube", f"done {pub['url']}" + (f" | notes: {pub['notes']}" if pub["notes"] else ""))
    return pub


def extras(p, account=None):
    """re-set thumbnail + captions on an uploaded video (after channel verification / a new thumbnail)"""
    from googleapiclient.http import MediaFileUpload
    pub, up, yt = p.load("published.json"), p.load("upload.json"), service(account)
    vid, done = pub["video_id"], []
    if p.has("thumbnail.jpg"):
        yt.thumbnails().set(videoId=vid, media_body=MediaFileUpload(str(p.path("thumbnail.jpg")), mimetype="image/jpeg")).execute()
        done.append("thumbnail")
    if p.has("captions.srt"):
        yt.captions().insert(part="snippet", body={"snippet": {"videoId": vid, "language": cfg("youtube.language", "en"),
                             "name": cfg("youtube.caption_name", "English"), "isDraft": False}},
                             media_body=MediaFileUpload(str(p.path("captions.srt")), mimetype="application/octet-stream")).execute()
        done.append("captions")
    pub["notes"] = [n for n in pub.get("notes", []) if not any(d in n for d in done)]
    p.save("published.json", pub)
    return {"video": pub["url"], "set": done}


def step_upload(p):
    qa = p.load("qa.json", {"fails": []})
    if not cfg("youtube.auto_upload", False):
        log("YouTube", "auto_upload is off: upload later with  python studio.py upload " + p.slug)
        return
    if qa["fails"]:
        raise SystemExit(f"QA failed {qa['fails']}: fix first, or upload by hand with  python studio.py upload {p.slug}")
    if not _token().exists():
        log("YouTube", "not connected yet (python studio.py yt-auth): video stays local")
        return
    upload(p)
