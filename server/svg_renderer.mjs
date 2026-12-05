import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const __svgDirname = path.dirname(fileURLToPath(import.meta.url));
const SVG_LINT_SCRIPT = path.join(__svgDirname, "svg_lint.py");

const TONE_PALETTE = {
  blue: {
    laneBg: "#F4F8FF",
    laneBorder: "#D8E6FF",
    pillBg: "#DBEAFE",
    pillText: "#1D4ED8",
    accent: "#2563EB",
    tagBg: "#EFF6FF",
    tagText: "#1E40AF",
  },
  green: {
    laneBg: "#F3FBF7",
    laneBorder: "#CDEFD9",
    pillBg: "#DCFCE7",
    pillText: "#15803D",
    accent: "#16A34A",
    tagBg: "#ECFDF5",
    tagText: "#166534",
  },
  amber: {
    laneBg: "#FFFBF2",
    laneBorder: "#FCE3AE",
    pillBg: "#FEF3C7",
    pillText: "#B45309",
    accent: "#D97706",
    tagBg: "#FFFBEB",
    tagText: "#92400E",
  },
  purple: {
    laneBg: "#F8F5FF",
    laneBorder: "#E5D8FE",
    pillBg: "#EDE9FE",
    pillText: "#6D28D9",
    accent: "#7C3AED",
    tagBg: "#F5F3FF",
    tagText: "#5B21B6",
  },
  red: {
    laneBg: "#FFF5F5",
    laneBorder: "#FECACA",
    pillBg: "#FEE2E2",
    pillText: "#B91C1C",
    accent: "#DC2626",
    tagBg: "#FEF2F2",
    tagText: "#991B1B",
  },
  teal: {
    laneBg: "#F0FDFA",
    laneBorder: "#99F6E4",
    pillBg: "#CCFBF1",
    pillText: "#0F766E",
    accent: "#0D9488",
    tagBg: "#F0FDFA",
    tagText: "#115E59",
  },
  neutral: {
    laneBg: "#F8FAFC",
    laneBorder: "#E2E8F0",
    pillBg: "#E2E8F0",
    pillText: "#334155",
    accent: "#475569",
    tagBg: "#F1F5F9",
    tagText: "#334155",
  },
};

const BAR_TONES = {
  blue: {
    softStart: "#D4DCE7",
    softEnd: "#BCC8D8",
    focusStart: "#2563EB",
    focusEnd: "#3B82F6",
    text: "#1D4ED8",
    softText: "#475569",
    badgeBg: "#EFF6FF",
    badgeBorder: "#BFDBFE",
    bandFill: "#DBEAFE",
    accent: "#2563EB",
  },
  green: {
    softStart: "#D3E3DA",
    softEnd: "#B9D3C4",
    focusStart: "#16A34A",
    focusEnd: "#22C55E",
    text: "#15803D",
    softText: "#3F5E4D",
    badgeBg: "#F0FDF4",
    badgeBorder: "#BBF7D0",
    bandFill: "#DCFCE7",
    accent: "#16A34A",
  },
  teal: {
    softStart: "#CFE2E1",
    softEnd: "#B4D2D0",
    focusStart: "#0D9488",
    focusEnd: "#14B8A6",
    text: "#0F766E",
    softText: "#3E5D5B",
    badgeBg: "#F0FDFA",
    badgeBorder: "#99F6E4",
    bandFill: "#CCFBF1",
    accent: "#0D9488",
  },
  amber: {
    softStart: "#E6DFD4",
    softEnd: "#D4C8B6",
    focusStart: "#D97706",
    focusEnd: "#F59E0B",
    text: "#B45309",
    softText: "#6B5A45",
    badgeBg: "#FFFBEB",
    badgeBorder: "#FDE68A",
    bandFill: "#FEF3C7",
    accent: "#D97706",
  },
  purple: {
    softStart: "#DDD8EA",
    softEnd: "#C6BDDD",
    focusStart: "#7C3AED",
    focusEnd: "#8B5CF6",
    text: "#6D28D9",
    softText: "#564A6E",
    badgeBg: "#F5F3FF",
    badgeBorder: "#DDD6FE",
    bandFill: "#EDE9FE",
    accent: "#7C3AED",
  },
  red: {
    softStart: "#E7D9D9",
    softEnd: "#D6BEBE",
    focusStart: "#DC2626",
    focusEnd: "#EF4444",
    text: "#B91C1C",
    softText: "#6B4A4A",
    badgeBg: "#FEF2F2",
    badgeBorder: "#FECACA",
    bandFill: "#FEE2E2",
    accent: "#DC2626",
  },
  neutral: {
    softStart: "#CBD5E1",
    softEnd: "#B0BECB",
    focusStart: "#334155",
    focusEnd: "#475569",
    text: "#334155",
    softText: "#475569",
    badgeBg: "#F1F5F9",
    badgeBorder: "#CBD5E1",
    bandFill: "#E2E8F0",
    accent: "#475569",
  },
};

const FONT_STACK =
  "'PingFang SC','Microsoft YaHei UI','Microsoft YaHei','Segoe UI',-apple-system,BlinkMacSystemFont,sans-serif";

function escXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function charUnits(ch) {
  const code = ch.codePointAt(0) || 0;
  if (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xff00 && code <= 0xffef) ||
    (code >= 0x3000 && code <= 0x303f)
  ) {
    return 1.04;
  }
  if (ch === " ") return 0.34;
  if ("ilIj1.,;:'|`!".includes(ch)) return 0.34;
  if ("mwMW@%".includes(ch)) return 0.84;
  if (code >= 65 && code <= 90) return 0.68;
  return 0.56;
}

function measureTextPx(str, fontSize) {
  let u = 0;
  for (const ch of String(str || "")) u += charUnits(ch);
  return u * fontSize;
}

function wrapText(str, maxWidthPx, fontSize, maxLines = 3) {
  const text = String(str || "").trim();
  if (!text) return [];
  const paragraphs = text.split(/\r?\n/);
  const lines = [];

  for (const para of paragraphs) {
    let current = "";
    let currentPx = 0;
    const chars = Array.from(para.trim());
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const w = charUnits(ch) * fontSize;
      if (current && currentPx + w > maxWidthPx) {
        const lastSpace = current.lastIndexOf(" ");
        if (lastSpace > current.length * 0.45 && !/[\u4e00-\u9fff]/.test(ch)) {
          lines.push(current.slice(0, lastSpace).trimEnd());
          current = current.slice(lastSpace + 1) + ch;
          currentPx = measureTextPx(current, fontSize);
        } else {
          lines.push(current.trimEnd());
          current = ch === " " ? "" : ch;
          currentPx = current ? w : 0;
        }
        if (lines.length >= maxLines) break;
      } else {
        current += ch;
        currentPx += w;
      }
    }
    if (lines.length < maxLines && current.trim()) {
      lines.push(current.trim());
    }
    if (lines.length >= maxLines) break;
  }

  return lines.slice(0, maxLines);
}

function layoutCompactTags(tags, maxWidthPx, fontSize = 10) {
  const clean = (Array.isArray(tags) ? tags : [])
    .map((t) => String(t || "").trim())
    .filter(Boolean)
    .slice(0, 3);
  const row = [];
  let x = 0;
  const gap = 5;
  const padX = 7;

  for (const tag of clean) {
    const w = Math.min(maxWidthPx, Math.ceil(measureTextPx(tag, fontSize) + padX * 2));
    if (row.length > 0 && x + gap + w > maxWidthPx) break;
    const px = row.length === 0 ? 0 : x + gap;
    row.push({ text: tag, x: px, w });
    x = px + w;
  }
  return row;
}

function pickTone(tone, idx) {
  if (tone && TONE_PALETTE[tone]) return TONE_PALETTE[tone];
  const order = ["blue", "amber", "purple", "green", "neutral", "red"];
  return TONE_PALETTE[order[idx % order.length]];
}

