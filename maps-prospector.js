'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { randomUUID, createHash } = require('node:crypto');

const SOCIAL_DOMAINS = [
  'instagram.com',
  'facebook.com',
  'fb.com',
  'wa.me',
  'api.whatsapp.com',
  'whatsapp.com',
  'linktr.ee',
  'tiktok.com',
  'linkedin.com',
  'youtube.com',
  'twitter.com',
  'x.com',
  'threads.net',
  'beacons.ai',
  'bio.site',
  'carrd.co'
];

const DIRECTORY_OR_GOOGLE_DOMAINS = [
  'google.com',
  'google.com.br',
  'maps.google.com',
  'maps.app.goo.gl',
  'goo.gl',
  'g.page',
  'business.site',
  'apontador.com.br',
  'telelistas.net',
  'tripadvisor.com',
  'tripadvisor.com.br',
  'ifood.com.br',
  'guiamais.com.br',
  'yelp.com',
  'reclameaqui.com.br',
  'solutudo.com.br',
  'Doctoralia.com.br'.toLowerCase()
];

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

function cleanText(val, maxLen = 300) {
  return String(val || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function normalizePhone(rawPhone) {
  const cleaned = cleanText(rawPhone, 60);
  if (!cleaned) return { display: '', whatsappUrl: '' };
  const digits = cleaned.replace(/\D+/g, '');
  if (digits.length < 8) return { display: cleaned, whatsappUrl: '' };
  const brDigits = digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;
  return {
    display: cleaned,
    whatsappUrl: `https://wa.me/${brDigits}`
  };
}

/**
 * Classifica uma URL de site de cliente em:
 * - 'no_website': Sem site próprio
 * - 'social_only': Apenas rede social / agregador de links (Instagram, Facebook, WhatsApp, Linktree)
 * - 'has_website': Domínio próprio de site
 */
function classifyWebsiteUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return {
      websiteStatus: 'no_website',
      websiteStatusLabel: 'Sem site próprio',
      websiteUrl: '',
      domain: '',
      socialPlatform: ''
    };
  }

  let normalized = trimmed;
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`;
  }

  let parsed;
  try {
    parsed = new URL(normalized);
  } catch (_) {
    return {
      websiteStatus: 'no_website',
      websiteStatusLabel: 'Sem site próprio',
      websiteUrl: '',
      domain: '',
      socialPlatform: ''
    };
  }

  // Se for um redirecionamento do Google (/url?q=...), extrai o destino real
  if (
    (parsed.hostname.includes('google.') && parsed.pathname === '/url') ||
    parsed.searchParams.has('q')
  ) {
    const qParam = parsed.searchParams.get('q') || parsed.searchParams.get('url');
    if (qParam && /^https?:\/\//i.test(qParam)) {
      try {
        parsed = new URL(qParam);
      } catch (_) {}
    }
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (!host || !host.includes('.')) {
    return {
      websiteStatus: 'no_website',
      websiteStatusLabel: 'Sem site próprio',
      websiteUrl: '',
      domain: '',
      socialPlatform: ''
    };
  }

  // Ignora links internos do Google Maps ou diretórios genéricos
  if (DIRECTORY_OR_GOOGLE_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) {
    return {
      websiteStatus: 'no_website',
      websiteStatusLabel: 'Sem site próprio',
      websiteUrl: '',
      domain: '',
      socialPlatform: ''
    };
  }

  for (const social of SOCIAL_DOMAINS) {
    if (host === social || host.endsWith(`.${social}`)) {
      const platformName = social.includes('instagram')
        ? 'Instagram'
        : social.includes('facebook') || social.includes('fb.')
          ? 'Facebook'
          : social.includes('wa.me') || social.includes('whatsapp')
            ? 'WhatsApp'
            : social.includes('linktr.ee')
              ? 'Linktree'
              : social.includes('tiktok')
                ? 'TikTok'
                : social.includes('linkedin')
                  ? 'LinkedIn'
                  : 'Rede Social';
      return {
        websiteStatus: 'social_only',
        websiteStatusLabel: `Só ${platformName}`,
        websiteUrl: parsed.href,
        domain: host,
        socialPlatform: platformName
      };
    }
  }

  return {
    websiteStatus: 'has_website',
    websiteStatusLabel: 'Com site próprio',
    websiteUrl: parsed.href,
    domain: host,
    socialPlatform: ''
  };
}

/**
 * Faz uma verificação HTTP rápida para saber se o site do possível cliente realmente abre,
 * se tem HTTPS/SSL válido e qual o título da página.
 */
async function verifyLeadWebsite(rawUrl, { fetchImpl = fetch, timeoutMs = 6500, signal } = {}) {
  const baseClass = classifyWebsiteUrl(rawUrl);
  if (baseClass.websiteStatus === 'no_website') {
    return {
      ...baseClass,
      verified: true,
      online: false,
      httpStatus: 0,
      hasSsl: false,
      siteTitle: '',
      checkedAt: new Date().toISOString()
    };
  }

  if (baseClass.websiteStatus === 'social_only') {
    return {
      ...baseClass,
      verified: true,
      online: true,
      httpStatus: 200,
      hasSsl: baseClass.websiteUrl.startsWith('https://'),
      siteTitle: baseClass.websiteStatusLabel,
      checkedAt: new Date().toISOString()
    };
  }

  const timeoutSig = AbortSignal.timeout(timeoutMs);
  const reqSignal = signal ? AbortSignal.any([signal, timeoutSig]) : timeoutSig;

  try {
    const res = await fetchImpl(baseClass.websiteUrl, {
      method: 'GET',
      signal: reqSignal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml'
      }
    });

    let siteTitle = '';
    try {
      const htmlChunk = (await res.text()).slice(0, 16000);
      const m = htmlChunk.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      if (m && m[1]) {
        siteTitle = cleanText(m[1].replace(/&[a-z#0-9]+;/gi, ' '), 120);
      }
    } catch (_) {}

    const isOnline = res.status >= 200 && res.status < 500;
    const finalUrl = res.url || baseClass.websiteUrl;
    const hasSsl = finalUrl.startsWith('https://');

    if (!isOnline) {
      return {
        ...baseClass,
        websiteStatus: 'no_website',
        websiteStatusLabel: `Site fora do ar (HTTP ${res.status})`,
        verified: true,
        online: false,
        httpStatus: res.status,
        hasSsl,
        siteTitle: '',
        checkedAt: new Date().toISOString()
      };
    }

    return {
      ...baseClass,
      websiteUrl: finalUrl,
      websiteStatusLabel: hasSsl ? 'Com site ativo (HTTPS)' : 'Com site (Sem HTTPS)',
      verified: true,
      online: true,
      httpStatus: res.status,
      hasSsl,
      siteTitle,
      checkedAt: new Date().toISOString()
    };
  } catch (err) {
    return {
      ...baseClass,
      websiteStatus: 'no_website',
      websiteStatusLabel: 'Site inacessível / domínio inativo',
      verified: true,
      online: false,
      httpStatus: 0,
      hasSsl: false,
      siteTitle: '',
      error: cleanText(err?.message, 120),
      checkedAt: new Date().toISOString()
    };
  }
}

/**
 * Script injetado na janela de pesquisa do Google Maps para extrair cards da lista de resultados
 * e detalhes do painel lateral.
 */
const GOOGLE_MAPS_EXTRACTOR_SCRIPT = `(() => {
  const results = [];
  const seenNames = new Set();

  // Seleciona os cartões de estabelecimentos no feed lateral do Google Maps
  const articles = Array.from(document.querySelectorAll('div[role="article"], a.hfpxzc'));
  const cardContainers = [];

  for (const el of articles) {
    const card = el.closest('div[role="article"]') || el.parentElement?.parentElement || el;
    if (card && !cardContainers.includes(card)) cardContainers.push(card);
  }

  for (const card of cardContainers) {
    const mainLink = card.querySelector('a.hfpxzc') || card.querySelector('a[href*="/maps/place/"]');
    const name = (
      mainLink?.getAttribute('aria-label') ||
      card.querySelector('.qBF1Pd, .fontHeadlineSmall')?.textContent ||
      ''
    ).trim();

    if (!name || name.length < 2) continue;
    const normName = name.toLowerCase();
    if (seenNames.has(normName)) continue;
    seenNames.add(normName);

    const mapsUrl = mainLink?.href || location.href;

    // Nota (estrelas) e número de avaliações
    const ratingEl = card.querySelector('span.MW4etd');
    const reviewsEl = card.querySelector('span.UY7F9');
    let rating = ratingEl ? ratingEl.textContent.trim() : '';
    let reviewsCount = reviewsEl ? reviewsEl.textContent.replace(/[()]/g, '').trim() : '';

    if (!rating) {
      const starAria = card.querySelector('span[role="img"][aria-label*="estrela"], span[role="img"][aria-label*="star"]');
      if (starAria) {
        const label = starAria.getAttribute('aria-label') || '';
        const rm = label.match(/([0-9][.,][0-9])/);
        const cm = label.match(/([0-9.]+)\\s*(?:avalia|review)/i);
        if (rm) rating = rm[1];
        if (cm) reviewsCount = cm[1];
      }
    }

    // Link de Website no card (botão de site direto no resultado do Google Maps)
    const siteAnchor =
      card.querySelector('a[data-value="Website"], a[data-value="Site"], a.lcr4fd') ||
      Array.from(card.querySelectorAll('a[href]')).find((a) => {
        const h = a.getAttribute('href') || '';
        const aria = (a.getAttribute('aria-label') || '').toLowerCase();
        if (!h.startsWith('http')) return false;
        if (h.includes('google.com/maps') || h.includes('accounts.google')) return false;
        return aria.includes('site') || aria.includes('website') || !h.includes('google.');
      });
    const websiteUrl = siteAnchor ? siteAnchor.href : '';

    // Linhas de texto informativas do card (categoria, endereço, telefone)
    const infoSpans = Array.from(card.querySelectorAll('.W4Efsd span'))
      .map((s) => (s.textContent || '').replace(/^[·•\\s]+|[·•\\s]+$/g, '').trim())
      .filter((t) => t.length >= 3 && !t.includes('·'));

    const uniqueInfos = [...new Set(infoSpans)];
    let phone = '';
    let category = '';
    let address = '';

    // Procura telefone por classe específica (.UsdlK) ou regex
    const phoneEl = card.querySelector('.UsdlK');
    if (phoneEl) {
      phone = phoneEl.textContent.trim();
    }

    for (const info of uniqueInfos) {
      if (!phone && /(?:\\+?55\\s*)?(?:\\(?0?[1-9]{2}\\)?\\s*)?(?:9\\s*)?[0-9]{4}[-\\s]?[0-9]{4}/.test(info)) {
        phone = info;
        continue;
      }
      if (/^(aberto|fechado|abre|fecha|open|closed|24 horas)/i.test(info)) continue;
      if (/^[0-9],[0-9]$/.test(info) || /^\\([0-9.]+\\)$/.test(info)) continue;
      if (!category && info.length <= 42 && !/[0-9]{2,}/.test(info)) {
        category = info;
      } else if (!address && (/[0-9]/.test(info) || /rua|av\\.|avenida|estrada|alameda|praça|centro|bairro|km/i.test(info))) {
        address = info;
      }
    }

    if (!address && uniqueInfos.length >= 2) {
      address = uniqueInfos.find((i) => i !== category && i !== phone) || '';
    }

    results.push({
      name,
      category,
      phone,
      address,
      rating,
      reviewsCount,
      websiteUrl,
      mapsUrl,
      source: 'Google Maps'
    });
  }

  return results;
})()`;

/**
 * Extrai estabelecimentos diretamente do endpoint RPC JSON do Google Maps (`/search?tbm=map`).
 * Retorna até 20 empresas por página em ~600ms para QUALQUER categoria ou cidade, já com:
 * Nome, Categoria, Endereço completo, Nota, Total de avaliações, Telefone/WhatsApp e Site.
 */
function parseGoogleMapsRpcPayload(rawText, fallbackCategory = '', fallbackRegion = '') {
  const cleaned = String(rawText || '').replace(/^\)\]\}'\s*/, '').trim();
  if (!cleaned) return [];

  let data;
  try {
    data = JSON.parse(cleaned);
  } catch (_) {
    return [];
  }

  const rawList = Array.isArray(data?.[0]?.[1]) ? data[0][1] : [];
  const places = [];
  const seen = new Set();

  for (const wrapper of rawList) {
    const entry = Array.isArray(wrapper?.[14]) ? wrapper[14] : null;
    if (!entry) continue;

    const name = cleanText(entry[11], 160);
    if (!name || name.length < 2) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const categories = Array.isArray(entry[13]) ? entry[13] : [];
    const category = cleanText(categories[0] || fallbackCategory || 'Estabelecimento', 90);

    const addrParts = Array.isArray(entry[2]) ? entry[2].filter(Boolean) : [];
    const address = cleanText(
      entry[39] || (addrParts.length ? addrParts.join(', ') : '') || entry[18] || fallbackRegion,
      220
    );

    const rawRating = entry[4]?.[7];
    const rawReviews = entry[4]?.[8];
    const rating = rawRating != null ? String(rawRating).replace('.', ',') : '';
    const reviewsCount = rawReviews != null ? String(rawReviews) : '';

    let websiteUrl = '';
    if (Array.isArray(entry[7]) && typeof entry[7][0] === 'string') {
      websiteUrl = entry[7][0].trim();
      // Desembrulha caso venha como /url?q=...
      if (websiteUrl.startsWith('/url?')) {
        try {
          const u = new URL(websiteUrl, 'https://www.google.com');
          websiteUrl = u.searchParams.get('q') || u.searchParams.get('url') || '';
        } catch (_) {}
      }
    }

    let phone = '';
    if (Array.isArray(entry[178]) && Array.isArray(entry[178][0])) {
      phone = cleanText(entry[178][0][0] || entry[178][0]?.[1]?.[0]?.[0] || '', 60);
    }
    if (!phone && entry[178]) {
      const m = JSON.stringify(entry[178]).match(/\(\d{2}\)\s*\d{4,5}-\d{4}|\+55\s*\d{2}\s*\d{4,5}-\d{4}/);
      if (m) phone = m[0];
    }

    const placeId = typeof entry[78] === 'string' ? entry[78] : '';
    const lat = entry[9]?.[2];
    const lng = entry[9]?.[3];
    const mapsUrl = placeId
      ? `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}`
      : lat && lng
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${address}`)}`
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${fallbackRegion}`)}`;

    places.push({
      name,
      category,
      phone,
      address,
      rating,
      reviewsCount,
      websiteUrl,
      mapsUrl,
      source: 'Google Maps'
    });
  }

  return places;
}

async function fetchGoogleMapsRpcPlaces({
  niche,
  region,
  targetCount = 15,
  fetchImpl = fetch,
  signal,
  onProgress = () => {}
} = {}) {
  const queryVariations = [
    `${niche} em ${region}`.trim(),
    `${niche} ${region}`.trim()
  ];

  const collected = new Map();
  const maxPages = Math.min(3, Math.max(1, Math.ceil(targetCount / 20)));

  for (const qStr of queryVariations) {
    if (collected.size >= targetCount) break;

    for (let page = 0; page < maxPages; page++) {
      signal?.throwIfAborted();
      if (collected.size >= targetCount) break;

      const offset = page * 20;
      const pb = `!4m8!1m3!1d50000!2d-46.6333!3d-23.5505!3m2!1i1024!2i768!4f13.1!7i20!8i${offset}!10b1!12m16!1m1!18b1!2m3!5m1!6e2!20e3!10b1!12b1!13b1!16b1!17m1!3e1!20m3!5e2!6b1!14b1`;
      const url = `https://www.google.com/search?tbm=map&authuser=0&hl=pt-BR&gl=br&q=${encodeURIComponent(qStr)}&pb=${pb}`;

      onProgress(
        page === 0
          ? `Consultando Google Maps: "${qStr}"…`
          : `Carregando mais resultados do Google Maps (${collected.size}/${targetCount})…`
      );

      const timeoutSig = AbortSignal.timeout(10000);
      const reqSignal = signal ? AbortSignal.any([signal, timeoutSig]) : timeoutSig;

      const res = await fetchImpl(url, {
        signal: reqSignal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8'
        }
      });

      if (!res.ok) break;
      const text = await res.text();
      const batch = parseGoogleMapsRpcPayload(text, niche, region);
      if (!batch.length) break;

      for (const item of batch) {
        const key = item.name.toLowerCase();
        if (!collected.has(key)) {
          collected.set(key, item);
        }
      }

      if (batch.length < 10) break;
    }
  }

  return [...collected.values()].slice(0, targetCount);
}

