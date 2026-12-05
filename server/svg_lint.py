import math
import re
import sys
import xml.etree.ElementTree as ET


def estimate_width(text: str, fs: float) -> float:
    w = 0.0
    for ch in text:
        o = ord(ch)
        if 0x4E00 <= o <= 0x9FFF or 0x3000 <= o <= 0x303F or 0xFF00 <= o <= 0xFFEF:
            w += fs * 1.02
        elif ch in "·•|!ilI1.,:;'()[]{} ":
            w += fs * 0.36
        elif ch.isupper():
            w += fs * 0.68
        else:
            w += fs * 0.56
    return w


def seg_intersects_box(x1, y1, x2, y2, bx0, by0, bx1, by1) -> bool:
    dx, dy = x2 - x1, y2 - y1
    p = [-dx, dx, -dy, dy]
    q = [x1 - bx0, bx1 - x1, y1 - by0, by1 - y1]
    u1, u2 = 0.0, 1.0
    for pi, qi in zip(p, q):
        if abs(pi) < 1e-9:
            if qi < 0:
                return False
        else:
            t = qi / pi
            if pi < 0:
                if t > u2:
                    return False
                if t > u1:
                    u1 = t
            else:
                if t < u1:
                    return False
                if t < u2:
                    u2 = t
    return u1 <= u2


def parse_translate(el) -> tuple[float, float]:
    tf = el.attrib.get("transform", "")
    if not tf:
        return 0.0, 0.0
    m = re.search(r"translate\(\s*([-\d.]+)(?:[\s,]+([-\d.]+))?\s*\)", tf)
    if not m:
        return 0.0, 0.0
    return float(m.group(1)), float(m.group(2) or 0.0)


