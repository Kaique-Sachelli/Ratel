#!/usr/bin/env python3
"""
Ratel Content Studio — Local Media Worker
Handles:
  - search_virals: yt-dlp batch search / URL inspection (Stage 01)
  - disassemble: yt-dlp download + VTT/Whisper word-level transcription (Stage 03)
  - synthesize_narration: edge-tts + WordBoundary timestamps + FFmpeg silence removal (Stage 05)
  - generate_editorial_art: cohesive editorial fallback artwork (Stage 06 fallback)
  - render_carousel: 4-slide 1080x1350 Instagram Carousel compositor (Stage 07B & 09)
  - render_reel: 1080x1920 MP4 + ASS word-by-word karaoke + SFX + -14 LUFS loudnorm + QA check (Stage 07A, 08 & 09)
"""
import asyncio
import json
import math
import os
import re
import shutil
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont


def get_ffmpeg_exe():
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return "ffmpeg"


def load_font(size, bold=False):
    candidates = []
    win_fonts = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"
    if bold:
        candidates += [
            win_fonts / "segoeuib.ttf",
            win_fonts / "arialbd.ttf",
            win_fonts / "calibrib.ttf",
            win_fonts / "bahnschrift.ttf",
        ]
    else:
        candidates += [
            win_fonts / "segoeui.ttf",
            win_fonts / "arial.ttf",
            win_fonts / "calibri.ttf",
        ]
    for path in candidates:
        if path.exists():
            try:
                return ImageFont.truetype(str(path), size)
            except Exception:
                pass
    return ImageFont.load_default()


def wrap_text(draw, text, font, max_width):
    words = str(text or "").split()
    lines = []
    cur = []
    for w in words:
        test = " ".join(cur + [w])
        bbox = draw.textbbox((0, 0), test, font=font)
        if bbox[2] - bbox[0] <= max_width or not cur:
            cur.append(w)
        else:
            lines.append(" ".join(cur))
            cur = [w]
    if cur:
        lines.append(" ".join(cur))
    return lines


def cmd_search_virals(payload):
    import yt_dlp

    niche = str(payload.get("niche") or "").strip()
    limit = max(1, min(30, int(payload.get("limit") or 15)))
    manual_urls = [str(u).strip() for u in (payload.get("urls") or []) if str(u).strip()]
    results = []

    ydl_opts = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
        "extract_flat": "in_playlist",
        "ignoreerrors": True,
        "socket_timeout": 15,
    }

    if manual_urls:
        with yt_dlp.YoutubeDL({**ydl_opts, "extract_flat": False}) as ydl:
            for url in manual_urls[:limit]:
                try:
                    info = ydl.extract_info(url, download=False)
                    if not info:
                        continue
                    results.append({
                        "id": str(info.get("id") or len(results) + 1),
                        "title": str(info.get("title") or info.get("description") or "Vídeo de referência")[:160],
                        "caption": str(info.get("description") or info.get("title") or "")[:600],
                        "url": str(info.get("webpage_url") or url),
                        "views": int(info.get("view_count") or 0),
                        "comments": int(info.get("comment_count") or 0),
                        "likes": int(info.get("like_count") or 0),
                        "duration": float(info.get("duration") or 30),
                        "uploadDate": str(info.get("upload_date") or ""),
                        "channel": str(info.get("uploader") or info.get("channel") or "Criador"),
                        "platform": str(info.get("extractor_key") or "Web"),
                        "thumbnail": str(info.get("thumbnail") or ""),
                    })
                except Exception as exc:
                    results.append({
                        "id": f"manual-{len(results)+1}",
                        "title": f"Referência manual ({url[:50]})",
                        "caption": "",
                        "url": url,
                        "views": 0,
                        "comments": 0,
                        "likes": 0,
                        "duration": 30,
                        "uploadDate": "",
                        "channel": "Manual",
                        "platform": "Instagram/Link",
                        "error": str(exc)[:180],
                    })
        return {"ok": True, "items": results}

    if not niche:
        return {"ok": False, "error": "Informe um nicho ou cole links de referência."}

    query = f"ytsearch{limit}:{niche} shorts viral"
    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(query, download=False)
        entries = (info or {}).get("entries") or []
        for idx, e in enumerate(entries):
            if not e:
                continue
            vid = e.get("id") or f"v{idx+1}"
            url = e.get("url") or e.get("webpage_url") or f"https://www.youtube.com/watch?v={vid}"
            if not str(url).startswith("http"):
                url = f"https://www.youtube.com/watch?v={vid}"
            views = int(e.get("view_count") or 0)
            comments = int(e.get("comment_count") or 0)
            # Flat search rarely includes comments; estimate conservative ratio only if missing
            results.append({
                "id": str(vid),
                "title": str(e.get("title") or f"Vídeo viral #{idx+1}")[:160],
                "caption": str(e.get("description") or e.get("title") or "")[:600],
                "url": str(url),
                "views": views,
                "comments": comments,
                "likes": int(e.get("like_count") or 0),
                "duration": float(e.get("duration") or 35),
                "uploadDate": str(e.get("upload_date") or ""),
                "channel": str(e.get("channel") or e.get("uploader") or "Criador"),
                "platform": "YouTube Shorts",
                "thumbnail": str(e.get("thumbnail") or ""),
            })
    return {"ok": True, "items": results}