// ============================================================================
// 3-Second Glanceable Layered Architecture Diagram
// Zero PCB spaghetti wires, zero outer-margin dashed detours, zero "..." labels.
// Supports 1-4 compact cards per tier + clean layer-to-layer flow + optional
// right-side vertical Governance / Cross-Cutting Side Rail + clean bottom notes.
// ============================================================================
export function renderArchitectureSvg({
  title,
  subtitle,
  stages = [],
  links = [],
  sideRail = null,
}) {
  const W = 780;
  const padX = 22;
  const hasSideRail = Boolean(sideRail && (sideRail.title || sideRail.name));
  const railW = hasSideRail ? 148 : 0;
  const railGap = hasSideRail ? 14 : 0;
  const stackW = W - padX * 2 - railW - railGap;

  const cleanStages = (Array.isArray(stages) ? stages : [])
    .filter((s) => s && Array.isArray(s.nodes) && s.nodes.length > 0)
    .slice(0, 7);

  const stageIndexByNode = new Map();
  cleanStages.forEach((st, si) => {
    st.nodes.slice(0, 4).forEach((nd) => {
      if (nd?.id) stageIndexByNode.set(nd.id, si);
    });
  });

  // Detect same-stage horizontal arrows
  const sameStageLinksByStage = new Map();
  for (const lk of Array.isArray(links) ? links : []) {
    const a = stageIndexByNode.get(lk?.from);
    const b = stageIndexByNode.get(lk?.to);
    if (a != null && b != null && a === b && lk.from !== lk.to) {
      const list = sameStageLinksByStage.get(a) || [];
      list.push(lk);
      sameStageLinksByStage.set(a, list);
    }
  }

  let cursorY = 20;
  const headerSvg = [];
  if (title) {
    headerSvg.push(
      `<text x="${padX}" y="${cursorY + 17}" font-size="17.5" font-weight="700" fill="#0F172A" font-family="${FONT_STACK}">${escXml(title)}</text>`
    );
    cursorY += 23;
  }
  if (subtitle) {
    headerSvg.push(
      `<text x="${padX}" y="${cursorY + 13}" font-size="12" font-weight="400" fill="#64748B" font-family="${FONT_STACK}">${escXml(subtitle)}</text>`
    );
    cursorY += 19;
  }
  if (title || subtitle) cursorY += 10;

  const stackTopY = cursorY;
  const lanePadX = 12;
  const lanePadTop = 34;
  const lanePadBottom = 12;
  const stageGapY = 38;

  const nodeGeom = new Map();
  const stageLayouts = [];

  for (let si = 0; si < cleanStages.length; si++) {
    const st = cleanStages[si];
    const pal = pickTone(st.tone, si);
    const nodes = st.nodes.slice(0, 4);
    const colCount = nodes.length;
    const hasHorizArrow = (sameStageLinksByStage.get(si) || []).length > 0 && colCount > 1;
    const rowGapX = hasHorizArrow ? 34 : 10;
    const availW = stackW - lanePadX * 2;
    const cardW = Math.floor((availW - rowGapX * (colCount - 1)) / colCount);
    const cardPadX = colCount >= 4 ? 10 : 12;
    const cardPadY = 10;
    const textW = cardW - cardPadX * 2 - 4;
    const titleSize = colCount >= 4 ? 12.2 : 13;
    const subSize = colCount >= 4 ? 10.6 : 11.2;

    const preparedCards = nodes.map((nd) => {
      const nameLines = wrapText(nd.name || nd.id, textW, titleSize, 2);
      const ownerLines = nd.owner ? wrapText(nd.owner, textW, subSize, 1) : [];
      const summaryText = nd.summary || nd.detail || "";
      const summaryLines = summaryText ? wrapText(summaryText, textW, subSize, 2) : [];
      // Only show single crisp tag row if card isn't already crowded (4-col rows stay ultra-clean with title+owner+summary)
      const tagRow = colCount <= 3 ? layoutCompactTags(nd.tags, textW, 10) : [];

      let h = cardPadY;
      h += nameLines.length * (titleSize + 4);
      if (ownerLines.length) h += 3 + ownerLines.length * (subSize + 3.5);
      if (summaryLines.length) h += 4 + summaryLines.length * (subSize + 4);
      if (tagRow.length) h += 7 + 17;
      h += cardPadY;

      return {
        node: nd,
        nameLines,
        ownerLines,
        summaryLines,
        tagRow,
        titleSize,
        subSize,
        cardPadX,
        minHeight: Math.max(h, 54),
      };
    });

    const rowH = Math.max(...preparedCards.map((c) => c.minHeight));
    const laneH = lanePadTop + rowH + lanePadBottom;
    const laneY = cursorY;
    const badgeX = padX + 12;
    const badgeY = laneY + 8;
    const badgeW = Math.min(stackW - 24, Math.ceil(measureTextPx(st.title || st.id, 11) + 18));
    const badgeH = 20;

    const stageLayout = {
      stage: st,
      pal,
      x: padX,
      y: laneY,
      w: stackW,
      h: laneH,
      badgeX,
      badgeY,
      badgeW,
      badgeH,
      colCount,
      cards: [],
    };

    stageLayout.cards = preparedCards.map((c, ci) => {
      const cx = padX + lanePadX + ci * (cardW + rowGapX);
      const cy = laneY + lanePadTop;
      const box = { ...c, x: cx, y: cy, w: cardW, h: rowH, stageIdx: si, colIdx: ci, pal, stageLayout };
      if (c.node.id) nodeGeom.set(c.node.id, box);
      return box;
    });

    stageLayouts.push(stageLayout);
    cursorY += laneH + (si < cleanStages.length - 1 ? stageGapY : 0);
  }

  const stackBottomY = cursorY;

  // Partition links cleanly:
  // 1) Adjacent downward stage-to-stage flow
  // 2) Same-stage horizontal arrows
  // 3) Cross-layer (skip >= 2 stages) -> NEVER PCB outer wires! Summarized cleanly in bottom cross-layer strip!
  const adjLinksByGap = new Map();
  const skipSummaries = [];

  for (const raw of Array.isArray(links) ? links : []) {
    const from = nodeGeom.get(raw?.from);
    const to = nodeGeom.get(raw?.to);
    if (!from || !to || from === to) continue;
    const label = (raw.label || "").trim();
    const delta = to.stageIdx - from.stageIdx;
    if (delta === 0) continue;
    if (delta === 1) {
      const list = adjLinksByGap.get(from.stageIdx) || [];
      list.push({ from, to, label });
      adjLinksByGap.set(from.stageIdx, list);
    } else {
      const fromName = from.node.name || from.node.id;
      const toName = to.node.name || to.node.id;
      const shortFrom = fromName.length > 14 ? fromName.slice(0, 14) : fromName;
      const shortTo = toName.length > 14 ? toName.slice(0, 14) : toName;
      skipSummaries.push(label ? `${shortFrom} → ${shortTo}（${label}）` : `${shortFrom} → ${shortTo}`);
    }
  }

  // Render clean layer-to-layer flow connectors (ZERO wire crossings, ZERO "..." truncation!)
  const flowSvg = [];
  for (let gi = 0; gi < stageLayouts.length - 1; gi++) {
    const upper = stageLayouts[gi];
    const lower = stageLayouts[gi + 1];
    const gapTop = upper.y + upper.h;
    const gapBottom = lower.y;
    const gapMidY = (gapTop + gapBottom) / 2;
    const gapLinks = adjLinksByGap.get(gi) || [];

    // Check if there are 1 or 2 clean non-crossing vertical links we can draw straight down
    let drawDirect = false;
    if (gapLinks.length >= 1 && gapLinks.length <= 2) {
      // Check non-crossing order
      if (gapLinks.length === 1) {
        drawDirect = true;
      } else {
        const [a, b] = gapLinks;
        const ax1 = a.from.x + a.from.w / 2;
        const bx1 = b.from.x + b.from.w / 2;
        const ax2 = a.to.x + a.to.w / 2;
        const bx2 = b.to.x + b.to.w / 2;
        if ((ax1 - bx1) * (ax2 - bx2) >= 0) {
          drawDirect = true;
        }
      }
    }

    if (drawDirect && gapLinks.length <= 2) {
      const drawnLabels = [];
      for (const lk of gapLinks) {
        const x1 = lk.from.x + lk.from.w / 2;
        const x2 = lk.to.x + lk.to.w / 2;
        const midX = (x1 + x2) / 2;
        // Draw crisp straight-down flow arrow strictly inside the clean white gap (stage border to stage border!)
        // This guarantees ZERO touching of any stage title badge or card!
        const arrowX = Math.max(padX + 48, Math.min(padX + stackW - 48, midX));
        flowSvg.push(
          `<line x1="${arrowX.toFixed(1)}" y1="${(gapTop + 3).toFixed(1)}" x2="${arrowX.toFixed(1)}" y2="${(gapBottom - 5).toFixed(1)}" stroke="${upper.pal.accent}" stroke-opacity="0.6" stroke-width="2" stroke-linecap="round" marker-end="url(#flow-arrow)" />`
        );
        if (lk.label) {
          const lw = Math.ceil(measureTextPx(lk.label, 10.8) + 18);
          const lh = 20;
          let lx = Math.max(padX + lw / 2 + 6, Math.min(padX + stackW - lw / 2 - 6, arrowX + lw / 2 + 10));
          // Prevent label overlap between 2 side-by-side labels
          for (const prev of drawnLabels) {
            if (Math.abs(lx - prev.lx) < (lw + prev.lw) / 2 + 10) {
              lx = Math.max(padX + lw / 2 + 6, arrowX - lw / 2 - 10);
            }
          }
          drawnLabels.push({ lx, lw });
          flowSvg.push(
            `<rect x="${(lx - lw / 2).toFixed(1)}" y="${(gapMidY - lh / 2).toFixed(1)}" width="${lw}" height="${lh}" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />` +
              `<text x="${lx.toFixed(1)}" y="${(gapMidY + 3.8).toFixed(1)}" text-anchor="middle" font-size="10.8" font-weight="500" fill="#475569" font-family="${FONT_STACK}">${escXml(lk.label)}</text>`
          );
        }
      }
    } else {
      // Consolidated single crisp center flow indicator (3-second glanceability!)
      const centerX = padX + stackW / 2;
      const mergedLabels = [...new Set(gapLinks.map((l) => l.label).filter(Boolean))].slice(0, 2);
      const summaryLabel = mergedLabels.join(" · ");

      if (summaryLabel) {
        const lw = Math.min(stackW - 36, Math.ceil(measureTextPx(summaryLabel, 10.8) + 34));
        const lh = 22;
        const pillX = centerX - lw / 2;
        flowSvg.push(
          `<line x1="${centerX.toFixed(1)}" y1="${(gapTop + 2).toFixed(1)}" x2="${centerX.toFixed(1)}" y2="${(gapBottom - 5).toFixed(1)}" stroke="#94A3B8" stroke-width="2" stroke-linecap="round" marker-end="url(#flow-arrow)" />` +
            `<rect x="${pillX.toFixed(1)}" y="${(gapMidY - lh / 2).toFixed(1)}" width="${lw}" height="${lh}" rx="11" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />` +
            `<text x="${centerX.toFixed(1)}" y="${(gapMidY + 3.8).toFixed(1)}" text-anchor="middle" font-size="10.8" font-weight="500" fill="#475569" font-family="${FONT_STACK}">${escXml(summaryLabel)}</text>`
        );
      } else {
        flowSvg.push(
          `<line x1="${centerX.toFixed(1)}" y1="${(gapTop + 3).toFixed(1)}" x2="${centerX.toFixed(1)}" y2="${(gapBottom - 5).toFixed(1)}" stroke="#94A3B8" stroke-width="2" stroke-linecap="round" marker-end="url(#flow-arrow)" />`
        );
      }
    }
  }

  // Render sleek same-stage horizontal arrows cleanly between sibling cards
  const horizSvg = [];
  for (const [si, list] of sameStageLinksByStage.entries()) {
    for (const raw of list.slice(0, 2)) {
      const from = nodeGeom.get(raw.from);
      const to = nodeGeom.get(raw.to);
      if (!from || !to) continue;
      const goRight = to.x > from.x;
      const x1 = goRight ? from.x + from.w + 3 : from.x - 3;
      const x2 = goRight ? to.x - 5 : to.x + to.w + 5;
      const y = from.y + from.h / 2;
      horizSvg.push(
        `<line x1="${x1.toFixed(1)}" y1="${y.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${from.pal.accent}" stroke-opacity="0.7" stroke-width="2" stroke-linecap="round" marker-end="url(#flow-arrow)" />`
      );
    }
  }

  // Render stages & compact cards
  const stageSvg = [];
  for (const sl of stageLayouts) {
    const p = sl.pal;
    stageSvg.push(
      `<g>` +
        `<rect x="${sl.x}" y="${sl.y}" width="${sl.w}" height="${sl.h}" rx="14" fill="${p.laneBg}" stroke="${p.laneBorder}" stroke-width="1.2" />` +
        `<rect x="${sl.badgeX}" y="${sl.badgeY}" width="${sl.badgeW}" height="${sl.badgeH}" rx="10" fill="${p.pillBg}" />` +
        `<text x="${sl.badgeX + 9}" y="${sl.badgeY + 13.8}" font-size="11" font-weight="700" fill="${p.pillText}" font-family="${FONT_STACK}">${escXml(sl.stage.title || sl.stage.id)}</text>` +
        `</g>`
    );

    for (const c of sl.cards) {
      const parts = [];
      parts.push(
        `<rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="10" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1" filter="url(#card-shadow)" />`
      );
      parts.push(
        `<rect x="${c.x}" y="${c.y + 9}" width="3" height="${Math.max(16, c.h - 18)}" rx="1.5" fill="${p.accent}" opacity="0.85" />`
      );

      let ty = c.y + 10;
      const tx = c.x + c.cardPadX;
      for (const ln of c.nameLines) {
        parts.push(
          `<text x="${tx}" y="${ty + c.titleSize}" font-size="${c.titleSize}" font-weight="700" fill="#0F172A" font-family="${FONT_STACK}">${escXml(ln)}</text>`
        );
        ty += c.titleSize + 4;
      }
      if (c.ownerLines.length) {
        ty += 3;
        for (const ln of c.ownerLines) {
          parts.push(
            `<text x="${tx}" y="${ty + c.subSize}" font-size="${c.subSize}" font-weight="600" fill="${p.pillText}" font-family="${FONT_STACK}">${escXml(ln)}</text>`
          );
          ty += c.subSize + 3.5;
        }
      }
      if (c.summaryLines.length) {
        ty += 4;
        for (const ln of c.summaryLines) {
          parts.push(
            `<text x="${tx}" y="${ty + c.subSize}" font-size="${c.subSize}" font-weight="400" fill="#475569" font-family="${FONT_STACK}">${escXml(ln)}</text>`
          );
          ty += c.subSize + 4;
        }
      }
      if (c.tagRow.length) {
        ty += 7;
        for (const pill of c.tagRow) {
          const px = tx + pill.x;
          parts.push(
            `<rect x="${px}" y="${ty}" width="${pill.w}" height="17" rx="5.5" fill="${p.tagBg}" />` +
              `<text x="${px + pill.w / 2}" y="${ty + 11.8}" text-anchor="middle" font-size="10" font-weight="500" fill="${p.tagText}" font-family="${FONT_STACK}">${escXml(pill.text)}</text>`
          );
        }
      }
      stageSvg.push(`<g>${parts.join("")}</g>`);
    }
  }

  // Optional right-side vertical Governance / Cross-Cutting Side Rail (replaces all messy skip-stage PCB wires!)
  const railSvg = [];
  if (hasSideRail && stageLayouts.length > 0) {
    const rx = padX + stackW + railGap;
    const ry = stackTopY;
    const rh = Math.max(120, stackBottomY - stackTopY);
    const rPal = pickTone(sideRail.tone || "red", 4);
    const rTextW = railW - 22;
    const rTitleLines = wrapText(sideRail.title || sideRail.name, rTextW, 13, 3);
    const rOwnerLines = sideRail.owner ? wrapText(sideRail.owner, rTextW, 11, 2) : [];
    const rSummaryLines = sideRail.summary ? wrapText(sideRail.summary, rTextW, 11, 5) : [];
    const rTags = (Array.isArray(sideRail.tags) ? sideRail.tags : []).slice(0, 4);

    railSvg.push(
      `<rect x="${rx}" y="${ry}" width="${railW}" height="${rh}" rx="14" fill="${rPal.laneBg}" stroke="${rPal.laneBorder}" stroke-width="1.2" />` +
        `<rect x="${rx}" y="${ry + 16}" width="3.5" height="${Math.max(30, rh - 32)}" rx="1.75" fill="${rPal.accent}" opacity="0.85" />`
    );

    // Compute vertical center for clean balanced rail content
    let contentH = 24 + rTitleLines.length * 18 + (rOwnerLines.length ? 8 + rOwnerLines.length * 15 : 0) + (rSummaryLines.length ? 10 + rSummaryLines.length * 16 : 0) + (rTags.length ? 12 + rTags.length * 23 : 0);
    let rty = ry + Math.max(18, Math.floor((rh - contentH) / 2));

    railSvg.push(
      `<rect x="${rx + 12}" y="${rty}" width="${Math.min(rTextW, 74)}" height="20" rx="10" fill="${rPal.pillBg}" />` +
        `<text x="${rx + 21}" y="${rty + 13.6}" font-size="10.5" font-weight="700" fill="${rPal.pillText}" font-family="${FONT_STACK}">全局贯穿</text>`
    );
    rty += 28;

    for (const ln of rTitleLines) {
      railSvg.push(
        `<text x="${rx + 12}" y="${rty + 13}" font-size="13" font-weight="700" fill="#0F172A" font-family="${FONT_STACK}">${escXml(ln)}</text>`
      );
      rty += 18;
    }
    if (rOwnerLines.length) {
      rty += 6;
      for (const ln of rOwnerLines) {
        railSvg.push(
          `<text x="${rx + 12}" y="${rty + 11}" font-size="11" font-weight="600" fill="${rPal.pillText}" font-family="${FONT_STACK}">${escXml(ln)}</text>`
        );
        rty += 15;
      }
    }
    if (rSummaryLines.length) {
      rty += 8;
      for (const ln of rSummaryLines) {
        railSvg.push(
          `<text x="${rx + 12}" y="${rty + 11}" font-size="11" font-weight="400" fill="#475569" font-family="${FONT_STACK}">${escXml(ln)}</text>`
        );
        rty += 16;
      }
    }
    if (rTags.length) {
      rty += 10;
      for (const tag of rTags) {
        const tw = Math.min(rTextW, Math.ceil(measureTextPx(tag, 10.2) + 14));
        railSvg.push(
          `<rect x="${rx + 12}" y="${rty}" width="${tw}" height="19" rx="6" fill="#FFFFFF" stroke="${rPal.laneBorder}" stroke-width="1" />` +
            `<text x="${rx + 12 + tw / 2}" y="${rty + 13}" text-anchor="middle" font-size="10.2" font-weight="500" fill="${rPal.tagText}" font-family="${FONT_STACK}">${escXml(tag)}</text>`
        );
        rty += 24;
      }
    }

    // Subtle horizontal connector ticks linking sideRail cleanly to each main tier
    for (const sl of stageLayouts) {
      const midY = sl.y + sl.h / 2;
      railSvg.push(
        `<line x1="${rx - 2}" y1="${midY.toFixed(1)}" x2="${(sl.x + sl.w + 4).toFixed(1)}" y2="${midY.toFixed(1)}" stroke="${rPal.accent}" stroke-opacity="0.45" stroke-width="1.5" stroke-dasharray="3 2.5" marker-end="url(#rail-arrow)" />`
      );
    }
  }

  // Optional clean bottom strip for any cross-layer notes (ONLY if skip-stage links were passed without sideRail)
  const footerSvg = [];
  if (skipSummaries.length > 0) {
    const noteText = `跨层协同：${skipSummaries.slice(0, 3).join("  ·  ")}`;
    const noteLines = wrapText(noteText, W - padX * 2 - 24, 11, 2);
    const footY = cursorY + 14;
    const footH = 16 + noteLines.length * 16;
    footerSvg.push(
      `<rect x="${padX}" y="${footY}" width="${W - padX * 2}" height="${footH}" rx="10" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1" />`
    );
    let fy = footY + 9;
    for (const ln of noteLines) {
      footerSvg.push(
        `<text x="${padX + 12}" y="${fy + 11}" font-size="11" font-weight="500" fill="#475569" font-family="${FONT_STACK}">${escXml(ln)}</text>`
      );
      fy += 16;
    }
    cursorY = footY + footH;
  }

  const totalH = Math.ceil(cursorY + 20);

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${totalH}" viewBox="0 0 ${W} ${totalH}">` +
    `<defs>` +
    `<filter id="card-shadow" x="-4%" y="-6%" width="108%" height="118%">` +
    `<feDropShadow dx="0" dy="1" stdDeviation="2" flood-color="#0F172A" flood-opacity="0.05" />` +
    `</filter>` +
    `<marker id="flow-arrow" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">` +
    `<path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#64748B" />` +
    `</marker>` +
    `<marker id="rail-arrow" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">` +
    `<path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#DC2626" fill-opacity="0.65" />` +
    `</marker>` +
    `</defs>` +
    `<rect x="0" y="0" width="${W}" height="${totalH}" fill="#FFFFFF" />` +
    headerSvg.join("") +
    stageSvg.join("") +
    flowSvg.join("") +
    horizSvg.join("") +
    railSvg.join("") +
    footerSvg.join("") +
    `</svg>`
  );
}