/**
 * Busca complementar em dados abertos de mapas (OpenStreetMap Nominatim) com normalização singular/plural
 * caso o usuário esteja sem acesso direto ao Google Maps.
 */
async function searchOpenMapBusinesses({ niche, region, limit = 20, fetchImpl = fetch, signal } = {}) {
  // Normaliza termos plurais em português (ex: "Oficinas Mecânicas" -> "Oficina Mecânica")
  const singularNiche = String(niche || '')
    .replace(/ões\b/gi, 'ão')
    .replace(/ães\b/gi, 'ão')
    .replace(/ais\b/gi, 'al')
    .replace(/eis\b/gi, 'el')
    .replace(/res\b/gi, 'r')
    .replace(/([aeiouáéíóúâêôãõ])s\b/gi, '$1')
    .trim();

  const queries = [...new Set([`${niche} ${region}`.trim(), `${singularNiche} ${region}`.trim()])];
  const leads = [];
  const seen = new Set();

  for (const query of queries) {
    if (leads.length >= limit) break;
    try {
      const url = new URL('https://nominatim.openstreetmap.org/search');
      url.searchParams.set('q', query);
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('addressdetails', '1');
      url.searchParams.set('extratags', '1');
      url.searchParams.set('limit', String(Math.min(40, limit * 2)));

      const timeoutSig = AbortSignal.timeout(10000);
      const reqSignal = signal ? AbortSignal.any([signal, timeoutSig]) : timeoutSig;
      const res = await fetchImpl(url.href, {
        signal: reqSignal,
        headers: {
          'User-Agent': 'Ratel-Desktop-LeadProspector/1.0',
          'Accept-Language': 'pt-BR,pt;q=0.9'
        }
      });

      if (res.ok) {
        const items = await res.json();
        for (const item of Array.isArray(items) ? items : []) {
          const extras = item.extratags || {};
          const addr = item.address || {};
          const name = cleanText(
            item.name ||
              extras.brand ||
              (item.display_name ? item.display_name.split(',')[0] : ''),
            140
          );
          if (!name || name.toLowerCase() === region.toLowerCase()) continue;
          const key = name.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);

          const phone = cleanText(
            extras.phone || extras['contact:phone'] || extras['contact:whatsapp'] || extras['contact:mobile'] || '',
            60
          );
          const websiteUrl = cleanText(
            extras.website || extras['contact:website'] || extras.url || extras['contact:instagram'] || extras['contact:facebook'] || '',
            350
          );
          const street = [addr.road, addr.house_number].filter(Boolean).join(', ');
          const neighborhood = addr.suburb || addr.neighbourhood || addr.quarter || '';
          const city = addr.city || addr.town || addr.municipality || region;
          const fullAddr = [street, neighborhood, city, addr.state].filter(Boolean).join(' - ') || cleanText(item.display_name, 180);
          const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${fullAddr}`)}`;

          leads.push({
            name,
            category: cleanText(niche || item.type || 'Estabelecimento', 80),
            phone,
            address: fullAddr,
            rating: '',
            reviewsCount: '',
            websiteUrl,
            mapsUrl,
            source: 'Mapa Local / Google Maps'
          });
        }
      }
    } catch (_) {}
  }

  return leads;
}

