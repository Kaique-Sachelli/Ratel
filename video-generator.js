'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { prepareImageRequest } = require('./image-prompts');
const {
  buildWeightedStage1Prompt,
  runThreeStageImagePipeline
} = require('./image-quality-pipeline');

const DEFAULT_VIDEO_CONFIG = {
  engine: 'forge', // 'forge' | 'native' | 'comfyui' | 'custom_api'
  aspectRatio: '16:9', // '16:9' | '9:16' | '1:1'
  resolution: '720p', // '480p' | '720p' | '1080p'
  fps: 24, // 24 | 30 | 60
  durationSeconds: 5, // 3..30
  outputFormat: 'mp4', // 'mp4' | 'gif' | 'avi'
  cameraMotion: 'kenburns_zoom_in',
  visualStyle: 'cinematic',
  showSubtitles: false,
  enhancePrompt: true,
  generateForgeKeyframes: true,
  forgeHost: 'http://127.0.0.1:7860',
  comfyHost: 'http://127.0.0.1:8188',
  customApiUrl: '',
  outputDir: ''
};

function findPythonExe() {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const candidates = [
    path.join(localAppData, 'Programs', 'Python', 'Python312', 'python.exe'),
    path.join(localAppData, 'Programs', 'Python', 'Python311', 'python.exe'),
    path.join(localAppData, 'Programs', 'Python', 'Python313', 'python.exe'),
    path.join(localAppData, 'Programs', 'Python', 'Python310', 'python.exe')
  ];
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch (_) {}
  }
  return 'python';
}

function resolveDimensions(aspectRatio = '16:9', resolution = '720p') {
  const baseMap = {
    '480p': 480,
    '720p': 720,
    '1080p': 1080
  };
  const shortSide = baseMap[resolution] || 720;
  if (aspectRatio === '9:16') {
    const w = shortSide;
    const h = Math.round((shortSide * 16) / 9 / 2) * 2;
    return { width: w, height: h };
  }
  if (aspectRatio === '1:1') {
    return { width: shortSide, height: shortSide };
  }
  const h = shortSide;
  const w = Math.round((shortSide * 16) / 9 / 2) * 2;
  return { width: w, height: h };
}

function resolveSdGenerationSize(aspectRatio = '16:9') {
  if (aspectRatio === '9:16') return { width: 384, height: 640 };
  if (aspectRatio === '1:1') return { width: 512, height: 512 };
  return { width: 640, height: 384 };
}

/**
 * Remove prefixos conversacionais ("Gere um vídeo de...", "Crie um vídeo de...")
 * e garante tradução visual em inglês caso o Ollama esteja desligado.
 */
function stripConversationalVideoPrefix(raw = '') {
  return String(raw || '')
    .replace(/^(?:por favor[, ]*)?(?:gere|crie|fa[cç]a|produza|monte|renderize|quero)\s+(?:um\s+)?(?:v[ií]deo|anima[cç][aã]o|clipe| cena)\s+(?:de|sobre|mostrando|com)\s+/i, '')
    .trim() || String(raw || '').trim();
}

const PT_EN_DICTIONARY = [
  [/\bcarro\b/gi, 'car'],
  [/\bcarros\b/gi, 'cars'],
  [/\bpreto\b|\bpreta\b/gi, 'black'],
  [/\bbranco\b|\bbranca\b/gi, 'white'],
  [/\bvermelho\b|\bvermelha\b/gi, 'red'],
  [/\bazul\b/gi, 'blue'],
  [/\bverde\b/gi, 'green'],
  [/\bamarelo\b|\bamarela\b/gi, 'yellow'],
  [/\bdourado\b|\bdourada\b/gi, 'golden'],
  [/\bexplodindo\b|\bexplos[aã]o\b|\bexplodir\b/gi, 'exploding with massive fiery explosion, bright flames, flying sparks, dark smoke and debris'],
  [/\bfogo\b|\bchamas\b/gi, 'fire and bright flames'],
  [/\bfuma[cç]a\b/gi, 'thick billowing smoke'],
  [/\bcorrendo\b|\bvelocidade\b/gi, 'speeding fast with motion blur'],
  [/\bchuva\b|\bchovendo\b/gi, 'heavy rain, wet reflections'],
  [/\bnoite\b|\bnoturno\b/gi, 'at night, dramatic night lighting'],
  [/\bcidade\b|\brua\b/gi, 'city street background'],
  [/\bfloresta\b/gi, 'forest'],
  [/\bpraia\b|\bmar\b|\boceano\b/gi, 'ocean beach waves'],
  [/\bmontanha\b/gi, 'mountain landscape'],
  [/\bespa[cç]o\b|\bgal[aá]xia\b/gi, 'outer space nebula stars'],
  [/\brob[oô]\b/gi, 'futuristic robot'],
  [/\bgato\b/gi, 'cat'],
  [/\bcachorro\b|\bc[aã]o\b/gi, 'dog'],
  [/\btexugo\b|\bratel\b/gi, 'honey badger'],
  [/\bdrag[aã]o\b/gi, 'dragon'],
  [/\bcastelo\b/gi, 'castle'],
  [/\bpessoa\b|\bhomem\b|\bmulher\b/gi, 'person']
];

