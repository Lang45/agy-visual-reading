# agy-visual-reading（阅读视觉辅助）

面向 Google Antigravity（AGY）主聊天窗口与 `/automation` 定时自动化任务的轻量原生视觉辅助插件与全局技能。

## 核心设计理念

- **以高质量中文正文与统一文字排版为绝对主体**：视觉仅用于帮助读者更快读懂正文，绝不缩减文字深度与信息量。
- **完全依照“文字当下需要哪一种辅助理解”选型，无布局定势与题材定式**：
  - 短小快速、几句话即可讲透的问答或排障实操 → **零工具直出纯文字**，不拖慢回复时间；
  - 需要看见真实样貌（人物、实物、风景地标、剧照）→ `prepare_photos` 按类型自动分档画幅（`portrait` 紧凑人像高约 `208px`、`object` 中幅实物宽约 `360px`、`scene` 舒展大画幅风景/地标/剧照宽约 `610–720px`），封装 `<p><img></p>` 强制独立成段防错位；
  - 需要理顺清晰层级与上下游链路 → `render_architecture`（自然分层、每层 1–4 卡、右侧 `sideRail` 全局治理贯穿柱、干净主干流向，插入位置由正文节奏决定）；
  - 需要单维价格区间水位或数值横条对比 → `render_range_bars`（清晰轨道圆点节点 + 单调零穿字圆角胶囊标签 + 共享底部刻度尺，单图最多 10 项）；
  - 需要多维趋势图表、主窗内嵌轻量互动（`<agent-embed>`）或定制原理/结构画面 → 按需自然协同 Antigravity 原生 `generative_ui` 技能与 `image-generator` 子代理。
- **零截断、零闪烁原生管线**：写正文前一次性并发预取本地圆角 WebP / 矢量 SVG，下一轮单轮流式一气呵成输出完整正文并原生内嵌，绕开 MCP App `iframe` 重建闪烁与多轮中断截断问题。

## 目录结构

```text
agy-visual-reading/
├── plugin.json                                     # Antigravity 插件清单（UI 名称：阅读视觉辅助）
├── mcp_config.json                                 # 三工具 eager MCP 配置（通用代理继承）
├── package.json                                    # Node.js 依赖（@modelcontextprotocol/sdk）
├── README.md                                       # 说明文档
├── rules/
│   └── AGENTS.md                                   # 轻量常驻视觉辅助协同规则
├── global-skill/
│   └── visual-reading/
│       └── SKILL.md                                # 全局技能源文件（支持日常与 /automation 自动化任务）
└── server/
    ├── index.mjs                                   # MCP 入口（prepare_photos / render_architecture / render_range_bars）
    ├── image_fetcher.mjs                           # 并发图源检索（Wikipedia + Tavily + 同名上下文防误配 + 本地缓存）
    ├── process_image.py                            # OpenCV YuNet 完整人脸校验、自然比例保留与分档圆角 WebP 渲染
    ├── svg_renderer.mjs                            # 分层架构图与零遮挡多锚点水位/柱状图 SVG 渲染器
    └── models/
        └── face_detection_yunet_2023mar.onnx       # OpenCV YuNet 轻量人脸检测模型
```

## 安装与启用

### 1. 安装插件与依赖

将仓库放入 `~/.gemini/config/plugins/agy-inline-cards/`，并安装 Node 与 Python 依赖：

```powershell
cd "$HOME\.gemini\config\plugins\agy-inline-cards"
npm install
py -3 -m pip install pillow numpy opencv-python-headless
```

> 可选环境变量：`TAVILY_API_KEY`（用于扩展非维基百科图源检索）；如需代理，系统环境变量 `HTTP_PROXY` / `HTTPS_PROXY` 会通过 `NODE_USE_ENV_PROXY=1` 自动继承。

### 2. 安装全局技能（日常与自动化任务共用）

将 `global-skill/visual-reading` 复制到全局技能目录 `~/.gemini/config/skills/visual-reading/`：

```powershell
Copy-Item -Recurse -Force `
  "$HOME\.gemini\config\plugins\agy-inline-cards\global-skill\visual-reading" `
  "$HOME\.gemini\config\skills\visual-reading"
```

### 3. 在 `/automation` 定时自动化任务中使用

在对应自动化任务的 `sidecar.json` 中为 `agent_permissions.access_grants` 添加所需最小权限：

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

并在任务提示词中指定按 `visual-reading`（阅读视觉辅助）技能编排输出；若某条自动化任务未授予 MCP 权限或图源超时，技能会自动无阻塞降级为纯 Markdown / 原生 `generative_ui` 视图以确保准时交付。