/**
 * Executa a busca real na janela do Google Maps do Electron, rolando o feed lateral
 * para carregar até `targetCount` estabelecimentos.
 */
async function scrapeGoogleMapsWindow({
  BrowserWindow,
  niche,
  region,
  targetCount = 15,
  signal,
  onProgress = () => {}
}) {
  if (!BrowserWindow) return [];

  const searchQuery = `${niche} em ${region}`.trim();
  const mapsSearchUrl = `https://www.google.com/maps/search/${encodeURIComponent(searchQuery)}?hl=pt-BR`;

  const win = new BrowserWindow({
    width: 1180,
    height: 820,
    title: `Ratel · Prospector Google Maps — ${searchQuery}`,
    show: false,
    paintWhenInitiallyHidden: true,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
      partition: 'persist:ratel-maps-prospector'
    }
  });

  try {
    onProgress(`Abrindo Google Maps: "${searchQuery}"…`);
    await win.loadURL(mapsSearchUrl);

    // Aguarda renderização inicial dos cards do Google Maps
    const collected = new Map();
    const maxScrollRounds = Math.min(10, Math.max(4, Math.ceil(targetCount / 4)));

    for (let round = 0; round < maxScrollRounds; round++) {
      signal?.throwIfAborted();
      await new Promise((r) => setTimeout(r, 1800));

      // Se houver tela de consentimento do Google, tenta aceitar
      await win.webContents
        .executeJavaScript(
          `(() => {
            const btn = Array.from(document.querySelectorAll('button')).find(b => /aceitar tudo|accept all|concordo/i.test(b.textContent || ''));
            if (btn) btn.click();
          })()`,
          false
        )
        .catch(() => {});

      const batch = await win.webContents.executeJavaScript(GOOGLE_MAPS_EXTRACTOR_SCRIPT, false).catch(() => []);
      if (Array.isArray(batch)) {
        for (const item of batch) {
          if (!item || !item.name) continue;
          const key = item.name.toLowerCase();
          const prev = collected.get(key);
          if (!prev || (!prev.websiteUrl && item.websiteUrl) || (!prev.phone && item.phone)) {
            collected.set(key, item);
          }
        }
      }

      onProgress(`Lendo lista do Google Maps (${collected.size}/${targetCount} estabelecimentos encontrados)…`);
      if (collected.size >= targetCount) break;

      // Rola o painel de resultados do Google Maps para carregar mais empresas
      await win.webContents
        .executeJavaScript(
          `(() => {
            const feed = document.querySelector('div[role="feed"]') || document.querySelector('.m6QErb.DxyBCb');
            if (feed) {
              feed.scrollBy({ top: 950, behavior: 'smooth' });
              return true;
            }
            window.scrollBy({ top: 900, behavior: 'smooth' });
            return false;
          })()`,
          false
        )
        .catch(() => {});
    }

    // Se alguns estabelecimentos ainda não têm telefone ou site no resumo do card, clica nos primeiros cards para extrair do painel lateral
    const items = [...collected.values()].slice(0, targetCount);
    const needDetailsCount = Math.min(8, items.filter((i) => !i.phone && !i.websiteUrl).length);
    if (needDetailsCount > 0) {
      onProgress(`Inspecionando fichas detalhadas no Google Maps para capturar telefone e site…`);
      const enriched = await win.webContents
        .executeJavaScript(
          `(async () => {
            const sleep = (ms) => new Promise(r => setTimeout(r, ms));
            const cards = Array.from(document.querySelectorAll('a.hfpxzc')).slice(0, ${Math.min(12, targetCount)});
            const details = [];
            for (const link of cards) {
              const name = (link.getAttribute('aria-label') || '').trim();
              if (!name) continue;
              link.click();
              await sleep(1150);
              const pane = document.querySelector('div[role="main"]') || document.body;
              const siteEl = pane.querySelector('a[data-item-id="authority"], a[aria-label*="Site:"], a[aria-label*="Website:"]');
              const phoneBtn = pane.querySelector('button[data-item-id^="phone:"], button[aria-label*="Telefone:"], button[aria-label*="Phone:"]');
              const addrBtn = pane.querySelector('button[data-item-id="address"], button[aria-label*="Endereço:"]');
              details.push({
                name,
                websiteUrl: siteEl ? siteEl.href : '',
                phone: phoneBtn ? (phoneBtn.getAttribute('aria-label') || phoneBtn.textContent || '').replace(/^(Telefone|Phone):\\s*/i, '').trim() : '',
                address: addrBtn ? (addrBtn.getAttribute('aria-label') || addrBtn.textContent || '').replace(/^(Endereço|Address):\\s*/i, '').trim() : ''
              });
            }
            return details;
          })()`,
          false
        )
        .catch(() => []);

      if (Array.isArray(enriched)) {
        for (const det of enriched) {
          const match = items.find((i) => i.name.toLowerCase() === String(det.name || '').toLowerCase());
          if (match) {
            if (!match.websiteUrl && det.websiteUrl) match.websiteUrl = det.websiteUrl;
            if (!match.phone && det.phone) match.phone = det.phone;
            if (!match.address && det.address) match.address = det.address;
          }
        }
      }
    }

    return items;
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

/**
 * Exporta a lista de leads para Excel (.xlsx) via Python openpyxl, CSV (.csv) ou Markdown (.md).
 */
const PYTHON_XLSX_EXPORTER = `
import sys, json, os
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment

arg1 = sys.argv[1]
with open(arg1, "r", encoding="utf-8") as f:
    payload = json.load(f)

output_path = payload["outputPath"]
leads = payload.get("leads") or []

wb = openpyxl.Workbook()
ws = wb.active
ws.title = "Possíveis Clientes Maps"

headers = [
    "Nome da Empresa",
    "Nicho / Categoria",
    "Status do Site",
    "URL do Site / Rede Social",
    "Site Online?",
    "Telefone / WhatsApp",
    "Link WhatsApp",
    "Endereço",
    "Nota Maps",
    "Avaliações",
    "Etapa de Prospecção",
    "Link Google Maps",
    "Observações / Abordagem"
]
ws.append(headers)

header_fill = PatternFill(start_color="1F1624", end_color="1F1624", fill_type="solid")
header_font = Font(bold=True, color="FFFFFF")

for col_idx in range(1, len(headers) + 1):
    cell = ws.cell(row=1, column=col_idx)
    cell.fill = header_fill
    cell.font = header_font
    cell.alignment = Alignment(horizontal="left", vertical="center")

for lead in leads:
    ws.append([
        lead.get("name", ""),
        lead.get("category", ""),
        lead.get("websiteStatusLabel", ""),
        lead.get("websiteUrl", ""),
        "Sim" if lead.get("online") else "Não",
        lead.get("phone", ""),
        lead.get("whatsappUrl", ""),
        lead.get("address", ""),
        lead.get("rating", ""),
        lead.get("reviewsCount", ""),
        lead.get("leadStageLabel", ""),
        lead.get("mapsUrl", ""),
        lead.get("notes", "")
    ])

for col in ws.columns:
    max_len = max(len(str(cell.value or "")) for cell in col)
    col_letter = col[0].column_letter
    ws.column_dimensions[col_letter].width = min(48, max(14, max_len + 3))

wb.save(output_path)
print(json.dumps({"ok": True, "outputPath": output_path}))
`;

async function exportLeadsToFile(leads, outputPath) {
  const ext = path.extname(outputPath).toLowerCase();
  const stageLabels = {
    new: 'Novo',
    to_contact: 'Para Contatar',
    contacted: 'Contatado',
    negotiating: 'Em Negociação',
    won: 'Cliente Fechado',
    dismissed: 'Descartado'
  };

  const normalizedLeads = (leads || []).map((l) => ({
    ...l,
    leadStageLabel: stageLabels[l.stage] || l.stage || 'Novo'
  }));

  if (ext === '.xlsx') {
    const pyBin = findPythonExe();
    const tmpJson = path.join(os.tmpdir(), `ratel_leads_xlsx_${Date.now()}.json`);
    try {
      await fsp.writeFile(tmpJson, JSON.stringify({ outputPath, leads: normalizedLeads }), 'utf8');
      const ok = await new Promise((resolve) => {
        execFile(pyBin, ['-c', PYTHON_XLSX_EXPORTER, tmpJson], { timeout: 20000, windowsHide: true }, (err) => {
          resolve(!err && fs.existsSync(outputPath));
        });
      });
      if (ok) return { ok: true, filePath: outputPath };
    } finally {
      fsp.unlink(tmpJson).catch(() => {});
    }
  }

  if (ext === '.csv') {
    const escCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Nome da Empresa',
      'Nicho / Categoria',
      'Status do Site',
      'URL do Site / Rede Social',
      'Site Online',
      'Telefone / WhatsApp',
      'Link WhatsApp',
      'Endereco',
      'Nota Maps',
      'Avaliacoes',
      'Etapa',
      'Link Google Maps',
      'Observacoes'
    ];
    const rows = normalizedLeads.map((l) =>
      [
        l.name,
        l.category,
        l.websiteStatusLabel,
        l.websiteUrl,
        l.online ? 'Sim' : 'Não',
        l.phone,
        l.whatsappUrl,
        l.address,
        l.rating,
        l.reviewsCount,
        l.leadStageLabel,
        l.mapsUrl,
        l.notes || ''
      ]
        .map(escCsv)
        .join(';')
    );
    // BOM UTF-8 para abrir com acentos perfeitos no Excel em português
    await fsp.writeFile(outputPath, '\uFEFF' + [headers.map(escCsv).join(';'), ...rows].join('\r\n'), 'utf8');
    return { ok: true, filePath: outputPath };
  }

  // Markdown (.md)
  const lines = [
    `# Lista de Possíveis Clientes — Prospector Google Maps (Ratel)`,
    ``,
    `- **Total de clientes na lista:** ${normalizedLeads.length}`,
    `- **Sem site próprio:** ${normalizedLeads.filter((l) => l.websiteStatus === 'no_website').length}`,
    `- **Só rede social:** ${normalizedLeads.filter((l) => l.websiteStatus === 'social_only').length}`,
    `- **Com site ativo:** ${normalizedLeads.filter((l) => l.websiteStatus === 'has_website').length}`,
    `- **Exportado em:** ${new Date().toLocaleString('pt-BR')}`,
    ``,
    `| Empresa | Nicho | Status do Site | Telefone / WhatsApp | Endereço | Nota | Etapa |`,
    `| --- | --- | --- | --- | --- | --- | --- |`,
    ...normalizedLeads.map(
      (l) =>
        `| **${(l.name || '').replace(/\|/g, '/')}** | ${(l.category || '').replace(/\|/g, '/')} | ${l.websiteStatusLabel}${l.websiteUrl ? ` ([Link](${l.websiteUrl}))` : ''} | ${l.phone || '—'} | ${(l.address || '—').replace(/\|/g, '/')} | ${l.rating ? `⭐ ${l.rating} (${l.reviewsCount || 0})` : '—'} | ${l.leadStageLabel} |`
    )
  ];
  await fsp.writeFile(outputPath, lines.join('\n'), 'utf8');
  return { ok: true, filePath: outputPath };
}