function buildFallbackEnglishPrompt(cleanedPt, visualStyle = 'cinematic') {
  let translated = cleanedPt;
  for (const [regex, en] of PT_EN_DICTIONARY) {
    translated = translated.replace(regex, en);
  }
  const styleTags = {
    cinematic: 'cinematic film still, dramatic lighting, volumetric smoke and light, high contrast, 35mm lens, photorealistic, detailed',
    cyberpunk: 'cyberpunk neon lighting, futuristic atmosphere, glowing reflections, high detail',
    anime: 'anime key visual, makoto shinkai style, dynamic animation frame, vibrant lighting',
    realistic: 'raw photo, ultra realistic, natural lighting, sharp focus, 8k uhd',
    minimal: 'clean minimalist composition, moody monochrome lighting, high contrast'
  };
  return `${translated}, ${styleTags[visualStyle] || styleTags.cinematic}`;
}

const PYTHON_VIDEO_RENDERER = `
import sys, os, json, math, base64, io
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

sys.stdout.reconfigure(encoding='utf-8')

arg1 = sys.argv[1]
if os.path.exists(arg1):
    with open(arg1, "r", encoding="utf-8") as f:
        payload = json.load(f)
else:
    payload = json.loads(arg1)
output_path = payload["outputPath"]
preview_gif_path = payload.get("previewGifPath") or ""
width = int(payload.get("width") or 1280)
height = int(payload.get("height") or 720)
fps = int(payload.get("fps") or 24)
duration = float(payload.get("durationSeconds") or 5.0)
output_format = (payload.get("outputFormat") or "mp4").lower()
camera_motion = payload.get("cameraMotion") or "kenburns_zoom_in"
visual_style = payload.get("visualStyle") or "cinematic"
show_subtitles = bool(payload.get("showSubtitles", False))
prompt = (payload.get("prompt") or "").strip()
is_action_explosion = bool(payload.get("isActionExplosion", False))
image_paths = [p for p in (payload.get("imagePaths") or []) if p and os.path.exists(p)]

total_frames = max(12, int(round(fps * duration)))

def load_font(size):
    for candidate in ["segoeui.ttf", "arial.ttf", "calibri.ttf"]:
        try:
            win_font = os.path.join(os.environ.get("WINDIR", "C:\\\\Windows"), "Fonts", candidate)
            if os.path.exists(win_font):
                return ImageFont.truetype(win_font, size)
        except Exception:
            pass
    return ImageFont.load_default()

font_sub = load_font(max(16, int(height * 0.032)))

def wrap_text(text, max_chars=48):
    words = text.split()
    lines, cur, cur_len = [], [], 0
    for w in words:
        if cur_len + len(w) + 1 > max_chars and cur:
            lines.append(" ".join(cur))
            cur, cur_len = [w], len(w)
        else:
            cur.append(w)
            cur_len += len(w) + 1
    if cur:
        lines.append(" ".join(cur))
    return lines[:2]

# Carrega quadros-chave em resolução com margem (1.20x) para permitir movimento de câmera e tremor de impacto
margin_scale = 1.20
work_w = int(round(width * margin_scale))
work_h = int(round(height * margin_scale))

keyframes_bgr = []
for ip in image_paths:
    try:
        with Image.open(ip) as im:
            rgb = im.convert("RGB")
            scale = max(work_w / float(rgb.width), work_h / float(rgb.height))
            nw = max(work_w, int(round(rgb.width * scale)))
            nh = max(work_h, int(round(rgb.height * scale)))
            resized = rgb.resize((nw, nh), Image.Resampling.LANCZOS)
            x0 = (nw - work_w) // 2
            y0 = (nh - work_h) // 2
            cropped = resized.crop((x0, y0, x0 + work_w, y0 + work_h))
            bgr = cv2.cvtColor(np.array(cropped), cv2.COLOR_RGB2BGR)
            keyframes_bgr.append(bgr)
    except Exception:
        pass

# Pré-calcula Optical Flow denso (Farneback) entre os quadros-chave da IA para interpolar movimento real de objetos, fogo e fumaça
flows_forward = []
flows_backward = []
flow_scale = 0.5
fw = max(64, int(work_w * flow_scale))
fh = max(64, int(work_h * flow_scale))

if len(keyframes_bgr) >= 2:
    for i in range(len(keyframes_bgr) - 1):
        g1 = cv2.cvtColor(cv2.resize(keyframes_bgr[i], (fw, fh)), cv2.COLOR_BGR2GRAY)
        g2 = cv2.cvtColor(cv2.resize(keyframes_bgr[i + 1], (fw, fh)), cv2.COLOR_BGR2GRAY)
        ff = cv2.calcOpticalFlowFarneback(g1, g2, None, 0.5, 3, 15, 3, 5, 1.2, 0)
        fb = cv2.calcOpticalFlowFarneback(g2, g1, None, 0.5, 3, 15, 3, 5, 1.2, 0)
        ff_full = cv2.resize(ff, (work_w, work_h)) / flow_scale
        fb_full = cv2.resize(fb, (work_w, work_h)) / flow_scale
        flows_forward.append(ff_full)
        flows_backward.append(fb_full)

grid_x, grid_y = np.meshgrid(np.arange(work_w, dtype=np.float32), np.arange(work_h, dtype=np.float32))

def interpolate_optical_flow(idx, alpha):
    f1 = keyframes_bgr[idx]
    f2 = keyframes_bgr[idx + 1]
    ff = flows_forward[idx]
    fb = flows_backward[idx]

    # Smoothstep para transição orgânica
    s_alpha = alpha * alpha * (3.0 - 2.0 * alpha)

    map1_x = grid_x - ff[:, :, 0] * s_alpha
    map1_y = grid_y - ff[:, :, 1] * s_alpha
    warped1 = cv2.remap(f1, map1_x, map1_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)

    map2_x = grid_x - fb[:, :, 0] * (1.0 - s_alpha)
    map2_y = grid_y - fb[:, :, 1] * (1.0 - s_alpha)
    warped2 = cv2.remap(f2, map2_x, map2_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)

    blended = cv2.addWeighted(warped1, 1.0 - s_alpha, warped2, s_alpha, 0)
    return blended

def apply_camera_and_effects(canvas_bgr, t_norm):
    ch, cw = canvas_bgr.shape[:2]

    # Tremor de câmera cinematográfico caso seja cena de explosão/impacto
    shake_x, shake_y = 0, 0
    if is_action_explosion and 0.22 <= t_norm <= 0.75:
        intensity = math.sin((t_norm - 0.22) / 0.53 * math.pi) * (width * 0.012)
        shake_x = int(math.sin(t_norm * 95.0) * intensity)
        shake_y = int(math.cos(t_norm * 115.0) * intensity)

    if camera_motion == "kenburns_zoom_in":
        zoom = 1.0 - 0.15 * t_norm
        crop_w = max(width, int(cw * zoom))
        crop_h = max(height, int(ch * zoom))
        x0 = (cw - crop_w) // 2 + shake_x
        y0 = (ch - crop_h) // 2 + shake_y
    elif camera_motion == "kenburns_zoom_out":
        zoom = 0.85 + 0.15 * t_norm
        crop_w = max(width, int(cw * zoom))
        crop_h = max(height, int(ch * zoom))
        x0 = (cw - crop_w) // 2 + shake_x
        y0 = (ch - crop_h) // 2 + shake_y
    elif camera_motion == "pan_left_right":
        crop_w, crop_h = width, height
        x0 = int((cw - width) * t_norm) + shake_x
        y0 = (ch - height) // 2 + shake_y
    elif camera_motion == "pan_bottom_top":
        crop_w, crop_h = width, height
        x0 = (cw - width) // 2 + shake_x
        y0 = int((ch - height) * (1.0 - t_norm)) + shake_y
    else:
        crop_w, crop_h = width, height
        x0 = (cw - width) // 2 + shake_x
        y0 = (ch - height) // 2 + shake_y

    x0 = max(0, min(cw - crop_w, x0))
    y0 = max(0, min(ch - crop_h, y0))
    cropped = canvas_bgr[y0:y0 + crop_h, x0:x0 + crop_w]
    if cropped.shape[1] != width or cropped.shape[0] != height:
        cropped = cv2.resize(cropped, (width, height), interpolation=cv2.INTER_LINEAR)

    # Clarão dinâmico e faíscas físicas se for cena de explosão/fogo
    if is_action_explosion:
        if 0.25 <= t_norm <= 0.48:
            flash = math.sin((t_norm - 0.25) / 0.23 * math.pi) * 0.28
            glow_layer = np.zeros_like(cropped)
            glow_layer[:, :] = (30, 140, 255) # BGR laranja/fogo intenso
            cropped = cv2.addWeighted(cropped, 1.0, glow_layer, flash, 0)

    return cropped

try:
    writer = None
    if output_format in ("mp4", "avi"):
        fourcc_code = "MJPG" if output_format == "avi" else "mp4v"
        writer = cv2.VideoWriter(output_path, cv2.VideoWriter_fourcc(*fourcc_code), float(fps), (width, height))
        if not writer.isOpened():
            raise RuntimeError("Não foi possível inicializar o codificador de vídeo local.")

    gif_frames = []
    gif_step = max(1, total_frames // 24)
    n_keys = len(keyframes_bgr)

    for f_idx in range(total_frames):
        t_norm = f_idx / float(max(1, total_frames - 1))

        if n_keys >= 2:
            scaled_pos = t_norm * (n_keys - 1)
            seg_idx = min(n_keys - 2, int(math.floor(scaled_pos)))
            seg_alpha = scaled_pos - seg_idx
            canvas_bgr = interpolate_optical_flow(seg_idx, seg_alpha)
        elif n_keys == 1:
            canvas_bgr = keyframes_bgr[0]
        else:
            # Fallback procedural caso modo nativo sem Forge seja executado em testes unitários rápidos
            canvas_bgr = np.zeros((work_h, work_w, 3), dtype=np.uint8)
            canvas_bgr[:, :] = (24, 18, 32)

        frame_bgr = apply_camera_and_effects(canvas_bgr, t_norm)

        if show_subtitles and prompt:
            pil_f = Image.fromarray(cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB))
            draw = ImageDraw.Draw(pil_f, "RGBA")
            wrapped = wrap_text(prompt, max_chars=max(26, int(width / 18)))
            box_h = len(wrapped) * int(height * 0.048) + int(height * 0.04)
            box_y0 = height - box_h - int(height * 0.04)
            margin_x = int(width * 0.08)
            draw.rounded_rectangle(
                [margin_x, box_y0, width - margin_x, height - int(height * 0.03)],
                radius=12,
                fill=(10, 10, 16, 185)
            )
            ty = box_y0 + int(height * 0.018)
            for line in wrapped:
                draw.text((margin_x + 20, ty), line, font=font_sub, fill=(245, 242, 246, 255))
                ty += int(height * 0.045)
            frame_bgr = cv2.cvtColor(np.array(pil_f), cv2.COLOR_RGB2BGR)

        if writer is not None:
            writer.write(frame_bgr)

        if output_format == "gif" or (preview_gif_path and (f_idx % gif_step == 0)):
            preview_scale = min(1.0, 540.0 / float(max(width, height)))
            pw = max(160, int(round(width * preview_scale)))
            ph = max(160, int(round(height * preview_scale)))
            rgb_small = cv2.cvtColor(cv2.resize(frame_bgr, (pw, ph), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB)
            gif_frames.append(Image.fromarray(rgb_small))

    if writer is not None:
        writer.release()

    if output_format == "gif" and gif_frames:
        gif_frames[0].save(
            output_path,
            save_all=True,
            append_images=gif_frames[1:],
            duration=max(40, int(1000 / max(1, len(gif_frames)) * duration)),
            loop=0
        )

    preview_data_url = ""
    if gif_frames:
        buf = io.BytesIO()
        gif_frames[0].save(
            buf,
            format="GIF",
            save_all=True,
            append_images=gif_frames[1:],
            duration=max(55, int((duration * 1000) / max(1, len(gif_frames)))),
            loop=0
        )
        if preview_gif_path:
            with open(preview_gif_path, "wb") as gf:
                gf.write(buf.getvalue())
        preview_data_url = "data:image/gif;base64," + base64.b64encode(buf.getvalue()).decode("ascii")

    print(json.dumps({
        "ok": True,
        "outputPath": output_path,
        "width": width,
        "height": height,
        "fps": fps,
        "totalFrames": total_frames,
        "durationSeconds": duration,
        "previewDataUrl": preview_data_url
    }))
except Exception as e:
    print(json.dumps({"ok": False, "error": str(e)}))
`;

