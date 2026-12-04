<div align="center">

# agy-visual-reading

**Smart Visual Pages & Comprehension-Driven UI Orchestration for Google Antigravity**

<p align="center">
  <img alt="Platform: Google Antigravity" src="https://img.shields.io/badge/Google-Antigravity-0A0A0A?style=for-the-badge&logo=google&logoColor=white" height="26" />
  <img alt="Protocol: MCP" src="https://img.shields.io/badge/Protocol-MCP_Server-2563EB?style=for-the-badge" height="26" />
  <img alt="Node.js 20+" src="https://img.shields.io/badge/Node.js-20%2B-16A34A?style=for-the-badge&logo=nodedotjs&logoColor=white" height="26" />
  <img alt="Python + OpenCV YuNet" src="https://img.shields.io/badge/Python-OpenCV_YuNet-D97706?style=for-the-badge&logo=python&logoColor=white" height="26" />
  <img alt="Automation Ready" src="https://img.shields.io/badge/Automations-Ready-7C3AED?style=for-the-badge" height="26" />
</p>

<p align="center">
  <a href="#visual-showcase">Visual Showcase</a> ·
  <a href="#why-agy-visual-reading">Why This Architecture</a> ·
  <a href="#comprehension-routing-matrix">Routing Matrix</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#mcp-tool-catalog">Tool Catalog</a> ·
  <a href="#scheduled-automations">Automations</a>
</p>

</div>

`agy-visual-reading` is a native visual reading aid plugin (`agy-inline-cards`) and global skill (`visual-reading`) for **Google Antigravity (AGY)**. It transforms long-form agent responses and scheduled digests into **smart, scannable, comprehension-driven visual pages** — combining real-world photography, clean layered architecture diagrams, zero-overlap range waterlines, inline interactive HTML widgets (`generative_ui`), and custom AI schematics (`image-generator`).

Unlike heavy iframe card plugins or rigid "overview-card-at-top" templates, `agy-visual-reading` keeps **prose quality and typography strictly primary**: quick Q&As return in plain text with zero tool overhead, while deep explanations select only the visual format that actually helps the reader understand the text — pre-fetched in parallel and streamed in a single unbroken turn with zero flicker and zero mid-article truncation.

---

## Visual Showcase

Both diagrams below are rendered directly by this repository's [`server/svg_renderer.mjs`](./server/svg_renderer.mjs) engine:

### Layered Architecture Diagram (with Cross-Cutting `sideRail`)

<p align="center">
  <img src="./docs/preview-architecture.svg" alt="Layered architecture diagram rendered by agy-visual-reading" width="100%" />
</p>

### Multi-Anchor Range Waterline (Zero-Overlap Monotonic Callouts)

<p align="center">
  <img src="./docs/preview-range-bars.svg" alt="Multi-anchor range waterline chart rendered by agy-visual-reading" width="100%" />
</p>

---

## Why `agy-visual-reading`?

| Dimension | Plain-Text Chat | Heavy MCP App `<iframe>` Cards | **`agy-visual-reading`** |
| :--- | :--- | :--- | :--- |
| **Quick Q&A / Dev Fix Latency** | Fast | Often wastes turns fetching unnecessary cards | **Zero-tool instant text fast path** |
| **Long-Form Reliability** | No truncation | Mid-essay interleaved tool calls drop trailing output | **Two-step pre-fetch → single unbroken stream** |
| **Render Stability** | Static | React `RUNNING → DONE` tree swap destroys & flickers iframes | **Native Markdown + local Blob cache, zero flicker** |
| **Portrait Quality** | None | Blind center-crops slice faces & leak banner text | **OpenCV YuNet full-face guard + natural aspect ratio** |
| **Adaptive Image Sizing** | None | One uniform box size for faces and landscapes | **Type-adaptive: `208px` portraits, `360px` objects, `610–720px` scenes** |
| **Layout Flexibility** | Text only | Rigid "overview card at top" boilerplate | **Content-driven placement & timely mid-article synthesis** |
| **Scheduled `/automation`** | Text only | Often stalls on missing permissions or flaky scraping | **Scoped `access_grants` + unattended graceful fallback** |