def parse_float(val: str, default: float) -> float:
    if not val:
        return default
    try:
        return float(re.sub(r"px$", "", val.strip()))
    except ValueError:
        return default


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    raw = sys.stdin.buffer.read().decode("utf-8", errors="strict")
    try:
        root = ET.fromstring(raw)
    except ET.ParseError as e:
        print(f"XML_ERROR: {e}")
        sys.exit(2)

    vb_str = (root.attrib.get("viewBox") or "").strip()
    vb_vals = [float(v) for v in re.split(r"[\s,]+", vb_str) if v] if vb_str else [0.0, 0.0, 760.0, 440.0]
    if len(vb_vals) != 4:
        vb_vals = [0.0, 0.0, 760.0, 440.0]
    vbX, vbY, vbW, vbH = vb_vals

    texts = []
    rays = []
    boxes = []
    opaque_rects = []
    order_seq = 0

    def walk(el, ox=0.0, oy=0.0, inh_fs=12.0, inh_anchor="start", in_defs=False):
        nonlocal order_seq
        tag = el.tag.split("}")[-1]
        if tag in ("defs", "style", "title", "desc", "metadata"):
            return
        order_seq += 1
        my_order = order_seq
        tx, ty = parse_translate(el)
        cx, cy = ox + tx, oy + ty

        fs_raw = el.attrib.get("font-size", "")
        fs = parse_float(fs_raw, inh_fs) if fs_raw else inh_fs
        anchor = el.attrib.get("text-anchor", inh_anchor)

        if tag == "text":
            txt = "".join(el.itertext()).strip()
            if txt and "x" in el.attrib and "y" in el.attrib:
                try:
                    x = float(el.attrib["x"]) + cx
                    y = float(el.attrib["y"]) + cy
                    w = estimate_width(txt, fs)
                    if anchor == "middle":
                        x0, x1 = x - w / 2.0, x + w / 2.0
                    elif anchor == "end":
                        x0, x1 = x - w, x
                    else:
                        x0, x1 = x, x + w
                    y0, y1 = y - fs * 0.85, y + fs * 0.22
                    has_halo = "stroke" in el.attrib.get("paint-order", "") or "halo" in el.attrib.get("class", "")
                    texts.append((txt, x0, y0, x1, y1, fs, has_halo, my_order))
                except ValueError:
                    pass
        elif tag == "line":
            try:
                x1 = float(el.attrib.get("x1", 0)) + cx
                y1 = float(el.attrib.get("y1", 0)) + cy
                x2 = float(el.attrib.get("x2", 0)) + cx
                y2 = float(el.attrib.get("y2", 0)) + cy
                seg_len = math.hypot(x2 - x1, y2 - y1)
                sw = parse_float(el.attrib.get("stroke-width", ""), 1.2)
                op = parse_float(el.attrib.get("opacity", ""), 1.0) * parse_float(el.attrib.get("stroke-opacity", ""), 1.0)
                has_dash = bool((el.attrib.get("stroke-dasharray") or "").strip())
                has_marker = bool(el.attrib.get("marker-end") or el.attrib.get("marker-start"))
                # Skip long subtle horizontal/vertical grid dividers & structural dashed lifelines/centerlines
                is_bg_guide = (
                    op <= 0.45
                    or (has_dash and not has_marker and seg_len >= 200.0 and sw <= 1.6)
                    or (abs(x2 - x1) >= vbW * 0.65)
                    or (abs(y2 - y1) >= vbH * 0.78)
                )
                if not is_bg_guide:
                    rays.append((x1, y1, x2, y2, my_order))
            except ValueError:
                pass
        elif tag == "polyline":
            pts = [float(v) for v in re.split(r"[\s,]+", el.attrib.get("points", "").strip()) if v]
            for i in range(0, len(pts) - 2, 2):
                rays.append((pts[i] + cx, pts[i + 1] + cy, pts[i + 2] + cx, pts[i + 3] + cy, my_order))
        elif tag == "rect":
            if all(k in el.attrib for k in ("x", "y", "width", "height")):
                try:
                    rx = float(el.attrib["x"]) + cx
                    ry = float(el.attrib["y"]) + cy
                    rw = float(el.attrib["width"])
                    rh = float(el.attrib["height"])
                    fill = (el.attrib.get("fill") or "").strip().lower()
                    fop = parse_float(el.attrib.get("fill-opacity", ""), 1.0) * parse_float(el.attrib.get("opacity", ""), 1.0)
                    if rw < vbW * 0.90 and rh >= 18:
                        boxes.append((rx, ry, rx + rw, ry + rh, rw * rh))
                    if rw < vbW * 0.90 and rh >= 12 and fill not in ("", "none", "transparent") and fop >= 0.7:
                        opaque_rects.append((rx, ry, rx + rw, ry + rh, my_order))
                except ValueError:
                    pass

        for ch in el:
            walk(ch, cx, cy, fs, anchor, in_defs)

    walk(root)

    issues = []

    # 1. Text overflowing viewBox
    for txt, x0, y0, x1, y1, fs, _, _ in texts:
        if x0 < vbX - 2 or x1 > vbX + vbW + 2 or y0 < vbY - 2 or y1 > vbY + vbH + 2:
            issues.append(f"画布越界: 「{txt[:22]}」超出 viewBox({vbW:.0f}×{vbH:.0f}) 边界")

    # 2. Text overflowing its tightest enclosing card/box (if text center is inside a card/pill)
    for txt, x0, y0, x1, y1, fs, _, _ in texts:
        if len(txt) <= 2:
            continue
        mx, my = (x0 + x1) / 2.0, (y0 + y1) / 2.0
        enclosing = [b for b in boxes if b[0] <= mx <= b[2] and b[1] <= my <= b[3]]
        if enclosing:
            # Tightest enclosing box by area
            bx0, by0, bx1, by1, _ = min(enclosing, key=lambda b: b[4])
            # Ignore decorative tiny accent stripes or layer bands thinner than 22px
            if (bx1 - bx0) >= 60 and (by1 - by0) >= 22:
                if x0 < bx0 - 4 or x1 > bx1 + 4:
                    issues.append(
                        f"框内溢出: 「{txt[:24]}」估算宽 {(x1 - x0):.0f}px 超出所在框 [{bx0:.0f}..{bx1:.0f}] (宽 {(bx1 - bx0):.0f}px)"
                    )

    # 3. Text-vs-Text overlap
    for i in range(len(texts)):
        t1, ax0, ay0, ax1, ay1, _, _, _ = texts[i]
        for j in range(i + 1, len(texts)):
            t2, bx0, by0, bx1, by1, _, _, _ = texts[j]
            ox = min(ax1, bx1) - max(ax0, bx0)
            oy = min(ay1, by1) - max(ay0, by0)
            if ox > 4.0 and oy > 3.0:
                issues.append(f"文字重叠: 「{t1[:16]}」与「{t2[:16]}」相交 ({ox:.0f}×{oy:.0f}px)")

    # 4. Ray/line cutting directly through unprotected text (respecting painter's order masking rects)
    for txt, x0, y0, x1, y1, fs, has_halo, t_ord in texts:
        if len(txt) <= 1 or has_halo:
            continue
        mx, my = (x0 + x1) / 2.0, (y0 + y1) / 2.0
        for rx1, ry1, rx2, ry2, r_ord in rays:
            if not seg_intersects_box(rx1, ry1, rx2, ry2, x0 + 2, y0 + 2, x1 - 2, y1 - 2):
                continue
            # If an opaque filled rect/pill is painted AFTER the line and BEFORE the text, the line is cleanly masked
            masked = any(
                r_ord < p_ord < t_ord and px0 <= mx <= px1 and py0 <= my <= py1
                for px0, py0, px1, py1, p_ord in opaque_rects
            )
            if masked:
                continue
            issues.append(f"线条穿字: 线段({rx1:.0f},{ry1:.0f})->({rx2:.0f},{ry2:.0f})穿过「{txt[:18]}」")
            break

    if issues:
        for line in issues[:6]:
            print(line)
        sys.exit(3)
    print(f"OK texts={len(texts)} rays={len(rays)}")


if __name__ == "__main__":
    main()
