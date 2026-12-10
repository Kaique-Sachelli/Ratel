'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const {
  DEFAULT_DRIVE_FOLDER_URL,
  PRIFMA_CORE_BRAND_KIT,
  syncDriveStyleReferences,
  loadCachedDriveManifest
} = require('./drive-style-sync');

const STAGE_DEFS = [
  { id: 1, key: 'virals', label: '01 · Busca de Virais', owner: 'Ratel' },
  { id: 2, key: 'analysis', label: '02 · Análise & Ranking', owner: 'Ratel' },
  { id: 3, key: 'disassemble', label: '03 · Desmontagem', owner: 'Ratel' },
  { id: 4, key: 'script', label: '04 · Texto e Roteiro', owner: 'Ratel' },
  { id: 5, key: 'voice', label: '05 · Voz & Limpeza', owner: 'Modo Vídeo' },
  { id: 6, key: 'frames', label: '06 · Criação de Frames', owner: 'Ratel → Gemini' },
  { id: 7, key: 'captions', label: '07 · Legendas / Diagramação', owner: 'Ratel' },
  { id: 8, key: 'audio', label: '08 · Som & -14 LUFS', owner: 'Modo Vídeo' },
  { id: 9, key: 'delivery', label: '09 · Conferência & Entrega', owner: 'Aprovação' }
];

const DEFAULT_CONFIG = {
  outputFormat: 'reel', // 'reel' | 'carousel'
  visualMediaType: 'images', // 'videos' | 'images'
  visualEngine: 'gemini_api', // 'gemini_api' | 'gemini_web' | 'forge_local' | 'editorial'
  collectorSource: 'auto', // 'auto' | 'instagram_links' | 'apify'
  companyName: PRIFMA_CORE_BRAND_KIT.companyName,
  websiteUrl: PRIFMA_CORE_BRAND_KIT.websiteUrl,
  brandEmail: PRIFMA_CORE_BRAND_KIT.email,
  brandPhone: PRIFMA_CORE_BRAND_KIT.phone,
  driveFolderUrl: DEFAULT_DRIVE_FOLDER_URL,
  useDriveReferences: true,
  niche: PRIFMA_CORE_BRAND_KIT.niche,
  topicHint: '',
  sampleSize: 30,
  manualUrls: '',
  creatorHandle: PRIFMA_CORE_BRAND_KIT.creatorHandle,
  creatorTone: PRIFMA_CORE_BRAND_KIT.tone,
  creatorVocabulary: PRIFMA_CORE_BRAND_KIT.vocabulary,
  creatorRules: PRIFMA_CORE_BRAND_KIT.rules,
  visualStyle: 'prifma_dark',
  voiceName: 'pt-BR-FranciscaNeural',
  voiceRate: '+6%',
  customAudioPath: '',
  enableSfx: true,
  ollamaHost: 'http://127.0.0.1:11434',
  ollamaModel: 'qwen3.5:4b',
  forgeHost: 'http://127.0.0.1:7860',
  geminiApiKey: '',
  apifyToken: '',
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

function slugify(str) {
  return String(str || 'conteudo')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 42) || 'conteudo';
}

/**
 * Etapa 02 — Pontuação determinística de potencial viral (views × comentários × recência)
 */
function scoreViralPotential(item = {}, nowDate = new Date()) {
  const views = Math.max(0, Number(item.views) || 0);
  const comments = Math.max(0, Number(item.comments) || 0);
  const likes = Math.max(0, Number(item.likes) || 0);
  const duration = Number(item.duration) || 35;

  const viewScore = Math.min(55, Math.log10(views + 10) * 9.2);
  const engagementRate = views > 0 ? (comments * 6 + likes * 0.4) / views : 0;
  const engagementScore = Math.min(30, engagementRate * 950 + Math.log10(comments + 1) * 5.2);

  let recencyScore = 6;
  const rawDate = String(item.uploadDate || '');
  if (/^\d{8}$/.test(rawDate)) {
    const dt = new Date(`${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}T00:00:00Z`);
    const daysAgo = Math.max(0, (nowDate.getTime() - dt.getTime()) / 86400000);
    if (daysAgo <= 30) recencyScore = 10;
    else if (daysAgo <= 90) recencyScore = 6;
    else recencyScore = 3;
  }

  const durationBonus = duration >= 12 && duration <= 75 ? 5 : 2;
  const total = Math.min(100, Math.round(viewScore + engagementScore + recencyScore + durationBonus));
  return {
    score: total,
    engagementPct: Number((views > 0 ? ((comments + likes) / views) * 100 : 0).toFixed(2))
  };
}

function rankViralVideos(items = [], topN = 3) {
  const ranked = items
    .map((item) => {
      const metrics = scoreViralPotential(item);
      return { ...item, ...metrics };
    })
    .sort((a, b) => b.score - a.score || (b.views || 0) - (a.views || 0));

  return {
    ranked,
    topReferences: ranked.slice(0, Math.max(1, topN))
  };
}

function extractJsonObject(rawText = '') {
  const txt = String(rawText || '').trim();
  const fenced = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : txt;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch (_) {
    return null;
  }
}

async function callOllamaJson({ host, model, system, prompt, timeoutMs = 45000 }) {
  const baseUrl = String(host || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({
        model: model || 'qwen3.5:4b',
        stream: false,
        format: 'json',
        options: { temperature: 0.65, num_predict: 1400 },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt }
        ]
      })
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = data?.message?.content || '';
    return extractJsonObject(content);
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function buildFallbackSkeleton(niche, references = []) {
  const topTitle = references[0]?.title || `Tendência de ${niche}`;
  return {
    referenceTitle: topTitle,
    gancho: `Pare tudo: quase ninguém está aproveitando esse atalho em ${niche}.`,
    problema: `A maioria perde horas repetindo tarefas manuais sem método claro e trava antes de ver resultado.`,
    virada: `Quando você aplica um fluxo estruturado em 3 passos simples com IA, o trabalho cai de horas para minutos.`,
    chamada: `Salva esse conteúdo para aplicar hoje e comenta "QUERO" para receber o passo a passo completo.`
  };
}

