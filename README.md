<!--
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)
-->
# YouTube Automation Studio

A film-crew pipeline that turns one topic into a finished faceless history / biblical documentary and uploads it to YouTube. Each crew role (producer, researcher, screenwriter, script editor, director, cinematographer, composer, thumbnail designer, marketing) runs on Gemini with its own brief in `prompts/`.

## What it does
- **Pipeline:** topic → research + sources → script → scenes → images / clips → voice → music → render → thumbnail → upload
- **Autopilot queue:** add topics, the studio makes them one by one
- **Web panel** (`web/`): dashboard, videos, queue, ideas, settings, logs, guides
- **MCP server** (`studio_mcp.py`, plus `POST /mcp` in the panel): drive the studio from an AI coding agent
- **Budget guard:** cost estimate per video and a hard spend stop (`settings.toml`)

## Setup
```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env          # add your GEMINI_API_KEY
.venv/bin/python studio.py --help
```
YouTube upload needs your own OAuth client JSON saved as `~/.config/yt-studio/client_secret.json`, then `studio.py yt-auth`.

Web panel: `.venv/bin/uvicorn web.server:app --port 8090` (see `deploy/` for a systemd + Caddy setup). **Change the default `admin` password on first login.**

## Contact
- 💬 WhatsApp: https://wa.me/923435347417
- 📧 Email: Contact@rameezscripts.com

_Built by Rameez Scripts._