class MapsLeadProspector {
  constructor(storageFile, { BrowserWindow, fetchImpl = fetch, scraper = null, notify = () => {} } = {}) {
    this.storageFile = storageFile;
    this.BrowserWindow = BrowserWindow;
    this.fetchImpl = fetchImpl;
    this.scraper = scraper;
    this.notify = notify;
    this.activeCtrl = null;
    this.state = {
      version: 1,
      revision: 1,
      status: 'idle', // 'idle' | 'running' | 'paused' | 'completed' | 'error'
      progressLabel: 'Pronto para buscar possíveis clientes no Google Maps',
      progressCurrent: 0,
      progressTotal: 0,
      lastSearch: {
        niche: 'Clínicas Odontológicas',
        region: 'São Paulo, SP',
        targetCount: 15,
        verifyHttp: true,
        model: 'qwen3.5:4b'
      },
      leads: [],
      lastError: null,
      updatedAt: new Date().toISOString()
    };

    this._loadFromDisk();
  }

  _loadFromDisk() {
    try {
      if (this.storageFile && fs.existsSync(this.storageFile)) {
        const raw = JSON.parse(fs.readFileSync(this.storageFile, 'utf8'));
        if (raw && Array.isArray(raw.leads)) {
          this.state = {
            ...this.state,
            ...raw,
            status: raw.status === 'running' ? 'paused' : raw.status || 'idle'
          };
        }
      }
    } catch (_) {}
  }

