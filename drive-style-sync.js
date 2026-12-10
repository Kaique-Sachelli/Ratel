'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

const DEFAULT_DRIVE_FOLDER_URL = 'https://drive.google.com/drive/folders/1bCI8EoaN6Z_a-JdLd_ufwBYAhDZ1I-oB?usp=sharing';

const PRIFMA_CORE_BRAND_KIT = {
  companyName: 'Prifma Core',
  website: 'prifmacore.com',
  websiteUrl: 'https://www.prifmacore.com/',
  email: 'prifmacore@gmail.com',
  phone: '(11) 92624-1726',
  github: 'https://github.com/PrifmaCore',
  creatorHandle: 'prifmacore.com',
  niche: 'Desenvolvimento de Software sob Medida, Automações, Aplicativos e Aplicações Web',
  mission: 'Tornar processos mais eficientes, entregando tecnologia que simplifica a rotina das empresas e libera tempo para o que realmente importa.',
  services: [
    'Softwares sob medida (sistemas internos, ERPs leves e integrações)',
    'Aplicativos móveis (nativos e híbridos com UX consistente)',
    'Aplicações web (plataformas robustas e escaláveis)',
    'Automações (fluxos, bots e integrações que eliminam trabalho manual)'
  ],
  values: ['Qualidade', 'Integridade', 'Transparência', 'Eficiência', 'Respeito', 'Colaboração'],
  tone: 'Pragmático, direto, consultivo e focado em execução real para empresas brasileiras ("Feito com foco no que resolve").',
  vocabulary: 'Português do Brasil claro e profissional, sem jargão vazio, focado em ganho de tempo, redução de erros manuais e resultado no dia seguinte.',
  rules: 'Abrir com uma dor operacional real no 1º segundo/slide (planilhas manuais, falhas de segurança, retrabalho), mostrar a solução prática da Prifma Core e fechar com CTA consultivo (prifmacore.com / WhatsApp / prifmacore@gmail.com).',
  palette: {
    darkBg: '#060A14',
    lightBg: '#F8FAFC',
    sapphire: '#3E7BFA',
    sapphireDeep: '#1E40AF',
    ruby: '#DC2626',
    rubyMuted: '#B5534E',
    textDark: '#0F172A',
    textLight: '#F8FAFC'
  },
  fonts: {
    display: 'Space Grotesk',
    body: 'Inter'
  },
  stylePromptDark:
    'Prifma Core dark tech editorial aesthetic: deep midnight-navy background (#060A14) with subtle geometric grid, crisp sapphire blue (#3E7BFA) and vivid ruby red (#DC2626) accents, sleek dark slate glass cards with glowing vertical accent bar, high-contrast clean tech studio visual, no random text overlay',
  stylePromptLight:
    'Prifma Core light consultative editorial aesthetic: clean crisp white dot-grid background (#F8FAFC), bold royal sapphire blue (#1E40AF) and vivid red (#DC2626) accents, modern minimalist rounded cards, crisp geometric shapes and workflow diagrams, corporate B2B tech studio visual, no random text overlay'
};

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)));
}

function extractDriveFolderId(urlOrId = '') {
  const raw = String(urlOrId || '').trim();
  if (!raw) return '';
  const m = raw.match(/\/folders\/([a-zA-Z0-9_-]{10,})/) || raw.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (m) return m[1];
  if (/^[a-zA-Z0-9_-]{15,}$/.test(raw)) return raw;
  return '';
}

function sanitizeFileSegment(name) {
  return String(name || 'ref')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 64) || 'ref';
}

function isImageFilename(name = '') {
  return /\.(png|jpe?g|webp)$/i.test(String(name).trim());
}

function detectImageExtension(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return '.png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return '.webp';
  return null;
}

/**
 * Lista itens de uma pasta pública do Google Drive usando a visualização incorporada (sem precisar login).
 */
async function listDriveFolder(folderId, timeoutMs = 20000) {
  if (!folderId) return { ok: false, error: 'ID da pasta do Google Drive inválido.', folders: [], files: [] };
  const url = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
        'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8'
      }
    });
    if (!res.ok) return { ok: false, error: `Google Drive HTTP ${res.status}`, folders: [], files: [] };
    const html = await res.text();

    const folders = [];
    const files = [];
    const seen = new Set();

    // Captura cada bloco flip-entry com link (pasta ou arquivo) e título
    const entryRe = /href="https:\/\/drive\.google\.com\/(drive\/folders|file\/d)\/([a-zA-Z0-9_-]+)[^"]*"[\s\S]*?<div class="flip-entry-title">([^<]+)<\/div>/g;
    let m;
    while ((m = entryRe.exec(html)) !== null) {
      const kind = m[1];
      const id = m[2];
      const name = decodeHtmlEntities(m[3]).trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      if (kind === 'drive/folders') {
        folders.push({ id, name });
      } else {
        files.push({ id, name, isImage: isImageFilename(name) });
      }
    }

    return { ok: true, folders, files };
  } catch (err) {
    return { ok: false, error: err?.message || 'Erro ao acessar pasta do Google Drive.', folders: [], files: [] };
  } finally {
    clearTimeout(timer);
  }
}