// ============================================================================
// Modern Minimalist Multi-Form Bar & Range Chart SVG Engine
// Supports: horizontal (alias compare), vertical, range (floating capsule &
// multi-anchor waterline), grouped, diverging, and bullet charts.
// Curated semantic soft-peer & vivid-focus gradients; white-halo direct labels
// prevent reference lines from ever cutting through digits.
// ============================================================================
const HALO_ATTR = `paint-order="stroke" stroke="#FFFFFF" stroke-width="5" stroke-linejoin="round"`;

function formatNumberStr(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return String(n ?? "");
  if (Math.abs(num) >= 1000 && Number.isInteger(num)) {
    return num.toLocaleString("en-US");
  }
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}

function formatAnchorValueText(label, rawVal, unit) {
  const numStr = formatNumberStr(rawVal);
  const plainStr = String(rawVal);
  const lbl = String(label || "").trim();
  if (lbl.includes(numStr) || (plainStr.length >= 3 && lbl.includes(plainStr))) {
    return { name: lbl, valStr: "" };
  }
  return { name: lbl, valStr: `${numStr}${unit}` };
}

function niceStep(range, targetTicks = 4) {
  const rough = Math.max(range, 1e-6) / Math.max(targetTicks, 1);
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const frac = rough / pow;
  let nice = 1;
  if (frac <= 1) nice = 1;
  else if (frac <= 2) nice = 2;
  else if (frac <= 2.5) nice = 2.5;
  else if (frac <= 5) nice = 5;
  else nice = 10;
  return nice * pow;
}

function buildNiceTicks(minV, maxV, targetTicks = 4) {
  const span = Math.max(maxV - minV, 1);
  const step = niceStep(span, targetTicks);
  const start = Math.floor(minV / step) * step;
  const end = Math.ceil(maxV / step) * step;
  const ticks = [];
  for (let v = start; v <= end + step * 0.001; v += step) {
    const clean = Math.abs(v) < 1e-9 ? 0 : Number(v.toFixed(6));
    ticks.push(clean);
    if (ticks.length > 10) break;
  }
  return { lo: ticks[0], hi: ticks[ticks.length - 1], ticks };
}

function barDefsXml() {
  const defs = [
    `<filter id="pip-shadow" x="-45%" y="-45%" width="190%" height="190%"><feDropShadow dx="0" dy="0.8" stdDeviation="1.15" flood-color="#0F172A" flood-opacity="0.24" /></filter>`,
  ];
  for (const [key, t] of Object.entries(BAR_TONES)) {
    defs.push(
      `<linearGradient id="bh-s-${key}" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${t.softStart}"/><stop offset="100%" stop-color="${t.softEnd}"/></linearGradient>`,
      `<linearGradient id="bh-f-${key}" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${t.focusStart}"/><stop offset="100%" stop-color="${t.focusEnd}"/></linearGradient>`,
      `<linearGradient id="bv-s-${key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${t.softEnd}"/><stop offset="100%" stop-color="${t.softStart}"/></linearGradient>`,
      `<linearGradient id="bv-f-${key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${t.focusEnd}"/><stop offset="100%" stop-color="${t.focusStart}"/></linearGradient>`,
      `<linearGradient id="bl-s-${key}" x1="1" y1="0" x2="0" y2="0"><stop offset="0%" stop-color="${t.softStart}"/><stop offset="100%" stop-color="${t.softEnd}"/></linearGradient>`,
      `<linearGradient id="bl-f-${key}" x1="1" y1="0" x2="0" y2="0"><stop offset="0%" stop-color="${t.focusStart}"/><stop offset="100%" stop-color="${t.focusEnd}"/></linearGradient>`
    );
  }
  return `<defs>${defs.join("")}</defs>`;
}

function resolveChartTheme(theme, items) {
  if (theme && BAR_TONES[theme]) return theme;
  const hiItem = items.find((x) => x.highlight && x.tone && BAR_TONES[x.tone]);
  if (hiItem) return hiItem.tone;
  const toned = items.find((x) => x.tone && x.tone !== "neutral" && BAR_TONES[x.tone]);
  if (toned) return toned.tone;
  return "blue";
}

function resolveToneChoice(it, chartTheme, hasExplicitHighlight, peakVal) {
  const isHighlight = Boolean(it.highlight) || (!hasExplicitHighlight && Number(it.value) === peakVal);
  // Cohesive restraint: peers always share ONE unified chartTheme soft tinted-neutral tone (never random rainbow!),
  // while highlighted items light up in their chosen semantic accent (defaulting to chartTheme).
  const key = isHighlight ? (it.tone && BAR_TONES[it.tone] ? it.tone : chartTheme) : chartTheme;
  return { key, isHighlight, pal: BAR_TONES[key] };
}

function hBarRightRounded(x0, y, w, h, r = 5.5) {
  const ww = Math.max(w, r + 2);
  const x1 = x0 + ww;
  const rr = Math.min(r, h / 2, ww / 2);
  return `M ${x0.toFixed(1)} ${y.toFixed(1)} L ${(x1 - rr).toFixed(1)} ${y.toFixed(1)} Q ${x1.toFixed(1)} ${y.toFixed(1)} ${x1.toFixed(1)} ${(y + rr).toFixed(1)} L ${x1.toFixed(1)} ${(y + h - rr).toFixed(1)} Q ${x1.toFixed(1)} ${(y + h).toFixed(1)} ${(x1 - rr).toFixed(1)} ${(y + h).toFixed(1)} L ${x0.toFixed(1)} ${(y + h).toFixed(1)} Z`;
}