---

## Comprehension Routing Matrix

`visual-reading` never binds tools to rigid topic categories. Every visual decision is driven strictly by **what kind of aid helps the reader understand the current paragraph**:

| Reader Comprehension Need | Engine | Output Format & Scale |
| :--- | :--- | :--- |
| Fast lookup, exact timing/dosage, code/CLI fix | **None (Direct Prose)** | Instant plain text — zero tool calls |
| Seeing real people, hardware, landmarks, or film stills | `prepare_photos` (MCP) | Block-safe `<p><img width="..." /></p>` rounded Retina WebP (`portrait` ~208px H · `object` ~360px W · `scene` ~610–720px W) |
| Untangling system tiers, org reporting, or upstream/downstream flow | `render_architecture` (MCP) | Native full-width vector SVG (2–7 natural tiers, 1–4 cards/tier, optional right-side `sideRail`, zero PCB wire spaghetti) |
| Comparing scalar metrics, price tiers, before/after pairs, or +/- deltas | `render_range_bars` (MCP) | Native minimalist SVG (`auto` selects `horizontal`, `vertical`, `range` floating capsule / multi-anchor waterline, `grouped`, or `diverging`; semantic soft-peer & focal gradients; up to 10 items) |
| Multi-series trends, custom charts, or interactive parameter sliders | Native `generative_ui` | Inline `<agent-embed>` lightweight widget (`<= 450px`) or standalone interactive HTML app |
| Optical cutaways, molecular mechanisms, or unphotographable concepts | Native `image-generator` | Custom generated technical / conceptual illustrations embedded inline |

---

## How It Works

```mermaid
flowchart LR
    A["1. Plan Prose & Identify<br/>Real Visual Needs"] --> B{"Quick Q&A or<br/>Text Sufficient?"}
    B -- "Yes" --> C["Instant Plain-Text Answer<br/>(0 Tool Calls)"]
    B -- "No" --> D["2. Parallel Pre-Fetch<br/>prepare_photos / render_* /<br/>generative_ui / image-generator"]
    D --> E["3. Single Unbroken Turn<br/>Stream Complete Deep Prose +<br/>Block-Safe Native Visuals"]
```

### Adaptive Media Pipeline Highlights

- **Block-safe Markdown embedding**: `prepare_photos` emits `<p><img src="file:///..." width="..." alt="..." /></p>` (CommonMark Type 6 block HTML), eliminating inline-float alignment glitches next to bold headings and preventing unparsed raw `*caption*` asterisks.
- **YuNet face completeness & homonym protection**: Parallel Wikipedia + Tavily discovery verifies biography context against homonyms, composites RGBA transparency cleanly onto white, rejects edge-clipped half-faces / multi-person group shots / stylized B&W halftone art, and preserves clean portraits in their natural uncropped proportions.
- **Zero-crossing range callouts**: Monotonic 1D horizontal pill packing + smooth cubic S-curve leaders inside a dedicated white corridor guarantee that leader lines never cross each other or obscure label digits.

---

## Quick Start

### 1. Install the Plugin & Dependencies

Clone into Antigravity's global plugins directory and install Node.js and Python runtime dependencies:

```powershell
git clone https://github.com/Lang45/agy-visual-reading.git "$HOME\.gemini\config\plugins\agy-inline-cards"
cd "$HOME\.gemini\config\plugins\agy-inline-cards"
npm install
py -3 -m pip install pillow numpy opencv-python-headless
```

**Optional environment variables**:
- `TAVILY_API_KEY` — broadens real-photo discovery beyond Wikipedia/Wikimedia.
- `HTTP_PROXY` / `HTTPS_PROXY` — inherited automatically via `"NODE_USE_ENV_PROXY": "1"` in [`mcp_config.json`](./mcp_config.json).