def parse_vtt_words(vtt_path):
    text = Path(vtt_path).read_text(encoding="utf-8", errors="ignore")
    blocks = re.split(r"\r?\n\r?\n", text)
    words = []
    full_lines = []
    ts_re = re.compile(r"(\d{2}:\d{2}:\d{2}\.\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}\.\d{3})")

    def to_sec(ts):
        hh, mm, ss = ts.split(":")
        return int(hh) * 3600 + int(mm) * 60 + float(ss)

    for b in blocks:
        m = ts_re.search(b)
        if not m:
            continue
        start = to_sec(m.group(1))
        end = to_sec(m.group(2))
        lines = [ln for ln in b.splitlines() if ln.strip() and "-->" not in ln and not ln.startswith("WEBVTT")]
        raw = re.sub(r"<[^>]+>", "", " ".join(lines)).strip()
        raw = re.sub(r"\s+", " ", raw)
        if not raw:
            continue
        if full_lines and full_lines[-1] == raw:
            continue
        full_lines.append(raw)
        toks = raw.split()
        span = max(0.12, end - start)
        step = span / max(1, len(toks))
        for i, tok in enumerate(toks):
            words.append({
                "word": tok,
                "start": round(start + i * step, 3),
                "end": round(start + (i + 1) * step, 3),
            })
    return " ".join(full_lines).strip(), words


def cmd_disassemble(payload):
    import yt_dlp

    url = str(payload.get("url") or "").strip()
    work_dir = Path(payload.get("workDir") or ".")
    work_dir.mkdir(parents=True, exist_ok=True)
    if not url:
        return {"ok": False, "error": "URL vazia para desmontagem."}

    transcript = ""
    words = []
    meta = {}
    audio_path = ""
    method = "metadata"

    out_tpl = str(work_dir / "ref_%(id)s.%(ext)s")
    ydl_opts = {
        "quiet": True,
        "no_warnings": True,
        "ignoreerrors": True,
        "writesubtitles": True,
        "writeautomaticsub": True,
        "subtitleslangs": ["pt", "pt-BR", "en"],
        "subtitlesformat": "vtt",
        "format": "bestaudio/best",
        "outtmpl": out_tpl,
        "socket_timeout": 20,
    }
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=True)
            if info:
                meta = {
                    "id": str(info.get("id") or ""),
                    "title": str(info.get("title") or ""),
                    "description": str(info.get("description") or "")[:1200],
                    "views": int(info.get("view_count") or 0),
                    "comments": int(info.get("comment_count") or 0),
                    "duration": float(info.get("duration") or 30),
                }
                for f in work_dir.glob(f"ref_{meta['id']}*.vtt"):
                    t, w = parse_vtt_words(f)
                    if t:
                        transcript = t
                        words = w
                        method = "vtt_subtitles"
                        break
                for ext in (".m4a", ".webm", ".mp3", ".mp4", ".opus", ".wav"):
                    cand = work_dir / f"ref_{meta['id']}{ext}"
                    if cand.exists():
                        audio_path = str(cand)
                        break
    except Exception as exc:
        meta["downloadError"] = str(exc)[:220]

    # Try local faster-whisper if no VTT subtitles and audio was downloaded
    if not transcript and audio_path:
        try:
            from faster_whisper import WhisperModel
            model = WhisperModel("tiny", device="cpu", compute_type="int8")
            segs, _ = model.transcribe(audio_path, word_timestamps=True)
            lines = []
            for seg in segs:
                lines.append(seg.text.strip())
                for wd in (seg.words or []):
                    words.append({
                        "word": wd.word.strip(),
                        "start": round(float(wd.start), 3),
                        "end": round(float(wd.end), 3),
                    })
            transcript = " ".join(lines).strip()
            method = "faster_whisper"
        except Exception:
            pass

    if not transcript:
        transcript = (meta.get("title") or "") + ("\n" + meta.get("description") if meta.get("description") else "")
        method = "metadata_fallback"

    return {
        "ok": True,
        "method": method,
        "meta": meta,
        "audioPath": audio_path,
        "transcript": transcript.strip(),
        "words": words[:500],
    }


async def _edge_tts_with_words(text, voice, raw_mp3_path, rate="+6%"):
    import edge_tts

    comm = edge_tts.Communicate(text=text, voice=voice, rate=rate, boundary="WordBoundary")
    words = []
    with open(raw_mp3_path, "wb") as f:
        async for chunk in comm.stream():
            ctype = chunk.get("type")
            if ctype == "audio":
                f.write(chunk["data"])
            elif ctype == "WordBoundary":
                offset_s = float(chunk.get("offset", 0)) / 10_000_000.0
                dur_s = float(chunk.get("duration", 0)) / 10_000_000.0
                word_txt = str(chunk.get("text") or "").strip()
                if word_txt:
                    words.append({
                        "word": word_txt,
                        "start": round(offset_s, 3),
                        "end": round(offset_s + max(0.08, dur_s), 3),
                    })
    return words