async function runPythonVideoRenderer(payload, timeoutMs = 120000) {
  const pyBin = findPythonExe();
  const tmpFile = path.join(
    os.tmpdir(),
    `ratel_vidpipe_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.json`
  );
  try {
    await fsp.writeFile(tmpFile, JSON.stringify(payload), 'utf8');
    return await new Promise((resolve) => {
      execFile(
        pyBin,
        ['-c', PYTHON_VIDEO_RENDERER, tmpFile],
        {
          timeout: timeoutMs,
          windowsHide: true,
          maxBuffer: 48 * 1024 * 1024,
          env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
        },
        (err, stdout, stderr) => {
          if (err && !stdout) {
            resolve({ ok: false, error: stderr ? String(stderr).trim() : err.message });
            return;
          }
          try {
            const lines = String(stdout || '').trim().split(/\r?\n/).filter(Boolean);
            const last = lines[lines.length - 1] || '{}';
            resolve(JSON.parse(last));
          } catch (parseErr) {
            resolve({ ok: false, error: parseErr.message });
          }
        }
      );
    });
  } finally {
    fsp.unlink(tmpFile).catch(() => {});
  }
}

async function generateForgeKeyframeSequence({
  forgeHost,
  ollamaHost,
  rawPrompt,
  aspectRatio,
  visualStyle,
  onStatus,
  forgeController
}) {
  const host = String(forgeHost || 'http://127.0.0.1:7860').replace(/\/+$/, '');
  const candidates = [host, 'http://127.0.0.1:7860', 'http://localhost:7860'];
  const cleanedSubject = stripConversationalVideoPrefix(rawPrompt);

  if (typeof onStatus === 'function') {
    onStatus({ step: 1, detail: 'Traduzindo e otimizando prompt visual da cena…' });
  }

  // Verifica se o Forge está respondendo; se estiver offline, inicia automaticamente em segundo plano
  let activeHost = null;
  for (const cand of candidates) {
    try {
      const r = await fetch(`${cand}/sdapi/v1/options`, { signal: AbortSignal.timeout(2200) });
      if (r.ok) {
        activeHost = cand;
        break;
      }
    } catch (_) {}
  }

  if (!activeHost && forgeController) {
    const installInfo = typeof forgeController.findForgeInstall === 'function'
      ? forgeController.findForgeInstall()
      : { installed: false };
    if (installInfo && installInfo.installed) {
      if (typeof onStatus === 'function') {
        onStatus({ step: 1, detail: 'Iniciando o motor de IA visual (Stable Diffusion Forge) na GPU… aguarde ~20s' });
      }
      await forgeController.startForgeBackground({ restartIfRunning: false });
      const online = await forgeController.waitForForgeOnline(
        candidates,
        null,
        (st) => {
          if (typeof onStatus === 'function' && st?.detail) {
            onStatus({ step: 1, detail: st.detail });
          }
        },
        95000
      );
      if (online) {
        for (const cand of candidates) {
          try {
            const r = await fetch(`${cand}/sdapi/v1/options`, { signal: AbortSignal.timeout(2200) });
            if (r.ok) {
              activeHost = cand;
              break;
            }
          } catch (_) {}
        }
      }
    }
  }

  if (!activeHost) {
    throw new Error(
      'O motor visual Stable Diffusion Forge (127.0.0.1:7860) não está em execução. Inicie o gerador de imagens ou anexe imagens base.'
    );
  }

  let englishPrompt = buildFallbackEnglishPrompt(cleanedSubject, visualStyle);
  let negativePrompt = 'blurry, low quality, watermark, text, logo, deformed, ugly, bad anatomy';

  try {
    const prepared = await prepareImageRequest({
      prompt: cleanedSubject,
      negativePrompt,
      forgeCandidates: [activeHost],
      ollamaHost: ollamaHost || 'http://127.0.0.1:11434',
      optimize: true,
      onStatus: (st) => {
        if (typeof onStatus === 'function' && st?.detail) {
          onStatus({ step: 1, detail: st.detail });
        }
      },
      unloadTextModels: forgeController?.unloadOllamaModelsFromVram
    });
    if (prepared && prepared.prompt) {
      // Se o Qwen manteve em português por falha/timeout, garante tradução em inglês
      const hasPtVerb = /\b(carro|explodindo|preto|branco|fogo|cidade|floresta)\b/i.test(prepared.prompt);
      englishPrompt = hasPtVerb ? buildFallbackEnglishPrompt(cleanedSubject, visualStyle) : prepared.prompt;
      negativePrompt = prepared.negativePrompt || negativePrompt;
    }
  } catch (_) {
    if (forgeController?.unloadOllamaModelsFromVram) {
      await forgeController.unloadOllamaModelsFromVram(ollamaHost).catch(() => {});
    }
  }

  const weightedPrompt = buildWeightedStage1Prompt(englishPrompt, cleanedSubject);
  const sdSize = resolveSdGenerationSize(aspectRatio);
  const tempFiles = [];

  // Quadro-Chave 1 (Início da cena via txt2img com Pesos de Atenção Forçados)
  if (typeof onStatus === 'function') {
    onStatus({ step: 2, detail: `Etapa 1/3 · Gerando Quadro-Chave 1 na GPU (${sdSize.width}×${sdSize.height})…` });
  }

  const res1 = await fetch(`${activeHost}/sdapi/v1/txt2img`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: `${weightedPrompt}, beginning of action, high detail`,
      negative_prompt: negativePrompt,
      steps: 18,
      cfg_scale: 7.2,
      width: sdSize.width,
      height: sdSize.height,
      sampler_name: 'Euler a',
      seed: -1
    }),
    signal: AbortSignal.timeout(90000)
  });

  if (!res1.ok) {
    throw new Error(`Stable Diffusion Forge retornou HTTP ${res1.status} ao gerar o Quadro 1.`);
  }
  const data1 = await res1.json();
  let b64_1 = data1?.images?.[0];
  if (!b64_1) throw new Error('Forge não retornou imagem para o Quadro 1.');

  // Executa o Pipeline de 3 Etapas no Quadro-Chave 1 (Filtro de Nitidez + Juiz Visual com Autocorreção)
  try {
    const verifiedKf1 = await runThreeStageImagePipeline({
      forgeHost: activeHost,
      baseImageB64: b64_1,
      englishPrompt: weightedPrompt,
      originalPrompt: cleanedSubject,
      negativePrompt,
      width: sdSize.width,
      height: sdSize.height,
      onStatus: (st) => {
        if (typeof onStatus === 'function' && st?.detail) {
          onStatus({ step: 2, detail: st.detail });
        }
      }
    });
    if (verifiedKf1 && verifiedKf1.imageBase64) {
      b64_1 = verifiedKf1.imageBase64;
    }
  } catch (_) {}

  let baseSeed = -1;
  try {
    const infoObj = typeof data1.info === 'string' ? JSON.parse(data1.info) : data1.info;
    if (infoObj && typeof infoObj.seed === 'number') baseSeed = infoObj.seed;
  } catch (_) {}

  const f1Path = path.join(os.tmpdir(), `ratel_vkf1_${Date.now()}.png`);
  await fsp.writeFile(f1Path, Buffer.from(b64_1, 'base64'));
  tempFiles.push(f1Path);

  // Quadro-Chave 2 (Clímax da ação via img2img coerente com o Quadro 1)
  if (typeof onStatus === 'function') {
    onStatus({ step: 3, detail: 'Gerando Quadro-Chave 2/3 na GPU (evolução de movimento img2img)…' });
  }

  let b64_2 = b64_1;
  try {
    const res2 = await fetch(`${activeHost}/sdapi/v1/img2img`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        init_images: [b64_1],
        prompt: `${englishPrompt}, intense climax of action, expanding motion, dynamic sparks and volumetric lighting`,
        negative_prompt: negativePrompt,
        denoising_strength: 0.46,
        steps: 16,
        cfg_scale: 7.5,
        width: sdSize.width,
        height: sdSize.height,
        sampler_name: 'Euler a',
        seed: baseSeed > 0 ? baseSeed + 1 : -1
      }),
      signal: AbortSignal.timeout(75000)
    });
    if (res2.ok) {
      const data2 = await res2.json();
      if (data2?.images?.[0]) {
        b64_2 = data2.images[0];
        const f2Path = path.join(os.tmpdir(), `ratel_vkf2_${Date.now()}.png`);
        await fsp.writeFile(f2Path, Buffer.from(b64_2, 'base64'));
        tempFiles.push(f2Path);
      }
    }
  } catch (_) {}

  // Quadro-Chave 3 (Continuação/Desfecho do movimento via img2img a partir do Quadro 2)
  if (typeof onStatus === 'function') {
    onStatus({ step: 3, detail: 'Gerando Quadro-Chave 3/3 na GPU (finalização de movimento img2img)…' });
  }

  try {
    const res3 = await fetch(`${activeHost}/sdapi/v1/img2img`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        init_images: [b64_2],
        prompt: `${englishPrompt}, peak aftermath motion, billowing smoke, glowing embers, dramatic atmosphere`,
        negative_prompt: negativePrompt,
        denoising_strength: 0.44,
        steps: 16,
        cfg_scale: 7.5,
        width: sdSize.width,
        height: sdSize.height,
        sampler_name: 'Euler a',
        seed: baseSeed > 0 ? baseSeed + 2 : -1
      }),
      signal: AbortSignal.timeout(75000)
    });
    if (res3.ok) {
      const data3 = await res3.json();
      if (data3?.images?.[0]) {
        const f3Path = path.join(os.tmpdir(), `ratel_vkf3_${Date.now()}.png`);
        await fsp.writeFile(f3Path, Buffer.from(data3.images[0], 'base64'));
        tempFiles.push(f3Path);
      }
    }
  } catch (_) {}

  return { tempFiles, englishPrompt };
}

