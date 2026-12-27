'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DT = require('../director-team');
const PB = require('../director-playbooks');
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

test('Todos os 50 Playbooks estruturados (sk_01..sk_50) possuem framework, objetivo, passos, formato e checklist', () => {
  assert.equal(PB.PLAYBOOKS.length, 50);
  const ids = new Set();
  for (const pb of PB.PLAYBOOKS) {
    assert.ok(!ids.has(pb.id), `Playbook duplicado: ${pb.id}`);
    ids.add(pb.id);
    assert.ok(pb.name && pb.name.length >= 4);
    assert.ok(pb.framework && pb.framework.length >= 3, `Framework ausente em ${pb.id}`);
    assert.ok(pb.objective && pb.objective.length >= 10, `Objetivo ausente em ${pb.id}`);
    assert.ok(Array.isArray(pb.steps) && pb.steps.length >= 3, `Passos insuficientes em ${pb.id}`);
    assert.ok(pb.outputFormat && pb.outputFormat.length >= 5, `Formato ausente em ${pb.id}`);
    assert.ok(Array.isArray(pb.checklist) && pb.checklist.length >= 2, `Checklist ausente em ${pb.id}`);
    assert.ok(DT.SPECIALISTS.some((s) => s.id === pb.specialistId), `Especialista inválido em ${pb.id}`);
    assert.ok(DT.SECTORS.some((s) => s.id === pb.sectorId), `Setor inválido em ${pb.id}`);
  }
});

test('DirectorTeamStore injeta Playbooks no prompt, suporta forcedPlaybookId e edição/criação/restauração de Playbooks', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratel-director-pb-'));
  const store = new DT.DirectorTeamStore({ dataDir: tmpDir });

  // Editar um playbook existente
  const edited = store.savePlaybook({
    id: 'sk_14',
    specialistId: 'copywriter',
    name: 'Anúncios Meta Ads Prifma Custom',
    framework: 'PAS + 40-125 chars Custom',
    objective: 'Converter leads locais para a Prifma Core',
    steps: ['Passo A', 'Passo B', 'Passo C'],
    outputFormat: 'Tabela de 3 variações',
    checklist: ['Sem clichê', 'CTA direto']
  });
  assert.equal(edited.playbook.isCustom, true);
  assert.equal(store.getAllPlaybooks().length, 50);

  // Criar um novo playbook personalizado (51º)
  const created = store.savePlaybook({
    specialistId: 'comercial',
    name: 'Auditoria Express de WhatsApp',
    framework: 'SPIN WhatsApp',
    objective: 'Destravar conversas paradas em 3 mensagens',
    steps: 'Diagnosticar silêncio\nEnviar valor curto\nFechar com pergunta aberta',
    outputFormat: '3 scripts curtos',
    checklist: 'Máximo 4 linhas\nSem pressão'
  });
  assert.ok(created.playbook.id.startsWith('sk_custom_'));
  assert.equal(store.getAllPlaybooks().length, 51);

  // Rodar forçando um playbook específico e checar injeção no systemPrompt
  let capturedPrompt = '';
  const res = await store.runRequest({
    request: 'Crie os 3 scripts para reativar leads parados',
    forcedPlaybookId: created.playbook.id,
    llmCall: async ({ specialist, systemPrompt }) => {
      assert.equal(specialist.id, 'comercial');
      capturedPrompt = systemPrompt;
      return 'Scripts gerados com SPIN WhatsApp';
    }
  });
  assert.equal(res.ok, true);
  assert.match(capturedPrompt, /SPIN WhatsApp/);
  assert.match(capturedPrompt, /Diagnosticar silêncio/);
  assert.match(capturedPrompt, /3 scripts curtos/);

  // Restaurar playbook editado e remover customizado
  store.resetPlaybook('sk_14');
  const restored = store.getAllPlaybooks().find((p) => p.id === 'sk_14');
  assert.equal(Boolean(restored.isCustom), false);
  store.resetPlaybook(created.playbook.id);
  assert.equal(store.getAllPlaybooks().length, 50);

  fs.rmSync(tmpDir, { recursive: true, force: true });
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

test('Roda 3D, Playbooks, Central do Agente, IPC e versionamento V3.2 estão integrados corretamente', () => {
  assert.deepEqual(Object.keys(Wheel3D.CAMERA_PRESETS), ['perspectiva', 'topo', 'baixa', 'diretor']);

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const changelog = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const mainJs = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8');
  const studioUi = fs.readFileSync(path.join(ROOT, 'agent-studio-ui.js'), 'utf8');

  assert.equal(pkg.version, '3.2.0');
  assert.match(html, /data-version="V3\.2"/);
  assert.match(html, /RATEL V3\.2 · NEURAL ENGINE/);
  assert.match(changelog, /## \[V3\.2\]/);

  assert.match(html, /id="as-tab-director"/);
  assert.match(html, /id="as-view-director"/);
  assert.match(html, /id="dir-wheel-canvas"/);
  assert.match(html, /id="dir-pane-playbooks"/);
  assert.match(html, /id="dir-pb-editor-form"/);
  assert.match(html, /director-playbooks\.js/);
  assert.match(html, /director-wheel-3d\.js/);
  assert.ok(html.indexOf('director-playbooks.js') < html.indexOf('director-team.js'), 'director-playbooks.js deve carregar antes de director-team.js');
  assert.match(mainJs, /ipcMain\.handle\('director:run'/);
  assert.match(mainJs, /ipcMain\.handle\('director:save-playbook'/);
  assert.match(mainJs, /ipcMain\.handle\('director:reset-playbook'/);
  assert.match(preload, /directorRun:/);
  assert.match(preload, /directorSavePlaybook:/);
  assert.match(preload, /directorResetPlaybook:/);
  assert.match(studioUi, /RatelDirectorUI\?\.open/);
});
