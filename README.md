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
  <a href="#real-world-photography-pipeline-prepare_photos">Photography Pipeline</a> ·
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

Every asset below is generated directly by this repository's local media pipeline ([`server/process_image.py`](./server/process_image.py)) and vector engine ([`server/svg_renderer.mjs`](./server/svg_renderer.mjs)):

### Real-World Photography (`prepare_photos` — CC0 Public Domain Fruit Demo)

**Medium Object Framing (`kind: "object"` · uncropped natural proportions inside `360×280` · 2× Retina rounded WebP):**

<table>
  <tr>
    <td align="center" width="33%">
      <img src="./docs/preview-photo-apple.webp" alt="Fresh red apple processed by agy-visual-reading" width="240" /><br/>
      <sub><strong>Red Apple</strong> · <code>object</code> (360×238)</sub>
    </td>
    <td align="center" width="33%">
      <img src="./docs/preview-photo-strawberry.webp" alt="Fresh strawberries processed by agy-visual-reading" width="240" /><br/>
      <sub><strong>Strawberries</strong> · <code>object</code> (360×240)</sub>
    </td>
    <td align="center" width="33%">
      <img src="./docs/preview-photo-lemon.webp" alt="Fresh lemons in wooden crate processed by agy-visual-reading" width="240" /><br/>
      <sub><strong>Fresh Lemons</strong> · <code>object</code> (360×240)</sub>
    </td>
  </tr>
</table>

**Immersive Widescreen Scene Framing (`kind: "scene"` · `610–720px` wide · 2× Retina rounded WebP):**

<p align="center">
  <img src="./docs/preview-photo-market-scene.webp" alt="Open-air fruit market stall processed at widescreen scene framing" width="690" /><br/>
  <sub><strong>Artisan Fruit Market Stall</strong> · <code>scene</code> (690×460)</sub>
</p>

<p align="center">
  <sub><em>All four sample photos above are verified <strong>CC0 1.0 Public Domain</strong> works via StockSnap / Openverse (zero copyright restrictions), processed directly through <code>server/process_image.py</code>.</em></sub>
</p>

### Layered Architecture Diagram (with Cross-Cutting `sideRail`)

<p align="center">
  <img src="./docs/preview-architecture.svg" alt="Layered architecture diagram rendered by agy-visual-reading" width="100%" />
</p>

### Multi-Anchor Range Waterline (Zero-Overlap Monotonic Callouts)

<p align="center">
  <img src="./docs/preview-range-bars.svg" alt="Multi-anchor range waterline chart rendered by agy-visual-reading" width="100%" />
</p>

---

## Real-World Photography Pipeline (`prepare_photos`)

`prepare_photos` concurrently resolves 1–18 real photographs into crisp, rounded, local 2× Retina `.webp` assets and returns block-safe Markdown HTML (`<p><img src="file:///..." width="..." alt="..." /></p>`), so the assistant can stream an entire illustrated article in a single unbroken turn.

### Type-Adaptive Framing Tiers

| `kind` | Display Footprint | Aspect & Cropping Policy | Built-In Quality & Accuracy Guards | Best Used For |
| :--- | :--- | :--- | :--- | :--- |
| **`portrait`** | Compact `~208px` H (natural aspect preserved) | Never force-crops normal headshots; falls back to face-centered crop only on extreme banners | OpenCV **YuNet** full-face completeness check; Wikipedia biography homonym guard; rejects group shots, YouTube thumbnails & stylized B&W halftone art | Founders, executives, scientists, actors, historical figures |
| **`object`** | Medium `≤ 360px` W × `≤ 280px` H | **Zero destructive center-cropping** — tall items (headphones, grinders, bottles) & wide hardware stay 100% intact | Commercial SKU **model-code verification** + **cross-category conflict guard** (e.g., blocks speakers when querying headphones); penalizes cropped macro close-ups, boxes & cables; Tavily prioritized over CC stock for exact product models | Everyday produce & foods, consumer electronics, coffee gear, hardware SKUs |
| **`scene`** | Immersive `610–720px` W (height capped `460px`) | Preserves natural widescreen proportions (`1.22–2.15`, e.g., `16:9 → 720×405`, `4:3 → 613×460`) | Minimum resolution & landscape aspect gate; rejects route maps, posters, DVD covers & low-res thumbnails | Landscapes, landmarks, architecture, railways, data centers, film stills |

### Key Media Engineering Safeguards

- **Smart Multi-Source Routing**: Portraits cross-check Wikipedia/Wikimedia + Tavily; generic everyday objects (like fruits) blend CC0/open photography (Openverse) with Tavily; exact commercial product SKUs route directly to Tavily first so generic stock repositories never hijack slot #1 with an unrelated product from the same brand.
- **Model-Preserving Fallback**: When a Pass-1 query falls back to Pass-2 relaxation, filler adjectives (color, `"wireless"`, `"product photo"`) are stripped while **brand + alphanumeric model codes + category nouns are strictly preserved**.
- **Clean Local Caching & Proxy Support**: Validated `.webp` outputs are cached locally for 7 days under `~/.gemini/antigravity/inline-cards-media/` (`v14` for `object`/`scene`, `v13` for `portrait`), inherit host proxy settings cleanly via `NODE_USE_ENV_PROXY=1`, and gracefully omit an image rather than inserting a mismatched photo.

<details>
<summary><strong>Example: <code>prepare_photos</code> JSON Payload (Fruit Guide)</strong></summary>

```json
{
  "items": [
    {
      "id": "red-apple",
      "kind": "object",
      "query": "fresh red apple fruit photo",
      "alt": "Fresh red apple"
    },
    {
      "id": "strawberries",
      "kind": "object",
      "query": "fresh red strawberries fruit photo",
      "alt": "Fresh ripe strawberries"
    },
    {
      "id": "lemons",
      "kind": "object",
      "query": "fresh yellow lemons fruit photo",
      "alt": "Fresh yellow lemons"
    },
    {
      "id": "fruit-market",
      "kind": "scene",
      "query": "open air fruit market stall wide photo",
      "alt": "Artisan fruit market stall"
    }
  ]
}
```

</details>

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
│   ├── preview-photo-apple.webp                    # CC0 fruit object preview (360×238)
│   ├── preview-photo-strawberry.webp               # CC0 fruit object preview (360×240)
│   ├── preview-photo-lemon.webp                    # CC0 fruit object preview (360×240)
│   ├── preview-photo-market-scene.webp             # CC0 fruit market widescreen scene (690×460)
│   ├── preview-architecture.svg                    # Real architecture SVG preview
│   └── preview-range-bars.svg                      # Real range waterline SVG preview
├── rules/
│   └── AGENTS.md                                   # Always-on visual-aid collaboration rules
├── global-skill/
│   └── visual-reading/
│       └── SKILL.md                                # Global skill (interactive chat + /automation)
└── server/
    ├── index.mjs                                   # MCP server entry point (3 eager tools)
    ├── image_fetcher.mjs                           # Multi-source photo resolver + SKU/category guards + cache
    ├── process_image.py                            # OpenCV YuNet face guard + uncropped Retina rounded WebP
    ├── svg_renderer.mjs                            # Layered architecture & multi-form bar/range SVG engine
    └── models/
        └── face_detection_yunet_2023mar.onnx       # Lightweight YuNet face detection model
```
