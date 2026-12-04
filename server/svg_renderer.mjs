import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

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
// Clean Multi-Anchor Price Waterline & Horizontal Bar Comparison SVG
// Visible on-track anchor nodes, monotonic non-crossing pill callouts (zero
// line-over-text obstruction), and crisp shared scale ruler.
// ============================================================================
function formatNumberStr(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return String(n ?? "");
  if (Math.abs(num) >= 1000 && Number.isInteger(num)) {
    return num.toLocaleString("en-US");
  }
  return String(num);
}

function formatAnchorValueText(label, rawVal, unit) {
  const numStr = formatNumberStr(rawVal);
  const plainStr = String(rawVal);
  const lbl = String(label || "").trim();
  // Avoid duplicating number when caller already embedded it inside label
  if (lbl.includes(numStr) || (plainStr.length >= 3 && lbl.includes(plainStr))) {
    return { name: lbl, valStr: "" };
  }
  return { name: lbl, valStr: `${numStr}${unit}` };
}

function packRow1D(pills, minX, maxX, gap) {
  const n = pills.length;
  if (n === 0) return;
  for (const p of pills) {
    p.left = Math.max(minX, Math.min(maxX - p.w, p.ax - p.w / 2));
  }
  // Pass 1: push left-to-right to clear overlaps
  for (let i = 1; i < n; i++) {
    const prevRight = pills[i - 1].left + pills[i - 1].w + gap;
    if (pills[i].left < prevRight) {
      pills[i].left = prevRight;
    }
  }
  // Pass 2: clamp right boundary & pull right-to-left
  const overRight = pills[n - 1].left + pills[n - 1].w - maxX;
  if (overRight > 0) {
    pills[n - 1].left = Math.max(minX, maxX - pills[n - 1].w);
    for (let i = n - 2; i >= 0; i--) {
      const maxLeft = pills[i + 1].left - gap - pills[i].w;
      if (pills[i].left > maxLeft) {
        pills[i].left = maxLeft;
      }
    }
  }
  // Pass 3: enforce left boundary safety
  if (pills[0].left < minX) {
    pills[0].left = minX;
    for (let i = 1; i < n; i++) {
      const prevRight = pills[i - 1].left + pills[i - 1].w + gap;
      if (pills[i].left < prevRight) {
        pills[i].left = prevRight;
      }
    }
  }
  for (const p of pills) {
    p.cx = p.left + p.w / 2;
  }
}