def probe_duration(ffmpeg_exe, media_path):
    try:
        proc = subprocess.run(
            [ffmpeg_exe, "-i", str(media_path)],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="ignore",
        )
        m = re.search(r"Duration:\s*(\d{2}):(\d{2}):(\d{2}\.\d+)", proc.stderr or "")
        if m:
            return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))
    except Exception:
        pass
    return 0.0


def cmd_synthesize_narration(payload):
    text = str(payload.get("text") or "").strip()
    voice = str(payload.get("voice") or "pt-BR-FranciscaNeural").strip()
    rate = str(payload.get("rate") or "+6%").strip()
    work_dir = Path(payload.get("workDir") or ".")
    work_dir.mkdir(parents=True, exist_ok=True)
    custom_audio = str(payload.get("customAudioPath") or "").strip()
    ffmpeg_exe = get_ffmpeg_exe()

    raw_audio = work_dir / "narration_raw.mp3"
    clean_audio = work_dir / "narration_clean.wav"
    words = []

    if custom_audio and Path(custom_audio).exists():
        raw_audio = Path(custom_audio)
    else:
        if not text:
            return {"ok": False, "error": "Texto de narração vazio."}
        words = asyncio.run(_edge_tts_with_words(text, voice, str(raw_audio), rate=rate))

    raw_dur = probe_duration(ffmpeg_exe, raw_audio)

    # Remove pausas longas (>0.38s abaixo de -38dB) para ritmo dinâmico de Reels
    ff_cmd = [
        ffmpeg_exe, "-y", "-i", str(raw_audio),
        "-af", "silenceremove=stop_periods=-1:stop_duration=0.38:stop_threshold=-38dB,aresample=44100",
        "-ac", "2", "-c:a", "pcm_s16le", str(clean_audio),
    ]
    res = subprocess.run(ff_cmd, capture_output=True, text=True, encoding="utf-8", errors="ignore")
    if res.returncode != 0 or not clean_audio.exists() or clean_audio.stat().st_size < 1000:
        # Fallback: direct decode without silenceremove
        subprocess.run(
            [ffmpeg_exe, "-y", "-i", str(raw_audio), "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le", str(clean_audio)],
            capture_output=True,
        )

    clean_dur = probe_duration(ffmpeg_exe, clean_audio) or raw_dur or 15.0

    # Escala proporcional dos timestamps se o corte de silêncio reduziu a duração total
    if words and raw_dur > 0.5 and clean_dur > 0.5:
        ratio = clean_dur / raw_dur
        if 0.5 <= ratio <= 1.15:
            for w in words:
                w["start"] = round(w["start"] * ratio, 3)
                w["end"] = round(max(w["start"] + 0.08, w["end"] * ratio), 3)
    elif not words and text:
        toks = text.split()
        step = clean_dur / max(1, len(toks))
        for i, tok in enumerate(toks):
            words.append({
                "word": tok,
                "start": round(i * step, 3),
                "end": round((i + 1) * step, 3),
            })

    words_path = work_dir / "narration_words.json"
    words_path.write_text(json.dumps(words, ensure_ascii=False, indent=2), encoding="utf-8")

    return {
        "ok": True,
        "audioPath": str(clean_audio),
        "rawAudioPath": str(raw_audio),
        "wordsPath": str(words_path),
        "duration": round(clean_dur, 2),
        "rawDuration": round(raw_dur, 2),
        "wordCount": len(words),
        "words": words,
    }


