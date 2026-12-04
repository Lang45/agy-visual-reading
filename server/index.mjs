#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { ImageResolver, runWithConcurrency } from "./image_fetcher.mjs";
import {
  renderArchitectureSvg,
  renderRangeBarsSvg,
  writeSvgAsset,
} from "./svg_renderer.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseDataDir() {
  const arg = process.argv.find((a) => a.startsWith("--data-dir="));
  if (arg) return arg.slice("--data-dir=".length);
  return path.join(__dirname, "..", ".data");
}

const dataDir = parseDataDir();
const mediaDir = path.join(dataDir, "media");
const imageResolver = new ImageResolver(mediaDir);

function safeAttr(str) {
  return String(str || "")
    .replace(/["<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const PREPARE_PHOTOS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      minItems: 1,
      maxItems: 18,
      description:
        "写正文前按需并发备图（最多 18 张）。按类型自动分档画幅：portrait 紧凑完整人像（保原比例，高约 208px）；object 中幅实物/产品照（保原比例，宽约 360px）；scene 大画幅风景、古建地标、影视剧照与宏大实景（宽约 610–720px）。",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "query"],
        properties: {
          id: {
            type: "string",
            description: "简短标识（人名/型号/场景名）",
          },
          query: {
            type: "string",
            description:
              "简洁具象英文检索词（人物用 '<Name> <Org/Show> portrait headshot'；风景地标/剧照用 '<Place/Show> <Scene> wide landscape/still photo'；实物用具体英文名 + photo）",
          },
          kind: {
            type: "string",
            enum: ["portrait", "object", "scene"],
            description:
              "portrait 紧凑人物完整肖像（自动保原比例，高约 208px）；object 中等实物/硬件产品照（保原比例，宽约 360px）；scene 大画幅风景/建筑地标/剧照/实景（宽约 610–720px）；默认 object",
          },
          alt: {
            type: "string",
            description: "可选图片替代说明（默认取 id）",
          },
          imageUrl: {
            type: "string",
            description: "可选：已知公开图片 URL 时直接传入",
          },
        },
      },
    },
  },
};

const RENDER_ARCHITECTURE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["stages"],
  properties: {
    title: {
      type: "string",
      description: "架构图标题",
    },
    subtitle: {
      type: "string",
      description: "可选极简副标题",
    },
    stages: {
      type: "array",
      minItems: 2,
      maxItems: 7,
      description:
        "从上到下的逻辑分层列表（按真实架构自然分层，每层 1–4 张卡片；卡片聚焦结构定位、负责人与关键归属，让读者一目了然并更好理解正文）",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "title", "nodes"],
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          tone: {
            type: "string",
            enum: ["neutral", "blue", "green", "amber", "red", "purple"],
          },
          nodes: {
            type: "array",
            minItems: 1,
            maxItems: 4,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["id", "name"],
              properties: {
                id: { type: "string" },
                name: { type: "string" },
                owner: { type: "string" },
                summary: { type: "string", description: "简明定位或核心应用/产品" },
                detail: { type: "string" },
                tags: { type: "array", items: { type: "string" }, description: "可选关键标签" },
              },
            },
          },
        },
      },
    },
    links: {
      type: "array",
      description: "层间与同层核心主干流向关系（聚焦主要上下游逻辑，保持连线直观清爽，避免繁琐交叉）",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["from", "to"],
        properties: {
          from: { type: "string" },
          to: { type: "string" },
          label: { type: "string" },
        },
      },
    },
    sideRail: {
      type: "object",
      additionalProperties: false,
      description: "可选右侧纵向贯穿柱，用于全局治理/安全红队/合规监控等跨所有层级的横切模块（比画跨多层绕线直观得多）",
      required: ["title"],
      properties: {
        title: { type: "string" },
        owner: { type: "string" },
        summary: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        tone: {
          type: "string",
          enum: ["neutral", "blue", "green", "amber", "red", "purple"],
        },
      },
    },
  },
};

const RENDER_RANGE_BARS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    title: {
      type: "string",
      description: "图表标题",
    },
    subtitle: {
      type: "string",
      description: "可选副标题或单位说明",
    },
    mode: {
      type: "string",
      enum: ["range", "compare"],
      description: "range 多锚点价格/区间水位条（默认）；compare 水平数值柱状对比图",
    },
    unit: {
      type: "string",
      description: "数值单位（如 元、W、分、%）",
    },
    items: {
      type: "array",
      minItems: 1,
      maxItems: 10,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "value"],
        properties: {
          label: { type: "string" },
          value: { type: "number" },
          valueText: { type: "string" },
          min: { type: "number" },
          max: { type: "number" },
          note: { type: "string" },
          tone: {
            type: "string",
            enum: ["neutral", "blue", "green", "amber", "red", "purple"],
          },
          anchors: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["label", "value"],
              properties: {
                label: { type: "string" },
                value: { type: "number" },
              },
            },
          },
        },
      },
    },
  },
};