function hBarLeftRounded(xStart, xZero, y, h, r = 5.5) {
  const ww = Math.max(xZero - xStart, r + 2);
  const x0 = xZero - ww;
  const rr = Math.min(r, h / 2, ww / 2);
  return `M ${xZero.toFixed(1)} ${y.toFixed(1)} L ${(x0 + rr).toFixed(1)} ${y.toFixed(1)} Q ${x0.toFixed(1)} ${y.toFixed(1)} ${x0.toFixed(1)} ${(y + rr).toFixed(1)} L ${x0.toFixed(1)} ${(y + h - rr).toFixed(1)} Q ${x0.toFixed(1)} ${(y + h).toFixed(1)} ${(x0 + rr).toFixed(1)} ${(y + h).toFixed(1)} L ${xZero.toFixed(1)} ${(y + h).toFixed(1)} Z`;
}

function vBarTopRounded(x0, yTop, w, yBottom, r = 6.5) {
  const hh = Math.max(2, yBottom - yTop);
  const yt = yBottom - hh;
  const x1 = x0 + w;
  const rr = Math.min(r, w / 2, hh);
  return `M ${x0.toFixed(1)} ${yBottom.toFixed(1)} L ${x0.toFixed(1)} ${(yt + rr).toFixed(1)} Q ${x0.toFixed(1)} ${yt.toFixed(1)} ${(x0 + rr).toFixed(1)} ${yt.toFixed(1)} L ${(x1 - rr).toFixed(1)} ${yt.toFixed(1)} Q ${x1.toFixed(1)} ${yt.toFixed(1)} ${x1.toFixed(1)} ${(yt + rr).toFixed(1)} L ${x1.toFixed(1)} ${yBottom.toFixed(1)} Z`;
}

function packRow1D(pills, minX, maxX, gap) {
  const n = pills.length;
  if (n === 0) return;
  for (const p of pills) {
    p.left = Math.max(minX, Math.min(maxX - p.w, p.ax - p.w / 2));
  }
  for (let i = 1; i < n; i++) {
    const prevRight = pills[i - 1].left + pills[i - 1].w + gap;
    if (pills[i].left < prevRight) pills[i].left = prevRight;
  }
  const overRight = pills[n - 1].left + pills[n - 1].w - maxX;
  if (overRight > 0) {
    pills[n - 1].left = Math.max(minX, maxX - pills[n - 1].w);
    for (let i = n - 2; i >= 0; i--) {
      const maxLeft = pills[i + 1].left - gap - pills[i].w;
      if (pills[i].left > maxLeft) pills[i].left = maxLeft;
    }
  }
  if (pills[0].left < minX) {
    pills[0].left = minX;
    for (let i = 1; i < n; i++) {
      const prevRight = pills[i - 1].left + pills[i - 1].w + gap;
      if (pills[i].left < prevRight) pills[i].left = prevRight;
    }
  }
  for (const p of pills) p.cx = p.left + p.w / 2;
}

function renderChartHeader(svgParts, padX, W, title, subtitle, legendItems = []) {
  let cursorY = 22;
  const titleW = title ? measureTextPx(title, 17) : 0;
  const legendW = legendItems.length
    ? legendItems.reduce((acc, it) => acc + 20 + measureTextPx(it.label, 10.8) + 14, 0) - 14
    : 0;
  const legendInline = legendItems.length > 0 && titleW + legendW + 24 < W - padX * 2;

  if (title) {
    svgParts.push(
      `<text x="${padX}" y="${cursorY + 17}" font-size="17" font-weight="700" fill="#0F172A" font-family="${FONT_STACK}">${escXml(title)}</text>`
    );
    if (legendInline) {
      let lx = W - padX - legendW;
      for (const lg of legendItems) {
        svgParts.push(renderLegendSwatch(lx, cursorY + 7, lg));
        lx += 20 + measureTextPx(lg.label, 10.8) + 14;
      }
    }
    cursorY += 24;
  }
  if (subtitle) {
    const subLines = wrapText(subtitle, W - padX * 2, 12, 2);
    for (const ln of subLines) {
      svgParts.push(
        `<text x="${padX}" y="${cursorY + 13}" font-size="12" font-weight="400" fill="#64748B" font-family="${FONT_STACK}">${escXml(ln)}</text>`
      );
      cursorY += 17;
    }
    cursorY += 3;
  }
  if (legendItems.length > 0 && !legendInline) {
    let lx = padX;
    for (const lg of legendItems) {
      svgParts.push(renderLegendSwatch(lx, cursorY + 4, lg));
      lx += 20 + measureTextPx(lg.label, 10.8) + 16;
    }
    cursorY += 20;
  }
  if (title || subtitle || legendItems.length) cursorY += 10;
  return cursorY;
}

function renderLegendSwatch(x, y, lg) {
  let mark = "";
  if (lg.kind === "dot") {
    mark = `<circle cx="${(x + 6).toFixed(1)}" cy="${(y + 5).toFixed(1)}" r="4" fill="#FFFFFF" stroke="${lg.color}" stroke-width="2" />`;
  } else if (lg.kind === "tick") {
    mark = `<line x1="${(x + 6).toFixed(1)}" y1="${(y - 1).toFixed(1)}" x2="${(x + 6).toFixed(1)}" y2="${(y + 11).toFixed(1)}" stroke="${lg.color}" stroke-width="2.4" stroke-linecap="round" />`;
  } else {
    mark = `<rect x="${x.toFixed(1)}" y="${(y + 1).toFixed(1)}" width="13" height="8" rx="3" fill="${lg.color}" />`;
  }
  return (
    mark +
    `<text x="${(x + 18).toFixed(1)}" y="${(y + 8.8).toFixed(1)}" font-size="10.8" font-weight="${lg.bold ? "600" : "500"}" fill="${lg.bold ? "#0F172A" : "#64748B"}" font-family="${FONT_STACK}">${escXml(lg.label)}</text>`
  );
}

function wrapChartSvg(W, totalH, innerSvg) {
  const h = Math.ceil(totalH);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}">` +
    barDefsXml() +
    `<rect x="0" y="0" width="${W}" height="${h}" rx="12" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1" />` +
    innerSvg +
    `</svg>`
  );
}

function resolveLeftLabelWidth(items, minW = 144, maxW = 228) {
  let maxPx = 0;
  for (const it of items) {
    maxPx = Math.max(maxPx, measureTextPx(it.label, 13));
    if (it.note) maxPx = Math.max(maxPx, measureTextPx(it.note, 10.5));
  }
  return Math.max(minW, Math.min(maxW, Math.ceil(maxPx + 14)));
}

function renderHorizontalBars({ W, padX, title, subtitle, unit, items, reference, theme }) {
  const svgParts = [];
  const hasRef = reference && Number.isFinite(Number(reference.value));
  let cursorY = renderChartHeader(svgParts, padX, W, title, subtitle);
  if (hasRef) cursorY += 18;

  const labelW = resolveLeftLabelWidth(items, 148, 224);
  const plotX = padX + labelW + 14;
  const maxValTextPx = Math.max(
    46,
    ...items.map((it) => {
      const vt = it.valueText || `${formatNumberStr(it.value)}${unit}`;
      const bw = it.badge ? measureTextPx(it.badge, 9.6) + 22 : 0;
      return measureTextPx(vt, 12.5) + bw + 14;
    })
  );
  const plotRightPad = Math.min(148, Math.ceil(maxValTextPx));
  const plotW = Math.max(220, W - plotX - padX - plotRightPad + 18);

  const vals = items.map((x) => Math.max(0, Number(x.value ?? 0)));
  if (hasRef) vals.push(Math.max(0, Number(reference.value)));
  const peakVal = Math.max(...items.map((x) => Number(x.value ?? 0)));
  const scale = buildNiceTicks(0, Math.max(1, ...vals), 4);
  const xOf = (v) => plotX + (Math.max(0, Math.min(scale.hi, v)) / Math.max(scale.hi, 1)) * plotW;

  const chartTheme = resolveChartTheme(theme, items);
  const hasExplicitHighlight = items.some((x) => Boolean(x.highlight));

  const rowH = items.some((x) => x.note) ? 52 : 42;
  const barH = 22;
  const plotH = items.length * rowH;

  for (const t of scale.ticks) {
    const gx = xOf(t);
    const isZero = t === 0;
    svgParts.push(
      `<line x1="${gx.toFixed(1)}" y1="${cursorY - 8}" x2="${gx.toFixed(1)}" y2="${cursorY + plotH - 6}" stroke="${isZero ? "#CBD5E1" : "#E2E8F0"}" stroke-width="${isZero ? 1.2 : 1}" ${isZero ? "" : 'stroke-dasharray="3 3"'} />` +
        `<text x="${gx.toFixed(1)}" y="${cursorY + plotH + 14}" text-anchor="${isZero ? "start" : "middle"}" font-size="10.5" fill="#94A3B8" font-family="${FONT_STACK}">${escXml(`${formatNumberStr(t)}${unit}`)}</text>`
    );
  }

  if (hasRef) {
    const rv = Number(reference.value);
    const rx = xOf(rv);
    const rPal = BAR_TONES[reference.tone] || BAR_TONES.amber;
    const rLbl = reference.label ? `${reference.label} ${formatNumberStr(rv)}${unit}` : `${formatNumberStr(rv)}${unit}`;
    const rW = Math.ceil(measureTextPx(rLbl, 10)) + 16;
    const pillX = Math.max(plotX, Math.min(W - padX - rW, rx - rW / 2));
    svgParts.push(
      `<line x1="${rx.toFixed(1)}" y1="${cursorY - 10}" x2="${rx.toFixed(1)}" y2="${cursorY + plotH - 6}" stroke="${rPal.accent}" stroke-width="1.3" stroke-dasharray="4 3" stroke-opacity="0.78" />` +
        `<rect x="${pillX.toFixed(1)}" y="${cursorY - 28}" width="${rW}" height="18" rx="9" fill="${rPal.badgeBg}" stroke="${rPal.badgeBorder}" stroke-width="1" />` +
        `<text x="${(pillX + rW / 2).toFixed(1)}" y="${cursorY - 15.5}" text-anchor="middle" font-size="10" font-weight="600" fill="${rPal.text}" font-family="${FONT_STACK}">${escXml(rLbl)}</text>`
    );
  }

  items.forEach((it, idx) => {
    const ry = cursorY + idx * rowH;
    const by = ry + (rowH - barH) / 2 - 4;
    const val = Math.max(0, Number(it.value ?? 0));
    const bw = Math.max(6, xOf(val) - plotX);
    const { key, isHighlight, pal } = resolveToneChoice(it, chartTheme, hasExplicitHighlight, peakVal);
    const gradId = isHighlight ? `bh-f-${key}` : `bh-s-${key}`;

    if (idx > 0) {
      svgParts.push(`<line x1="${padX}" y1="${ry - 4}" x2="${W - padX}" y2="${ry - 4}" stroke="#F8FAFC" stroke-width="1" />`);
    }

    const titleLine = wrapText(it.label, labelW, 13, 1)[0] || it.label;
    const noteLine = it.note ? wrapText(it.note, labelW, 10.5, 1)[0] : "";
    const titleY = noteLine ? by + 10 : by + barH / 2 + 4.5;
    svgParts.push(
      `<text x="${padX}" y="${titleY.toFixed(1)}" font-size="13" font-weight="${isHighlight ? "700" : "600"}" fill="${isHighlight ? "#0F172A" : "#334155"}" font-family="${FONT_STACK}">${escXml(titleLine)}</text>`
    );
    if (noteLine) {
      svgParts.push(
        `<text x="${padX}" y="${(by + 25).toFixed(1)}" font-size="10.5" fill="#94A3B8" font-family="${FONT_STACK}">${escXml(noteLine)}</text>`
      );
    }

    svgParts.push(`<path d="${hBarRightRounded(plotX, by, bw, barH, 5.5)}" fill="url(#${gradId})" />`);

    const valStr = it.valueText || `${formatNumberStr(val)}${unit}`;
    const valX = plotX + bw + 9;
    const valCol = isHighlight ? pal.text : "#475569";
    svgParts.push(
      `<text x="${valX.toFixed(1)}" y="${(by + barH / 2 + 4.5).toFixed(1)}" ${HALO_ATTR} font-size="12.5" font-weight="${isHighlight ? "700" : "600"}" fill="${valCol}" font-family="${FONT_STACK}">${escXml(valStr)}</text>`
    );

    if (it.badge) {
      const bx = valX + measureTextPx(valStr, 12.5) + 8;
      const bwTag = Math.ceil(measureTextPx(it.badge, 9.6)) + 14;
      if (bx + bwTag <= W - padX + 4) {
        svgParts.push(
          `<rect x="${bx.toFixed(1)}" y="${(by + 3).toFixed(1)}" width="${bwTag}" height="16" rx="8" fill="${pal.badgeBg}" stroke="${pal.badgeBorder}" stroke-width="1" />` +
            `<text x="${(bx + bwTag / 2).toFixed(1)}" y="${(by + 14.2).toFixed(1)}" text-anchor="middle" font-size="9.6" font-weight="700" fill="${pal.text}" font-family="${FONT_STACK}">${escXml(it.badge)}</text>`
        );
      }
    }
  });

  return wrapChartSvg(W, cursorY + plotH + 34, svgParts.join(""));
}