def cmd_analyze_style_references(payload):
    image_paths = [str(p) for p in (payload.get("imagePaths") or []) if p and Path(p).exists()]
    if not image_paths:
        return {"ok": False, "error": "Nenhuma imagem de referência encontrada."}

    dark_count = 0
    light_count = 0
    accents = []
    ratios = []

    for p in image_paths[:8]:
        try:
            im = Image.open(p).convert("RGB")
            ratios.append(f"{im.width}x{im.height}")
            small = im.resize((96, 96), Image.Resampling.BILINEAR)
            arr = np.asarray(small, dtype=np.float32)
            # Luminância média das bordas (fundo)
            border = np.concatenate([arr[0, :], arr[-1, :], arr[:, 0], arr[:, -1]], axis=0)
            lum = float(np.mean(0.299 * border[:, 0] + 0.587 * border[:, 1] + 0.114 * border[:, 2]))
            if lum < 128:
                dark_count += 1
            else:
                light_count += 1

            # Extrai pixels saturados como cores de acento reais dos posts
            flat = arr.reshape(-1, 3)
            mx = flat.max(axis=1)
            mn = flat.min(axis=1)
            sat = (mx - mn) / np.maximum(mx, 1.0)
            vivid = flat[(sat > 0.42) & (mx > 75)]
            if len(vivid) > 20:
                quant = (vivid // 32) * 32 + 16
                uniq, counts = np.unique(quant.astype(np.int32), axis=0, return_counts=True)
                top_idx = np.argsort(-counts)[:2]
                for idx in top_idx:
                    r, g, b = [int(min(255, max(0, v))) for v in uniq[idx]]
                    hx = f"#{r:02X}{g:02X}{b:02X}"
                    if hx not in accents:
                        accents.append(hx)
        except Exception:
            continue

    dominant_mode = "hybrid" if (dark_count > 0 and light_count > 0) else ("dark" if dark_count >= light_count else "light")
    summary = (
        f"Analisadas {len(image_paths)} artes do Drive ({dark_count} dark, {light_count} light). "
        f"Cores de destaque detectadas: {', '.join(accents[:5]) if accents else '#3E7BFA, #DC2626'}."
    )
    return {
        "ok": True,
        "dominantMode": dominant_mode,
        "darkCount": dark_count,
        "lightCount": light_count,
        "accentColors": accents[:6],
        "dimensions": ratios[:6],
        "summary": summary,
    }


def cmd_generate_editorial_art(payload):
    out_path = Path(payload["outputPath"])
    out_path.parent.mkdir(parents=True, exist_ok=True)
    width = int(payload.get("width") or 1080)
    height = int(payload.get("height") or 1920)
    index = int(payload.get("index") or 0)
    style = str(payload.get("style") or "prifma_dark")
    accent_sets = [
        ((14, 10, 22), (255, 64, 86), (255, 196, 61)),
        ((10, 18, 28), (56, 189, 248), (244, 63, 94)),
        ((18, 12, 10), (232, 163, 23), (255, 90, 54)),
        ((12, 10, 24), (168, 85, 247), (255, 64, 86)),
    ]
    bg, c1, c2 = accent_sets[index % len(accent_sets)]
    is_light = False
    if style == "prifma_dark":
        bg, c1, c2 = ((6, 10, 20), (62, 123, 250), (220, 38, 38))
    elif style == "prifma_light":
        bg, c1, c2 = ((248, 250, 252), (30, 64, 175), (220, 38, 38))
        is_light = True
    elif style == "minimal":
        bg, c1, c2 = ((16, 15, 18), (232, 163, 23), (242, 239, 233))

    y = np.linspace(0, 1, height, dtype=np.float32)[:, None]
    x = np.linspace(0, 1, width, dtype=np.float32)[None, :]
    cx1 = 0.25 + 0.5 * ((index * 0.37) % 1.0)
    cy1 = 0.22 + 0.35 * ((index * 0.53) % 1.0)
    cx2 = 1.0 - cx1
    cy2 = 0.78 - 0.25 * ((index * 0.29) % 1.0)

    g1 = np.exp(-(((x - cx1) ** 2 + (y - cy1) ** 2) / 0.16))
    g2 = np.exp(-(((x - cx2) ** 2 + (y - cy2) ** 2) / 0.22))

    arr = np.zeros((height, width, 3), dtype=np.float32)
    strength1 = 0.14 if is_light else 0.58
    strength2 = 0.10 if is_light else 0.42
    for ch in range(3):
        arr[:, :, ch] = bg[ch] + g1 * (c1[ch] - bg[ch]) * strength1 + g2 * (c2[ch] - bg[ch]) * strength2
    arr = np.clip(arr, 0, 255).astype(np.uint8)
    img = Image.fromarray(arr, mode="RGB")

    draw = ImageDraw.Draw(img, "RGBA")
    step = max(56, width // 14)
    if is_light:
        # Dot-grid sutil igual aos posts claros da Prifma Core no Drive
        for gx in range(28, width, step):
            for gy in range(28, height, step):
                draw.ellipse([gx - 2, gy - 2, gx + 2, gy + 2], fill=(15, 23, 42, 34))
    else:
        for gx in range(0, width, step):
            draw.line([(gx, 0), (gx, height)], fill=(62, 123, 250, 20), width=1)
        for gy in range(0, height, step):
            draw.line([(0, gy), (width, gy)], fill=(62, 123, 250, 20), width=1)

    for r_idx in range(3):
        rad = int(min(width, height) * (0.24 + r_idx * 0.11))
        px = int(width * cx1)
        py = int(height * cy1)
        draw.ellipse(
            [px - rad, py - rad, px + rad, py + rad],
            outline=(c1[0], c1[1], c1[2], 32 if is_light else (58 - r_idx * 14)),
            width=3,
        )

    img = img.filter(ImageFilter.GaussianBlur(radius=0.5))
    img.save(str(out_path), "PNG")
    return {"ok": True, "path": str(out_path), "width": width, "height": height}


def cmd_render_carousel(payload):
    slides = payload.get("slides") or []
    out_dir = Path(payload.get("outputDir") or ".")
    out_dir.mkdir(parents=True, exist_ok=True)
    creator = str(payload.get("creatorHandle") or "prifmacore.com").strip()
    brand_name = str(payload.get("companyName") or "PRIFMA CORE").strip().upper()
    brand_email = str(payload.get("brandEmail") or "prifmacore@gmail.com").strip()
    brand_phone = str(payload.get("brandPhone") or "(11) 92624-1726").strip()
    logo_path = str(payload.get("logoPath") or "").strip()
    style = str(payload.get("visualStyle") or "prifma_dark").strip()
    is_light = style == "prifma_light"
    is_prifma = style in ("prifma_dark", "prifma_light")

    width = 1080
    height = 1350
    rendered = []

    pill_font = load_font(26, bold=True)
    brand_font = load_font(26, bold=True)
    title_font = load_font(72, bold=True)
    body_font = load_font(40, bold=False)
    cta_font = load_font(32, bold=True)
    foot_font = load_font(25, bold=False)

    logo_img = None
    if logo_path and Path(logo_path).exists():
        try:
            li = Image.open(logo_path).convert("RGBA")
            li.thumbnail((56, 56), Image.Resampling.LANCZOS)
            logo_img = li
        except Exception:
            logo_img = None

    pillar_labels = ["GANCHO", "PROBLEMA", "VIRADA", "CHAMADA"]
    if is_prifma:
        accent_colors = [
            (220, 38, 38),   # Rubi / Alerta (Gancho)
            (220, 38, 38),   # Rubi (Problema)
            (62, 123, 250),  # Safira (Virada / Solução)
            (30, 64, 175) if is_light else (220, 38, 38),  # CTA
        ]
    else:
        accent_colors = [
            (255, 64, 86),
            (255, 138, 43),
            (232, 163, 23),
            (75, 181, 107),
        ]

    for idx, sl in enumerate(slides[:4]):
        bg_path = sl.get("imagePath") or ""
        if bg_path and Path(bg_path).exists():
            bg = Image.open(bg_path).convert("RGB")
            ratio = max(width / bg.width, height / bg.height)
            nw, nh = int(bg.width * ratio), int(bg.height * ratio)
            bg = bg.resize((nw, nh), Image.Resampling.LANCZOS)
            left = (nw - width) // 2
            top = (nh - height) // 2
            bg = bg.crop((left, top, left + width, top + height))
        else:
            tmp_art = out_dir / f"_bg_{idx+1}.png"
            cmd_generate_editorial_art({"outputPath": str(tmp_art), "width": width, "height": height, "index": idx, "style": style})
            bg = Image.open(tmp_art).convert("RGB")

        scrim = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        sdraw = ImageDraw.Draw(scrim)
        for y in range(height):
            t = y / height
            if is_light:
                alpha = int(195 + 45 * (t ** 1.1))
                sdraw.line([(0, y), (width, y)], fill=(248, 250, 252, min(244, alpha)))
            else:
                alpha = int(145 + 95 * (t ** 1.25))
                sdraw.line([(0, y), (width, y)], fill=(6, 10, 20, min(240, alpha)))

        canvas = Image.alpha_composite(bg.convert("RGBA"), scrim)
        draw = ImageDraw.Draw(canvas)

        accent = accent_colors[idx % len(accent_colors)]
        sapphire = (30, 64, 175) if is_light else (62, 123, 250)
        tx_main = (15, 23, 42, 255) if is_light else (255, 255, 255, 255)
        tx_sub = (51, 65, 85, 240) if is_light else (226, 232, 240, 235)
        margin_x = 88
        max_w = width - margin_x * 2

        # Cabeçalho editorial Prifma Core (Logo à esquerda + contador 1 / 4 à direita)
        header_y = 66
        text_x = margin_x
        if logo_img is not None:
            canvas.paste(logo_img, (margin_x, header_y - 8), logo_img)
            text_x = margin_x + logo_img.width + 16
        draw.text((text_x, header_y + 6), brand_name, font=brand_font, fill=tx_main)
        counter_txt = f"{idx + 1} / 4"
        cb_cnt = draw.textbbox((0, 0), counter_txt, font=brand_font)
        draw.text((width - margin_x - (cb_cnt[2] - cb_cnt[0]), header_y + 6), counter_txt, font=brand_font, fill=tx_sub)

        # Barra superior de progresso
        seg_w = (max_w - 36) // 4
        for s in range(4):
            sx = margin_x + s * (seg_w + 12)
            col = (*sapphire, 255) if s <= idx else ((15, 23, 42, 35) if is_light else (255, 255, 255, 52))
            draw.rounded_rectangle([sx, 134, sx + seg_w, 141], radius=4, fill=col)

        # Badge da etapa
        pillar = str(sl.get("pillar") or pillar_labels[idx % 4]).upper()
        badge_txt = f"0{idx+1} / 04  ·  {pillar}"
        tb = draw.textbbox((0, 0), badge_txt, font=pill_font)
        bw = (tb[2] - tb[0]) + 40
        bh = (tb[3] - tb[1]) + 20
        draw.rounded_rectangle(
            [margin_x, 180, margin_x + bw, 180 + bh],
            radius=bh // 2,
            fill=(*accent, 230 if is_light else 48),
            outline=(*accent, 230),
            width=2,
        )
        draw.text((margin_x + 20, 188), badge_txt, font=pill_font, fill=(255, 255, 255, 255))

        # Título principal
        headline = str(sl.get("headline") or sl.get("title") or f"Slide {idx+1}").strip()
        h_lines = wrap_text(draw, headline, title_font, max_w)[:4]
        cur_y = 290
        for line in h_lines:
            draw.text((margin_x, cur_y), line, font=title_font, fill=tx_main)
            cur_y += 88

        # Linha divisória de acento
        cur_y += 16
        draw.rounded_rectangle([margin_x, cur_y, margin_x + 128, cur_y + 7], radius=4, fill=(*accent, 255))
        cur_y += 44

        # Card editorial com borda lateral de acento (identidade dos posts Prifma Core no Drive)
        body = str(sl.get("body") or sl.get("text") or "").strip()
        b_lines = wrap_text(draw, body, body_font, max_w - 64)[:7]
        card_h = max(160, len(b_lines) * 56 + 64)
        card_fill = (255, 255, 255, 236) if is_light else (15, 23, 42, 205)
        card_border = (203, 213, 225, 255) if is_light else (62, 123, 250, 90)
        draw.rounded_rectangle(
            [margin_x, cur_y, width - margin_x, cur_y + card_h],
            radius=20,
            fill=card_fill,
            outline=card_border,
            width=2,
        )
        draw.rounded_rectangle(
            [margin_x, cur_y + 18, margin_x + 8, cur_y + card_h - 18],
            radius=4,
            fill=(*accent, 255),
        )
        by = cur_y + 32
        for line in b_lines:
            draw.text((margin_x + 34, by), line, font=body_font, fill=tx_sub)
            by += 56

        # Rodapé Prifma Core (linha azul + prifmacore.com ou card de contato no slide 4)
        footer_y = height - 124
        if idx < 3:
            draw.line([(margin_x, footer_y - 26), (width - margin_x, footer_y - 26)], fill=(*sapphire, 220), width=3)
            draw.ellipse([margin_x - 5, footer_y - 31, margin_x + 5, footer_y - 21], fill=(*sapphire, 255))
            draw.text((margin_x, footer_y), creator, font=foot_font, fill=tx_sub)
            swipe_txt = "Deslize e entenda  →"
            sw_box = draw.textbbox((0, 0), swipe_txt, font=cta_font)
            draw.text((width - margin_x - (sw_box[2] - sw_box[0]), footer_y - 4), swipe_txt, font=cta_font, fill=(*accent, 255))
        else:
            contact_txt = f"{brand_email}   ·   {brand_phone}" if is_prifma else str(sl.get("ctaBadge") or "Salve · Comente · Compartilhe")
            draw.rounded_rectangle(
                [margin_x, footer_y - 36, width - margin_x, footer_y + 42],
                radius=18,
                fill=(*accent, 240),
            )
            cb = draw.textbbox((0, 0), contact_txt, font=cta_font)
            cx = (width - (cb[2] - cb[0])) // 2
            draw.text((cx, footer_y - 14), contact_txt, font=cta_font, fill=(255, 255, 255, 255))
            sub_foot = f"{creator}  ·  Salve e compartilhe"
            sf_box = draw.textbbox((0, 0), sub_foot, font=foot_font)
            draw.text(((width - (sf_box[2] - sf_box[0])) // 2, footer_y + 58), sub_foot, font=foot_font, fill=tx_sub)

        out_file = out_dir / f"carrossel-pagina-{idx+1}.png"
        canvas.convert("RGB").save(str(out_file), "PNG", optimize=True)
        rendered.append({
            "page": idx + 1,
            "pillar": pillar,
            "path": str(out_file),
            "width": width,
            "height": height,
            "sizeBytes": out_file.stat().st_size,
        })

    return {"ok": True, "slides": rendered, "count": len(rendered)}


def synthesize_sfx_track(sfx_path, total_duration, transition_times):
    sr = 44100
    n_samples = max(sr, int((total_duration + 0.5) * sr))
    buf = np.zeros(n_samples, dtype=np.float32)

    for idx, t0 in enumerate(transition_times):
        start_i = int(t0 * sr)
        if start_i >= n_samples:
            continue
        kind = idx % 3
        if kind == 0:
            # Whoosh suave + sub-impacto
            dur = 0.34
            m = min(int(dur * sr), n_samples - start_i)
            tt = np.linspace(0, dur, m, dtype=np.float32)
            env = np.sin(np.pi * tt / dur) ** 1.5
            noise = np.random.uniform(-1, 1, m).astype(np.float32)
            sweep = np.sin(2 * np.pi * (95 + 140 * (1 - tt / dur)) * tt)
            sig = (0.16 * noise + 0.22 * sweep) * env
            buf[start_i:start_i + m] += sig
        elif kind == 1:
            # Pop moderno de legenda/corte
            dur = 0.14
            m = min(int(dur * sr), n_samples - start_i)
            tt = np.linspace(0, dur, m, dtype=np.float32)
            env = np.exp(-tt * 28.0)
            freq = 420.0 + 360.0 * np.exp(-tt * 35.0)
            sig = 0.24 * np.sin(2 * np.pi * freq * tt) * env
            buf[start_i:start_i + m] += sig
        else:
            # Sino sutil / destaque de virada
            dur = 0.42
            m = min(int(dur * sr), n_samples - start_i)
            tt = np.linspace(0, dur, m, dtype=np.float32)
            env = np.exp(-tt * 8.5)
            sig = 0.14 * (np.sin(2 * np.pi * 880.0 * tt) + 0.5 * np.sin(2 * np.pi * 1318.5 * tt)) * env
            buf[start_i:start_i + m] += sig

    buf = np.clip(buf, -0.95, 0.95)
    pcm = (buf * 32767.0).astype(np.int16)
    stereo = np.column_stack([pcm, pcm]).ravel()
    with wave.open(str(sfx_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(stereo.tobytes())


def fmt_ass_time(sec):
    sec = max(0.0, float(sec))
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = int(sec % 60)
    cs = int(round((sec - int(sec)) * 100))
    if cs >= 100:
        cs = 99
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def build_karaoke_ass(words, ass_path):
    header = """[Script Info]
Title: Ratel Reels Karaoke Captions
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Reels,Segoe UI,74,&H00FFFFFF,&H0017A3E8,&H00100C0A,&H90000000,-1,0,0,0,100,100,0,0,1,6,2,2,90,90,420,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    # Agrupa de 3 em 3 palavras e gera um evento por palavra ativa com destaque amarelo vibrante
    lines = []
    chunk_size = 3
    for i in range(0, len(words), chunk_size):
        chunk = words[i:i + chunk_size]
        if not chunk:
            continue
        for active_idx, active_word in enumerate(chunk):
            st = float(active_word.get("start", 0))
            en = float(active_word.get("end", st + 0.25))
            if active_idx + 1 < len(chunk):
                en = max(en, float(chunk[active_idx + 1].get("start", en)))
            if en <= st:
                en = st + 0.16
            parts = []
            for j, wd in enumerate(chunk):
                safe = str(wd.get("word") or "").replace("{", "").replace("}", "").upper()
                if j == active_idx:
                    parts.append(r"{\c&H0022D3FF&\fscx112\fscy112}" + safe + r"{\r}")
                else:
                    parts.append(safe)
            lines.append(f"Dialogue: 0,{fmt_ass_time(st)},{fmt_ass_time(en)},Reels,,0,0,0,,{' '.join(parts)}")

    Path(ass_path).write_text(header + "\n".join(lines) + "\n", encoding="utf-8")


def escape_ff_path(p):
    # Escape para filtro ass='' no Windows
    s = str(p).replace("\\", "/")
    s = s.replace(":", r"\:")
    s = s.replace("'", r"\'")
    return s


def cmd_render_reel(payload):
    ffmpeg_exe = get_ffmpeg_exe()
    scenes = payload.get("scenes") or []
    narration_path = str(payload.get("narrationPath") or "")
    words = payload.get("words") or []
    out_dir = Path(payload.get("outputDir") or ".")
    out_dir.mkdir(parents=True, exist_ok=True)
    add_sfx = payload.get("enableSfx", True) is not False

    if not scenes:
        return {"ok": False, "error": "Nenhuma cena disponível para renderizar o Reel."}

    total_dur = probe_duration(ffmpeg_exe, narration_path) if narration_path and Path(narration_path).exists() else 0.0
    if total_dur < 3.0:
        total_dur = max(8.0, len(scenes) * 3.5)

    scene_dur = max(1.8, total_dur / max(1, len(scenes)))
    fps = 30
    segment_paths = []
    transition_times = []

    for idx, sc in enumerate(scenes):
        seg_out = out_dir / f"_seg_{idx+1}.mp4"
        media_path = str(sc.get("mediaPath") or sc.get("videoPath") or sc.get("imagePath") or "")
        is_video = media_path.lower().endswith((".mp4", ".mov", ".webm", ".mkv")) and Path(media_path).exists()

        if not media_path or not Path(media_path).exists():
            fallback_img = out_dir / f"_fallback_scene_{idx+1}.png"
            cmd_generate_editorial_art({
                "outputPath": str(fallback_img),
                "width": 1080,
                "height": 1920,
                "index": idx,
            })
            media_path = str(fallback_img)
            is_video = False

        if is_video:
            cmd = [
                ffmpeg_exe, "-y", "-stream_loop", "-1", "-i", media_path,
                "-t", f"{scene_dur:.2f}",
                "-vf", f"scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps={fps},format=yuv420p",
                "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "22",
                str(seg_out),
            ]
        else:
            frames = max(30, int(round(scene_dur * fps)))
            zoom_expr = "min(zoom+0.0009,1.16)" if idx % 2 == 0 else "if(eq(on,1),1.15,max(zoom-0.0009,1.0))"
            cmd = [
                ffmpeg_exe, "-y", "-loop", "1", "-i", media_path,
                "-t", f"{scene_dur:.2f}",
                "-vf", (
                    f"scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,"
                    f"zoompan=z='{zoom_expr}':d={frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps={fps},"
                    f"format=yuv420p"
                ),
                "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "22",
                str(seg_out),
            ]

        res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="ignore")
        if res.returncode != 0 or not seg_out.exists():
            return {"ok": False, "error": f"Falha ao renderizar cena {idx+1}: {(res.stderr or '')[-260:]}"}
        segment_paths.append(seg_out)
        if idx > 0:
            transition_times.append(round(idx * scene_dur, 2))

    # Concatena todas as cenas em vídeo visual base
    concat_file = out_dir / "_concat.txt"
    concat_file.write_text(
        "\n".join(f"file '{str(p).replace(chr(92), '/')}'" for p in segment_paths) + "\n",
        encoding="utf-8",
    )
    visual_mp4 = out_dir / "_visual_base.mp4"
    res = subprocess.run(
        [ffmpeg_exe, "-y", "-f", "concat", "-safe", "0", "-i", str(concat_file), "-c", "copy", str(visual_mp4)],
        capture_output=True, text=True, encoding="utf-8", errors="ignore",
    )
    if res.returncode != 0 or not visual_mp4.exists():
        return {"ok": False, "error": f"Falha ao unir cenas: {(res.stderr or '')[-240:]}"}

    # Legendas palavra por palavra (.ass)
    ass_path = out_dir / "legendas.ass"
    has_subs = bool(words)
    if has_subs:
        build_karaoke_ass(words, ass_path)

    # Trilha SFX + Mixagem + Normalização -14 LUFS
    sfx_wav = out_dir / "_sfx.wav"
    mixed_wav = out_dir / "trilha_final_14lufs.wav"
    has_voice = bool(narration_path and Path(narration_path).exists())

    if add_sfx:
        synthesize_sfx_track(sfx_wav, total_dur, [0.05] + transition_times)

    if has_voice and add_sfx and sfx_wav.exists():
        mix_cmd = [
            ffmpeg_exe, "-y", "-i", narration_path, "-i", str(sfx_wav),
            "-filter_complex",
            "[0:a]volume=1.0[v];[1:a]volume=0.35[s];[v][s]amix=inputs=2:duration=first:dropout_transition=2,loudnorm=I=-14:TP=-1.5:LRA=11[out]",
            "-map", "[out]", "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le",
            str(mixed_wav),
        ]
        subprocess.run(mix_cmd, capture_output=True, text=True, encoding="utf-8", errors="ignore")
    elif has_voice:
        subprocess.run(
            [ffmpeg_exe, "-y", "-i", narration_path, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le", str(mixed_wav)],
            capture_output=True,
        )
    elif add_sfx and sfx_wav.exists():
        subprocess.run(
            [ffmpeg_exe, "-y", "-i", str(sfx_wav), "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le", str(mixed_wav)],
            capture_output=True,
        )

    final_mp4 = out_dir / "reel-final-1080x1920.mp4"
    ff_final = [ffmpeg_exe, "-y", "-i", str(visual_mp4)]
    if mixed_wav.exists():
        ff_final += ["-i", str(mixed_wav)]

    if has_subs and ass_path.exists():
        ff_final += ["-vf", f"ass='{escape_ff_path(ass_path)}'"]

    ff_final += [
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p",
    ]
    if mixed_wav.exists():
        ff_final += ["-map", "0:v:0", "-map", "1:a:0", "-c:a", "aac", "-b:a", "192k", "-shortest"]
    ff_final += ["-movflags", "+faststart", str(final_mp4)]

    res = subprocess.run(ff_final, capture_output=True, text=True, encoding="utf-8", errors="ignore")
    if res.returncode != 0 or not final_mp4.exists():
        # Fallback sem filtro ass caso fonte/path falhe
        ff_retry = [ffmpeg_exe, "-y", "-i", str(visual_mp4)]
        if mixed_wav.exists():
            ff_retry += ["-i", str(mixed_wav), "-map", "0:v:0", "-map", "1:a:0", "-c:a", "aac", "-b:a", "192k", "-shortest"]
        ff_retry += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(final_mp4)]
        res2 = subprocess.run(ff_retry, capture_output=True, text=True, encoding="utf-8", errors="ignore")
        if res2.returncode != 0 or not final_mp4.exists():
            return {"ok": False, "error": f"Falha na exportação MP4 final: {(res2.stderr or '')[-260:]}"}

    # Conferência final (Etapa 09): duração, tamanho e fluxo de vídeo/áudio
    final_dur = probe_duration(ffmpeg_exe, final_mp4)
    size_bytes = final_mp4.stat().st_size

    # Limpa arquivos temporários internos mantendo os entregáveis principais
    for tmp in segment_paths + [concat_file, visual_mp4, sfx_wav]:
        try:
            if tmp.exists():
                tmp.unlink()
        except Exception:
            pass

    return {
        "ok": True,
        "videoPath": str(final_mp4),
        "assPath": str(ass_path) if has_subs else "",
        "audioPath": str(mixed_wav) if mixed_wav.exists() else "",
        "width": 1080,
        "height": 1920,
        "duration": round(final_dur or total_dur, 2),
        "sizeBytes": size_bytes,
        "loudnessTarget": "-14 LUFS",
        "hasSubtitles": has_subs,
        "hasSfx": add_sfx,
    }


def main():
    if len(sys.argv) < 2:
        print(json.dumps({"ok": False, "error": "Payload JSON path missing"}))
        sys.exit(1)
    payload_path = Path(sys.argv[1])
    payload = json.loads(payload_path.read_text(encoding="utf-8"))
    action = payload.get("action")

    handlers = {
        "search_virals": cmd_search_virals,
        "disassemble": cmd_disassemble,
        "synthesize_narration": cmd_synthesize_narration,
        "analyze_style_references": cmd_analyze_style_references,
        "generate_editorial_art": cmd_generate_editorial_art,
        "render_carousel": cmd_render_carousel,
        "render_reel": cmd_render_reel,
    }
    fn = handlers.get(action)
    if not fn:
        print(json.dumps({"ok": False, "error": f"Ação desconhecida: {action}"}))
        sys.exit(1)

    try:
        out = fn(payload)
        print(json.dumps(out, ensure_ascii=False))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        sys.exit(1)


if __name__ == "__main__":
    main()