async function generateVideo(payload = {}, userDataDir = os.tmpdir(), forgeController = null) {
  const startedAt = Date.now();
  const config = {
    ...DEFAULT_VIDEO_CONFIG,
    ...(payload.config || {}),
    ...(payload || {})
  };
  const onStatus = typeof payload.onStatus === 'function' ? payload.onStatus : null;
  const rawPrompt = String(payload.prompt || '').trim();
  const cleanedPrompt = stripConversationalVideoPrefix(rawPrompt);

  if (!cleanedPrompt && (!Array.isArray(payload.imagePaths) || !payload.imagePaths.length)) {
    throw new Error('Digite o que deve acontecer no vídeo ou selecione imagens de referência.');
  }

  const dims = resolveDimensions(config.aspectRatio, config.resolution);
  const fps = [24, 30, 60].includes(Number(config.fps)) ? Number(config.fps) : 24;
  const durationSeconds = Math.max(2, Math.min(30, Number(config.durationSeconds) || 5));
  const outputFormat = ['mp4', 'gif', 'avi'].includes(String(config.outputFormat || '').toLowerCase())
    ? String(config.outputFormat).toLowerCase()
    : 'mp4';

  const isAnonymous = Boolean(payload.anonymous || config.anonymous);
  const targetDir = isAnonymous
    ? path.join(os.tmpdir(), 'ratel-anon-media')
    : (config.outputDir && fs.existsSync(config.outputDir)
        ? config.outputDir
        : path.join(userDataDir, 'generated-videos'));
  await fsp.mkdir(targetDir, { recursive: true });

  const slug = isAnonymous
    ? 'anon-vid'
    : ((cleanedPrompt || 'video-ratel')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 32) || 'video-ratel');

  const stamp = Date.now().toString(36);
  const outputPath = path.join(targetDir, `${slug}-${stamp}.${outputFormat}`);
  const previewGifPath = path.join(targetDir, `${slug}-${stamp}-preview.gif`);

  const imagePaths = Array.isArray(payload.imagePaths) ? [...payload.imagePaths] : [];
  let tempForgeFiles = [];
  let translatedPrompt = cleanedPrompt;

  if (imagePaths.length === 0 && config.generateForgeKeyframes !== false) {
    const seqRes = await generateForgeKeyframeSequence({
      forgeHost: config.forgeHost,
      ollamaHost: forgeController?.getOllamaHost ? forgeController.getOllamaHost() : undefined,
      rawPrompt: cleanedPrompt,
      aspectRatio: config.aspectRatio,
      visualStyle: config.visualStyle,
      onStatus,
      forgeController
    });
    tempForgeFiles = seqRes.tempFiles || [];
    translatedPrompt = seqRes.englishPrompt || cleanedPrompt;
    imagePaths.push(...tempForgeFiles);
  }

  const isActionExplosion = /\b(explod|explos|fogo|fire|flame|bomb|impact|crash|blast)\b/i.test(
    `${cleanedPrompt} ${translatedPrompt}`
  );

  if (typeof onStatus === 'function') {
    onStatus({
      step: 4,
      detail: `Interpolando movimento com Optical Flow (${fps} FPS · ${dims.width}×${dims.height}) e codificando .${outputFormat.toUpperCase()}…`
    });
  }

  try {
    const res = await runPythonVideoRenderer({
      outputPath,
      previewGifPath,
      width: dims.width,
      height: dims.height,
      fps,
      durationSeconds,
      outputFormat,
      cameraMotion: config.cameraMotion,
      visualStyle: config.visualStyle,
      showSubtitles: Boolean(config.showSubtitles),
      prompt: cleanedPrompt,
      isActionExplosion,
      imagePaths
    });

    if (!res || !res.ok) {
      throw new Error(res?.error || 'Falha ao renderizar o vídeo.');
    }

    const stat = await fsp.stat(outputPath);
    return {
      ok: true,
      anonymous: isAnonymous,
      outputPath,
      outputName: path.basename(outputPath),
      outputSize: stat.size,
      outputFormat,
      width: dims.width,
      height: dims.height,
      aspectRatio: config.aspectRatio,
      resolution: config.resolution,
      fps,
      durationSeconds,
      totalFrames: res.totalFrames,
      keyframesCount: imagePaths.length,
      engineUsed: tempForgeFiles.length ? `Forge IA (${tempForgeFiles.length} quadros + Optical Flow)` : config.engine,
      previewDataUrl: res.previewDataUrl || '',
      previewGifPath: fs.existsSync(previewGifPath) ? previewGifPath : null,
      durationMs: Date.now() - startedAt,
      prompt: cleanedPrompt,
      translatedPrompt
    };
  } finally {
    for (const tf of tempForgeFiles) {
      if (tf && fs.existsSync(tf)) {
        fsp.unlink(tf).catch(() => {});
      }
    }
  }
}