function renderVerticalBars({ W, padX, title, subtitle, unit, items, reference, theme }) {
  const svgParts = [];
  const hasRef = reference && Number.isFinite(Number(reference.value));
  const cursorY = renderChartHeader(svgParts, padX, W, title, subtitle);

  const vals = items.map((x) => Math.max(0, Number(x.value ?? 0)));
  if (hasRef) vals.push(Math.max(0, Number(reference.value)));
  const peakVal = Math.max(...items.map((x) => Number(x.value ?? 0)));
  const scale = buildNiceTicks(0, Math.max(1, ...vals) * 1.08, 4);

  const maxTickPx = Math.max(...scale.ticks.map((t) => measureTextPx(`${formatNumberStr(t)}${unit}`, 10.5)));
  const plotLeft = padX + Math.ceil(maxTickPx) + 12;
  const rLbl = hasRef
    ? reference.label
      ? `${reference.label} ${formatNumberStr(reference.value)}${unit}`
      : `${formatNumberStr(reference.value)}${unit}`
    : "";
  const refMarginW = hasRef ? Math.min(132, Math.max(88, Math.ceil(measureTextPx(rLbl, 10)) + 24)) : 0;
  const plotRight = W - padX - refMarginW;
  const plotW = Math.max(240, plotRight - plotLeft);

  const hasBadges = items.some((x) => Boolean(x.badge));
  const plotTop = cursorY + (hasBadges ? 32 : 18);
  const plotH = 196;
  const plotBottom = plotTop + plotH;
  const yOf = (v) => plotBottom - (Math.max(0, Math.min(scale.hi, v)) / Math.max(scale.hi, 1)) * plotH;

  const chartTheme = resolveChartTheme(theme, items);
  const hasExplicitHighlight = items.some((x) => Boolean(x.highlight));

  for (const t of scale.ticks) {
    const gy = yOf(t);
    const isZero = t === 0;
    svgParts.push(
      `<line x1="${plotLeft}" y1="${gy.toFixed(1)}" x2="${plotRight}" y2="${gy.toFixed(1)}" stroke="${isZero ? "#CBD5E1" : "#E2E8F0"}" stroke-width="${isZero ? 1.2 : 1}" ${isZero ? "" : 'stroke-dasharray="3 3"'} />` +
        `<text x="${plotLeft - 9}" y="${(gy + 3.8).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#94A3B8" font-family="${FONT_STACK}">${escXml(`${formatNumberStr(t)}${unit}`)}</text>`
    );
  }

  if (hasRef) {
    const sy = yOf(Number(reference.value));
    const rPal = BAR_TONES[reference.tone] || BAR_TONES.green;
    const pillW = Math.min(refMarginW - 8, Math.ceil(measureTextPx(rLbl, 10)) + 16);
    const pillX = plotRight + 8;
    svgParts.push(
      `<line x1="${plotLeft}" y1="${sy.toFixed(1)}" x2="${plotRight + 4}" y2="${sy.toFixed(1)}" stroke="${rPal.accent}" stroke-width="1.3" stroke-dasharray="4 3" stroke-opacity="0.78" />` +
        `<rect x="${pillX.toFixed(1)}" y="${(sy - 10).toFixed(1)}" width="${pillW}" height="20" rx="10" fill="${rPal.badgeBg}" stroke="${rPal.badgeBorder}" stroke-width="1" />` +
        `<text x="${(pillX + pillW / 2).toFixed(1)}" y="${(sy + 3.5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="600" fill="${rPal.text}" font-family="${FONT_STACK}">${escXml(rLbl)}</text>`
    );
  }

  const slot = plotW / items.length;
  const colW = Math.max(24, Math.min(58, Math.floor(slot * 0.5)));
  const maxLabelW = Math.max(54, slot - 8);
  let maxBottomExtra = 34;

  items.forEach((it, idx) => {
    const cx = plotLeft + slot * (idx + 0.5);
    const val = Math.max(0, Number(it.value ?? 0));
    const yTop = yOf(val);
    const { key, isHighlight, pal } = resolveToneChoice(it, chartTheme, hasExplicitHighlight, peakVal);
    const gradId = isHighlight ? `bv-f-${key}` : `bv-s-${key}`;

    svgParts.push(`<path d="${vBarTopRounded(cx - colW / 2, yTop, colW, plotBottom, 6.5)}" fill="url(#${gradId})" />`);

    const valStr = it.valueText || `${formatNumberStr(val)}${unit}`;
    const valCol = isHighlight ? pal.text : "#475569";
    svgParts.push(
      `<text x="${cx.toFixed(1)}" y="${(yTop - 8).toFixed(1)}" text-anchor="middle" ${HALO_ATTR} font-size="12" font-weight="700" fill="${valCol}" font-family="${FONT_STACK}">${escXml(valStr)}</text>`
    );

    if (it.badge) {
      const bwTag = Math.ceil(measureTextPx(it.badge, 9.5)) + 14;
      svgParts.push(
        `<rect x="${(cx - bwTag / 2).toFixed(1)}" y="${(yTop - 37).toFixed(1)}" width="${bwTag}" height="16" rx="8" fill="${pal.badgeBg}" stroke="${pal.badgeBorder}" stroke-width="1" />` +
          `<text x="${cx.toFixed(1)}" y="${(yTop - 25.8).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${pal.text}" font-family="${FONT_STACK}">${escXml(it.badge)}</text>`
      );
    }

    const lblLines = wrapText(it.label, maxLabelW, 11.5, 2);
    lblLines.forEach((ln, li) => {
      svgParts.push(
        `<text x="${cx.toFixed(1)}" y="${plotBottom + 19 + li * 14}" text-anchor="middle" font-size="11.5" font-weight="${isHighlight ? "700" : "600"}" fill="${isHighlight ? "#0F172A" : "#334155"}" font-family="${FONT_STACK}">${escXml(ln)}</text>`
      );
    });
    const afterLabelY = plotBottom + 19 + lblLines.length * 14;
    if (it.note) {
      const nLine = wrapText(it.note, maxLabelW, 10, 1)[0] || "";
      svgParts.push(
        `<text x="${cx.toFixed(1)}" y="${afterLabelY + 2}" text-anchor="middle" font-size="10" fill="#94A3B8" font-family="${FONT_STACK}">${escXml(nLine)}</text>`
      );
      maxBottomExtra = Math.max(maxBottomExtra, afterLabelY - plotBottom + 16);
    } else {
      maxBottomExtra = Math.max(maxBottomExtra, afterLabelY - plotBottom + 4);
    }
  });

  return wrapChartSvg(W, plotBottom + maxBottomExtra + 10, svgParts.join(""));
}

function renderGroupedBars({ W, padX, title, subtitle, unit, items, seriesLabels, theme }) {
  const svgParts = [];
  const primaryLabel = (Array.isArray(seriesLabels) && seriesLabels[0]) || "实测 / 当前";
  const secondaryLabel = (Array.isArray(seriesLabels) && seriesLabels[1]) || "基准 / 对比";

  const chartTheme = resolveChartTheme(theme, items);
  const primaryPal = BAR_TONES[chartTheme];
  const legend = [
    { label: secondaryLabel, color: "#CBD5E1", bold: false },
    { label: primaryLabel, color: primaryPal.accent, bold: true },
  ];
  const cursorY = renderChartHeader(svgParts, padX, W, title, subtitle, legend);

  const vals = [];
  for (const it of items) {
    vals.push(Math.max(0, Number(it.value ?? 0)));
    if (it.compareValue != null) vals.push(Math.max(0, Number(it.compareValue)));
  }
  const scale = buildNiceTicks(0, Math.max(1, ...vals) * 1.1, 4);
  const maxTickPx = Math.max(...scale.ticks.map((t) => measureTextPx(`${formatNumberStr(t)}${unit}`, 10.5)));
  const plotLeft = padX + Math.ceil(maxTickPx) + 12;
  const plotRight = W - padX;
  const plotW = Math.max(240, plotRight - plotLeft);
  const plotTop = cursorY + 18;
  const plotH = 194;
  const plotBottom = plotTop + plotH;
  const yOf = (v) => plotBottom - (Math.max(0, Math.min(scale.hi, v)) / Math.max(scale.hi, 1)) * plotH;

  for (const t of scale.ticks) {
    const gy = yOf(t);
    const isZero = t === 0;
    svgParts.push(
      `<line x1="${plotLeft}" y1="${gy.toFixed(1)}" x2="${plotRight}" y2="${gy.toFixed(1)}" stroke="${isZero ? "#CBD5E1" : "#E2E8F0"}" stroke-width="${isZero ? 1.2 : 1}" ${isZero ? "" : 'stroke-dasharray="3 3"'} />` +
        `<text x="${plotLeft - 9}" y="${(gy + 3.8).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#94A3B8" font-family="${FONT_STACK}">${escXml(`${formatNumberStr(t)}${unit}`)}</text>`
    );
  }

  const slot = plotW / items.length;
  const barW = Math.max(16, Math.min(30, Math.floor((slot - 18) / 2.3)));
  const innerGap = 6;
  const maxLabelW = Math.max(60, slot - 6);
  const hasExplicitHighlight = items.some((x) => Boolean(x.highlight));
  let maxBottomExtra = 34;

  items.forEach((it, idx) => {
    const cx = plotLeft + slot * (idx + 0.5);
    const val = Math.max(0, Number(it.value ?? 0));
    const cmpVal = Math.max(0, Number(it.compareValue ?? 0));
    const xSec = cx - barW - innerGap / 2;
    const xPri = cx + innerGap / 2;
    const ySec = yOf(cmpVal);
    const yPri = yOf(val);
    const isHi = Boolean(it.highlight);
    const itemToneKey = isHi && it.tone && BAR_TONES[it.tone] ? it.tone : chartTheme;
    const itemPal = BAR_TONES[itemToneKey];
    const priGrad = isHi ? `bv-f-${itemToneKey}` : hasExplicitHighlight ? `bv-s-${chartTheme}` : `bv-f-${chartTheme}`;

    svgParts.push(`<path d="${vBarTopRounded(xSec, ySec, barW, plotBottom, 5)}" fill="url(#bv-s-neutral)" />`);
    svgParts.push(`<path d="${vBarTopRounded(xPri, yPri, barW, plotBottom, 5)}" fill="url(#${priGrad})" />`);

    const secStr = it.compareText || `${formatNumberStr(cmpVal)}${unit}`;
    const priStr = it.valueText || `${formatNumberStr(val)}${unit}`;
    svgParts.push(
      `<text x="${(xSec + barW / 2).toFixed(1)}" y="${(ySec - 7).toFixed(1)}" text-anchor="middle" ${HALO_ATTR} font-size="10.5" font-weight="500" fill="#64748B" font-family="${FONT_STACK}">${escXml(secStr)}</text>` +
        `<text x="${(xPri + barW / 2).toFixed(1)}" y="${(yPri - 7).toFixed(1)}" text-anchor="middle" ${HALO_ATTR} font-size="11" font-weight="${isHi || !hasExplicitHighlight ? "700" : "600"}" fill="${isHi || !hasExplicitHighlight ? itemPal.text : itemPal.softText}" font-family="${FONT_STACK}">${escXml(priStr)}</text>`
    );

    const lblLines = wrapText(it.label, maxLabelW, 11.5, 2);
    lblLines.forEach((ln, li) => {
      svgParts.push(
        `<text x="${cx.toFixed(1)}" y="${plotBottom + 19 + li * 14}" text-anchor="middle" font-size="11.5" font-weight="${it.highlight ? "700" : "600"}" fill="${it.highlight ? "#0F172A" : "#334155"}" font-family="${FONT_STACK}">${escXml(ln)}</text>`
      );
    });
    const afterY = plotBottom + 19 + lblLines.length * 14;
    if (it.note) {
      const nLine = wrapText(it.note, maxLabelW, 10, 1)[0] || "";
      svgParts.push(
        `<text x="${cx.toFixed(1)}" y="${afterY + 2}" text-anchor="middle" font-size="10" fill="#94A3B8" font-family="${FONT_STACK}">${escXml(nLine)}</text>`
      );
      maxBottomExtra = Math.max(maxBottomExtra, afterY - plotBottom + 16);
    } else {
      maxBottomExtra = Math.max(maxBottomExtra, afterY - plotBottom + 4);
    }
  });

  return wrapChartSvg(W, plotBottom + maxBottomExtra + 10, svgParts.join(""));
}

