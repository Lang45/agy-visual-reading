import io
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageOps

MODEL_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models", "face_detection_yunet_2023mar.onnx")

_cv2 = None
_detector_cache = None


def get_cv2():
    global _cv2
    if _cv2 is None:
        import cv2
        _cv2 = cv2
    return _cv2


def get_detector(w, h):
    global _detector_cache
    if not os.path.exists(MODEL_PATH):
        return None
    cv2 = get_cv2()
    if _detector_cache is None:
        _detector_cache = cv2.FaceDetectorYN.create(MODEL_PATH, "", (w, h), 0.62, 0.3, 30)
    else:
        _detector_cache.setInputSize((w, h))
    return _detector_cache


def detect_faces(rgb_np):
    cv2 = get_cv2()
    h, w = rgb_np.shape[:2]
    max_dim = 900
    scale = 1.0
    if max(w, h) > max_dim:
        scale = max_dim / float(max(w, h))
        rw, rh = max(64, int(round(w * scale))), max(64, int(round(h * scale)))
        resized = cv2.resize(rgb_np, (rw, rh), interpolation=cv2.INTER_AREA)
    else:
        rw, rh = w, h
        resized = rgb_np

    bgr = cv2.cvtColor(resized, cv2.COLOR_RGB2BGR)
    det = get_detector(rw, rh)
    if det is None:
        return []
    _, raw_faces = det.detect(bgr)
    if raw_faces is None or len(raw_faces) == 0:
        return []

    faces = []
    inv = 1.0 / scale
    for f in raw_faces:
        fx, fy, fw, fh = float(f[0]) * inv, float(f[1]) * inv, float(f[2]) * inv, float(f[3]) * inv
        lex, ley = float(f[4]) * inv, float(f[5]) * inv
        rex, rey = float(f[6]) * inv, float(f[7]) * inv
        score = float(f[14])
        if fw >= 32 and fh >= 32 and score >= 0.62:
            faces.append({
                "x": fx, "y": fy, "w": fw, "h": fh,
                "area": fw * fh,
                "eye_cx": (lex + rex) * 0.5,
                "eye_cy": (ley + rey) * 0.5,
                "score": score,
            })
    faces.sort(key=lambda d: d["area"], reverse=True)
    return faces


