'use strict';

const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

function getLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}

function buildMobileHtml(pin) {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<title>Ratel · Controle Mobile</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}
  body{background:#09080d;color:#f5f0f4;padding:16px;max-width:520px;margin:0 auto;line-height:1.45}
  .card{background:#14111c;border:1px solid #382230;border-radius:16px;padding:14px;margin-bottom:14px}
  h1{font-size:19px;margin-bottom:4px;color:#fff}
  .sub{font-size:12px;color:#b2a4bb;margin-bottom:12px}
  label{display:block;font-size:12px;color:#cbbcd3;margin:10px 0 4px;font-weight:600}
  input,select,textarea{width:100%;background:#0c0a12;border:1px solid #3d2635;color:#fff;border-radius:10px;padding:10px;font-size:14px}
  .row{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .btn{width:100%;padding:12px;border:0;border-radius:12px;font-weight:700;font-size:14px;cursor:pointer;margin-top:10px}
  .primary{background:linear-gradient(135deg,#ff4056,#ff7a3d);color:#fff}
  .ghost{background:#1f1929;color:#f5f0f4;border:1px solid #3c2938}
  .ok{background:#23a55a;color:#fff}
  .stage{display:flex;justify-content:space-between;align-items:center;padding:7px 10px;border-radius:10px;background:#0e0c14;margin-bottom:6px;font-size:12.5px;border:1px solid #251a25}
  .stage.running{border-color:#ff4056;background:#21101a}
  .stage.done{border-color:#2d6a4f}
  .stage.skipped{opacity:.45}
  .badge{font-size:11px;padding:2px 8px;border-radius:99px;background:#241c2c}
  .slides{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}
  .slides img{width:100%;border-radius:10px;border:1px solid #3b2634}
  video{width:100%;border-radius:12px;margin-top:8px;background:#000}
</style>
</head>
<body>
  <div class="card">
    <h1>⚡ Ratel · Estúdio de Conteúdo</h1>
    <div class="sub">Acionamento manual remoto na sua rede Wi-Fi</div>
    <div class="row">
      <div>
        <label>Formato de Saída</label>
        <select id="fmt">
          <option value="reel">🎬 Vídeo (Reel)</option>
          <option value="carousel">🖼️ Carrossel (4 Páginas)</option>
        </select>
      </div>
      <div>
        <label>Tipo de Mídia</label>
        <select id="media">
          <option value="images">🖼️ Várias Imagens</option>
          <option value="videos">🎥 Clipes de Vídeo</option>
        </select>
      </div>
    </div>
    <label>Nicho / Tema</label>
    <input id="niche" placeholder="Ex.: Inteligência Artificial e Produtividade">
    <label>Motor Visual</label>
    <select id="engine">
      <option value="gemini_api">Gemini API (Imagen / Veo)</option>
      <option value="gemini_web">Gemini no Computador</option>
      <option value="forge_local">Forge Local (GPU)</option>
      <option value="editorial">Arte Editorial Offline</option>
    </select>
    <button class="btn primary" id="startBtn">▶ Iniciar Produção Agora</button>
    <div class="row">
      <button class="btn ghost" id="pauseBtn">⏸ Pausar / Retomar</button>
      <button class="btn ghost" id="cancelBtn">✕ Cancelar</button>
    </div>
  </div>

  <div class="card">
    <strong style="font-size:14px">Progresso das 9 Etapas (<span id="statusTxt">pronto</span>)</strong>
    <div id="stages" style="margin-top:10px"></div>
  </div>

  <div class="card" id="previewCard" hidden>
    <strong style="font-size:14px">Entrega Pronta para Aprovação</strong>
    <div id="previewBox"></div>
    <button class="btn ok" id="approveBtn">✓ Aprovar Conteúdo</button>
  </div>

<script>
const PIN = ${JSON.stringify(pin)};
let lastState = null;

async function api(path, method='GET', body=null){
  const res = await fetch(path + (path.includes('?') ? '&' : '?') + 'pin=' + encodeURIComponent(PIN), {
    method,
    headers: body ? {'Content-Type':'application/json'} : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  return res.json();
}

function render(snap){
  if(!snap || !snap.run) return;
  lastState = snap;
  const run = snap.run;
  document.getElementById('statusTxt').textContent = run.status;
  if(!document.getElementById('niche').value && snap.config?.niche){
    document.getElementById('niche').value = snap.config.niche;
    document.getElementById('fmt').value = snap.config.outputFormat || 'reel';
    document.getElementById('media').value = snap.config.visualMediaType || 'images';
    document.getElementById('engine').value = snap.config.visualEngine || 'gemini_api';
  }
  const box = document.getElementById('stages');
  box.innerHTML = (run.stages || []).map(s =>
    '<div class="stage ' + s.status + '"><span>' + s.label + '</span><span class="badge">' + (s.detail || s.status) + '</span></div>'
  ).join('');

  const pCard = document.getElementById('previewCard');
  const pBox = document.getElementById('previewBox');
  if(run.deliverable){
    pCard.hidden = false;
    if(run.deliverable.type === 'carousel'){
      pBox.innerHTML = '<div class="slides">' + (run.deliverable.slides || []).map((sl, i) =>
        '<img src="/api/media?idx=' + i + '&pin=' + encodeURIComponent(PIN) + '&t=' + Date.now() + '" alt="Página ' + (i+1) + '">'
      ).join('') + '</div>';
    } else {
      pBox.innerHTML = '<video controls playsinline src="/api/media?type=video&pin=' + encodeURIComponent(PIN) + '"></video>';
    }
  } else {
    pCard.hidden = true;
  }
}

document.getElementById('startBtn').onclick = async () => {
  await api('/api/start', 'POST', {
    outputFormat: document.getElementById('fmt').value,
    visualMediaType: document.getElementById('media').value,
    visualEngine: document.getElementById('engine').value,
    niche: document.getElementById('niche').value.trim()
  });
  refresh();
};
document.getElementById('pauseBtn').onclick = async () => {
  const act = lastState?.run?.paused ? '/api/resume' : '/api/pause';
  await api(act, 'POST');
  refresh();
};
document.getElementById('cancelBtn').onclick = async () => { await api('/api/cancel', 'POST'); refresh(); };
document.getElementById('approveBtn').onclick = async () => { await api('/api/approve', 'POST'); refresh(); };

async function refresh(){
  try { render(await api('/api/state')); } catch(_) {}
}
refresh();
setInterval(refresh, 2500);
</script>
</body>
</html>`;
}

function createMobileServer(studio) {
  let server = null;
  let port = 4789;
  let pin = crypto.randomInt(100000, 999999).toString();

  function status() {
    const running = Boolean(server && server.listening);
    const ip = getLanIp();
    return {
      running,
      port,
      pin,
      url: running ? `http://${ip}:${port}/?pin=${pin}` : '',
      localUrl: running ? `http://127.0.0.1:${port}/?pin=${pin}` : ''
    };
  }

  async function start(desiredPort = 4789) {
    if (server && server.listening) return { ok: true, ...status() };
    port = Number(desiredPort) || 4789;
    pin = crypto.randomInt(100000, 999999).toString();

    server = http.createServer(async (req, res) => {
      try {
        const u = new URL(req.url || '/', `http://127.0.0.1:${port}`);
        const reqPin = u.searchParams.get('pin') || '';
        if (reqPin !== pin) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'PIN inválido.' }));
          return;
        }

        if (req.method === 'GET' && u.pathname === '/') {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(buildMobileHtml(pin));
          return;
        }

        if (req.method === 'GET' && u.pathname === '/api/state') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(studio.getSnapshot()));
          return;
        }

        if (req.method === 'GET' && u.pathname === '/api/media') {
          const del = studio.getSnapshot()?.run?.deliverable;
          let targetPath = '';
          let ctype = 'application/octet-stream';
          if (del?.type === 'carousel') {
            const idx = Number(u.searchParams.get('idx') || 0);
            targetPath = del.slides?.[idx]?.path || '';
            ctype = 'image/png';
          } else if (del?.type === 'reel') {
            targetPath = del.videoPath || '';
            ctype = 'video/mp4';
          }
          if (!targetPath || !fs.existsSync(targetPath)) {
            res.writeHead(404);
            res.end('Not found');
            return;
          }
          res.writeHead(200, { 'Content-Type': ctype, 'Cache-Control': 'no-store' });
          fs.createReadStream(targetPath).pipe(res);
          return;
        }

        if (req.method === 'POST') {
          const chunks = [];
          for await (const ch of req) chunks.push(ch);
          let body = {};
          try { body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (_) {}

          if (u.pathname === '/api/start') {
            studio.startPipeline(body).catch(() => {});
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true }));
            return;
          }
          if (u.pathname === '/api/pause') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, state: studio.pause() }));
            return;
          }
          if (u.pathname === '/api/resume') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, state: studio.resume() }));
            return;
          }
          if (u.pathname === '/api/cancel') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, state: studio.cancel() }));
            return;
          }
          if (u.pathname === '/api/approve') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(studio.approveDeliverable()));
            return;
          }
        }

        res.writeHead(404);
        res.end('Not found');
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Erro interno' }));
      }
    });

    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '0.0.0.0', resolve);
    });

    return { ok: true, ...status() };
  }

  async function stop() {
    if (server) {
      await new Promise((resolve) => server.close(() => resolve()));
      server = null;
    }
    return { ok: true, ...status() };
  }

  return { start, stop, status };
}

module.exports = { createMobileServer, getLanIp };