function renderDivergingBars({ W, padX, title, subtitle, unit, items, reference, theme }) {
  const svgParts = [];
  const chartTheme = resolveChartTheme(theme, items);
  const themePal = BAR_TONES[chartTheme];
  let cursorY = renderChartHeader(svgParts, padX, W, title, subtitle);
  cursorY += 18;

  const labelW = resolveLeftLabelWidth(items, 148, 214);
  const plotX = padX + labelW + 20;
  const plotW = Math.max(260, W - plotX - padX - 48);

  const vals = items.map((x) => Number(x.value ?? 0));
  const minRaw = Math.min(0, ...vals);
  const maxRaw = Math.max(0, ...vals);
  const scale = buildNiceTicks(minRaw, maxRaw, 4);
  const span = Math.max(scale.hi - scale.lo, 1);
  const xOf = (v) => plotX + ((v - scale.lo) / span) * plotW;
  const zeroX = xOf(0);

  const rowH = items.some((x) => x.note) ? 50 : 42;
  const barH = 22;
  const plotH = items.length * rowH;

  for (const t of scale.ticks) {
    const gx = xOf(t);
    const isZ = t === 0;
    const lbl = t > 0 ? `+${formatNumberStr(t)}${unit}` : `${formatNumberStr(t)}${unit}`;
    svgParts.push(
      `<line x1="${gx.toFixed(1)}" y1="${cursorY - 10}" x2="${gx.toFixed(1)}" y2="${cursorY + plotH - 6}" stroke="${isZ ? "#64748B" : "#E2E8F0"}" stroke-width="${isZ ? 1.4 : 1}" ${isZ ? "" : 'stroke-dasharray="3 3"'} />` +
        `<text x="${gx.toFixed(1)}" y="${cursorY + plotH + 14}" text-anchor="middle" font-size="10.5" font-weight="${isZ ? "700" : "400"}" fill="${isZ ? "#334155" : "#94A3B8"}" font-family="${FONT_STACK}">${escXml(lbl)}</text>`
    );
  }

  const baseLbl = (reference && reference.label) || `基准 0${unit}`;
  const baseW = Math.ceil(measureTextPx(baseLbl, 10)) + 16;
  const basePillX = Math.max(plotX, Math.min(W - padX - baseW, zeroX - baseW / 2));
  const refPal = (reference?.tone && BAR_TONES[reference.tone]) || themePal;
  svgParts.push(
    `<rect x="${basePillX.toFixed(1)}" y="${cursorY - 28}" width="${baseW}" height="18" rx="9" fill="${refPal.badgeBg}" stroke="${refPal.badgeBorder}" stroke-width="1" />` +
      `<text x="${(basePillX + baseW / 2).toFixed(1)}" y="${cursorY - 15.5}" text-anchor="middle" font-size="10" font-weight="700" fill="${refPal.text}" font-family="${FONT_STACK}">${escXml(baseLbl)}</text>`
  );

  const maxAbs = Math.max(1, ...vals.map((v) => Math.abs(v)));
  const hasExplicitHighlight = items.some((x) => Boolean(x.highlight));

  items.forEach((it, idx) => {
    const ry = cursorY + idx * rowH;
    const by = ry + (rowH - barH) / 2 - 4;
    const v = Number(it.value ?? 0);
    if (idx > 0) {
      svgParts.push(`<line x1="${padX}" y1="${ry - 4}" x2="${W - padX}" y2="${ry - 4}" stroke="#F8FAFC" stroke-width="1" />`);
    }

    const titleLine = wrapText(it.label, labelW, 13, 1)[0] || it.label;
    const noteLine = it.note ? wrapText(it.note, labelW, 10.5, 1)[0] : "";
    svgParts.push(
      `<text x="${padX}" y="${(noteLine ? by + 10 : by + barH / 2 + 4.5).toFixed(1)}" font-size="13" font-weight="${it.highlight ? "700" : "600"}" fill="${it.highlight ? "#0F172A" : "#334155"}" font-family="${FONT_STACK}">${escXml(titleLine)}</text>`
    );
    if (noteLine) {
      svgParts.push(
        `<text x="${padX}" y="${(by + 25).toFixed(1)}" font-size="10.5" fill="#94A3B8" font-family="${FONT_STACK}">${escXml(noteLine)}</text>`
      );
    }

    const isPeak = Boolean(it.highlight) || (!hasExplicitHighlight && Math.abs(v) === maxAbs);
    const valStr = it.valueText || `${v > 0 ? "+" : ""}${formatNumberStr(v)}${unit}`;

    if (Math.abs(v) < 1e-9) {
      const pal = (it.tone && BAR_TONES[it.tone]) || themePal;
      svgParts.push(
        `<circle cx="${zeroX.toFixed(1)}" cy="${(by + barH / 2).toFixed(1)}" r="5.5" fill="${pal.accent}" stroke="#FFFFFF" stroke-width="2" />` +
          `<text x="${(zeroX + 11).toFixed(1)}" y="${(by + barH / 2 + 4.5).toFixed(1)}" ${HALO_ATTR} font-size="12" font-weight="700" fill="${pal.text}" font-family="${FONT_STACK}">${escXml(valStr)}</text>`
      );
    } else if (v < 0) {
      const key = it.tone && BAR_TONES[it.tone] ? it.tone : "green";
      const pal = BAR_TONES[key];
      const xStart = xOf(v);
      const gradId = isPeak ? `bl-f-${key}` : `bl-s-${key}`;
      svgParts.push(`<path d="${hBarLeftRounded(xStart, zeroX, by, barH, 5.5)}" fill="url(#${gradId})" />`);
      svgParts.push(
        `<text x="${(xStart - 8).toFixed(1)}" y="${(by + barH / 2 + 4.5).toFixed(1)}" text-anchor="end" ${HALO_ATTR} font-size="12" font-weight="${isPeak ? "700" : "600"}" fill="${isPeak ? pal.text : pal.softText}" font-family="${FONT_STACK}">${escXml(valStr)}</text>`
      );
    } else {
      const key = it.tone && BAR_TONES[it.tone] ? it.tone : chartTheme;
      const pal = BAR_TONES[key];
      const bw = xOf(v) - zeroX;
      const gradId = isPeak ? `bh-f-${key}` : `bh-s-${key}`;
      svgParts.push(`<path d="${hBarRightRounded(zeroX, by, bw, barH, 5.5)}" fill="url(#${gradId})" />`);
      svgParts.push(
        `<text x="${(zeroX + bw + 9).toFixed(1)}" y="${(by + barH / 2 + 4.5).toFixed(1)}" ${HALO_ATTR} font-size="12" font-weight="${isPeak ? "700" : "600"}" fill="${isPeak ? pal.text : pal.softText}" font-family="${FONT_STACK}">${escXml(valStr)}</text>`
      );
    }
  });

  return wrapChartSvg(W, cursorY + plotH + 34, svgParts.join(""));
}

function renderCompactFloatingRange({ W, padX, title, subtitle, unit, items, theme }) {
  const svgParts = [];
  const chartTheme = resolveChartTheme(theme, items);
  const legend = [
    { label: "合理区间带", color: BAR_TONES[chartTheme].accent, bold: false },
    { label: "参考/实测点", color: BAR_TONES[chartTheme].accent, kind: "dot", bold: false },
  ];
  const cursorY = renderChartHeader(svgParts, padX, W, title, subtitle, legend);

  const labelW = resolveLeftLabelWidth(items, 148, 218);
  const plotX = padX + labelW + 46;
  const plotW = Math.max(220, W - plotX - padX - 48);

  const allVals = [];
  for (const it of items) {
    allVals.push(Number(it.low), Number(it.high), Number(it.value ?? it.low));
  }
  const minRaw = Math.min(...allVals);
  const maxRaw = Math.max(...allVals);
  const padSpan = Math.max((maxRaw - minRaw) * 0.08, 1);
  const scale = buildNiceTicks(Math.max(0, minRaw - padSpan), maxRaw + padSpan, 4);
  const span = Math.max(scale.hi - scale.lo, 1);
  const xOf = (v) => plotX + ((v - scale.lo) / span) * plotW;

  const hasExplicitHighlight = items.some((x) => Boolean(x.highlight));
  const peakVal = Math.max(...items.map((x) => Number(x.value ?? 0)));

  const rowH = 50;
  const barH = 16;
  const plotH = items.length * rowH;

  for (const t of scale.ticks) {
    const gx = xOf(t);
    svgParts.push(
      `<line x1="${gx.toFixed(1)}" y1="${cursorY - 8}" x2="${gx.toFixed(1)}" y2="${cursorY + plotH - 6}" stroke="#E2E8F0" stroke-width="1" stroke-dasharray="3 3" />` +
        `<text x="${gx.toFixed(1)}" y="${cursorY + plotH + 14}" text-anchor="middle" font-size="10.5" fill="#94A3B8" font-family="${FONT_STACK}">${escXml(`${formatNumberStr(t)}${unit}`)}</text>`
    );
  }
  svgParts.push(`<line x1="${plotX}" y1="${cursorY + plotH - 6}" x2="${plotX + plotW}" y2="${cursorY + plotH - 6}" stroke="#E2E8F0" stroke-width="1" />`);

  items.forEach((it, idx) => {
    const ry = cursorY + idx * rowH;
    const by = ry + (rowH - barH) / 2 - 4;
    const midY = by + barH / 2;
    const low = Number(it.low);
    const high = Number(it.high);
    const val = Number(it.value ?? (low + high) / 2);
    const xL = xOf(low);
    const xR = xOf(high);
    const xA = xOf(val);
    const { key, isHighlight, pal } = resolveToneChoice(it, chartTheme, hasExplicitHighlight, peakVal);
    const gradId = isHighlight ? `bh-f-${key}` : `bh-s-${key}`;

    if (idx > 0) {
      svgParts.push(`<line x1="${padX}" y1="${ry - 4}" x2="${W - padX}" y2="${ry - 4}" stroke="#F8FAFC" stroke-width="1" />`);
    }

    const titleLine = wrapText(it.label, labelW, 13, 1)[0] || it.label;
    const noteLine = it.note ? wrapText(it.note, labelW, 10.5, 1)[0] : "";
    svgParts.push(
      `<text x="${padX}" y="${(noteLine ? by + 6 : midY + 4.5).toFixed(1)}" font-size="13" font-weight="${isHighlight ? "700" : "600"}" fill="${isHighlight ? "#0F172A" : "#334155"}" font-family="${FONT_STACK}">${escXml(titleLine)}</text>`
    );
    if (noteLine) {
      svgParts.push(
        `<text x="${padX}" y="${(by + 20).toFixed(1)}" font-size="10.5" fill="#94A3B8" font-family="${FONT_STACK}">${escXml(noteLine)}</text>`
      );
    }

    svgParts.push(`<line x1="${plotX}" y1="${midY}" x2="${plotX + plotW}" y2="${midY}" stroke="#F1F5F9" stroke-width="2.5" stroke-linecap="round" />`);
    svgParts.push(
      `<rect x="${xL.toFixed(1)}" y="${by}" width="${Math.max(18, xR - xL).toFixed(1)}" height="${barH}" rx="${barH / 2}" fill="url(#${gradId})" />`
    );

    // Larger, clean Apple-style solid white dot (r=5.0 with soft shadow, zero bullseye ring!)
    svgParts.push(
      `<circle cx="${xA.toFixed(1)}" cy="${midY}" r="5" fill="#FFFFFF" filter="url(#pip-shadow)" />`
    );

    svgParts.push(
      `<text x="${(xL - 8).toFixed(1)}" y="${(midY + 4).toFixed(1)}" text-anchor="end" ${HALO_ATTR} font-size="11" font-weight="500" fill="#64748B" font-family="${FONT_STACK}">${escXml(`${formatNumberStr(low)}${unit}`)}</text>` +
        `<text x="${(xR + 8).toFixed(1)}" y="${(midY + 4).toFixed(1)}" text-anchor="start" ${HALO_ATTR} font-size="11" font-weight="${isHighlight ? "700" : "600"}" fill="${isHighlight ? pal.text : "#475569"}" font-family="${FONT_STACK}">${escXml(`${formatNumberStr(high)}${unit}`)}</text>`
    );
  });

  return wrapChartSvg(W, cursorY + plotH + 34, svgParts.join(""));
}