  persist() {
    this.state.revision = (Number(this.state.revision) || 0) + 1;
    this.state.updatedAt = new Date().toISOString();
    if (this.storageFile) {
      try {
        fs.mkdirSync(path.dirname(this.storageFile), { recursive: true });
        const tmp = `${this.storageFile}.${randomUUID()}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
        fs.renameSync(tmp, this.storageFile);
      } catch (_) {}
    }
    this.notify(this.snapshot());
  }

  snapshot() {
    const leads = this.state.leads || [];
    const stats = {
      total: leads.length,
      noWebsite: leads.filter((l) => l.websiteStatus === 'no_website').length,
      socialOnly: leads.filter((l) => l.websiteStatus === 'social_only').length,
      hasWebsite: leads.filter((l) => l.websiteStatus === 'has_website').length,
      selected: leads.filter((l) => ['to_contact', 'contacted', 'negotiating', 'won'].includes(l.stage)).length
    };
    return JSON.parse(JSON.stringify({ ...this.state, stats }));
  }

  pause(reason = 'Prospecção pausada. Os clientes já verificados foram salvos na lista.') {
    if (this.activeCtrl) {
      this.activeCtrl.abort();
      this.activeCtrl = null;
    }
    if (this.state.status === 'running') {
      this.state.status = 'paused';
      this.state.progressLabel = reason;
      this.persist();
    }
    return this.snapshot();
  }

  async startSearch(input = {}) {
    if (this.activeCtrl) {
      throw new Error('Já existe uma busca de clientes em andamento. Pause a atual primeiro.');
    }

    const niche = cleanText(input.niche, 120);
    const region = cleanText(input.region, 120);
    if (niche.length < 2) throw new Error('Informe o nicho ou tipo de negócio (ex: Restaurantes, Dentistas, Oficinas).');
    if (region.length < 2) throw new Error('Informe a cidade ou região (ex: Curitiba, PR ou São Paulo, SP).');

    const targetCount = Math.max(3, Math.min(60, Number(input.targetCount) || 15));
    const verifyHttp = input.verifyHttp !== false;
    const model = cleanText(input.model || 'qwen3.5:4b', 80);

    this.state.lastSearch = { niche, region, targetCount, verifyHttp, model };
    this.state.status = 'running';
    this.state.lastError = null;
    this.state.progressCurrent = 0;
    this.state.progressTotal = targetCount;
    this.state.progressLabel = `Iniciando busca no Google Maps por "${niche}" em "${region}"…`;
    this.persist();

    const ctrl = new AbortController();
    this.activeCtrl = ctrl;

    try {
      let rawPlaces = [];

      if (typeof this.scraper === 'function') {
        rawPlaces = await this.scraper({
          niche,
          region,
          targetCount,
          signal: ctrl.signal,
          onProgress: (lbl) => {
            this.state.progressLabel = lbl;
            this.persist();
          }
        });
      } else {
        // 1. Coleta Ultra-Rápida via Endpoint RPC JSON direto do Google Maps (~0.6s para 20 empresas reais)
        try {
          const rpcPlaces = await fetchGoogleMapsRpcPlaces({
            niche,
            region,
            targetCount,
            fetchImpl: this.fetchImpl,
            signal: ctrl.signal,
            onProgress: (lbl) => {
              this.state.progressLabel = lbl;
              this.persist();
            }
          });
          if (Array.isArray(rpcPlaces)) rawPlaces.push(...rpcPlaces);
        } catch (err) {
          if (ctrl.signal.aborted) throw err;
        }

        // 2. Fallback via janela Chromium do Google Maps caso o endpoint RPC retorne vazio
        if (rawPlaces.length === 0 && this.BrowserWindow && !ctrl.signal.aborted) {
          try {
            const mapsPlaces = await scrapeGoogleMapsWindow({
              BrowserWindow: this.BrowserWindow,
              niche,
              region,
              targetCount,
              signal: ctrl.signal,
              onProgress: (lbl) => {
                this.state.progressLabel = lbl;
                this.persist();
              }
            });
            if (Array.isArray(mapsPlaces)) rawPlaces.push(...mapsPlaces);
          } catch (err) {
            if (ctrl.signal.aborted) throw err;
          }
        }

        // 3. Se ainda encontrou menos que a meta, complementa com a base geográfica aberta (OSM Nominatim)
        if (rawPlaces.length < targetCount && !ctrl.signal.aborted) {
          const osmPlaces = await searchOpenMapBusinesses({
            niche,
            region,
            limit: targetCount - rawPlaces.length,
            fetchImpl: this.fetchImpl,
            signal: ctrl.signal
          });
          for (const p of osmPlaces) {
            if (!rawPlaces.some((x) => x.name.toLowerCase() === p.name.toLowerCase())) {
              rawPlaces.push(p);
            }
          }
        }
      }

      ctrl.signal.throwIfAborted();

      const slice = rawPlaces.slice(0, targetCount);
      this.state.progressTotal = slice.length;

      // Insere TODOS os estabelecimentos na lista imediatamente com classificação instantânea de URL,
      // para que o usuário já veja todos os clientes na tela em < 1 segundo!
      const batchLeadIds = [];
      for (let i = 0; i < slice.length; i++) {
        const place = slice[i];
        const baseSite = classifyWebsiteUrl(place.websiteUrl);
        const phoneObj = normalizePhone(place.phone);
        const leadId = createHash('sha256')
          .update(`${place.name.toLowerCase().trim()}::${region.toLowerCase().trim()}`)
          .digest('hex')
          .slice(0, 16);

        batchLeadIds.push({ leadId, place, baseSite });

        const leadRecord = {
          id: leadId,
          name: cleanText(place.name, 160),
          category: cleanText(place.category || niche, 100),
          region: cleanText(region, 100),
          phone: phoneObj.display,
          whatsappUrl: phoneObj.whatsappUrl,
          address: cleanText(place.address || region, 220),
          rating: cleanText(place.rating, 16),
          reviewsCount: cleanText(place.reviewsCount, 24),
          mapsUrl:
            place.mapsUrl ||
            `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place.name} ${place.address || region}`)}`,
          websiteStatus: baseSite.websiteStatus,
          websiteStatusLabel: baseSite.websiteStatusLabel,
          websiteUrl: baseSite.websiteUrl,
          domain: baseSite.domain,
          socialPlatform: baseSite.socialPlatform,
          online: baseSite.websiteStatus !== 'no_website',
          hasSsl: String(baseSite.websiteUrl || '').startsWith('https://'),
          httpStatus: baseSite.websiteUrl ? 200 : 0,
          siteTitle: '',
          stage: 'new',
          notes: '',
          discoveredAt: new Date().toISOString(),
          checkedAt: new Date().toISOString()
        };

        const existingIdx = this.state.leads.findIndex((l) => l.id === leadId);
        if (existingIdx >= 0) {
          const prevStage = this.state.leads[existingIdx].stage;
          const prevNotes = this.state.leads[existingIdx].notes;
          this.state.leads[existingIdx] = {
            ...leadRecord,
            stage: prevStage || 'new',
            notes: prevNotes || ''
          };
        } else {
          this.state.leads.unshift(leadRecord);
        }
      }

