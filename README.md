# agy-visual-reading

Smart visual reading aid and adaptive rich-page orchestration plugin + global skill for **Google Antigravity (AGY)** — built for interactive chat conversations, inline smart pages/widgets, and unattended `/automation` scheduled tasks.

## Overview

`agy-visual-reading` pairs a lightweight local MCP server (`agy-inline-cards`) with a global skill (`visual-reading`) so Antigravity turns deep written answers into **smart, comprehension-driven visual pages** — combining crisp native Markdown photography, layered vector diagrams, zero-overlap range charts, inline interactive HTML pages/widgets (`generative_ui`), and custom AI schematics (`image-generator`) with zero flicker, zero truncation, and zero latency overhead on quick Q&A.

### Core Principles

- **Prose and clean typography first**: Visuals strictly support reading comprehension and never replace thorough text.
- **Comprehension-driven selection (no rigid layout or topic stereotypes)**:
  - **Quick answers & dev troubleshooting**: Zero tool calls, instant plain-text response.
  - **Real-world photography (`prepare_photos`)**: Concurrent local fetching (Wikipedia + Tavily with context-aware homonym filtering & OpenCV YuNet face completeness checks), rendered as crisp rounded Retina WebP images with type-adaptive sizing wrapped in block-safe `<p><img width="..." /></p>`:
    - `portrait`: compact natural-ratio headshot (~208px height)
    - `object`: medium natural-ratio product/hardware photo (~360px width)
    - `scene`: generous wide-format landscape, landmark, architecture, or film still (~610–720px width)
  - **Clean layered architecture diagrams (`render_architecture`)**: Natural tier depth (2–7 stages, 1–4 cards per stage), optional right-side `sideRail` for cross-cutting governance/safety layers, clean layer-to-layer arrows, placed wherever the prose naturally needs it.
  - **Zero-overlap multi-anchor range & comparison bars (`render_range_bars`)**: On-track circular anchor nodes, monotonic non-crossing pill callouts, shared numeric scale ruler, up to 10 items.
  - **Seamless native Antigravity synergy**: Naturally defers multi-series charts and inline interactive widgets (`<agent-embed>`) to built-in `generative_ui`, and bespoke scientific/conceptual illustrations to built-in `image-generator`.
- **Two-step zero-truncation pipeline**: Pre-fetch all required visual assets concurrently before writing prose, then stream the complete response in one unbroken turn.

## Repository Structure

```text
agy-visual-reading/
├── plugin.json                                     # Antigravity plugin manifest
├── mcp_config.json                                 # Eager MCP server config (inherits host proxy env)
├── package.json                                    # Node.js dependency (@modelcontextprotocol/sdk)
├── README.md                                       # Project documentation
├── rules/
│   └── AGENTS.md                                   # Always-on visual-aid collaboration guidelines
├── global-skill/
│   └── visual-reading/
│       └── SKILL.md                                # Global skill definition (chat + /automation ready)
└── server/
    ├── index.mjs                                   # MCP server exposing prepare_photos, render_architecture, render_range_bars
    ├── image_fetcher.mjs                           # Concurrent image discovery, homonym guard, and local cache
    ├── process_image.py                            # OpenCV YuNet face detection, natural-ratio framing, rounded WebP output
    ├── svg_renderer.mjs                            # Layered architecture & multi-anchor range/compare bar SVG renderer
    └── models/
        └── face_detection_yunet_2023mar.onnx       # OpenCV YuNet face detection model
```

## Installation

### 1. Install the Plugin & Runtime Dependencies

Clone this repository into `~/.gemini/config/plugins/agy-inline-cards/` and install Node.js and Python dependencies:

```powershell
git clone https://github.com/Lang45/agy-visual-reading.git "$HOME\.gemini\config\plugins\agy-inline-cards"
cd "$HOME\.gemini\config\plugins\agy-inline-cards"
npm install
py -3 -m pip install pillow numpy opencv-python-headless
```

> **Optional environment variables**:
> - `TAVILY_API_KEY`: Enables broader real-photo discovery beyond Wikipedia/Wikimedia.
> - `HTTP_PROXY` / `HTTPS_PROXY`: Inherited automatically via `NODE_USE_ENV_PROXY=1`.

### 2. Install the Global Skill (Chat & Scheduled Automations)

Copy `global-skill/visual-reading` into `~/.gemini/config/skills/visual-reading/`:

```powershell
Copy-Item -Recurse -Force `
  "$HOME\.gemini\config\plugins\agy-inline-cards\global-skill\visual-reading" `
  "$HOME\.gemini\config\skills\visual-reading"
```

### 3. Using in `/automation` Scheduled Tasks

Grant the minimal required MCP tool permissions in your automation's `sidecar.json` under `agent_permissions.access_grants`:

```json
{
  "agent_permissions": {
    "access_grants": [
      "mcp(agy-inline-cards_cards/prepare_photos)",
      "mcp(agy-inline-cards_cards/render_architecture)",
      "mcp(agy-inline-cards_cards/render_range_bars)"
    ]
  }
}
```

Reference the `visual-reading` skill in the automation prompt. If an automation runs without MCP photo permissions or encounters network timeouts, the skill degrades gracefully to clean structured Markdown (or native `generative_ui`) without blocking scheduled delivery.