function buildFallbackContent(cfg, skeleton) {
  const topic = cfg.topicHint || cfg.niche || PRIFMA_CORE_BRAND_KIT.niche;
  const styleTag = {
    prifma_dark: PRIFMA_CORE_BRAND_KIT.stylePromptDark,
    prifma_light: PRIFMA_CORE_BRAND_KIT.stylePromptLight,
    cinematic: 'cinematic lighting, ultra detailed, dramatic depth of field, 4k',
    cyberpunk: 'futuristic neon cyberpunk aesthetic, dark moody lighting, vibrant glow, 4k',
    anime: 'modern high-budget anime key visual, sharp linework, dramatic light, 4k',
    realistic: 'editorial photography, sharp focus, studio lighting, photorealistic, 4k',
    minimal: 'minimalist luxury dark editorial design, clean geometric shadows, gold accent, 4k'
  }[cfg.visualStyle] || PRIFMA_CORE_BRAND_KIT.stylePromptDark;

  if (cfg.outputFormat === 'carousel') {
    return {
      title: `Carrossel 4 Páginas — ${topic}`,
      caption: `${skeleton.gancho}\n\nArraste para o lado e veja os 4 passos aplicados a ${topic}. Salve para consultar depois!`,
      slides: [
        {
          page: 1,
          pillar: 'Gancho',
          headline: `O erro invisível em ${topic}`,
          body: skeleton.gancho,
          ctaBadge: 'Deslize →',
          visualPrompt: `Dramatic conceptual editorial illustration representing a breakthrough in ${topic}, bold focal point, ${styleTag}, vertical 4:5 composition, no text`
        },
        {
          page: 2,
          pillar: 'Problema',
          headline: 'Por que quase todo mundo trava aqui',
          body: skeleton.problema,
          ctaBadge: 'Deslize →',
          visualPrompt: `Visual metaphor of creative overwhelm and cluttered workflow transforming into clarity in ${topic}, moody atmospheric lighting, ${styleTag}, vertical 4:5 composition, no text`
        },
        {
          page: 3,
          pillar: 'Virada',
          headline: 'A virada em 3 passos práticos',
          body: skeleton.virada,
          ctaBadge: 'Deslize →',
          visualPrompt: `Glowing futuristic precision system and clean illuminated pathway symbolizing mastery in ${topic}, golden and crimson highlights, ${styleTag}, vertical 4:5 composition, no text`
        },
        {
          page: 4,
          pillar: 'Chamada',
          headline: 'Aplique hoje no seu projeto',
          body: skeleton.chamada,
          ctaBadge: 'Salve · Comente · Compartilhe',
          visualPrompt: `Inspiring triumphant studio workspace with warm golden rays and modern aesthetic for ${topic}, ${styleTag}, vertical 4:5 composition, no text`
        }
      ]
    };
  }

  return {
    title: `Reel — ${topic}`,
    caption: `${skeleton.gancho} #${slugify(topic).replace(/-/g, '')}`,
    narration: `${skeleton.gancho} ${skeleton.problema} ${skeleton.virada} ${skeleton.chamada}`,
    scenes: [
      {
        index: 1,
        pillar: 'Gancho (0–3s)',
        narration: skeleton.gancho,
        visualPrompt: `Eye-catching opening shot about ${topic}, high energy kinetic composition, ${styleTag}, vertical 9:16 portrait framing, no text`
      },
      {
        index: 2,
        pillar: 'Problema',
        narration: skeleton.problema,
        visualPrompt: `Dramatic close-up showing the common frustration and bottleneck in ${topic}, moody shadows, ${styleTag}, vertical 9:16 portrait framing, no text`
      },
      {
        index: 3,
        pillar: 'Virada',
        narration: skeleton.virada,
        visualPrompt: `Dynamic transformation scene revealing smart AI-powered breakthrough in ${topic}, glowing golden light beam, ${styleTag}, vertical 9:16 portrait framing, no text`
      },
      {
        index: 4,
        pillar: 'Chamada (CTA)',
        narration: skeleton.chamada,
        visualPrompt: `Clean inspiring final shot showing finished results and creative momentum in ${topic}, warm cinematic bokeh, ${styleTag}, vertical 9:16 portrait framing, no text`
      }
    ]
  };
}

/**
 * Etapa 01 (opcional) — Coletor Apify para 30 Reels reais do Instagram (últimos 30 dias)
 */
async function collectViaApify({ niche, limit = 30, apifyToken }) {
  if (!apifyToken) return null;
  const tag = slugify(niche).replace(/-/g, '') || 'inteligenciaartificial';
  const url = `https://api.apify.com/v2/acts/apify~instagram-hashtag-scraper/run-sync-get-dataset-items?token=${encodeURIComponent(apifyToken)}&timeout=60`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      hashtags: [tag],
      resultsLimit: Math.min(30, limit),
      resultsType: 'reels'
    })
  });
  if (!res.ok) return null;
  const rows = await res.json();
  if (!Array.isArray(rows) || !rows.length) return null;

  const cutoff = Date.now() - 30 * 86400000;
  return rows
    .filter((r) => !r.timestamp || new Date(r.timestamp).getTime() >= cutoff)
    .slice(0, limit)
    .map((r, idx) => ({
      id: String(r.id || r.shortCode || `ig-${idx + 1}`),
      title: String(r.caption || `Reel #${idx + 1}`).split('\n')[0].slice(0, 140),
      caption: String(r.caption || '').slice(0, 600),
      url: String(r.url || (r.shortCode ? `https://www.instagram.com/reel/${r.shortCode}/` : '')),
      views: Number(r.videoPlayCount || r.videoViewCount || r.likesCount * 8 || 0),
      comments: Number(r.commentsCount || 0),
      likes: Number(r.likesCount || 0),
      duration: Number(r.videoDuration || 30),
      uploadDate: r.timestamp ? new Date(r.timestamp).toISOString().slice(0, 10).replace(/-/g, '') : '',
      channel: String(r.ownerUsername || 'Instagram'),
      platform: 'Instagram Reels',
      thumbnail: String(r.displayUrl || '')
    }));
}

/**
 * Etapa 06 — Motor Gemini API (Multimodal com imagens de referência do Drive + Imagen 3 + Veo)
 */
async function generateGeminiApiImage({ apiKey, prompt, aspectRatio = '9:16', outputPath, referenceImages = [] }) {
  if (!apiKey) return { ok: false, error: 'Chave da API do Gemini não configurada.' };

  // Prepara até 2 imagens de referência baixadas do Google Drive como parâmetro multimodal para o Gemini
  const refParts = [];
  for (const ref of (referenceImages || []).slice(0, 2)) {
    try {
      if (!ref?.path || !fs.existsSync(ref.path)) continue;
      const buf = await fsp.readFile(ref.path);
      if (buf.length < 1500 || buf.length > 6 * 1024 * 1024) continue;
      refParts.push({
        inlineData: {
          mimeType: ref.mimeType || 'image/png',
          data: buf.toString('base64')
        }
      });
    } catch (_) {}
  }

  // 1) Se há imagens de referência do Drive, prioriza Gemini multimodal (envia as imagens reais como parâmetro de estilo!)
  const multimodalModels = ['gemini-2.5-flash-image', 'gemini-2.0-flash-exp-image-generation'];
  if (refParts.length > 0) {
    for (const modelName of multimodalModels) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const styleInstruction =
          `Use the attached reference post images from our brand ONLY as visual style, color palette, lighting, and graphic language inspiration. ` +
          `Do NOT copy text from the references. Generate a fresh, clean background/visual artwork (${aspectRatio} aspect ratio, no text overlay) for: ${prompt}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [...refParts, { text: styleInstruction }] }],
            generationConfig: { responseModalities: ['IMAGE', 'TEXT'] }
          })
        });
        if (res.ok) {
          const data = await res.json();
          const parts = data?.candidates?.[0]?.content?.parts || [];
          const imgPart = parts.find((p) => p.inlineData?.data);
          if (imgPart?.inlineData?.data) {
            await fsp.writeFile(outputPath, Buffer.from(imgPart.inlineData.data, 'base64'));
            return { ok: true, path: outputPath, engine: `${modelName}+drive-ref`, usedReferences: refParts.length };
          }
        }
      } catch (_) {}
    }
  }

  // 2) Tenta Imagen 3 oficial
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        instances: [{ prompt }],
        parameters: { sampleCount: 1, aspectRatio }
      })
    });
    if (res.ok) {
      const data = await res.json();
      const b64 = data?.predictions?.[0]?.bytesBase64Encoded;
      if (b64) {
        await fsp.writeFile(outputPath, Buffer.from(b64, 'base64'));
        return { ok: true, path: outputPath, engine: 'gemini-imagen-3', usedReferences: 0 };
      }
    }
  } catch (_) {}

  // 3) Fallback: Gemini Flash Image sem referência
  for (const modelName of multimodalModels) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Generate a high quality image (${aspectRatio} aspect ratio, no text overlay): ${prompt}` }] }],
          generationConfig: { responseModalities: ['IMAGE', 'TEXT'] }
        })
      });
      if (res.ok) {
        const data = await res.json();
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find((p) => p.inlineData?.data);
        if (imgPart?.inlineData?.data) {
          await fsp.writeFile(outputPath, Buffer.from(imgPart.inlineData.data, 'base64'));
          return { ok: true, path: outputPath, engine: modelName, usedReferences: 0 };
        }
      }
    } catch (_) {}
  }

  return { ok: false, error: 'API do Gemini não retornou imagem (verifique chave/cota).' };
}