function renderWaterlineRange({ W, padX, title, subtitle, unit, items, theme }) {
  const innerW = W - padX * 2;
  const svgParts = [];
  let cursorY = renderChartHeader(svgParts, padX, W, title, subtitle);

  const rowBounds = items.map((it) => {
    const val = Number(it.value ?? 0);
    const anchors = Array.isArray(it.anchors) ? it.anchors : [];
    const allVals = [val, ...anchors.map((a) => Number(a.value ?? 0))];
    if (it.min != null) allVals.push(Number(it.min));
    if (it.max != null) allVals.push(Number(it.max));
    if (it.low != null) allVals.push(Number(it.low));
    if (it.high != null) allVals.push(Number(it.high));
    return { lo: Math.min(...allVals), hi: Math.max(...allVals) };
  });

  const sharedRangeScale =
    rowBounds.length >= 2 &&
    rowBounds.every((b) => b.lo === rowBounds[0].lo && b.hi === rowBounds[0].hi) &&
    rowBounds[0].hi > rowBounds[0].lo;

  const chartTheme = resolveChartTheme(theme, items);
  const hasExplicitHighlight = items.some((x) => Boolean(x.highlight));
  const peakVal = Math.max(...items.map((x) => Number(x.value ?? 0)));

  const gridTopY = cursorY;
  const trackPad = 10;
  const gridSvg = [];
  const rowSvg = [];

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const { key, isHighlight, pal } = resolveToneChoice(it, chartTheme, hasExplicitHighlight, peakVal);
    const gradId = isHighlight ? `bh-f-${key}` : `bh-s-${key}`;
    const val = Number(it.value ?? 0);
    const valLabel = it.valueText || `${formatNumberStr(val)}${unit}`;

    rowSvg.push(
      `<text x="${padX}" y="${cursorY + 14}" font-size="13.5" font-weight="${isHighlight ? "700" : "600"}" fill="${isHighlight ? "#0F172A" : "#334155"}" font-family="${FONT_STACK}">${escXml(it.label)}</text>`
    );
    if (it.badge) {
      const bx = padX + measureTextPx(it.label, 13.5) + 10;
      const bwTag = Math.ceil(measureTextPx(it.badge, 9.8)) + 14;
      if (bx + bwTag < W - padX - measureTextPx(valLabel, 13.5) - 16) {
        rowSvg.push(
          `<rect x="${bx.toFixed(1)}" y="${cursorY + 1.5}" width="${bwTag}" height="17" rx="8.5" fill="${pal.badgeBg}" stroke="${pal.badgeBorder}" stroke-width="1" />` +
            `<text x="${(bx + bwTag / 2).toFixed(1)}" y="${cursorY + 13.2}" text-anchor="middle" font-size="9.8" font-weight="700" fill="${pal.text}" font-family="${FONT_STACK}">${escXml(it.badge)}</text>`
        );
      }
    }
    rowSvg.push(
      `<text x="${W - padX}" y="${cursorY + 14}" text-anchor="end" font-size="13.5" font-weight="700" fill="${isHighlight ? pal.text : "#475569"}" font-family="${FONT_STACK}">${escXml(valLabel)}</text>`
    );
    if (it.note) {
      const noteLines = wrapText(it.note, innerW, 11.2, 2);
      for (const ln of noteLines) {
        rowSvg.push(
          `<text x="${padX}" y="${cursorY + 31}" font-size="11.2" fill="#94A3B8" font-family="${FONT_STACK}">${escXml(ln)}</text>`
        );
        cursorY += 15;
      }
      cursorY += 4;
    }

    const barY = cursorY + 22;
    const barH = 16;
    const barMidY = barY + barH / 2;
    const anchors = Array.isArray(it.anchors) ? it.anchors : [];
    const { lo, hi } = rowBounds[i];
    const span = Math.max(hi - lo, 1);
    const xOf = (v) =>
      padX + trackPad + Math.max(0, Math.min(1, (v - lo) / span)) * (innerW - trackPad * 2);

    // Ultra-clean hairline horizontal guide (NO heavy bordered gray progress box!)
    rowSvg.push(
      `<line x1="${padX}" y1="${barMidY}" x2="${W - padX}" y2="${barMidY}" stroke="#EEF2F6" stroke-width="3" stroke-linecap="round" />`
    );

    const curX = xOf(val);
    const hasFloatingBand = it.low != null && it.high != null && Number(it.high) > Number(it.low);
    let bandLeftX = padX;
    let bandRightX = curX;
    if (hasFloatingBand) {
      bandLeftX = xOf(Number(it.low));
      bandRightX = xOf(Number(it.high));
      rowSvg.push(
        `<rect x="${bandLeftX.toFixed(1)}" y="${barY}" width="${Math.max(20, bandRightX - bandLeftX).toFixed(1)}" height="${barH}" rx="${barH / 2}" fill="url(#${gradId})" />`
      );
    } else {
      rowSvg.push(
        `<path d="${hBarRightRounded(padX, barY, Math.max(16, curX - padX), barH, barH / 2)}" fill="url(#${gradId})" />`
      );
    }

    const sortedAnchors = anchors
      .slice(0, 6)
      .map((anc) => {
        const v = Number(anc.value ?? 0);
        const ax = xOf(v);
        const { name, valStr } = formatAnchorValueText(anc.label, anc.value, unit);
        const fullText = valStr ? `${name} ${valStr}` : name;
        const w = Math.ceil(measureTextPx(fullText, 11)) + 10;
        return { anc, v, ax, name, valStr, fullText, w, left: 0, cx: ax, row: 0 };
      })
      .sort((a, b) => a.ax - b.ax);

    const hasAnchorNearVal = sortedAnchors.some((a) => Math.abs(a.ax - curX) <= 10);
    if (!hasAnchorNearVal && !hasFloatingBand) {
      rowSvg.push(
        `<circle cx="${curX.toFixed(1)}" cy="${barMidY}" r="5" fill="#FFFFFF" filter="url(#pip-shadow)" />`
      );
    }

    if (sortedAnchors.length > 0) {
      const gap = 14;
      const totalSingleRowW =
        sortedAnchors.reduce((acc, a) => acc + a.w, 0) + gap * Math.max(0, sortedAnchors.length - 1);

      let rowsCount = 1;
      if (totalSingleRowW <= innerW) {
        packRow1D(sortedAnchors, padX, W - padX, gap);
        for (const a of sortedAnchors) a.row = 0;
      } else {
        const row0 = [];
        const row1 = [];
        sortedAnchors.forEach((a, idx) => {
          if (idx % 2 === 0) {
            a.row = 0;
            row0.push(a);
          } else {
            a.row = 1;
            row1.push(a);
          }
        });
        packRow1D(row0, padX, W - padX, 10);
        packRow1D(row1, padX, W - padX, 10);
        rowsCount = row1.length > 0 ? 2 : 1;
      }

      const lblY0 = barY + barH + 25;
      const lblY1 = lblY0 + 18;

      // 1) Whisper-thin clean leader stems (minimalist, zero heavy boxes!)
      for (const a of sortedAnchors) {
        const targetY = (a.row === 0 ? lblY0 : lblY1) - 11;
        const startY = barY + barH + 2;
        if (Math.abs(a.cx - a.ax) <= 3) {
          rowSvg.push(
            `<line x1="${a.ax.toFixed(1)}" y1="${startY.toFixed(1)}" x2="${a.ax.toFixed(1)}" y2="${targetY.toFixed(1)}" stroke="#CBD5E1" stroke-width="1.15" />`
          );
        } else {
          const yMid = a.row === 0 ? barY + barH + 8 : barY + barH + 10;
          rowSvg.push(
            `<path d="M ${a.ax.toFixed(1)} ${startY.toFixed(1)} C ${a.ax.toFixed(1)} ${yMid.toFixed(1)}, ${a.cx.toFixed(1)} ${yMid.toFixed(1)}, ${a.cx.toFixed(1)} ${targetY.toFixed(1)}" fill="none" stroke="#CBD5E1" stroke-width="1.15" />`
          );
        }
      }

      // 2) Larger, tactile pure-white Apple dots (r=5.0, soft shadow, ZERO bullseye rings!)
      for (const a of sortedAnchors) {
        const inBand = a.ax >= bandLeftX - 2 && a.ax <= bandRightX + 2;
        if (inBand) {
          rowSvg.push(
            `<circle cx="${a.ax.toFixed(1)}" cy="${barMidY}" r="5" fill="#FFFFFF" filter="url(#pip-shadow)" />`
          );
        } else {
          rowSvg.push(
            `<circle cx="${a.ax.toFixed(1)}" cy="${barMidY}" r="4.8" fill="#64748B" stroke="#FFFFFF" stroke-width="2" />`
          );
        }
      }

      // 3) Clean borderless typography with white halo (matches all other charts!)
      for (const a of sortedAnchors) {
        const ty = a.row === 0 ? lblY0 : lblY1;
        const valColor = isHighlight ? pal.text : "#334155";
        const tspanContent = a.valStr
          ? `<tspan fill="#64748B" font-weight="500">${escXml(a.name)}</tspan><tspan fill="${valColor}" font-weight="700"> ${escXml(a.valStr)}</tspan>`
          : `<tspan fill="#475569" font-weight="600">${escXml(a.name)}</tspan>`;
        rowSvg.push(
          `<text x="${(a.left + a.w / 2).toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" ${HALO_ATTR} font-size="11" font-family="${FONT_STACK}">${tspanContent}</text>`
        );
      }

      cursorY = (rowsCount > 1 ? lblY1 : lblY0) + 18;
    } else {
      cursorY = barY + barH + 22;
    }

    if (i < items.length - 1) {
      rowSvg.push(
        `<line x1="${padX}" y1="${cursorY - 6}" x2="${W - padX}" y2="${cursorY - 6}" stroke="#F8FAFC" stroke-width="1" />`
      );
      cursorY += 8;
    }
  }

  // Unified faint vertical dotted gridlines behind rows when rows share a scale
  if (sharedRangeScale && items.length > 0) {
    const axisLo = rowBounds[0].lo;
    const axisHi = rowBounds[0].hi;
    const scaleY = cursorY + 2;
    for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
      const gx = padX + trackPad + (innerW - trackPad * 2) * frac;
      const tickVal = Math.round(axisLo + (axisHi - axisLo) * frac);
      const align = frac === 0 ? "start" : frac === 1 ? "end" : "middle";
      const lblX = frac === 0 ? padX : frac === 1 ? W - padX : gx;
      if (frac > 0 && frac < 1) {
        gridSvg.push(
          `<line x1="${gx.toFixed(1)}" y1="${gridTopY}" x2="${gx.toFixed(1)}" y2="${scaleY - 4}" stroke="#F1F5F9" stroke-width="1" stroke-dasharray="3 3" />`
        );
      }
      rowSvg.push(
        `<text x="${lblX.toFixed(1)}" y="${scaleY + 12}" text-anchor="${align}" font-size="10.5" fill="#94A3B8" font-family="${FONT_STACK}">${escXml(`${formatNumberStr(tickVal)}${unit}`)}</text>`
      );
    }
    rowSvg.push(
      `<line x1="${padX}" y1="${scaleY - 4}" x2="${W - padX}" y2="${scaleY - 4}" stroke="#E2E8F0" stroke-width="1" />`
    );
    cursorY = scaleY + 20;
  }

  return wrapChartSvg(W, cursorY + 12, svgParts.join("") + gridSvg.join("") + rowSvg.join(""));
}