### 2. Install the Global Skill (`visual-reading`)

Copy the bundled global skill into `~/.gemini/config/skills/visual-reading/` so both interactive sessions and `/automation` background runs discover it automatically:

```powershell
Copy-Item -Recurse -Force `
  "$HOME\.gemini\config\plugins\agy-inline-cards\global-skill\visual-reading" `
  "$HOME\.gemini\config\skills\visual-reading"
```

### 3. Reload MCP Servers in Antigravity

Refresh or reload your Antigravity MCP configuration. The plugin registers under the UI display name **`阅读视觉辅助`** (`agy-inline-cards`) with three eager tools ready immediately.

---

## MCP Tool Catalog

| Tool | Purpose | Key Parameters |
| :--- | :--- | :--- |
| `prepare_photos` | Concurrent real-photo fetching, YuNet validation, and type-adaptive rounded WebP rendering (1–18 items) | `items: [{ id, query, kind?: "portrait" \| "object" \| "scene", alt?, imageUrl? }]` |
| `render_architecture` | Clean layered architecture SVG with optional right-side cross-cutting governance pillar | `title?, subtitle?, stages[2..7], links?, sideRail?` |
| `render_range_bars` | Minimalist modern bar & range SVG with automatic content-driven form selection (`horizontal`, `vertical`, `range`, `grouped`, `diverging`) and semantic soft/focus palettes | `title?, subtitle?, mode?: "auto" \| "horizontal" \| "vertical" \| "range" \| "grouped" \| "diverging", unit?, reference?, seriesLabels?, items[1..10]` |

<details>
<summary><strong>Example: <code>render_range_bars</code> JSON Payload</strong></summary>

```json
{
  "title": "Home Pour-Over Electric Grinder Price Tiers (USD)",
  "mode": "range",
  "unit": " USD",
  "items": [
    {
      "label": "Home Sweet Spot (64mm Flat / Ghost Burr)",
      "note": "Major jump in sweetness, uniformity, and low retention",
      "min": 0,
      "max": 2000,
      "value": 440,
      "valueText": "$300–$650",
      "tone": "green",
      "anchors": [
        { "label": "Fellow Ode Gen 2", "value": 345 },
        { "label": "Timemore Sculptor 078", "value": 599 }
      ]
    }
  ]
}
```

</details>

---

## Scheduled Automations

To use `visual-reading` inside unattended Antigravity `/automation` sidecars (daily AI briefs, weekly price trackers, market digests), declare minimal tool grants in your automation's `sidecar.json`:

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

Reference the `visual-reading` skill in the scheduled prompt. If an automation runs without MCP grants or encounters upstream image timeouts, the skill degrades gracefully to clean structured Markdown (or native `generative_ui`) so scheduled runs never stall.

---

## Repository Structure

```text
agy-visual-reading/
├── plugin.json                                     # Antigravity plugin manifest
├── mcp_config.json                                 # Eager MCP config (inherits host proxy env)
├── package.json                                    # Node.js manifest (@modelcontextprotocol/sdk)
├── docs/
│   ├── preview-architecture.svg                    # Real architecture SVG preview
│   └── preview-range-bars.svg                      # Real range waterline SVG preview
├── rules/
│   └── AGENTS.md                                   # Always-on visual-aid collaboration rules
├── global-skill/
│   └── visual-reading/
│       └── SKILL.md                                # Global skill (interactive chat + /automation)
└── server/
    ├── index.mjs                                   # MCP server entry point (3 eager tools)
    ├── image_fetcher.mjs                           # Parallel Wikipedia/Tavily resolver + local cache
    ├── process_image.py                            # OpenCV YuNet face check + Retina rounded WebP
    ├── svg_renderer.mjs                            # Layered architecture & range/compare SVG engine
    └── models/
        └── face_detection_yunet_2023mar.onnx       # Lightweight YuNet face detection model
```