async function generateGeminiApiVideo({ apiKey, prompt, aspectRatio = '9:16', outputPath }) {
  if (!apiKey) return { ok: false, error: 'Chave da API do Gemini não configurada.' };
  try {
    const startUrl = `https://generativelanguage.googleapis.com/v1beta/models/veo-2.0-generate-001:predictLongRunning?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(startUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        instances: [{ prompt }],
        parameters: { aspectRatio, durationSeconds: 5, personGeneration: 'allow_adult' }
      })
    });
    if (!res.ok) return { ok: false, error: `Veo HTTP ${res.status}` };
    const op = await res.json();
    const opName = op?.name;
    if (!opName) return { ok: false, error: 'Operação Veo sem identificador.' };

    // Poll até 90s
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 4500));
      const pollRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/${opName}?key=${encodeURIComponent(apiKey)}`);
      if (!pollRes.ok) continue;
      const poll = await pollRes.json();
      if (poll.done) {
        const uri = poll?.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
        if (uri) {
          const dlUrl = uri.includes('?') ? `${uri}&key=${encodeURIComponent(apiKey)}` : `${uri}?key=${encodeURIComponent(apiKey)}`;
          const vRes = await fetch(dlUrl);
          if (vRes.ok) {
            const buf = Buffer.from(await vRes.arrayBuffer());
            await fsp.writeFile(outputPath, buf);
            return { ok: true, path: outputPath, engine: 'gemini-veo-2' };
          }
        }
        return { ok: false, error: 'Veo concluiu sem URI de vídeo.' };
      }
    }
    return { ok: false, error: 'Timeout aguardando Veo.' };
  } catch (err) {
    return { ok: false, error: err?.message || 'Erro no Gemini Veo.' };
  }
}

async function generateForgeImage({ forgeHost, prompt, width = 512, height = 896, outputPath }) {
  const baseUrl = String(forgeHost || 'http://127.0.0.1:7860').replace(/\/+$/, '');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 90000);
  try {
    const res = await fetch(`${baseUrl}/sdapi/v1/txt2img`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({
        prompt,
        negative_prompt: 'text, watermark, logo, blurry, lowres, ugly, deformed, bad anatomy',
        steps: 22,
        cfg_scale: 7,
        width,
        height
      })
    });
    if (!res.ok) return { ok: false, error: `Forge HTTP ${res.status}` };
    const data = await res.json();
    const b64 = data?.images?.[0];
    if (!b64) return { ok: false, error: 'Forge não retornou imagem.' };
    await fsp.writeFile(outputPath, Buffer.from(b64, 'base64'));
    return { ok: true, path: outputPath, engine: 'forge-local' };
  } catch (err) {
    return { ok: false, error: err?.message || 'Forge indisponível.' };
  } finally {
    clearTimeout(timer);
  }
}