async function downloadDriveImage(fileId, destPath, timeoutMs = 25000) {
  const urls = [
    `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w1400`,
    `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`
  ];

  for (const url of urls) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: ctrl.signal,
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36'
        }
      });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      const ext = detectImageExtension(buf);
      if (!ext || buf.length < 1500) continue;

      const finalPath = destPath.replace(/\.(png|jpe?g|webp)$/i, '') + ext;
      await fsp.mkdir(path.dirname(finalPath), { recursive: true });
      await fsp.writeFile(finalPath, buf);
      return { ok: true, path: finalPath, sizeBytes: buf.length, mimeType: ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg' };
    } catch (_) {
      // tenta próximo endpoint
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, error: `Não foi possível baixar a imagem ${fileId} do Google Drive.` };
}

/**
 * Sincroniza uma pasta pública do Google Drive:
 * - Percorre subpastas (até profundidade 2)
 * - Baixa o logotipo oficial (se existir) e imagens de posts de referência variados
 * - Salva manifesto local para reuso imediato nos prompts do Gemini e Carrosséis
 */
async function syncDriveStyleReferences({
  folderUrl = DEFAULT_DRIVE_FOLDER_URL,
  destDir,
  maxImages = 8,
  maxDepth = 2
} = {}) {
  const folderId = extractDriveFolderId(folderUrl);
  if (!folderId) return { ok: false, error: 'Link da pasta do Google Drive inválido.' };
  if (!destDir) return { ok: false, error: 'Pasta de destino não informada.' };

  fs.mkdirSync(destDir, { recursive: true });

  const discoveredImages = [];
  const discoveredLogos = [];
  const visitedFolders = new Set();

  async function walk(id, folderPath, depth) {
    if (depth > maxDepth || visitedFolders.has(id)) return;
    visitedFolders.add(id);
    const listed = await listDriveFolder(id);
    if (!listed.ok) return;

    for (const f of listed.files) {
      if (!f.isImage) continue;
      const item = { id: f.id, name: f.name, folder: folderPath || 'Raiz' };
      if (/logo/i.test(f.name)) {
        discoveredLogos.push(item);
      } else {
        discoveredImages.push(item);
      }
    }

    if (depth < maxDepth) {
      for (const sub of listed.folders) {
        await walk(sub.id, folderPath ? `${folderPath} / ${sub.name}` : sub.name, depth + 1);
      }
    }
  }

  await walk(folderId, '', 0);

  if (!discoveredImages.length && !discoveredLogos.length) {
    return {
      ok: false,
      error: 'Nenhuma imagem pública encontrada nessa pasta do Google Drive. Verifique se o compartilhamento está como "Qualquer pessoa com o link".'
    };
  }

  // Seleciona amostras balanceadas entre todas as subpastas (ex.: Automação + PHP2Shell + Nossos valores)
  const byFolder = new Map();
  for (const img of discoveredImages) {
    if (!byFolder.has(img.folder)) byFolder.set(img.folder, []);
    byFolder.get(img.folder).push(img);
  }
  const selected = [];
  const folderLists = [...byFolder.values()];
  let round = 0;
  while (selected.length < maxImages) {
    let addedInRound = false;
    for (const list of folderLists) {
      if (round < list.length && selected.length < maxImages) {
        selected.push(list[round]);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
    round++;
  }

  const downloadedRefs = [];
  for (const img of selected) {
    const fileStem = `${img.id.slice(0, 8)}_${sanitizeFileSegment(img.name)}`;
    const dl = await downloadDriveImage(img.id, path.join(destDir, fileStem));
    if (dl.ok) {
      downloadedRefs.push({
        id: img.id,
        name: img.name,
        folder: img.folder,
        path: dl.path,
        mimeType: dl.mimeType,
        sizeBytes: dl.sizeBytes
      });
    }
  }

  // Baixa preferencialmente o logo transparente (PNG)
  let logo = null;
  const preferredLogo = discoveredLogos.find((l) => /transparente/i.test(l.name)) || discoveredLogos.find((l) => /\.png$/i.test(l.name)) || discoveredLogos[0];
  if (preferredLogo) {
    const dlLogo = await downloadDriveImage(preferredLogo.id, path.join(destDir, `brand_logo_${preferredLogo.id.slice(0, 8)}`));
    if (dlLogo.ok) {
      logo = {
        id: preferredLogo.id,
        name: preferredLogo.name,
        path: dlLogo.path,
        mimeType: dlLogo.mimeType,
        sizeBytes: dlLogo.sizeBytes
      };
    }
  }

  const manifest = {
    folderId,
    folderUrl,
    syncedAt: new Date().toISOString(),
    totalFoundInDrive: discoveredImages.length,
    foldersScanned: [...byFolder.keys()],
    logo,
    references: downloadedRefs
  };

  await fsp.writeFile(path.join(destDir, 'drive-manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  return { ok: true, ...manifest };
}

function loadCachedDriveManifest(destDir) {
  try {
    const file = path.join(destDir, 'drive-manifest.json');
    if (!fs.existsSync(file)) return null;
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!data || !Array.isArray(data.references)) return null;
    data.references = data.references.filter((r) => r && r.path && fs.existsSync(r.path));
    if (data.logo && (!data.logo.path || !fs.existsSync(data.logo.path))) data.logo = null;
    return data;
  } catch (_) {
    return null;
  }
}

module.exports = {
  DEFAULT_DRIVE_FOLDER_URL,
  PRIFMA_CORE_BRAND_KIT,
  extractDriveFolderId,
  listDriveFolder,
  downloadDriveImage,
  syncDriveStyleReferences,
  loadCachedDriveManifest
};