function registerVideoGenerator({ app, ipcMain, BrowserWindow, dialog, forgeController }) {
  const userDataDir = app && typeof app.getPath === 'function' ? app.getPath('userData') : os.tmpdir();
  const configFile = path.join(userDataDir, 'ratel-video-config.json');

  function loadConfig() {
    try {
      if (fs.existsSync(configFile)) {
        const raw = JSON.parse(fs.readFileSync(configFile, 'utf8'));
        return { ...DEFAULT_VIDEO_CONFIG, ...(raw || {}) };
      }
    } catch (_) {}
    return { ...DEFAULT_VIDEO_CONFIG };
  }

  function saveConfig(partial = {}) {
    const merged = { ...loadConfig(), ...(partial || {}) };
    try {
      fs.writeFileSync(configFile, JSON.stringify(merged, null, 2), 'utf8');
    } catch (_) {}
    return merged;
  }

  function windowFor(sender) {
    return BrowserWindow.fromWebContents(sender) || BrowserWindow.getFocusedWindow();
  }

  ipcMain.handle('video:get-config', async () => ({
    ok: true,
    config: loadConfig()
  }));

  ipcMain.handle('video:save-config', async (_event, newConfig) => ({
    ok: true,
    config: saveConfig(newConfig || {})
  }));

  ipcMain.handle('video:save-copy', async (event, { sourcePath, format = 'mp4' } = {}) => {
    if (!sourcePath || !fs.existsSync(sourcePath)) {
      return { ok: false, error: 'O arquivo de vídeo temporário não existe mais no disco.' };
    }
    const ext = String(format || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
    const res = await dialog.showSaveDialog(windowFor(event.sender), {
      title: 'Salvar cópia do vídeo',
      buttonLabel: 'Salvar vídeo',
      defaultPath: path.join(app.getPath('videos'), `video-ratel-${Date.now()}.${ext}`),
      filters: [{ name: `Vídeo (.${ext.toUpperCase()})`, extensions: [ext] }]
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    try {
      fs.copyFileSync(sourcePath, res.filePath);
      return { ok: true, filePath: res.filePath };
    } catch (err) {
      return { ok: false, error: err.message || 'Não foi possível salvar a cópia do vídeo.' };
    }
  });

  ipcMain.handle('video:pick-images', async (event) => {
    const result = await dialog.showOpenDialog(windowFor(event.sender), {
      title: 'Selecionar imagens/cenas para o vídeo',
      buttonLabel: 'Usar no Vídeo',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }
      ]
    });
    if (result.canceled || !result.filePaths?.length) {
      return { ok: true, canceled: true, files: [] };
    }
    const files = result.filePaths.map((fp) => ({
      path: fp,
      name: path.basename(fp)
    }));
    return { ok: true, canceled: false, files };
  });

  ipcMain.handle('video:generate', async (event, payload = {}) => {
    try {
      const savedCfg = loadConfig();
      const sendStatus = (st) => {
        if (event?.sender && !event.sender.isDestroyed?.()) {
          event.sender.send('video:status', st);
        }
      };
      return await generateVideo(
        {
          ...payload,
          onStatus: sendStatus,
          config: { ...savedCfg, ...(payload.config || {}) }
        },
        userDataDir,
        forgeController
      );
    } catch (err) {
      return { ok: false, error: err.message || 'Erro ao gerar vídeo.' };
    }
  });
}

module.exports = {
  DEFAULT_VIDEO_CONFIG,
  resolveDimensions,
  stripConversationalVideoPrefix,
  buildFallbackEnglishPrompt,
  generateVideo,
  registerVideoGenerator
};