function createContentStudio({
  userDataDir,
  BrowserWindow,
  clipboard,
  emitState = () => {}
} = {}) {
  const baseDir = userDataDir || path.join(os.tmpdir(), 'ratel-content-studio');
  const configPath = path.join(baseDir, 'content-studio-config.json');
  const defaultOutDir = path.join(baseDir, 'content-studio-outputs');
  const driveRefDir = path.join(baseDir, 'content-studio-references', 'drive');
  const workerScript = path.join(__dirname, 'content-studio-worker.py');
  const pythonExe = findPythonExe();

  let config = { ...DEFAULT_CONFIG };
  try {
    if (fs.existsSync(configPath)) {
      config = { ...DEFAULT_CONFIG, ...JSON.parse(fs.readFileSync(configPath, 'utf8')) };
    }
  } catch (_) {}

  let driveStyle = loadCachedDriveManifest(driveRefDir);

  let geminiWin = null;
  let geminiPendingResolver = null;
  let geminiTargetDir = null;

  let runState = {
    status: 'idle', // 'idle' | 'running' | 'paused' | 'awaiting_approval' | 'approved' | 'error' | 'cancelled'
    paused: false,
    cancelled: false,
    currentStage: 0,
    runId: null,
    projectDir: '',
    outputFormat: config.outputFormat,
    visualMediaType: config.visualMediaType,
    stages: STAGE_DEFS.map((s) => ({ ...s, status: 'pending', detail: '' })),
    logs: [],
    virals: [],
    topReferences: [],
    skeleton: null,
    scriptData: null,
    narration: null,
    frames: [],
    deliverable: null,
    error: null
  };

  let pauseWaiters = [];

  function saveConfig(patch = {}) {
    config = { ...config, ...patch };
    try {
      fs.mkdirSync(baseDir, { recursive: true });
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
    } catch (_) {}
    emit();
    return { ...config };
  }

  function getSnapshot() {
    return {
      config: { ...config },
      driveStyle: driveStyle ? { ...driveStyle } : null,
      brandKit: PRIFMA_CORE_BRAND_KIT,
      run: {
        ...runState,
        stages: runState.stages.map((s) => ({ ...s })),
        logs: runState.logs.slice(-60)
      }
    };
  }

  async function syncDriveReferences(customUrl = '') {
    const folderUrl = String(customUrl || config.driveFolderUrl || DEFAULT_DRIVE_FOLDER_URL).trim();
    if (!folderUrl) return { ok: false, error: 'Informe o link da pasta do Google Drive.' };
    if (folderUrl !== config.driveFolderUrl) {
      saveConfig({ driveFolderUrl: folderUrl });
    }
    addLog('Acessando pasta do Google Drive para baixar posts de referência visual…', runState.currentStage || 0);
    const synced = await syncDriveStyleReferences({ folderUrl, destDir: driveRefDir, maxImages: 8, maxDepth: 2 });
    if (!synced.ok) {
      addLog(`Aviso Drive: ${synced.error}`, runState.currentStage || 0);
      return synced;
    }

    // Analisa paleta e padrão visual das imagens baixadas do Drive
    let analysis = null;
    try {
      const imgPaths = (synced.references || []).map((r) => r.path).filter(Boolean);
      if (imgPaths.length) {
        const aRes = await runPythonWorker({ action: 'analyze_style_references', imagePaths: imgPaths }, 45000);
        if (aRes?.ok) analysis = aRes;
      }
    } catch (_) {}

    driveStyle = { ...synced, analysis };
    try {
      await fsp.writeFile(path.join(driveRefDir, 'drive-manifest.json'), JSON.stringify(driveStyle, null, 2), 'utf8');
    } catch (_) {}

    addLog(
      `Drive sincronizado: ${synced.references.length} posts baixados (de ${synced.totalFoundInDrive} encontrados)` +
      `${synced.logo ? ' + logo ' + synced.logo.name : ''}.` +
      `${analysis?.summary ? ' ' + analysis.summary : ''}`,
      runState.currentStage || 0
    );
    emit();
    return { ok: true, driveStyle };
  }

  function applyPrifmaBrandPreset() {
    const next = saveConfig({
      companyName: PRIFMA_CORE_BRAND_KIT.companyName,
      websiteUrl: PRIFMA_CORE_BRAND_KIT.websiteUrl,
      brandEmail: PRIFMA_CORE_BRAND_KIT.email,
      brandPhone: PRIFMA_CORE_BRAND_KIT.phone,
      driveFolderUrl: DEFAULT_DRIVE_FOLDER_URL,
      useDriveReferences: true,
      creatorHandle: PRIFMA_CORE_BRAND_KIT.creatorHandle,
      niche: PRIFMA_CORE_BRAND_KIT.niche,
      creatorTone: PRIFMA_CORE_BRAND_KIT.tone,
      creatorVocabulary: PRIFMA_CORE_BRAND_KIT.vocabulary,
      creatorRules: PRIFMA_CORE_BRAND_KIT.rules,
      visualStyle: 'prifma_dark'
    });
    return { ok: true, config: next };
  }

  function pickReferencesForStyle(visualStyle) {
    const refs = driveStyle?.references || [];
    if (!refs.length) return [];
    if (visualStyle === 'prifma_dark') {
      const darkPreferred = refs.filter((r) => /php2shell|alerta|dark|campanha/i.test(`${r.folder} ${r.name}`));
      if (darkPreferred.length) return [...darkPreferred, ...refs.filter((r) => !darkPreferred.includes(r))].slice(0, 2);
    } else if (visualStyle === 'prifma_light') {
      const lightPreferred = refs.filter((r) => /posts gerais|automa|valores|trabalhamos|pronto/i.test(`${r.folder} ${r.name}`));
      if (lightPreferred.length) return [...lightPreferred, ...refs.filter((r) => !lightPreferred.includes(r))].slice(0, 2);
    }
    return refs.slice(0, 2);
  }

  function emit() {
    try {
      emitState(getSnapshot());
    } catch (_) {}
  }

  function addLog(msg, stageId = runState.currentStage) {
    const entry = {
      at: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      stage: stageId,
      message: String(msg)
    };
    runState.logs.push(entry);
    if (runState.logs.length > 150) runState.logs.shift();
    emit();
  }

  function setStage(stageId, status, detail = '') {
    runState.currentStage = stageId;
    const st = runState.stages.find((s) => s.id === stageId);
    if (st) {
      st.status = status;
      if (detail) st.detail = detail;
    }
    emit();
  }

  async function checkpoint() {
    if (runState.cancelled) throw new Error('Pipeline cancelado pelo usuário.');
    while (runState.paused && !runState.cancelled) {
      runState.status = 'paused';
      emit();
      await new Promise((resolve) => pauseWaiters.push(resolve));
    }
    if (runState.cancelled) throw new Error('Pipeline cancelado pelo usuário.');
    if (runState.status === 'paused') {
      runState.status = 'running';
      emit();
    }
  }

  function pause() {
    if (runState.status === 'running') {
      runState.paused = true;
      runState.status = 'paused';
      addLog('Pipeline pausado pelo usuário. Clique em Retomar quando quiser continuar.');
      emit();
    }
    return getSnapshot();
  }

  function resume() {
    if (runState.paused) {
      runState.paused = false;
      runState.status = 'running';
      const waiters = pauseWaiters.splice(0);
      waiters.forEach((fn) => fn());
      addLog('Pipeline retomado.');
      emit();
    }
    return getSnapshot();
  }

  function cancel() {
    runState.cancelled = true;
    runState.paused = false;
    runState.status = 'cancelled';
    const waiters = pauseWaiters.splice(0);
    waiters.forEach((fn) => fn());
    if (geminiPendingResolver) {
      const r = geminiPendingResolver;
      geminiPendingResolver = null;
      r({ ok: false, error: 'Cancelado' });
    }
    addLog('Pipeline cancelado.');
    emit();
    return getSnapshot();
  }

  function runPythonWorker(payload, timeoutMs = 180000) {
    return new Promise((resolve, reject) => {
      const tmpDir = path.join(os.tmpdir(), 'ratel-cs-jobs');
      fs.mkdirSync(tmpDir, { recursive: true });
      const tmpJson = path.join(tmpDir, `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.json`);
      fs.writeFileSync(tmpJson, JSON.stringify(payload), 'utf8');

      execFile(
        pythonExe,
        [workerScript, tmpJson],
        { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, windowsHide: true },
        (err, stdout, stderr) => {
          try { fs.unlinkSync(tmpJson); } catch (_) {}
          const raw = String(stdout || '').trim();
          const lastLine = raw.split(/\r?\n/).filter(Boolean).pop() || '';
          try {
            const parsed = JSON.parse(lastLine);
            resolve(parsed);
            return;
          } catch (_) {}
          if (err) {
            reject(new Error((stderr || err.message || 'Erro no worker Python').slice(-350)));
            return;
          }
          resolve({ ok: false, error: 'Resposta inválida do worker Python.' });
        }
      );
    });
  }

  /**
   * Fase 2 — Abre o Gemini diretamente no computador em uma janela Electron dedicada
   * com sessão persistente (persist:ratel-gemini) e captura automática de downloads!
   */
  function openGeminiWindow(initialPrompt = '', targetDir = null) {
    if (!BrowserWindow) return { ok: false, error: 'Janela Electron indisponível fora do app desktop.' };
    if (targetDir) geminiTargetDir = targetDir;

    if (geminiWin && !geminiWin.isDestroyed()) {
      geminiWin.show();
      geminiWin.focus();
      if (initialPrompt) sendPromptToGeminiWindow(initialPrompt);
      return { ok: true, reused: true };
    }

    geminiWin = new BrowserWindow({
      width: 1120,
      height: 780,
      title: 'Ratel → Gemini (Gerador Visual no Computador)',
      autoHideMenuBar: true,
      backgroundColor: '#0e0d12',
      webPreferences: {
        partition: 'persist:ratel-gemini',
        contextIsolation: true,
        nodeIntegration: false
      }
    });

    geminiWin.webContents.session.on('will-download', (_event, item) => {
      if (!geminiTargetDir) return;
      try {
        fs.mkdirSync(geminiTargetDir, { recursive: true });
        const ext = path.extname(item.getFilename() || '') || '.png';
        const savePath = path.join(geminiTargetDir, `gemini_${Date.now()}${ext}`);
        item.setSavePath(savePath);
        item.once('done', (_e, state) => {
          if (state === 'completed' && fs.existsSync(savePath) && fs.statSync(savePath).size > 512) {
            addLog(`Arquivo baixado automaticamente do Gemini: ${path.basename(savePath)}`, 6);
            if (geminiPendingResolver) {
              const fn = geminiPendingResolver;
              geminiPendingResolver = null;
              fn({ ok: true, path: savePath, engine: 'gemini-web' });
            }
          }
        });
      } catch (_) {}
    });

    geminiWin.on('closed', () => {
      geminiWin = null;
      if (geminiPendingResolver) {
        const fn = geminiPendingResolver;
        geminiPendingResolver = null;
        fn({ ok: false, error: 'Janela do Gemini foi fechada.' });
      }
    });

    geminiWin.loadURL('https://gemini.google.com/app');
    if (initialPrompt) {
      geminiWin.webContents.once('did-finish-load', () => {
        setTimeout(() => sendPromptToGeminiWindow(initialPrompt), 1200);
      });
    }
    return { ok: true, opened: true };
  }

  async function sendPromptToGeminiWindow(promptText, referenceImages = []) {
    if (!promptText) return { ok: false };
    try {
      clipboard?.writeText?.(promptText);
    } catch (_) {}
    if (!geminiWin || geminiWin.isDestroyed()) return { ok: false };

    // Prepara imagem de referência do Google Drive para anexar automaticamente no input do Gemini Web
    let refPayload = null;
    const firstRef = (referenceImages || []).find((r) => r?.path && fs.existsSync(r.path));
    if (firstRef) {
      try {
        const buf = await fsp.readFile(firstRef.path);
        if (buf.length > 1000 && buf.length < 5 * 1024 * 1024) {
          refPayload = {
            name: firstRef.name || 'referencia-prifma.png',
            mimeType: firstRef.mimeType || 'image/png',
            base64: buf.toString('base64')
          };
        }
      } catch (_) {}
    }

    const safePrompt = JSON.stringify(promptText);
    const safeRef = JSON.stringify(refPayload);
    try {
      await geminiWin.webContents.executeJavaScript(`
        (function(){
          const prompt = ${safePrompt};
          const refImg = ${safeRef};
          let attachedOk = false;
          if (refImg && refImg.base64) {
            try {
              const bin = atob(refImg.base64);
              const bytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
              const file = new File([bytes], refImg.name, { type: refImg.mimeType });
              const fileInput = document.querySelector('input[type="file"]');
              if (fileInput) {
                const dt = new DataTransfer();
                dt.items.add(file);
                fileInput.files = dt.files;
                fileInput.dispatchEvent(new Event('change', { bubbles: true }));
                attachedOk = true;
              }
            } catch (_) {}
          }
          let bar = document.getElementById('ratel-gemini-bar');
          if (!bar) {
            bar = document.createElement('div');
            bar.id = 'ratel-gemini-bar';
            bar.style.cssText = 'position:fixed;bottom:14px;right:14px;z-index:2147483647;background:#0a0f1e;color:#fff;border:1px solid #3E7BFA;border-radius:14px;padding:10px 14px;font:600 12px/1.4 system-ui,sans-serif;max-width:420px;box-shadow:0 12px 32px rgba(0,0,0,.6)';
            document.body.appendChild(bar);
          }
          const thumbHtml = refImg ? '<img src="data:' + refImg.mimeType + ';base64,' + refImg.base64 + '" style="width:46px;height:58px;object-fit:cover;border-radius:6px;border:1px solid #3E7BFA;float:left;margin-right:10px">' : '';
          bar.innerHTML = thumbHtml + '<div style="color:#6ea8ff;margin-bottom:4px">⚡ RATEL → GEMINI (Prifma Core' + (attachedOk ? ' · Referência anexada ✓' : '') + ')</div><div style="opacity:.88;font-weight:400;margin-bottom:6px">' + prompt.slice(0, 150) + '…</div><div style="font-size:11px;color:#ffd36a;clear:both;padding-top:4px">Clique em Baixar na arte gerada — o Ratel captura automaticamente!</div>';
          const editor = document.querySelector('rich-textarea .ql-editor, div[contenteditable="true"][role="textbox"], textarea');
          if (editor) {
            editor.focus();
            if ('value' in editor) {
              editor.value = prompt;
              editor.dispatchEvent(new Event('input', { bubbles: true }));
            } else {
              editor.textContent = prompt;
              editor.dispatchEvent(new InputEvent('input', { bubbles: true, data: prompt }));
            }
          }
        })();
      `);
      return { ok: true };
    } catch (_) {
      return { ok: false };
    }
  }

  async function waitGeminiWebAsset({ prompt, framesDir, referenceImages = [], timeoutMs = 120000 }) {
    openGeminiWindow(prompt, framesDir);
    await sendPromptToGeminiWindow(prompt, referenceImages);
    addLog(`Prompt + ${referenceImages.length} referência(s) do Drive enviados à janela do Gemini no PC.`, 6);

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (geminiPendingResolver) {
          geminiPendingResolver = null;
          resolve({ ok: false, error: 'Tempo esgotado aguardando download do Gemini Web.' });
        }
      }, timeoutMs);

      geminiPendingResolver = (res) => {
        clearTimeout(timer);
        resolve(res);
      };
    });
  }

  async function generateSingleFrame({ idx, prompt, framesDir, isVideoTarget, aspectRatio, cfg, referenceImages = [] }) {
    const ext = isVideoTarget ? '.mp4' : '.png';
    const targetPath = path.join(framesDir, `frame_${idx + 1}${ext}`);
    const imgTargetPath = path.join(framesDir, `frame_${idx + 1}.png`);
    const width = cfg.outputFormat === 'carousel' ? 1080 : 1080;
    const height = cfg.outputFormat === 'carousel' ? 1350 : 1920;

    let res = { ok: false };

    if (cfg.visualEngine === 'gemini_api' && cfg.geminiApiKey) {
      if (isVideoTarget) {
        res = await generateGeminiApiVideo({ apiKey: cfg.geminiApiKey, prompt, aspectRatio, outputPath: targetPath });
      }
      if (!res.ok) {
        res = await generateGeminiApiImage({
          apiKey: cfg.geminiApiKey,
          prompt,
          aspectRatio: cfg.outputFormat === 'carousel' ? '3:4' : '9:16',
          outputPath: imgTargetPath,
          referenceImages
        });
      }
    } else if (cfg.visualEngine === 'gemini_web' && BrowserWindow) {
      const fullPrompt = isVideoTarget
        ? `Seguindo fielmente o estilo visual, cores e estética da imagem de referência anexa da Prifma Core, crie um clipe de vídeo vertical 9:16 sem texto na tela: ${prompt}`
        : `Seguindo fielmente o estilo visual, paleta Safira/Rubi e estética da imagem de referência anexa da Prifma Core (sem copiar o texto dela), crie uma arte limpa ${cfg.outputFormat === 'carousel' ? 'vertical 4:5 para carrossel' : 'vertical 9:16 para Reels'}: ${prompt}`;
      res = await waitGeminiWebAsset({ prompt: fullPrompt, framesDir, referenceImages, timeoutMs: 120000 });
    } else if (cfg.visualEngine === 'forge_local') {
      res = await generateForgeImage({
        forgeHost: cfg.forgeHost,
        prompt,
        width: cfg.outputFormat === 'carousel' ? 512 : 448,
        height: cfg.outputFormat === 'carousel' ? 640 : 768,
        outputPath: imgTargetPath
      });
    }

    // Fallback garantido para nunca travar o pipeline caso API/Forge esteja offline
    if (!res.ok || !res.path || !fs.existsSync(res.path) || fs.statSync(res.path).size < 512) {
      addLog(`Cena/Página ${idx + 1}: usando arte editorial local de fallback (${res.error || 'motor offline'}).`, 6);
      const art = await runPythonWorker({
        action: 'generate_editorial_art',
        outputPath: imgTargetPath,
        width,
        height,
        index: idx,
        style: cfg.visualStyle
      });
      res = { ok: Boolean(art.ok), path: art.path || imgTargetPath, engine: 'editorial-local' };
    }

    // Verificação obrigatória de integridade antes de avançar para o próximo frame
    if (!res.path || !fs.existsSync(res.path) || fs.statSync(res.path).size < 512) {
      throw new Error(`Frame ${idx + 1} não foi salvo corretamente.`);
    }

    return {
      index: idx + 1,
      prompt,
      path: res.path,
      engine: res.engine || cfg.visualEngine,
      isVideo: res.path.toLowerCase().endsWith('.mp4'),
      sizeBytes: fs.statSync(res.path).size
    };
  }

  /**
   * Execução sob demanda do Pipeline Completo de 9 Etapas
   */
  async function startPipeline(overrides = {}) {
    if (runState.status === 'running' || runState.status === 'paused') {
      return { ok: false, error: 'Já existe uma produção em andamento.' };
    }

    const cfg = saveConfig(overrides);
    const runId = `run_${Date.now()}`;
    const slug = slugify(cfg.topicHint || cfg.niche || 'conteudo');
    const rootOut = cfg.outputDir || defaultOutDir;
    const projectDir = path.join(rootOut, `${slug}_${new Date().toISOString().slice(0, 10)}_${runId.slice(-4)}`);
    const framesDir = path.join(projectDir, 'frames');
    const workDir = path.join(projectDir, 'work');
    fs.mkdirSync(framesDir, { recursive: true });
    fs.mkdirSync(workDir, { recursive: true });

    const isCarousel = cfg.outputFormat === 'carousel';
    runState = {
      status: 'running',
      paused: false,
      cancelled: false,
      currentStage: 1,
      runId,
      projectDir,
      outputFormat: cfg.outputFormat,
      visualMediaType: cfg.visualMediaType,
      stages: STAGE_DEFS.map((s) => ({
        ...s,
        status: isCarousel && (s.id === 5 || s.id === 8) ? 'skipped' : 'pending',
        detail: isCarousel && (s.id === 5 || s.id === 8) ? 'Exclusivo do Modo Vídeo' : ''
      })),
      logs: [],
      virals: [],
      topReferences: [],
      skeleton: null,
      scriptData: null,
      narration: null,
      frames: [],
      deliverable: null,
      error: null
    };
    emit();

    try {
      // ================= ETAPA 01: BUSCA DE VIRAIS =================
      await checkpoint();
      setStage(1, 'running', `Coletando até ${cfg.sampleSize} vídeos do nicho "${cfg.niche}"…`);
      addLog(`Iniciando Etapa 01 — Busca de Virais (${cfg.outputFormat === 'reel' ? 'Vídeo Reel' : 'Carrossel 4 Páginas'} · ${cfg.visualMediaType === 'videos' ? 'Clipes de Vídeo' : 'Várias Imagens'}).`, 1);

      const manualUrls = String(cfg.manualUrls || '')
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter((s) => /^https?:\/\//i.test(s));

      let collected = [];
      if (cfg.collectorSource === 'apify' && cfg.apifyToken) {
        const apifyItems = await collectViaApify({ niche: cfg.niche, limit: cfg.sampleSize, apifyToken: cfg.apifyToken });
        if (apifyItems?.length) collected = apifyItems;
      }

      if (!collected.length) {
        try {
          const searchRes = await runPythonWorker({
            action: 'search_virals',
            niche: cfg.niche,
            limit: Math.min(30, Number(cfg.sampleSize) || 15),
            urls: manualUrls
          }, 90000);
          if (searchRes?.ok && Array.isArray(searchRes.items)) {
            collected = searchRes.items;
          }
        } catch (err) {
          addLog(`Aviso na coleta online: ${err.message}. Seguindo com análise do tema.`, 1);
        }
      }

      if (!collected.length) {
        collected = [{
          id: 'seed-1',
          title: `${cfg.topicHint || cfg.niche} — Referência Estrutural`,
          caption: `Conteúdo focado em ${cfg.topicHint || cfg.niche}`,
          url: '',
          views: 120000,
          comments: 840,
          likes: 9400,
          duration: 38,
          uploadDate: new Date().toISOString().slice(0, 10).replace(/-/g, ''),
          channel: 'Referência Local',
          platform: 'Local'
        }];
      }

      runState.virals = collected;
      setStage(1, 'done', `${collected.length} vídeo(s) coletado(s)`);
      addLog(`Etapa 01 concluída: ${collected.length} vídeos coletados.`, 1);

      // ================= ETAPA 02: ANÁLISE & RANQUEAMENTO =================
      await checkpoint();
      setStage(2, 'running', 'Calculando nota de potencial viral…');
      const { ranked, topReferences } = rankViralVideos(collected, 3);
      runState.virals = ranked;
      runState.topReferences = topReferences;
      setStage(2, 'done', `Top ${topReferences.length} selecionados (melhor nota: ${topReferences[0]?.score || 0}/100)`);
      addLog(`Etapa 02 concluída: Top ${topReferences.length} referências selecionadas.`, 2);

      // ================= ETAPA 03: DESMONTAGEM =================
      await checkpoint();
      setStage(3, 'running', 'Baixando e transcrevendo referência principal…');
      let transcriptText = '';
      const bestRef = topReferences[0];
      if (bestRef?.url && /^https?:\/\//i.test(bestRef.url)) {
        try {
          const dis = await runPythonWorker({
            action: 'disassemble',
            url: bestRef.url,
            workDir
          }, 120000);
          if (dis?.ok && dis.transcript) {
            transcriptText = dis.transcript;
            addLog(`Transcrição extraída via ${dis.method} (${(dis.words || []).length} palavras com timestamps).`, 3);
          }
        } catch (err) {
          addLog(`Download/transcrição parcial: ${err.message}`, 3);
        }
      }

      const refSummary = topReferences
        .map((r, i) => `#${i + 1} (${r.score}/100, ${r.views} views, ${r.comments} comentários): ${r.title}\n${r.caption || ''}`)
        .join('\n\n');

      const aiSkeleton = await callOllamaJson({
        host: cfg.ollamaHost,
        model: cfg.ollamaModel,
        system: 'Você é um estrategista de vídeos virais. Responda APENAS em JSON válido com as chaves: referenceTitle, gancho, problema, virada, chamada (todas em português do Brasil).',
        prompt: `Faça engenharia reversa destas referências do nicho "${cfg.niche}" e extraia o esqueleto narrativo nos 4 pilares (Gancho 0-3s, Problema, Virada, Chamada CTA).\n\nReferências:\n${refSummary}\n\nTranscrição:\n${transcriptText.slice(0, 2200)}`
      });

      runState.skeleton = (aiSkeleton && aiSkeleton.gancho && aiSkeleton.virada)
        ? aiSkeleton
        : buildFallbackSkeleton(cfg.niche, topReferences);
      setStage(3, 'done', 'Esqueleto em 4 pilares mapeado (Gancho · Problema · Virada · CTA)');
      addLog('Etapa 03 concluída: esqueleto narrativo desmontado.', 3);

      // ================= ETAPA 04: TEXTO E ROTEIRO =================
      await checkpoint();
      setStage(4, 'running', isCarousel ? 'Redigindo copy das 4 páginas do carrossel…' : 'Escrevendo roteiro narrado + cenas visuais…');

      // Sincroniza referências visuais do Google Drive se ativado e ainda sem cache local
      if (cfg.useDriveReferences !== false && cfg.driveFolderUrl && !(driveStyle?.references?.length)) {
        await syncDriveReferences(cfg.driveFolderUrl);
      }

      const driveStyleNote = driveStyle?.analysis?.summary
        ? `\n- Referências visuais baixadas do Google Drive: ${driveStyle.analysis.summary}`
        : '';
      const brandDirective = cfg.visualStyle === 'prifma_light'
        ? PRIFMA_CORE_BRAND_KIT.stylePromptLight
        : PRIFMA_CORE_BRAND_KIT.stylePromptDark;

      const creatorBrief =
        `Empresa / Marca: ${cfg.companyName || PRIFMA_CORE_BRAND_KIT.companyName} (${cfg.websiteUrl || PRIFMA_CORE_BRAND_KIT.websiteUrl})\n` +
        `- Serviços: ${PRIFMA_CORE_BRAND_KIT.services.join(' · ')}\n` +
        `- Missão: ${PRIFMA_CORE_BRAND_KIT.mission}\n` +
        `- Contato oficial: ${cfg.brandEmail || PRIFMA_CORE_BRAND_KIT.email} · ${cfg.brandPhone || PRIFMA_CORE_BRAND_KIT.phone}\n` +
        `- Tom: ${cfg.creatorTone}\n` +
        `- Vocabulário: ${cfg.creatorVocabulary}\n` +
        `- Regras: ${cfg.creatorRules}\n` +
        `- Diretriz visual dos prompts: ${brandDirective}${driveStyleNote}\n` +
        `- Tema específico: ${cfg.topicHint || cfg.niche}`;

      let aiScript = null;
      if (isCarousel) {
        aiScript = await callOllamaJson({
          host: cfg.ollamaHost,
          model: cfg.ollamaModel,
          system: 'Você é redator especialista em Instagram Carrossel. Responda APENAS em JSON válido: { "title": "...", "caption": "...", "slides": [ { "page": 1, "pillar": "Gancho", "headline": "máx 9 palavras", "body": "máx 26 palavras", "ctaBadge": "...", "visualPrompt": "detailed English image prompt without text" }, ... exatamente 4 slides: Gancho, Problema, Virada, Chamada ] }.',
          prompt: `${creatorBrief}\n\nAdapte o esqueleto abaixo para um Post Carrossel de EXATAMENTE 4 páginas no Instagram:\n${JSON.stringify(runState.skeleton)}`
        });
      } else {
        aiScript = await callOllamaJson({
          host: cfg.ollamaHost,
          model: cfg.ollamaModel,
          system: 'Você é roteirista especialista em Reels virais. Responda APENAS em JSON válido: { "title": "...", "caption": "...", "narration": "texto corrido completo da narração de 20 a 35 segundos", "scenes": [ { "index": 1, "pillar": "Gancho (0-3s)", "narration": "trecho falado", "visualPrompt": "detailed cinematic English visual prompt vertical 9:16 without text" }, ... 4 a 5 cenas ] }.',
          prompt: `${creatorBrief}\n\nEscreva um roteiro de Reel com gancho imediato no 1º segundo (0,0s) baseado no esqueleto:\n${JSON.stringify(runState.skeleton)}`
        });
      }

      const fallbackContent = buildFallbackContent(cfg, runState.skeleton);
      if (isCarousel) {
        runState.scriptData = (aiScript && Array.isArray(aiScript.slides) && aiScript.slides.length >= 4)
          ? { ...aiScript, slides: aiScript.slides.slice(0, 4) }
          : fallbackContent;
      } else {
        runState.scriptData = (aiScript && aiScript.narration && Array.isArray(aiScript.scenes) && aiScript.scenes.length >= 3)
          ? aiScript
          : fallbackContent;
      }

      // Salva roteiro em Markdown na pasta do projeto
      const mdLines = [`# ${runState.scriptData.title}`, '', `**Formato:** ${isCarousel ? 'Carrossel (4 páginas)' : 'Vídeo Curto (Reel)'}`, ''];
      if (isCarousel) {
        runState.scriptData.slides.forEach((sl, i) => {
          mdLines.push(`## Página ${i + 1} — ${sl.pillar}`, `**Título:** ${sl.headline}`, '', sl.body, '', `*Prompt visual:* ${sl.visualPrompt}`, '');
        });
      } else {
        mdLines.push('## Narração Completa', runState.scriptData.narration, '', '## Cenas');
        runState.scriptData.scenes.forEach((sc, i) => {
          mdLines.push(`### Cena ${i + 1} — ${sc.pillar}`, sc.narration, `*Prompt visual:* ${sc.visualPrompt}`, '');
        });
      }
      await fsp.writeFile(path.join(projectDir, 'roteiro.md'), mdLines.join('\n'), 'utf8');
      setStage(4, 'done', isCarousel ? '4 slides estruturados + prompts visuais' : `${runState.scriptData.scenes.length} cenas + roteiro pronto`);
      addLog('Etapa 04 concluída: texto e prompts visuais salvos em roteiro.md.', 4);

      // ================= ETAPA 05: VOZ & LIMPEZA (EXCLUSIVO MODO VÍDEO) =================
      if (!isCarousel) {
        await checkpoint();
        setStage(5, 'running', 'Gerando narração neural e removendo silêncios…');
        const ttsRes = await runPythonWorker({
          action: 'synthesize_narration',
          text: runState.scriptData.narration,
          voice: cfg.voiceName,
          rate: cfg.voiceRate,
          customAudioPath: cfg.customAudioPath || '',
          workDir
        }, 120000);
        if (!ttsRes?.ok) throw new Error(ttsRes?.error || 'Falha ao gerar narração.');
        runState.narration = ttsRes;
        setStage(5, 'done', `Áudio limpo (${ttsRes.duration}s · ${ttsRes.wordCount} palavras sincronizadas)`);
        addLog(`Etapa 05 concluída: narração pronta (${ttsRes.duration}s, cortes de silêncio aplicados).`, 5);
      }

      // ================= ETAPA 06: CRIAÇÃO DE FRAMES (RATEL → GEMINI / FORGE) =================
      await checkpoint();
      const targets = isCarousel ? runState.scriptData.slides : runState.scriptData.scenes;
      const isVideoTarget = !isCarousel && cfg.visualMediaType === 'videos';
      setStage(6, 'running', `Gerando ${targets.length} ${isVideoTarget ? 'clipes de vídeo' : 'imagens'} via ${cfg.visualEngine}…`);

      const styleRefs = cfg.useDriveReferences !== false ? pickReferencesForStyle(cfg.visualStyle) : [];
      if (styleRefs.length) {
        addLog(`Usando ${styleRefs.length} post(s) do Google Drive como parâmetro visual para o Gemini (${styleRefs.map((r) => r.name).join(', ')}).`, 6);
      }

      const generatedFrames = [];
      for (let i = 0; i < targets.length; i++) {
        await checkpoint();
        setStage(6, 'running', `Gerando frame ${i + 1}/${targets.length} (${cfg.visualEngine}${styleRefs.length ? ' + Ref Drive' : ''})…`);
        const frame = await generateSingleFrame({
          idx: i,
          prompt: targets[i].visualPrompt,
          framesDir,
          isVideoTarget,
          aspectRatio: isCarousel ? '3:4' : '9:16',
          cfg,
          referenceImages: styleRefs
        });
        generatedFrames.push(frame);
        runState.frames = [...generatedFrames];
        addLog(`Frame ${i + 1}/${targets.length} verificado (${frame.engine}, ${Math.round(frame.sizeBytes / 1024)} KB).`, 6);
      }
      setStage(6, 'done', `${generatedFrames.length} frame(s) verificados e salvos`);

      // ================= ETAPAS 07, 08 & 09: MONTAGEM, MIXAGEM E ENTREGA =================
      await checkpoint();
      if (isCarousel) {
        setStage(7, 'running', 'Diagramando as 4 páginas 1080×1350 para o Instagram…');
        const slidePayload = runState.scriptData.slides.map((sl, i) => ({
          ...sl,
          imagePath: generatedFrames[i]?.path || ''
        }));
        const carRes = await runPythonWorker({
          action: 'render_carousel',
          slides: slidePayload,
          creatorHandle: cfg.creatorHandle,
          companyName: cfg.companyName || PRIFMA_CORE_BRAND_KIT.companyName,
          brandEmail: cfg.brandEmail || PRIFMA_CORE_BRAND_KIT.email,
          brandPhone: cfg.brandPhone || PRIFMA_CORE_BRAND_KIT.phone,
          logoPath: driveStyle?.logo?.path || '',
          visualStyle: cfg.visualStyle || 'prifma_dark',
          outputDir: projectDir
        }, 120000);
        if (!carRes?.ok) throw new Error(carRes?.error || 'Falha ao diagramar o carrossel.');
        setStage(7, 'done', '4 artes 1080×1350 diagramadas com margens seguras');

        setStage(9, 'running', 'Conferindo enquadramento e ordem das 4 páginas…');
        const allValid = (carRes.slides || []).length === 4 && carRes.slides.every((s) => fs.existsSync(s.path) && s.sizeBytes > 1000);
        if (!allValid) throw new Error('Nem todas as 4 páginas passaram na conferência final.');

        runState.deliverable = {
          type: 'carousel',
          projectDir,
          slides: carRes.slides,
          caption: runState.scriptData.caption || '',
          title: runState.scriptData.title || ''
        };
        setStage(9, 'done', 'Pacote com 4 páginas pronto para aprovação');
      } else {
        setStage(7, 'running', 'Sincronizando legendas palavra por palavra (karaokê)…');
        setStage(8, 'running', 'Mixando SFX e normalizando áudio em -14 LUFS…');
        const scenePayload = runState.scriptData.scenes.map((sc, i) => ({
          ...sc,
          mediaPath: generatedFrames[i]?.path || ''
        }));
        const reelRes = await runPythonWorker({
          action: 'render_reel',
          scenes: scenePayload,
          narrationPath: runState.narration?.audioPath || '',
          words: runState.narration?.words || [],
          enableSfx: cfg.enableSfx !== false,
          outputDir: projectDir
        }, 240000);
        if (!reelRes?.ok) throw new Error(reelRes?.error || 'Falha ao montar o vídeo MP4.');

        setStage(7, 'done', reelRes.hasSubtitles ? 'Legendas palavra-por-palavra em área segura' : 'Cenas sincronizadas');
        setStage(8, 'done', `SFX + Mixagem normalizada (${reelRes.loudnessTarget})`);

        setStage(9, 'running', 'Conferindo vídeo MP4 1080×1920, áudio e legendas…');
        if (!fs.existsSync(reelRes.videoPath) || reelRes.sizeBytes < 4096) {
          throw new Error('Arquivo MP4 final falhou na conferência de integridade.');
        }

        runState.deliverable = {
          type: 'reel',
          projectDir,
          videoPath: reelRes.videoPath,
          assPath: reelRes.assPath,
          duration: reelRes.duration,
          width: reelRes.width,
          height: reelRes.height,
          sizeBytes: reelRes.sizeBytes,
          loudnessTarget: reelRes.loudnessTarget,
          caption: runState.scriptData.caption || '',
          title: runState.scriptData.title || ''
        };
        setStage(9, 'done', `MP4 1080×1920 (${reelRes.duration}s) pronto para aprovação`);
      }

      await fsp.writeFile(path.join(projectDir, 'projeto.json'), JSON.stringify({
        runId,
        createdAt: new Date().toISOString(),
        config: { ...cfg, geminiApiKey: cfg.geminiApiKey ? '***' : '', apifyToken: cfg.apifyToken ? '***' : '' },
        topReferences: runState.topReferences,
        skeleton: runState.skeleton,
        scriptData: runState.scriptData,
        deliverable: runState.deliverable
      }, null, 2), 'utf8');

      runState.status = 'awaiting_approval';
      addLog('Produção concluída! Revise o resultado abaixo e clique em Aprovar.', 9);
      emit();
      return { ok: true, state: getSnapshot() };
    } catch (err) {
      if (!runState.cancelled) {
        runState.status = 'error';
        runState.error = err?.message || 'Erro inesperado no pipeline.';
        setStage(runState.currentStage || 1, 'error', runState.error);
        addLog(`Erro: ${runState.error}`);
      }
      emit();
      return { ok: false, error: runState.error || err?.message, state: getSnapshot() };
    }
  }

  function approveDeliverable() {
    if (!runState.deliverable) return { ok: false, error: 'Nenhum entregável pronto.' };
    runState.status = 'approved';
    addLog('Conteúdo aprovado pelo usuário! Pronto para publicar.', 9);
    emit();
    return { ok: true, state: getSnapshot() };
  }

  return {
    STAGE_DEFS,
    DEFAULT_CONFIG,
    getSnapshot,
    saveConfig,
    startPipeline,
    pause,
    resume,
    cancel,
    approveDeliverable,
    syncDriveReferences,
    applyPrifmaBrandPreset,
    openGeminiWindow,
    sendPromptToGeminiWindow
  };
}

module.exports = {
  STAGE_DEFS,
  DEFAULT_CONFIG,
  scoreViralPotential,
  rankViralVideos,
  buildFallbackSkeleton,
  buildFallbackContent,
  createContentStudio
};
