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
  finalizeBespokeDiagramSvg,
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
              "简洁具象检索词：国际人物/型号/地标优先英文（'<Name> portrait headshot' / '<Model> product photo' / '<Place> wide landscape photo'）；中国本土限定型号、国内古建文物与中文特有风物可用精确中文名+型号/特征（如 '小米路由器 BE6500 Pro 官图 实拍' / '五台县南禅寺大殿 实拍'）",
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

const RENDER_DIAGRAM_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["svg"],
  properties: {
    title: {
      type: "string",
      description: "可选图名/替代文字（简体中文）",
    },
    svg: {
      type: "string",
      description:
        "按当前信息结构自主设计的原生 <svg viewBox=\"0 0 W H\">...</svg> 源码（建议宽 720–800；全简体中文；文字保持沉稳中性灰黑层级，阶段递进轻调底色，自带真实物理外表的对象按原色表达；机理图画全关键行为且每类只出现一次；服务端自动执行安全净化、XML 与文字防重叠/防溢出几何校验）。",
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
        "【写正文前按需备真实摄影照】一次并发准备 1–18 张本地圆角高清 WebP（portrait 紧凑人像高约 208px / object 中幅实物宽约 360px / scene 大画幅风景地标与剧照宽约 610–720px）。核心讨论对象需要看真实样貌或靠形态分辨（未展示过的人物、选购型号/器物、文物艺术/动植物辨识或风景剧照实拍）时按需调用，多轮追问独立评估；顺带提及或快答免调，不设题材定式。",
      inputSchema: PREPARE_PHOTOS_SCHEMA,
    },
    {
      name: "render_diagram",
      description:
        "【按信息结构自主绘制矢量图】根据内容真实结构自主设计精简原生 SVG（架构/流程/拓扑/代码调用链与状态机/机理剖面/空间布局与地理动线/轻量趋势曲线与象限占比拆解等）；中文对话中图内标题与标注一律使用简体中文，文字简短不溢出不遮挡。",
      inputSchema: RENDER_DIAGRAM_SCHEMA,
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

  if (toolName === "render_diagram") {
    const res = await finalizeBespokeDiagramSvg(args.svg);
    if (!res.ok) {
      return {
        isError: true,
        content: [{ type: "text", text: res.error }],
      };
    }
    const saved = writeSvgAsset(mediaDir, "diagram", res.svg);
    const alt = safeAttr(args.title || "结构示意图");
    return {
      content: [
        {
          type: "text",
          text:
            `自主矢量图已生成（${res.width}×${res.height}，点击可放大）。请依正文自然脉络在最有助于理解的位置上下各空一行原样粘贴：\n![${alt}](${saved.fileUrl})`,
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
