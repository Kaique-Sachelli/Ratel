'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { RatelAppBuilder } = require('../app-builder');

test('RatelAppBuilder: renderProject embute estilos e scripts inline no iframe', () => {
  const dummyIframe = { srcdoc: '', style: {} };
  const dummyContainer = { hidden: false };
  const dummyEmpty = { hidden: true };
  global.document = {
    getElementById: (id) => {
      if (id === 'builder-iframe') return dummyIframe;
      if (id === 'builder-frame-container') return dummyContainer;
      if (id === 'builder-empty') return dummyEmpty;
      return null;
    }
  };

  const files = {
    'index.html': `<!DOCTYPE html>
<html>
<head>
  <title>Teste</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <h1>Olá Mundo</h1>
  <script src="script.js"></script>
</body>
</html>`,
    'styles.css': 'body { background: #121212; color: #fff; }',
    'script.js': 'console.log("rodando app local");'
  };

  RatelAppBuilder.renderProject(files);

  assert.ok(dummyIframe.srcdoc.includes('<style data-inlined="styles.css">'));
  assert.ok(dummyIframe.srcdoc.includes('body { background: #121212; color: #fff; }'));
  assert.ok(dummyIframe.srcdoc.includes('<script data-inlined="script.js">'));
  assert.ok(dummyIframe.srcdoc.includes('console.log("rodando app local");'));
  assert.equal(dummyEmpty.hidden, true);
  assert.equal(dummyContainer.hidden, false);
});

test('RatelAppBuilder: renderProject lida com ausência de index.html', () => {
  const dummyIframe = { srcdoc: '', style: {} };
  const dummyContainer = { hidden: false };
  const dummyEmpty = { hidden: false };
  global.document = {
    getElementById: (id) => {
      if (id === 'builder-iframe') return dummyIframe;
      if (id === 'builder-frame-container') return dummyContainer;
      if (id === 'builder-empty') return dummyEmpty;
      return null;
    }
  };

  RatelAppBuilder.renderProject({});
  assert.equal(dummyEmpty.hidden, false);
  assert.equal(dummyContainer.hidden, true);
});

test('RatelAppBuilder: renderProject substitui imagens por data URLs', () => {
  const dummyIframe = { srcdoc: '', style: {} };
  const dummyEmpty = { hidden: true };
  global.document = {
    getElementById: (id) => {
      if (id === 'builder-iframe') return dummyIframe;
      if (id === 'builder-empty') return dummyEmpty;
      return null;
    }
  };

  const files = {
    'index.html': '<html><head></head><body><img src="foto.png"></body></html>',
    'foto.png': 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  };

  RatelAppBuilder.renderProject(files);
  assert.ok(dummyIframe.srcdoc.includes('src="data:image/png;base64,'));
});

test('RatelAppBuilder: renderProject resolve caminhos relativos em subpastas', () => {
  const dummyIframe = { srcdoc: '', style: {} };
  const dummyEmpty = { hidden: true };
  const dummyContainer = { hidden: false };
  global.document = {
    getElementById: (id) => {
      if (id === 'builder-iframe') return dummyIframe;
      if (id === 'builder-empty') return dummyEmpty;
      if (id === 'builder-frame-container') return dummyContainer;
      return null;
    }
  };

  const files = {
    'frontend/index.html': `<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <h1>App em subpasta</h1>
  <script src="script.js"></script>
</body>
</html>`,
    'frontend/styles.css': 'h1 { color: #e8a317; }',
    'frontend/script.js': 'console.log("script subpasta");'
  };

  RatelAppBuilder.renderProject(files);
  assert.ok(dummyIframe.srcdoc.includes('<style data-inlined="styles.css">'));
  assert.ok(dummyIframe.srcdoc.includes('h1 { color: #e8a317; }'));
  assert.ok(dummyIframe.srcdoc.includes('<script data-inlined="script.js">'));
  assert.ok(dummyIframe.srcdoc.includes('console.log("script subpasta");'));
  assert.equal(dummyEmpty.hidden, true);
  assert.equal(dummyContainer.hidden, false);
});

test('RatelAppBuilder: syncWithChat limpa preview e exibe tela vazia para conversas sem app', async () => {
  const dummyIframe = { srcdoc: 'conteudo antigo' };
  const dummyEmpty = { hidden: true };
  const dummyContainer = { hidden: false };
  const dummyTitle = { textContent: '', title: '' };
  const dummyApp = { classList: { add: () => {}, remove: () => {} } };
  const dummyPanel = { hidden: false };
  const dummyBtn = { classList: { add: () => {}, remove: () => {} } };

  global.document = {
    getElementById: (id) => {
      if (id === 'app') return dummyApp;
      if (id === 'builder-panel') return dummyPanel;
      if (id === 'btn-builder') return dummyBtn;
      if (id === 'builder-iframe') return dummyIframe;
      if (id === 'builder-empty') return dummyEmpty;
      if (id === 'builder-frame-container') return dummyContainer;
      if (id === 'builder-title') return dummyTitle;
      return null;
    }
  };

  // Abre o builder
  await RatelAppBuilder.open();
  // Simula troca para conversa sem app
  await RatelAppBuilder.syncWithChat({ id: 'c-vazia', title: 'Oque seria um backlog ?' });

  assert.equal(dummyEmpty.hidden, false);
  assert.equal(dummyContainer.hidden, true);
  assert.equal(dummyIframe.srcdoc, '');
  assert.equal(dummyTitle.textContent, 'Nenhum aplicativo');
});

test('RatelAppBuilder: iframe do index.html não possui allow-same-origin para evitar Ratelception', async () => {
  const indexHtml = await fs.readFile(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('id="builder-iframe"'));
  assert.ok(!indexHtml.includes('sandbox="allow-scripts allow-same-origin'));
  assert.ok(indexHtml.includes('sandbox="allow-scripts allow-forms allow-modals"'));
});