      this.persist();

      // Verifica em paralelo (lotes de 6 com timeout rápido de 3.5s) apenas os clientes que possuem domínio próprio
      if (verifyHttp) {
        const toVerify = batchLeadIds.filter((item) => item.baseSite.websiteStatus === 'has_website');
        let verifiedDone = 0;
        const CONCURRENCY = 6;

        for (let idx = 0; idx < toVerify.length; idx += CONCURRENCY) {
          ctrl.signal.throwIfAborted();
          const chunk = toVerify.slice(idx, idx + CONCURRENCY);
          this.state.progressCurrent = Math.min(toVerify.length, idx + chunk.length);
          this.state.progressLabel = `Verificando se os sites abrem (${this.state.progressCurrent}/${toVerify.length} domínios)…`;
          this.persist();

          await Promise.all(
            chunk.map(async ({ leadId, place }) => {
              const siteInfo = await verifyLeadWebsite(place.websiteUrl, {
                fetchImpl: this.fetchImpl,
                timeoutMs: 3500,
                signal: ctrl.signal
              });
              const target = this.state.leads.find((l) => l.id === leadId);
              if (target) {
                Object.assign(target, {
                  websiteStatus: siteInfo.websiteStatus,
                  websiteStatusLabel: siteInfo.websiteStatusLabel,
                  websiteUrl: siteInfo.websiteUrl,
                  domain: siteInfo.domain,
                  socialPlatform: siteInfo.socialPlatform,
                  online: siteInfo.online,
                  hasSsl: siteInfo.hasSsl,
                  httpStatus: siteInfo.httpStatus,
                  siteTitle: siteInfo.siteTitle,
                  checkedAt: siteInfo.checkedAt
                });
              }
              verifiedDone++;
            })
          );
          this.persist();
        }
      }

