'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DT = require('../director-team');
const Wheel3D = require('../director-wheel-3d');

const ROOT = path.resolve(__dirname, '..');

test('Catálogo Diretor & Equipe IA possui exatamente 7 setores, 12 especialistas e 50 habilidades', () => {
  assert.equal(DT.SECTORS.length, 7);
  assert.equal(DT.SPECIALISTS.length, 12);
  assert.equal(DT.getTotalSkillsCount(), 50);

  // Todos os 7 setores devem ter ao menos 1 especialista atribuído
  for (const sec of DT.SECTORS) {
    const count = DT.SPECIALISTS.filter((s) => s.sectorId === sec.id).length;
    assert.ok(count >= 1, `Setor ${sec.id} precisa de pelo menos 1 especialista`);
    assert.ok(sec.summary && sec.howItWorks, `Setor ${sec.id} precisa de explicação e como é feito`);
  }

  for (const sp of DT.SPECIALISTS) {
    assert.ok(sp.summary && sp.howItWorks, `Especialista ${sp.id} precisa de explicação e como é feito`);
    assert.ok(sp.skills.length >= 4);
  }
});

test('Roteador do Diretor escala especialistas coerentes e respeita foco direto na roda 3D', () => {
  const r1 = DT.routeSpecialistsForRequest('Estude concorrentes e escreva copy de anúncio e proposta comercial');
  const ids1 = r1.map((s) => s.id);
  assert.ok(ids1.includes('espiao'));
  assert.ok(ids1.includes('copywriter'));
  assert.ok(ids1.includes('comercial'));

  const rForced = DT.routeSpecialistsForRequest('Qualquer texto', { forcedSpecialistId: 'cara_ti' });
  assert.deepEqual(rForced.map((s) => s.id), ['cara_ti']);

  const rSector = DT.routeSpecialistsForRequest('Qualquer texto', { forcedSectorId: 'numeros' });
  assert.deepEqual(rSector.map((s) => s.id), ['analista_numeros']);
});

test('DirectorTeamStore inicia com Prifma Core, executa rodada em tempo real, aprova e fecha ciclo Virou Modelo', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratel-director-'));
  const exportedObsidian = [];
  const store = new DT.DirectorTeamStore({
    dataDir: tmpDir,
    exportTemplateToObsidian: (tpl, profile) => exportedObsidian.push({ tpl, profile })
  });

  const snap0 = store.getSnapshot();
  assert.equal(snap0.activeProfile.name, 'Prifma Core');
  assert.match(snap0.activeProfile.website, /prifmacore\.com/);

  // Criar 2ª empresa e voltar para Prifma Core
  store.saveProfile({ name: 'Outra Empresa', voz: 'Formal', oferta: 'Consultoria' });
  assert.equal(store.getActiveProfile().name, 'Outra Empresa');
  store.selectProfile('prifma-core');
  assert.equal(store.getActiveProfile().name, 'Prifma Core');

  const events = [];
  const res = await store.runRequest({
    request: 'Analise concorrentes e escreva uma copy de anúncio para a Prifma Core',
    onProgress: (ev) => events.push(ev.phase),
    llmCall: async ({ specialist, systemPrompt }) => {
      assert.match(systemPrompt, /Prifma Core/);
      return `Entrega simulada de ${specialist.name}`;
    }
  });

  assert.equal(res.ok, true);
  assert.ok(res.run.steps.length >= 2);
  assert.equal(events[0], 'planning');
  assert.ok(events.includes('specialist'));
  assert.ok(events.includes('specialist_done'));
  assert.equal(events[events.length - 1], 'done');

  // Aprovação humana + Promoção para Template Vencedor (volta para Pesquisa + Obsidian)
  const approved = store.approveRun(res.run.id, 'approved');
  assert.equal(approved.runs[0].approvalStatus, 'approved');

  const promoted = store.promoteToTemplate({ runId: res.run.id, stepIndex: 0 });
  assert.equal(promoted.snapshot.winningTemplates.length, 1);
  assert.equal(exportedObsidian.length, 1);

  // Próxima rodada deve incluir o Template Vencedor no prompt
  let sawTemplateInPrompt = false;
  await store.runRequest({
    request: 'Nova pesquisa de mercado',
    forcedSpecialistId: 'estrategista',
    llmCall: async ({ systemPrompt }) => {
      if (systemPrompt.includes('TEMPLATES VENCEDORES')) sawTemplateInPrompt = true;
      return 'Ok';
    }
  });
  assert.equal(sawTemplateInPrompt, true);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Roda 3D, Central do Agente, IPC e versionamento V3.1 estão integrados corretamente', () => {
  assert.deepEqual(Object.keys(Wheel3D.CAMERA_PRESETS), ['perspectiva', 'topo', 'baixa', 'diretor']);

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const changelog = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const mainJs = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8');
  const studioUi = fs.readFileSync(path.join(ROOT, 'agent-studio-ui.js'), 'utf8');

  assert.equal(pkg.version, '3.1.0');
  assert.match(html, /data-version="V3\.1"/);
  assert.match(html, /RATEL V3\.1 · NEURAL ENGINE/);
  assert.match(changelog, /## \[V3\.1\]/);

  assert.match(html, /id="as-tab-director"/);
  assert.match(html, /id="as-view-director"/);
  assert.match(html, /id="dir-wheel-canvas"/);
  assert.match(html, /director-wheel-3d\.js/);
  assert.match(mainJs, /ipcMain\.handle\('director:run'/);
  assert.match(preload, /directorRun:/);
  assert.match(studioUi, /RatelDirectorUI\?\.open/);
});