function detectAutoBarMode(items) {
  const hasNeg = items.some((it) => Number(it.value ?? 0) < 0);
  if (hasNeg) return "diverging";
  const hasCompare = items.some((it) => it.compareValue != null);
  if (hasCompare) return "grouped";
  const hasRange = items.some(
    (it) =>
      (Array.isArray(it.anchors) && it.anchors.length > 0) ||
      (it.low != null && it.high != null) ||
      (it.min != null && it.max != null && it.max > it.min)
  );
  if (hasRange) return "range";
  const maxLblPx = Math.max(...items.map((it) => measureTextPx(it.label, 12)));
  const hasLongNotes = items.some((it) => it.note && measureTextPx(it.note, 10.5) > 96);
  if (items.length >= 2 && items.length <= 6 && maxLblPx <= 112 && !hasLongNotes) {
    return "vertical";
  }
  return "horizontal";
}

export function renderRangeBarsSvg({
  title,
  subtitle,
  mode = "auto",
  unit = "",
  theme = null,
  items = [],
  reference = null,
  seriesLabels = null,
}) {
  const W = 760;
  const padX = 28;
  const cleanItems = (Array.isArray(items) ? items : []).filter((x) => x && x.label).slice(0, 10);
  if (cleanItems.length === 0) {
    return wrapChartSvg(W, 80, `<text x="${padX}" y="45" font-size="13" fill="#64748B" font-family="${FONT_STACK}">No data items</text>`);
  }

  let m = String(mode || "auto").toLowerCase();
  if (m === "auto" || m === "bullet") {
    m = detectAutoBarMode(cleanItems);
  }
  if (m === "compare" || m === "horizontal") {
    return renderHorizontalBars({ W, padX, title, subtitle, unit, items: cleanItems, reference, theme });
  }
  if (m === "vertical") {
    return renderVerticalBars({ W, padX, title, subtitle, unit, items: cleanItems, reference, theme });
  }
  if (m === "grouped") {
    return renderGroupedBars({ W, padX, title, subtitle, unit, items: cleanItems, seriesLabels, theme });
  }
  if (m === "diverging") {
    return renderDivergingBars({ W, padX, title, subtitle, unit, items: cleanItems, reference, theme });
  }

  const useCompactFloating =
    cleanItems.every((it) => it.low != null && it.high != null && (!Array.isArray(it.anchors) || it.anchors.length === 0));
  if (useCompactFloating) {
    return renderCompactFloatingRange({ W, padX, title, subtitle, unit, items: cleanItems, theme });
  }
  return renderWaterlineRange({ W, padX, title, subtitle, unit, items: cleanItems, theme });
}

export function writeSvgAsset(mediaDir, prefix, svgText) {
  fs.mkdirSync(mediaDir, { recursive: true });
  const hash = crypto.createHash("sha256").update(svgText).digest("hex").slice(0, 16);
  const filePath = path.join(mediaDir, `${prefix}_${hash}.svg`);
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, svgText, "utf8");
  }
  return {
    filePath,
    fileUrl: pathToFileURL(filePath).href,
  };
}

// ============================================================================
// Autonomous Bespoke SVG Diagram Sanitizer, Font Enforcer & XML Validator
// Replaces rigid swimlane templates so every diagram matches its real info topology.
// ============================================================================
export async function finalizeBespokeDiagramSvg(rawSvg) {
  if (typeof rawSvg !== "string" || !rawSvg.trim()) {
    return { ok: false, error: "svg 参数不能为空，请传入完整的 <svg ...>...</svg> 源码。" };
  }

  let s = rawSvg.trim();
  // Strip accidental markdown code fences
  s = s.replace(/^```(?:svg|xml|html)?\s*/i, "").replace(/\s*```$/i, "").trim();

  const openIdx = s.search(/<svg\b/i);
  const closeIdx = s.toLowerCase().lastIndexOf("</svg>");
  if (openIdx < 0 || closeIdx < 0 || closeIdx <= openIdx) {
    return { ok: false, error: "未检测到完整的 <svg ...>...</svg> 根节点。" };
  }
  s = s.slice(openIdx, closeIdx + 6);

  // Strip dangerous / non-portable elements and handlers
  s = s
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/<(iframe|object|embed)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*')/gi, "")
    .replace(/\s(?:xlink:)?href\s*=\s*(?:"\s*(?:javascript:|https?:|data:text\/html)[^"]*"|'\s*(?:javascript:|https?:|data:text\/html)[^']*')/gi, "");

  // Auto-escape bare '&' in text/attributes (e.g. "AC & AP" -> "AC &amp; AP") while keeping valid entities
  s = s.replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, "&amp;");

  // Parse root <svg ...> opening tag
  const tagEnd = s.indexOf(">");
  if (tagEnd < 0) {
    return { ok: false, error: "<svg> 起始标签未闭合。" };
  }
  let openTag = s.slice(0, tagEnd + 1);
  let inner = s.slice(tagEnd + 1, s.length - 6);

  if (!/\bxmlns\s*=/i.test(openTag)) {
    openTag = openTag.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  // Resolve viewBox & normalize display dimensions for crisp chat rendering
  const vbMatch = openTag.match(/\bviewBox\s*=\s*["']\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i);
  const wMatch = openTag.match(/\bwidth\s*=\s*["']\s*([\d.]+)(?:px)?\s*["']/i);
  const hMatch = openTag.match(/\bheight\s*=\s*["']\s*([\d.]+)(?:px)?\s*["']/i);

  let vbX = 0;
  let vbY = 0;
  let vbW = wMatch ? Number(wMatch[1]) : 760;
  let vbH = hMatch ? Number(hMatch[1]) : 440;

  if (vbMatch) {
    vbX = Number(vbMatch[1]) || 0;
    vbY = Number(vbMatch[2]) || 0;
    vbW = Number(vbMatch[3]) || vbW;
    vbH = Number(vbMatch[4]) || vbH;
  } else {
    if (!Number.isFinite(vbW) || vbW < 120) vbW = 760;
    if (!Number.isFinite(vbH) || vbH < 80) vbH = 440;
    openTag = openTag.replace(/>$/, ` viewBox="0 0 ${vbW} ${vbH}">`);
  }

  if (!Number.isFinite(vbW) || vbW < 100 || !Number.isFinite(vbH) || vbH < 60) {
    return { ok: false, error: `viewBox 尺寸异常（${vbW}×${vbH}），请提供合理的正数宽高（建议宽 680–800）。` };
  }

  const dispW = Math.max(580, Math.min(820, Math.round(vbW)));
  const dispH = Math.max(120, Math.round((dispW * vbH) / vbW));

  if (/\bwidth\s*=/i.test(openTag)) {
    openTag = openTag.replace(/\bwidth\s*=\s*["'][^"']*["']/i, `width="${dispW}"`);
  } else {
    openTag = openTag.replace(/>$/, ` width="${dispW}">`);
  }
  if (/\bheight\s*=/i.test(openTag)) {
    openTag = openTag.replace(/\bheight\s*=\s*["'][^"']*["']/i, `height="${dispH}"`);
  } else {
    openTag = openTag.replace(/>$/, ` height="${dispH}">`);
  }

  // Inject clean unified sans-serif CJK typography so text never falls back to default serif fonts
  const fontStyle = `<style>text, tspan { font-family: ${FONT_STACK}; }</style>`;

  // Ensure opaque crisp white backdrop if the author did not draw a full-canvas background rect
  const hasFullBg =
    /<rect\b[^>]*\bwidth\s*=\s*["'](?:100%|[\d.]+)["'][^>]*\bfill\s*=\s*["'](?:#(?:fff|ffffff|f8fafc|fafbfc|fcfcfd|fefefe)|white)["']/i.test(
      inner.slice(0, 1200)
    ) ||
    /<rect\b[^>]*\bfill\s*=\s*["'](?:#(?:fff|ffffff|f8fafc|fafbfc|fcfcfd|fefefe)|white)["'][^>]*\bwidth\s*=\s*["'](?:100%|[\d.]+)["']/i.test(
      inner.slice(0, 1200)
    );
  const bgRect = hasFullBg
    ? ""
    : `<rect x="${vbX}" y="${vbY}" width="${vbW}" height="${vbH}" rx="12" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1" />`;

  const finalSvg = `${openTag}${fontStyle}${bgRect}${inner}</svg>`;

  // Verify strict XML well-formedness + text/box/ray geometric collision gate (~35ms)
  try {
    const child = execFileAsync("py", ["-3", SVG_LINT_SCRIPT], {
      timeout: 3500,
      maxBuffer: 256 * 1024,
      env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" },
    });
    child.child.stdin.end(finalSvg, "utf8");
    await child;
  } catch (err) {
    const code = err?.code;
    const out = String(err?.stdout || err?.stderr || err?.message || "").trim();
    if (code === 2 || /XML_ERROR|ParseError|not well-formed|mismatched tag/i.test(out)) {
      return {
        ok: false,
        error: `SVG XML 语法校验未通过，请修正标签闭合或属性引号后重试：${out.slice(0, 260)}`,
      };
    }
    if (code === 3 && out) {
      return {
        ok: false,
        error: `SVG 排版几何自检发现遮挡或溢出，请微调坐标、缩短标签或放宽留白后重试：\n${out}`,
      };
    }
    if (code !== "ENOENT") {
      console.error(`[agy-inline-cards] svg_lint unexpected error (code=${code}):`, out.slice(0, 300));
    }
    // If python binary itself is unavailable, allow graceful fallback
  }

  return { ok: true, svg: finalSvg, width: dispW, height: dispH };
}
