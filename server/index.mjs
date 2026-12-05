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
      enum: ["auto", "horizontal", "vertical", "range", "grouped", "diverging", "compare"],
      description:
        "图表形态（默认 auto 按数据特征自动选型）：horizontal（兼容 compare）简约横柱；vertical 简约竖柱（3–6 项短标签）；range 悬浮区间带/多锚点价格水位；grouped 双柱分组对照（需 compareValue）；diverging 围绕 0 基准的双向正负偏差柱",
    },
    unit: {
      type: "string",
      description: "数值单位（如 元、s、m、W、分、%）",
    },
    theme: {
      type: "string",
      enum: ["blue", "green", "amber", "teal", "purple", "red", "neutral"],
      description:
        "整图统一的简约主题色系（非焦点同级柱自动采用该主题下极低饱和同色系柔和灰调，避免多色杂乱；焦点项以该主题主色高亮）",
    },
    reference: {
      type: "object",
      additionalProperties: false,
      description: "可选参考基准虚线（如均值、甜区阈值、基准线名称）",
      required: ["value"],
      properties: {
        value: { type: "number" },
        label: { type: "string" },
        tone: {
          type: "string",
          enum: ["neutral", "blue", "green", "amber", "red", "purple", "teal"],
        },
      },
    },
    seriesLabels: {
      type: "array",
      minItems: 2,
      maxItems: 2,
      items: { type: "string" },
      description: "grouped 模式的双系列图例名，如 ['实测值', '理论参考']",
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
          compareValue: { type: "number", description: "grouped 模式的第二对比数值（如理论/去年/首发价）" },
          compareText: { type: "string" },
          low: { type: "number", description: "range 悬浮区间的下界" },
          high: { type: "number", description: "range 悬浮区间的上界" },
          min: { type: "number", description: "range 水位模式的坐标轴最小值" },
          max: { type: "number", description: "range 水位模式的坐标轴最大值" },
          note: { type: "string" },
          badge: { type: "string", description: "可选短标签徽章（如 推荐甜区 / 经典基准 / 最高）" },
          highlight: { type: "boolean", description: "是否以高饱和焦点色突出本项（同级非焦点项自动使用所选语义色的柔和渐变）" },
          tone: {
            type: "string",
            enum: ["neutral", "blue", "green", "amber", "red", "purple", "teal"],
            description: "语义配色（按需选用柔和同级色或焦点色，不限于灰蓝）",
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
  { name: "agy-inline-cards", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "prepare_photos",
      description:
        "【写正文前按需备真实摄影照】一次并发准备 1–18 张本地圆角高清 WebP（portrait 紧凑人像高约 208px / object 中幅实物宽约 360px / scene 大画幅风景地标与剧照宽约 610–720px）。核心讨论对象需要看真实样貌（未展示过的人物、选购型号/配件或风景实拍）时按需调用，多轮追问独立评估；顺带提及或快答免调，不设题材定式。",
      inputSchema: PREPARE_PHOTOS_SCHEMA,
    },
    {
      name: "render_architecture",
      description:
        "【按需备静态分层结构图】正文剖析系统/器件叠层、组织脉络、技术路线或信号链路对照时按需调用，生成矢量分层 SVG（自然分层、每层 1–4 卡、可选右侧 sideRail 贯穿柱、干净流向）。返回原生 ![]() 链接，位置由正文节奏决定（非开篇固定套路）。",
      inputSchema: RENDER_ARCHITECTURE_SCHEMA,
    },
    {
      name: "render_range_bars",
      description:
        "【按需备简约现代柱形/区间对比图】支持按内容自动选型（auto）或显式指定 horizontal 横柱、vertical 竖柱、range 悬浮区间/多锚点水位、grouped 双柱分组、diverging 双向偏差；存在明显价差水位、双系列对照或正负增减分化且图表比纯表更直观时按需调用，快答免调。",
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
    const allowedModes = new Set(["auto", "range", "horizontal", "vertical", "grouped", "diverging", "compare"]);
    const safeMode = allowedModes.has(args.mode) ? args.mode : "auto";
    const svg = renderRangeBarsSvg({
      title: args.title,
      subtitle: args.subtitle,
      mode: safeMode,
      unit: args.unit || "",
      theme: args.theme || null,
      reference: args.reference || null,
      seriesLabels: Array.isArray(args.seriesLabels) ? args.seriesLabels : null,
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