      this.activeCtrl = null;
      this.state.status = 'completed';
      const stats = this.snapshot().stats;
      this.state.progressLabel = `Concluído: ${slice.length} clientes processados (${stats.noWebsite} sem site · ${stats.socialOnly} só rede social · ${stats.hasWebsite} com site).`;
      this.persist();
      return this.snapshot();
    } catch (err) {
      const wasAborted = ctrl.signal.aborted;
      this.activeCtrl = null;
      if (wasAborted) {
        this.state.status = 'paused';
        this.state.progressLabel = 'Busca pausada pelo usuário.';
      } else {
        this.state.status = 'error';
        this.state.lastError = cleanText(err?.message || 'Erro durante a prospecção no Google Maps.', 300);
        this.state.progressLabel = `Erro: ${this.state.lastError}`;
      }
      this.persist();
      return this.snapshot();
    }
  }

  addManualLead(input = {}) {
    const name = cleanText(input.name, 160);
    if (!name) throw new Error('Informe o nome da empresa/cliente.');
    const region = cleanText(input.region || this.state.lastSearch?.region || 'Brasil', 100);
    const category = cleanText(input.category || this.state.lastSearch?.niche || 'Cliente', 100);
    const phoneObj = normalizePhone(input.phone || '');
    const siteClass = classifyWebsiteUrl(input.websiteUrl || '');
    const leadId = createHash('sha256')
      .update(`${name.toLowerCase()}::${region.toLowerCase()}::${Date.now()}`)
      .digest('hex')
      .slice(0, 16);

    const record = {
      id: leadId,
      name,
      category,
      region,
      phone: phoneObj.display,
      whatsappUrl: phoneObj.whatsappUrl,
      address: cleanText(input.address || region, 220),
      rating: cleanText(input.rating || '', 16),
      reviewsCount: cleanText(input.reviewsCount || '', 24),
      mapsUrl:
        input.mapsUrl ||
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${input.address || region}`)}`,
      websiteStatus: siteClass.websiteStatus,
      websiteStatusLabel: siteClass.websiteStatusLabel,
      websiteUrl: siteClass.websiteUrl,
      domain: siteClass.domain,
      socialPlatform: siteClass.socialPlatform,
      online: siteClass.websiteStatus !== 'no_website',
      hasSsl: siteClass.websiteUrl.startsWith('https://'),
      httpStatus: siteClass.websiteUrl ? 200 : 0,
      siteTitle: '',
      stage: input.stage || 'new',
      notes: cleanText(input.notes || '', 1000),
      discoveredAt: new Date().toISOString(),
      checkedAt: new Date().toISOString()
    };

    this.state.leads.unshift(record);
    this.persist();
    return this.snapshot();
  }

  updateLead(id, patch = {}) {
    const item = this.state.leads.find((l) => l.id === id);
    if (!item) throw new Error('Cliente não encontrado na lista.');
    if (typeof patch.stage === 'string') item.stage = patch.stage;
    if (typeof patch.notes === 'string') item.notes = cleanText(patch.notes, 1500);
    if (typeof patch.phone === 'string') {
      const p = normalizePhone(patch.phone);
      item.phone = p.display;
      item.whatsappUrl = p.whatsappUrl;
    }
    if (typeof patch.websiteUrl === 'string') {
      const c = classifyWebsiteUrl(patch.websiteUrl);
      item.websiteUrl = c.websiteUrl;
      item.websiteStatus = c.websiteStatus;
      item.websiteStatusLabel = c.websiteStatusLabel;
      item.domain = c.domain;
      item.socialPlatform = c.socialPlatform;
    }
    this.persist();
    return this.snapshot();
  }

  async reverifyLeadWebsite(id) {
    const item = this.state.leads.find((l) => l.id === id);
    if (!item) throw new Error('Cliente não encontrado na lista.');
    const info = await verifyLeadWebsite(item.websiteUrl, { fetchImpl: this.fetchImpl });
    Object.assign(item, {
      websiteStatus: info.websiteStatus,
      websiteStatusLabel: info.websiteStatusLabel,
      websiteUrl: info.websiteUrl,
      domain: info.domain,
      socialPlatform: info.socialPlatform,
      online: info.online,
      hasSsl: info.hasSsl,
      httpStatus: info.httpStatus,
      siteTitle: info.siteTitle,
      checkedAt: info.checkedAt
    });
    this.persist();
    return this.snapshot();
  }

  deleteLead(id) {
    this.state.leads = this.state.leads.filter((l) => l.id !== id);
    this.persist();
    return this.snapshot();
  }

  clearLeads() {
    if (this.activeCtrl) throw new Error('Pause a busca antes de limpar a lista.');
    this.state.leads = [];
    this.state.status = 'idle';
    this.state.progressLabel = 'Lista limpa. Pronto para nova prospecção no Google Maps.';
    this.persist();
    return this.snapshot();
  }

  async generateLeadPitch(id, { ollamaHost = 'http://127.0.0.1:11434', serviceOffer = 'criação de sites profissionais e presença digital' } = {}) {
    const lead = this.state.leads.find((l) => l.id === id);
    if (!lead) throw new Error('Cliente não encontrado.');

    const siteDiagnosis =
      lead.websiteStatus === 'no_website'
        ? 'não possui site próprio cadastrado no Google Maps (perde clientes que buscam no Google)'
        : lead.websiteStatus === 'social_only'
          ? `usa apenas ${lead.socialPlatform || 'rede social'} (${lead.websiteUrl}) no lugar de um site próprio profissional`
          : `já possui o site ${lead.websiteUrl}${lead.hasSsl ? '' : ' (sem certificado HTTPS seguro)'}`;

    const fallbackPitch =
      lead.websiteStatus === 'no_website'
        ? `Olá, equipe da ${lead.name}! Tudo bem? Encontrei vocês no Google Maps procurando por ${lead.category} em ${lead.region}${lead.rating ? ` (parabéns pela nota ${lead.rating}⭐!)` : ''}, mas notei que vocês ainda não têm um site próprio cadastrado na ficha. Eu desenvolvo sites rápidos e profissionais focados em trazer clientes pelo Google e WhatsApp. Posso enviar uma prévia sem compromisso de como ficaria o site da ${lead.name}?`
        : lead.websiteStatus === 'social_only'
          ? `Olá, pessoal da ${lead.name}! Vi o perfil de vocês no Google Maps em ${lead.region} e notei que hoje o link principal vai apenas para o ${lead.socialPlatform || 'Instagram'}. Ter um site próprio aumenta muito a conversão de quem pesquisa por ${lead.category} no Google. Posso mostrar uma ideia rápida de landing page integrada ao WhatsApp de vocês?`
          : `Olá, equipe da ${lead.name}! Encontrei vocês no Google Maps em ${lead.region} e visitei o site atual (${lead.domain || lead.websiteUrl}). Trabalho com ${serviceOffer} e identifiquei oportunidades rápidas para modernizar a página e aumentar os contatos via WhatsApp. Posso compartilhar 3 sugestões práticas para a ${lead.name}?`;

    try {
      const model = this.state.lastSearch?.model || 'qwen3.5:4b';
      const res = await this.fetchImpl(`${String(ollamaHost).replace(/\/+$/, '')}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          think: false,
          options: { num_ctx: 2048, num_predict: 320, temperature: 0.35 },
          messages: [
            {
              role: 'system',
              content:
                'Você é um especialista em prospecção B2B no Brasil. Redija uma mensagem curta, amigável e persuasiva para WhatsApp (máximo 5 linhas) para abordar o estabelecimento encontrado no Google Maps. Não use placeholders entre colchetes; entregue a mensagem pronta para copiar e enviar.'
            },
            {
              role: 'user',
              content: `Empresa: ${lead.name}\nNicho: ${lead.category}\nCidade: ${lead.region}\nNota no Google Maps: ${lead.rating || 'não informada'} (${lead.reviewsCount || '0'} avaliações)\nSituação do site: ${siteDiagnosis}\nMeu serviço: ${serviceOffer}`
            }
          ]
        }),
        signal: AbortSignal.timeout(12000)
      });

      if (res.ok) {
        const data = await res.json();
        const content = cleanText(data?.message?.content, 1000);
        if (content && content.length > 30) {
          lead.notes = content;
          this.persist();
          return { ok: true, pitch: content, snapshot: this.snapshot() };
        }
      }
    } catch (_) {}

    lead.notes = fallbackPitch;
    this.persist();
    return { ok: true, pitch: fallbackPitch, snapshot: this.snapshot() };
  }
}

function registerMapsProspector({ app, ipcMain, BrowserWindow, dialog, shell, getDefaultHost }) {
  let prospector = null;

  function getInstance() {
    if (!prospector) {
      const storageFile = path.join(app.getPath('userData'), 'ratel-maps-prospector.json');
      prospector = new MapsLeadProspector(storageFile, {
        BrowserWindow,
        notify: (state) => {
          for (const win of BrowserWindow.getAllWindows?.() || []) {
            if (!win.isDestroyed()) {
              win.webContents.send('maps-prospector:changed', state);
            }
          }
        }
      });
    }
    return prospector;
  }

  const handle = (channel, fn) =>
    ipcMain.handle(channel, async (event, payload) => {
      try {
        return await fn(event, payload);
      } catch (err) {
        return { error: err.message };
      }
    });

  handle('maps-prospector:load', () => getInstance().snapshot());
  handle('maps-prospector:start', (_event, payload) => getInstance().startSearch(payload));
  handle('maps-prospector:pause', () => getInstance().pause());
  handle('maps-prospector:add-manual', (_event, payload) => getInstance().addManualLead(payload));
  handle('maps-prospector:update-lead', (_event, payload) => getInstance().updateLead(payload?.id, payload));
  handle('maps-prospector:verify-site', (_event, id) => getInstance().reverifyLeadWebsite(id));
  handle('maps-prospector:delete-lead', (_event, id) => getInstance().deleteLead(id));
  handle('maps-prospector:clear', () => getInstance().clearLeads());
  handle('maps-prospector:pitch', (_event, payload) =>
    getInstance().generateLeadPitch(payload?.id, {
      ollamaHost: typeof getDefaultHost === 'function' ? getDefaultHost() : 'http://127.0.0.1:11434',
      serviceOffer: payload?.serviceOffer
    })
  );

  handle('maps-prospector:open-maps', (_event, payload) => {
    const q = `${payload?.niche || 'Empresas'} em ${payload?.region || 'Brasil'}`.trim();
    const url = payload?.url || `https://www.google.com/maps/search/${encodeURIComponent(q)}?hl=pt-BR`;
    shell.openExternal(url);
    return { ok: true };
  });

  handle('maps-prospector:export', async (event, payload = {}) => {
    const win = BrowserWindow.fromWebContents(event.sender) || BrowserWindow.getFocusedWindow();
    const state = getInstance().snapshot();
    const filter = payload.filter || 'all';
    const format = payload.format || 'xlsx';

    const filteredLeads = (state.leads || []).filter((l) => {
      if (filter === 'no_website') return l.websiteStatus === 'no_website';
      if (filter === 'social_only') return l.websiteStatus === 'social_only';
      if (filter === 'has_website') return l.websiteStatus === 'has_website';
      if (filter === 'selected') return ['to_contact', 'contacted', 'negotiating', 'won'].includes(l.stage);
      return l.stage !== 'dismissed';
    });

    if (!filteredLeads.length) {
      throw new Error('Não há clientes na lista atual para exportar.');
    }

    const extMap = {
      xlsx: { name: 'Planilha Excel (.xlsx)', extensions: ['xlsx'] },
      csv: { name: 'Planilha CSV (.csv)', extensions: ['csv'] },
      md: { name: 'Relatório Markdown (.md)', extensions: ['md'] }
    };
    const allFilters = [
      extMap[format] || extMap.xlsx,
      ...Object.entries(extMap)
        .filter(([k]) => k !== format)
        .map(([, v]) => v)
    ];

    const slug = `${state.lastSearch?.niche || 'clientes'}-${state.lastSearch?.region || 'maps'}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);

    const res = await dialog.showSaveDialog(win, {
      title: 'Exportar Lista de Possíveis Clientes (Google Maps)',
      defaultPath: path.join(app.getPath('documents'), `Clientes-Maps-${slug}.${format}`),
      filters: allFilters
    });

    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    return exportLeadsToFile(filteredLeads, res.filePath);
  });

  return { getInstance };
}

module.exports = {
  MapsLeadProspector,
  registerMapsProspector,
  classifyWebsiteUrl,
  verifyLeadWebsite,
  normalizePhone,
  exportLeadsToFile,
  parseGoogleMapsRpcPayload,
  fetchGoogleMapsRpcPlaces
};