def is_circle_cutout_on_white(rgb_np):
    h, w = rgb_np.shape[:2]
    if abs(w - h) > max(8, int(min(w, h) * 0.04)):
        return False
    c = max(8, min(20, int(min(w, h) * 0.05)))
    corners = [
        rgb_np[0:c, 0:c],
        rgb_np[0:c, w - c:w],
        rgb_np[h - c:h, 0:c],
        rgb_np[h - c:h, w - c:w],
    ]
    if not all(float(p.mean()) > 246.0 and float(p.std()) < 6.0 for p in corners):
        return False
    mid_patches = [
        rgb_np[h - c:h, w // 2 - c:w // 2 + c],
        rgb_np[h // 2 - c:h // 2 + c, 0:c],
        rgb_np[h // 2 - c:h // 2 + c, w - c:w],
    ]
    return sum(1 for p in mid_patches if float(p.mean()) < 235.0) >= 1


def is_monochrome_art(rgb_np):
    im_s = Image.fromarray(rgb_np).resize((96, 96), Image.Resampling.BILINEAR)
    small = np.array(im_s, dtype=np.int16)
    diff = np.max(small, axis=2) - np.min(small, axis=2)
    return float(np.mean(diff < 12)) > 0.88


def prepare_portrait_natural(im, rgb_np, strict):
    sw, sh = im.size
    ratio_src = sw / float(max(sh, 1))

    if min(sw, sh) < 180 or sw * sh < 48000:
        sys.exit(2)

    if strict:
        if is_circle_cutout_on_white(rgb_np):
            sys.exit(3)
        if is_monochrome_art(rgb_np):
            sys.exit(3)

    faces = detect_faces(rgb_np)

    # Reject multi-person group/podcast photos in strict mode
    if strict and len(faces) >= 2 and faces[1]["area"] >= faces[0]["area"] * 0.42:
        sys.exit(4)

    if len(faces) >= 1:
        f = faces[0]
        fx, fy, fw, fh = f["x"], f["y"], f["w"], f["h"]
        # Reject photos where the face itself is already sliced off at the edge (e.g. Varun / Nick Fox banners)
        edge_tol = max(6.0, sw * 0.015) if ratio_src > 1.32 else 2.0
        if fx < edge_tol or (fx + fw) > (sw - edge_tol) or fy < -fh * 0.08:
            sys.exit(4)

        if fh < 42:
            sys.exit(4)

        # Case 1: Clean, well-composed portrait/square/4:3 headshot — KEEP FULL ORIGINAL PHOTO WITHOUT CROPPING!
        face_h_ratio = fh / float(max(sh, 1))
        face_cx_ratio = (fx + fw * 0.5) / float(max(sw, 1))
        if 0.62 <= ratio_src <= 1.45 and face_h_ratio >= 0.22 and 0.28 <= face_cx_ratio <= 0.72:
            # Compact, well-proportioned portrait: target visual height ~208px, width 164-252px, 2x Retina
            disp_h = 208.0
            disp_w = disp_h * ratio_src
            if disp_w > 252.0:
                disp_w = 252.0
                disp_h = disp_w / ratio_src
            elif disp_w < 164.0:
                disp_w = 164.0
                disp_h = disp_w / ratio_src
            rw, rh = int(round(disp_w * 2)), int(round(disp_h * 2))
            return im.resize((rw, rh), Image.Resampling.LANCZOS), int(round(disp_w)), int(round(disp_h))

        # Case 2: Distant wide stage shot (e.g. Yossi Matias on right side of sofa) or very tall full-body photo:
        # Gently frame head-and-shoulders centered on the detected face, never slicing any cheek or hair.
        if strict and ratio_src > 1.48 and face_h_ratio < 0.12:
            sys.exit(4)

        cx = f["eye_cx"] * 0.65 + (fx + fw * 0.5) * 0.35
        cy = f["eye_cy"] * 0.55 + (fy + fh * 0.45) * 0.45
        target_r = 0.92  # Gentle near-square portrait framing so ears & shoulders have plenty of room
        crop_h = min(float(sh), max(fh * 3.0, 240.0))
        crop_w = crop_h * target_r
        if crop_w > sw:
            crop_w = float(sw)
            crop_h = crop_w / target_r
            if crop_h > sh:
                crop_h = float(sh)
                crop_w = crop_h * target_r

        x0 = max(0.0, min(sw - crop_w, cx - crop_w * 0.5))
        y0 = max(0.0, min(sh - crop_h, cy - crop_h * 0.36))

        # Verify entire face stays comfortably inside crop box
        if (
            fx < x0 + crop_w * 0.08
            or (fx + fw) > (x0 + crop_w * 0.92)
            or fy < y0 + crop_h * 0.04
            or (fy + fh) > (y0 + crop_h * 0.94)
        ):
            sys.exit(4)

        # Reject banner/collage strips glued right against the face
        if strict and ratio_src > 1.42:
            sub = rgb_np[int(y0):int(y0 + crop_h), int(x0):int(x0 + crop_w)]
            if sub.size > 0:
                for strip in (sub[:, :max(6, sub.shape[1] // 8)], sub[:, -max(6, sub.shape[1] // 8):]):
                    if float(strip.std()) < 7.0 and (float(strip.mean()) > 246.0 or float(strip.mean()) < 9.0):
                        sys.exit(4)

        cropped = im.crop((int(round(x0)), int(round(y0)), int(round(x0 + crop_w)), int(round(y0 + crop_h))))
        disp_w, disp_h = 196, 212
        return cropped.resize((disp_w * 2, disp_h * 2), Image.Resampling.LANCZOS), disp_w, disp_h

    # No face detected
    if ratio_src > 1.32 or strict:
        sys.exit(5)

    # Last-resort fallback for clean square/vertical portraits where extreme angle missed YuNet
    disp_h = 208.0
    disp_w = max(164.0, min(244.0, disp_h * ratio_src))
    disp_h = disp_w / ratio_src
    return im.resize((int(round(disp_w * 2)), int(round(disp_h * 2))), Image.Resampling.LANCZOS), int(round(disp_w)), int(round(disp_h))


def prepare_scene_or_object(im, rgb_np, kind, strict=True):
    sw, sh = im.size
    ratio_src = sw / float(max(sh, 1))
    if kind == "scene":
        min_w, min_h = (640, 320) if strict else (420, 220)
        if sw < min_w or sh < min_h or ratio_src < 1.05:
            sys.exit(2)
        # Generous, cinematic width for landscapes, architecture, landmarks, film stills & large scenes:
        # Preserve natural ratio between 1.22 (4:3) and 2.15 (wide) so rooflines / mountains aren't chopped!
        if 1.22 <= ratio_src <= 2.15:
            disp_w = 720.0
            disp_h = disp_w / ratio_src
            if disp_h > 460.0:
                disp_h = 460.0
                disp_w = disp_h * ratio_src
            rw, rh = int(round(disp_w * 2)), int(round(disp_h * 2))
            return im.resize((rw, rh), Image.Resampling.LANCZOS), int(round(disp_w)), int(round(disp_h))
        return ImageOps.fit(im, (1440, 810), method=Image.Resampling.LANCZOS, centering=(0.5, 0.38)), 720, 405

    min_w, min_h = (320, 240) if strict else (240, 180)
    if sw < min_w or sh < min_h:
        sys.exit(2)
    # Reject absurd banner strips or ultra-tall skinny slivers (which are usually web banners or clipped cutouts)
    min_ratio, max_ratio = (0.52, 2.25) if strict else (0.45, 2.50)
    if ratio_src < min_ratio or ratio_src > max_ratio:
        sys.exit(2)
    # NEVER destructively center-crop product/object photos!
    # Always preserve 100% of the full product uncropped inside a balanced medium box (max 360w x 280h).
    disp_w = 360.0
    disp_h = disp_w / ratio_src
    if disp_h > 280.0:
        disp_h = 280.0
        disp_w = disp_h * ratio_src
    rw, rh = int(round(disp_w * 2)), int(round(disp_h * 2))
    return im.resize((rw, rh), Image.Resampling.LANCZOS), int(round(disp_w)), int(round(disp_h))


def apply_rounded_frame(im, radius=24):
    im = ImageEnhance.Sharpness(im).enhance(1.06)
    im = ImageEnhance.Color(im).enhance(1.03)
    im = im.convert("RGBA")
    w, h = im.size
    scale = 2 if max(w, h) >= 900 else 4
    mask_hi = Image.new("L", (w * scale, h * scale), 0)
    ImageDraw.Draw(mask_hi).rounded_rectangle((0, 0, w * scale - 1, h * scale - 1), radius=radius * scale, fill=255)
    mask = mask_hi.resize((w, h), Image.Resampling.LANCZOS)

    border_hi = Image.new("RGBA", (w * scale, h * scale), (0, 0, 0, 0))
    ImageDraw.Draw(border_hi).rounded_rectangle(
        (scale // 2, scale // 2, w * scale - scale // 2 - 1, h * scale - scale // 2 - 1),
        radius=radius * scale,
        outline=(15, 23, 42, 24),
        width=scale,
    )
    border = border_hi.resize((w, h), Image.Resampling.LANCZOS)
    im = Image.alpha_composite(im, border)
    im.putalpha(mask)
    return im


def main():
    kind = sys.argv[1]
    out_path = sys.argv[2]
    strict = len(sys.argv) <= 3 or sys.argv[3] != "fallback"

    raw = sys.stdin.buffer.read()
    im = Image.open(io.BytesIO(raw))
    im = ImageOps.exif_transpose(im)
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        rgba = im.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        im = Image.alpha_composite(bg, rgba).convert("RGB")
    else:
        im = im.convert("RGB")
    rgb_np = np.array(im)

    if kind == "portrait":
        out_im, disp_w, disp_h = prepare_portrait_natural(im, rgb_np, strict)
        radius = 24
    else:
        out_im, disp_w, disp_h = prepare_scene_or_object(im, rgb_np, kind, strict)
        radius = 32 if kind == "scene" else 24

    final_im = apply_rounded_frame(out_im, radius=radius)
    final_im.save(out_path, format="WEBP", quality=86, method=4)
    sys.stdout.write(f"OK {disp_w} {disp_h}")


if __name__ == "__main__":
    main()