const server = new Server(
  { name: "agy-inline-cards", version: "0.6.2" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "prepare_photos",
      description:
        "【写正文前按需备真实摄影照】一次并发准备 1–18 张本地圆角高清 WebP（portrait 紧凑人像高约 208px / object 中幅实物宽约 360px / scene 大画幅风景地标与剧照宽约 610–720px）。仅在文字需要真实摄影画面辅助理解时使用；短问快答免调，不设题材定式。",
      inputSchema: PREPARE_PHOTOS_SCHEMA,
    },
    {
      name: "render_architecture",
      description:
        "【按需备静态分层结构图】仅在文字需要直观呈现系统分层、组织脉络、上下游流转或工程链路时调用，生成矢量分层 SVG（自然分层、每层 1–4 卡、可选右侧 sideRail 贯穿柱、干净流向）。返回原生 ![]() 链接，位置由正文节奏决定（非开篇固定套路）。",
      inputSchema: RENDER_ARCHITECTURE_SCHEMA,
    },
    {
      name: "render_range_bars",
      description:
        "【按需备单维价格水位/横条对比图】仅在文字适合用多锚点价格区间水位（range）或单维水平柱状对比（compare）辅助理解时调用；不适合时按文字实际理解需要选纯文字、表格或其他原生能力，短问快答免调。",
      inputSchema: RENDER_RANGE_BARS_SCHEMA,
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const toolName = request.params.name;
  const args = request.params.arguments || {};

  if (toolName === "prepare_photos") {
    const items = Array.isArray(args.items) ? args.items.slice(0, 18) : [];
    if (items.length === 0) {
      return {
        isError: true,
        content: [{ type: "text", text: "prepare_photos 需要至少 1 个 items 条目。" }],
      };
    }

    const resolved = await runWithConcurrency(
      items,
      async (it) => {
        const id = String(it?.id || it?.query || "").trim();
        const kind = it?.kind === "portrait" || it?.kind === "scene" ? it.kind : "object";
        const alt = safeAttr(it?.alt || id);
        const res = await imageResolver.resolveToLocalFile({
          imageUrl: it?.imageUrl,
          query: it?.query,
          kind,
        });
        return { id, kind, alt, res };
      },
      6
    );

    const lines = [
      "照片已就绪（画幅已按 portrait 紧凑 / object 中幅 / scene 大幅自动分档）。请在下一轮一气呵成写完完整深度正文：将每个 <p><img ... /></p> 上下各空一行独立成段粘贴到对应位置（同类并列条目保持统一标题层级；如需在场景图下配一行简短斜体图注，必须空一行后再写 *图注*，绝不紧贴标签下一行写星号；不要攒到段末，不要文中再中断调工具）：",
    ];
    let okCount = 0;
    for (const r of resolved) {
      if (r && r.res) {
        okCount += 1;
        lines.push(`- ${r.id} [${r.kind}]: <p><img src="${r.res.fileUrl}" width="${r.res.width}" alt="${r.alt}" /></p>`);
      } else if (r) {
        lines.push(`- ${r.id} [${r.kind}]: （未找到清晰照片，直接以完整文字展开，不放坏图）`);
      }
    }
    lines.push(`（成功 ${okCount}/${resolved.length}）`);

    return {
      content: [{ type: "text", text: lines.join("\n") }],
    };
  }

  if (toolName === "render_architecture") {
    const stages = Array.isArray(args.stages) ? args.stages : [];
    if (stages.length === 0) {
      return {
        isError: true,
        content: [{ type: "text", text: "render_architecture 需要至少 2 层 stages。" }],
      };
    }
    const svg = renderArchitectureSvg({
      title: args.title,
      subtitle: args.subtitle,
      stages,
      links: Array.isArray(args.links) ? args.links : [],
      sideRail: args.sideRail || null,
    });
    const saved = writeSvgAsset(mediaDir, "arch", svg);
    return {
      content: [
        {
          type: "text",
          text:
            `分层架构图已生成（全宽无滚动条，点击可放大）。请依正文自然脉络在最有助于理解结构与联动的位置（不必套路化硬塞开头，中段剖析或收束梳理处皆宜）上下各空一行原样粘贴：\n![](${saved.fileUrl})`,
        },
      ],
    };
  }

  if (toolName === "render_range_bars") {
    const items = Array.isArray(args.items) ? args.items : [];
    if (items.length === 0) {
      return {
        isError: true,
        content: [{ type: "text", text: "render_range_bars 需要至少 1 个 items 条目。" }],
      };
    }
    const svg = renderRangeBarsSvg({
      title: args.title,
      subtitle: args.subtitle,
      mode: args.mode === "compare" ? "compare" : "range",
      unit: args.unit || "",
      items,
    });
    const saved = writeSvgAsset(mediaDir, "bars", svg);
    return {
      content: [
        {
          type: "text",
          text:
            `数值对比图已生成。请依正文自然行文时机（在展开对应横评、价位或差距分析处）上下各空一行原样粘贴：\n![](${saved.fileUrl})`,
        },
      ],
    };
  }

  throw new Error(`Unknown tool: ${toolName}`);
});

const transport = new StdioServerTransport();
await server.connect(transport);