export function renderRangeBarsSvg({ title, subtitle, mode = "range", unit = "", items = [] }) {
  const W = 760;
  const padX = 28;
  const innerW = W - padX * 2;
  const cleanItems = (Array.isArray(items) ? items : []).filter((x) => x && x.label).slice(0, 10);

  let cursorY = 24;
  const svgParts = [];

  if (title) {
    svgParts.push(
      `<text x="${padX}" y="${cursorY + 17}" font-size="17" font-weight="700" fill="#0F172A" font-family="${FONT_STACK}">${escXml(title)}</text>`
    );
    cursorY += 24;
  }
  if (subtitle) {
    svgParts.push(
      `<text x="${padX}" y="${cursorY + 13}" font-size="12" font-weight="400" fill="#64748B" font-family="${FONT_STACK}">${escXml(subtitle)}</text>`
    );
    cursorY += 20;
  }
  if (title || subtitle) cursorY += 12;

  const rawMax = Math.max(
    1,
    ...cleanItems.map((it) => Number(it.max ?? it.value ?? 0))
  );
  const mag = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const niceMax = Math.ceil(rawMax / (mag / 2)) * (mag / 2);
  const globalMax = mode === "compare" ? Math.max(rawMax, niceMax) : rawMax;

  // Detect whether all range rows share the same [lo, hi] axis (for shared bottom scale ruler)
  const rowBounds = cleanItems.map((it) => {
    const val = Number(it.value ?? 0);
    const anchors = Array.isArray(it.anchors) ? it.anchors : [];
    const allVals = [val, ...anchors.map((a) => Number(a.value ?? 0))];
    if (it.min != null) allVals.push(Number(it.min));
    if (it.max != null) allVals.push(Number(it.max));
    return { lo: Math.min(...allVals), hi: Math.max(...allVals) };
  });
  const sharedRangeScale =
    mode === "range" &&
    rowBounds.length >= 2 &&
    rowBounds.every((b) => b.lo === rowBounds[0].lo && b.hi === rowBounds[0].hi) &&
    rowBounds[0].hi > rowBounds[0].lo;

  for (let i = 0; i < cleanItems.length; i++) {
    const it = cleanItems[i];
    const pal = pickTone(it.tone, i);
    const val = Number(it.value ?? 0);
    const valLabel = it.valueText || `${formatNumberStr(val)}${unit}`;

    svgParts.push(
      `<text x="${padX}" y="${cursorY + 14}" font-size="13.5" font-weight="700" fill="#0F172A" font-family="${FONT_STACK}">${escXml(it.label)}</text>`
    );
    svgParts.push(
      `<text x="${W - padX}" y="${cursorY + 14}" text-anchor="end" font-size="13.5" font-weight="700" fill="${pal.accent}" font-family="${FONT_STACK}">${escXml(valLabel)}</text>`
    );
    if (it.note) {
      const noteLines = wrapText(it.note, innerW, 11.5, 2);
      for (const ln of noteLines) {
        svgParts.push(
          `<text x="${padX}" y="${cursorY + 32}" font-size="11.5" fill="#64748B" font-family="${FONT_STACK}">${escXml(ln)}</text>`
        );
        cursorY += 16;
      }
      cursorY += 5;
    }

    const barY = cursorY + 22;

    if (mode === "range") {
      const barH = 10;
      const barMidY = barY + barH / 2;
      const anchors = Array.isArray(it.anchors) ? it.anchors : [];
      const { lo, hi } = rowBounds[i];
      const span = Math.max(hi - lo, 1);
      const trackPad = 10;
      const xOf = (v) =>
        padX + trackPad + Math.max(0, Math.min(1, (v - lo) / span)) * (innerW - trackPad * 2);

      // Base track + crisp subtle quarter ticks strictly inside the track
      svgParts.push(
        `<rect x="${padX}" y="${barY}" width="${innerW}" height="${barH}" rx="5" fill="#E2E8F0" />`
      );
      for (const frac of [0.25, 0.5, 0.75]) {
        const tx = padX + trackPad + (innerW - trackPad * 2) * frac;
        svgParts.push(
          `<line x1="${tx.toFixed(1)}" y1="${barY + 2}" x2="${tx.toFixed(1)}" y2="${barY + barH - 2}" stroke="#CBD5E1" stroke-width="1" />`
        );
      }

      const curX = xOf(val);
      // Filled waterline up to focal value
      svgParts.push(
        `<rect x="${padX}" y="${barY}" width="${Math.max(12, curX - padX).toFixed(1)}" height="${barH}" rx="5" fill="${pal.accent}" opacity="0.86" />`
      );

      // Prepare sorted anchors + check if focal value already coincides with an anchor
      const sortedAnchors = anchors
        .slice(0, 6)
        .map((anc) => {
          const v = Number(anc.value ?? 0);
          const ax = xOf(v);
          const { name, valStr } = formatAnchorValueText(anc.label, anc.value, unit);
          const fullText = valStr ? `${name} ${valStr}` : name;
          const w = Math.ceil(measureTextPx(fullText, 10.6)) + 16;
          return { anc, v, ax, name, valStr, fullText, w, left: 0, cx: ax, row: 0 };
        })
        .sort((a, b) => a.ax - b.ax);

      const hasAnchorNearVal = sortedAnchors.some((a) => Math.abs(a.ax - curX) <= 8);

      // Draw subtle focal ring at `value` ONLY if not colliding with an explicit anchor node
      if (!hasAnchorNearVal) {
        svgParts.push(
          `<circle cx="${curX.toFixed(1)}" cy="${barMidY}" r="5" fill="${pal.accent}" stroke="#FFFFFF" stroke-width="2" />` +
            `<circle cx="${curX.toFixed(1)}" cy="${barMidY}" r="1.8" fill="#FFFFFF" />`
        );
      }

      if (sortedAnchors.length > 0) {
        const pillH = 22;
        const gap = 10;
        const totalSingleRowW =
          sortedAnchors.reduce((acc, a) => acc + a.w, 0) + gap * Math.max(0, sortedAnchors.length - 1);

        let rowsCount = 1;
        if (totalSingleRowW <= innerW) {
          // Optimal: single horizontal non-overlapping row -> monotonic S-curves NEVER cross each other or any text!
          packRow1D(sortedAnchors, padX, W - padX, gap);
          for (const a of sortedAnchors) a.row = 0;
        } else {
          // Dense 5-6 long labels fallback: split alternating into 2 packed rows, leaders drawn strictly behind opaque pills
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
          packRow1D(row0, padX, W - padX, 8);
          packRow1D(row1, padX, W - padX, 8);
          rowsCount = row1.length > 0 ? 2 : 1;
        }

        const pillY0 = barY + barH + 20;
        const pillY1 = pillY0 + pillH + 8;

        // 1) Draw ALL smooth leader connectors FIRST (strictly behind pills -> zero line-over-text!)
        const leaderSvg = [];
        for (const a of sortedAnchors) {
          const targetY = a.row === 0 ? pillY0 : pillY1;
          const startY = barMidY + 5;
          const isInsideFill = a.ax <= curX + 2;
          const strokeCol = isInsideFill ? pal.accent : "#94A3B8";
          const dx = Math.abs(a.cx - a.ax);
          if (dx <= 2.5) {
            leaderSvg.push(
              `<line x1="${a.ax.toFixed(1)}" y1="${startY.toFixed(1)}" x2="${a.ax.toFixed(1)}" y2="${targetY.toFixed(1)}" stroke="${strokeCol}" stroke-opacity="0.65" stroke-width="1.25" />`
            );
          } else {
            const yMid = a.row === 0 ? barY + barH + 11 : barY + barH + 14;
            leaderSvg.push(
              `<path d="M ${a.ax.toFixed(1)} ${startY.toFixed(1)} C ${a.ax.toFixed(1)} ${yMid.toFixed(1)}, ${a.cx.toFixed(1)} ${yMid.toFixed(1)}, ${a.cx.toFixed(1)} ${targetY.toFixed(1)}" fill="none" stroke="${strokeCol}" stroke-opacity="0.65" stroke-width="1.25" />`
            );
          }
        }
        svgParts.push(leaderSvg.join(""));

        // 2) Draw ALL crisp visible anchor node markers RIGHT ON THE TRACK BAR
        for (const a of sortedAnchors) {
          const isInsideFill = a.ax <= curX + 2;
          const isFocal = Math.abs(a.ax - curX) <= 8;
          const nodeStroke = isInsideFill ? pal.accent : "#475569";
          const rOuter = isFocal ? 5.2 : 4.0;
          const rInner = isFocal ? 1.9 : 1.4;
          svgParts.push(
            `<circle cx="${a.ax.toFixed(1)}" cy="${barMidY}" r="${rOuter}" fill="#FFFFFF" stroke="${nodeStroke}" stroke-width="2" />` +
              `<circle cx="${a.ax.toFixed(1)}" cy="${barMidY}" r="${rInner}" fill="${nodeStroke}" />`
          );
        }

        // 3) Draw ALL opaque rounded pill labels ON TOP
        for (const a of sortedAnchors) {
          const py = a.row === 0 ? pillY0 : pillY1;
          const isInsideFill = a.ax <= curX + 2;
          const pillBorder = isInsideFill ? pal.laneBorder : "#CBD5E1";
          const pillFill = isInsideFill ? "#FFFFFF" : "#F8FAFC";
          const valColor = isInsideFill ? pal.accent : "#0F172A";
          const textX = a.left + a.w / 2;
          const textY = py + 14.5;
          const tspanContent = a.valStr
            ? `<tspan fill="#334155" font-weight="500">${escXml(a.name)}</tspan><tspan fill="${valColor}" font-weight="700"> ${escXml(a.valStr)}</tspan>`
            : `<tspan fill="#334155" font-weight="600">${escXml(a.name)}</tspan>`;
          svgParts.push(
            `<rect x="${a.left.toFixed(1)}" y="${py.toFixed(1)}" width="${a.w}" height="${pillH}" rx="6" fill="${pillFill}" stroke="${pillBorder}" stroke-width="1" />` +
              `<text x="${textX.toFixed(1)}" y="${textY.toFixed(1)}" text-anchor="middle" font-size="10.6" font-family="${FONT_STACK}">${tspanContent}</text>`
          );
        }

        cursorY = (rowsCount > 1 ? pillY1 : pillY0) + pillH + 16;
      } else {
        cursorY = barY + barH + 22;
      }
    } else {
      const barH = 16;
      const pct = Math.max(0.02, Math.min(1, val / globalMax));
      const barW = Math.max(10, innerW * pct);
      svgParts.push(
        `<rect x="${padX}" y="${barY}" width="${innerW}" height="${barH}" rx="8" fill="#F1F5F9" />`
      );
      // Subtle 25/50/75% ticks strictly INSIDE the bar track (never crossing text above!)
      for (const frac of [0.25, 0.5, 0.75]) {
        const tx = padX + innerW * frac;
        svgParts.push(
          `<line x1="${tx.toFixed(1)}" y1="${barY + 2}" x2="${tx.toFixed(1)}" y2="${barY + barH - 2}" stroke="#E2E8F0" stroke-width="1" />`
        );
      }
      svgParts.push(
        `<rect x="${padX}" y="${barY}" width="${barW.toFixed(1)}" height="${barH}" rx="8" fill="${pal.accent}" opacity="0.88" />`
      );
      cursorY = barY + barH + 20;
    }

    if (i < cleanItems.length - 1) {
      svgParts.push(
        `<line x1="${padX}" y1="${cursorY - 5}" x2="${W - padX}" y2="${cursorY - 5}" stroke="#F1F5F9" stroke-width="1" />`
      );
      cursorY += 8;
    }
  }

  // Shared bottom numeric scale ruler (for compare mode AND shared-scale range mode)
  if ((mode === "compare" || sharedRangeScale) && cleanItems.length > 0) {
    const scaleY = cursorY + 4;
    const axisLo = mode === "compare" ? 0 : rowBounds[0].lo;
    const axisHi = mode === "compare" ? globalMax : rowBounds[0].hi;
    const trackPad = mode === "compare" ? 0 : 10;
    svgParts.push(
      `<line x1="${padX}" y1="${scaleY - 4}" x2="${W - padX}" y2="${scaleY - 4}" stroke="#E2E8F0" stroke-width="1" />`
    );
    for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
      const gx = padX + trackPad + (innerW - trackPad * 2) * frac;
      const tickVal = Math.round(axisLo + (axisHi - axisLo) * frac);
      const align = frac === 0 ? "start" : frac === 1 ? "end" : "middle";
      const lblX = frac === 0 ? padX : frac === 1 ? W - padX : gx;
      svgParts.push(
        `<line x1="${gx.toFixed(1)}" y1="${scaleY - 4}" x2="${gx.toFixed(1)}" y2="${scaleY}" stroke="#CBD5E1" stroke-width="1" />` +
          `<text x="${lblX.toFixed(1)}" y="${scaleY + 12}" text-anchor="${align}" font-size="10.5" fill="#94A3B8" font-family="${FONT_STACK}">${escXml(`${formatNumberStr(tickVal)}${unit}`)}</text>`
      );
    }
    cursorY = scaleY + 20;
  }

  const totalH = Math.ceil(cursorY + 14);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${totalH}" viewBox="0 0 ${W} ${totalH}">` +
    `<rect x="0" y="0" width="${W}" height="${totalH}" fill="#FFFFFF" />` +
    svgParts.join("") +
    `</svg>`
  );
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
