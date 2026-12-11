'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { sanitizeFilename } = require('./memory-curator');

const DEFAULT_THRESHOLDS = {
  preparePct: 60,
  checkpointPct: 70,
  rotatePct: 80,
  criticalPct: 85
};

const LIVING_NOTE_FILES = [
  'Memoria_Principal.md',
  'Estado_Atual.md',
  'Arquitetura.md',
  'Tarefas.md',
  'Historico.md'
];

function estimateTokens(text) {
  if (!text) return 0;
  return Math.ceil(String(text).length / 3.6);
}

/**
 * Avalia a ocupação da janela de contexto conforme as faixas da arquitetura:
 * 0–60% normal | 60–70% preparar | 70–80% checkpoint | 80–85% renovar | >85% crítico
 */
function evaluateContextOccupancy({
  usedTokens = 0,
  limitTokens = 8192,
  thresholds = DEFAULT_THRESHOLDS
} = {}) {
  const limit = Math.max(512, Number(limitTokens) || 8192);
  const used = Math.max(0, Number(usedTokens) || 0);
  const free = Math.max(0, limit - used);
  const pct = Math.min(100, Math.round((used / limit) * 100));

  const t = { ...DEFAULT_THRESHOLDS, ...(thresholds || {}) };
  let band = 'normal';
  let label = 'Execução normal';
  if (pct >= t.criticalPct) {
    band = 'critical';
    label = 'Limite crítico — renovação imediata';
  } else if (pct >= t.rotatePct) {
    band = 'rotate';
    label = 'Renovar contexto e continuar';
  } else if (pct >= t.checkpointPct) {
    band = 'checkpoint';
    label = 'Salvando checkpoint';
  } else if (pct >= t.preparePct) {
    band = 'prepare';
    label = 'Preparando checkpoint';
  }

  return {
    used,
    limit,
    free,
    pct,
    band,
    label,
    shouldPrepare: pct >= t.preparePct,
    shouldCheckpoint: pct >= t.checkpointPct,
    shouldRotate: pct >= t.rotatePct,
    isCritical: pct >= t.criticalPct
  };
}

/**
 * Detecta se uma resposta extensa foi interrompida por limite ou ficou incompleta
 */
function detectIncompleteResponse({ text = '', doneReason = '', pct = 0 } = {}) {
  const reason = String(doneReason || '').toLowerCase();
  if (reason === 'length' || reason === 'max_tokens') {
    return { incomplete: true, reason: 'length_limit' };
  }

  const trimmed = String(text || '').trim();
  if (!trimmed) return { incomplete: false, reason: 'empty' };

  // Bloco de código aberto sem fechar
  const fenceMatches = trimmed.match(/```/g);
  if (fenceMatches && fenceMatches.length % 2 === 1) {
    return { incomplete: true, reason: 'unclosed_code_block' };
  }

  // Marcador explícito ou contexto já >= 80% com final abrupto (sem pontuação de fechamento)
  if (/\[CONTINUAR\]|\[EM ANDAMENTO\]/i.test(trimmed)) {
    return { incomplete: true, reason: 'explicit_continuation_marker' };
  }

  if (pct >= 80 && trimmed.length > 400 && !/[.!?…`)\]"'»]$/.test(trimmed)) {
    return { incomplete: true, reason: 'abrupt_ending_near_limit' };
  }

  return { incomplete: false, reason: 'complete' };
}

function extractJsonObject(raw) {
  const txt = String(raw || '').trim();
  const fenced = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const cand = fenced ? fenced[1].trim() : txt;
  const s = cand.indexOf('{');
  const e = cand.lastIndexOf('}');
  if (s === -1 || e <= s) return null;
  try {
    return JSON.parse(cand.slice(s, e + 1));
  } catch (_) {
    return null;
  }
}

/**
 * Fallback determinístico instantâneo para nunca travar a continuação automática
 */
function buildDeterministicCheckpoint({
  projectName = 'Geral',
  messages = [],
  previous = null,
  taskObjective = ''
} = {}) {
  const usable = (Array.isArray(messages) ? messages : []).filter(
    (m) => m && m.r !== 'checkpoint' && typeof (m.t ?? m.content) === 'string' && String(m.t ?? m.content).trim()
  );

  const userMsgs = usable.filter((m) => m.r === 'u' || m.role === 'user');
  const botMsgs = usable.filter((m) => m.r === 'a' || m.role === 'assistant');

  const lastUser = userMsgs[userMsgs.length - 1];
  const lastBot = botMsgs[botMsgs.length - 1];
  const firstUser = userMsgs[0];

  const objective = String(
    taskObjective || (lastUser ? (lastUser.t ?? lastUser.content) : '') || (firstUser ? (firstUser.t ?? firstUser.content) : '')
  ).trim().slice(0, 500);

  const recentProgress = lastBot
    ? String(lastBot.t ?? lastBot.content).trim().slice(-900)
    : 'Iniciando execução da tarefa.';

  const pendingLines = [];
  if (objective) pendingLines.push(`- Concluir integralmente: ${objective.slice(0, 220)}`);
  if (lastBot) {
    const tail = String(lastBot.t ?? lastBot.content).trim().slice(-240).replace(/\s+/g, ' ');
    pendingLines.push(`- Retomar exatamente após: "${tail}"`);
  }

  const prevMain = previous?.memoria_principal || `Projeto ativo: ${projectName}. Contexto gerenciado automaticamente pelo Ratel.`;
  const prevArch = previous?.arquitetura || 'Decisões técnicas preservadas durante a sessão atual.';

  return {
    memoria_principal: prevMain,
    estado_atual: `Objetivo atual: ${objective || 'Tarefa em andamento'}\n\nÚltimo progresso entregue:\n${recentProgress}`,
    arquitetura: prevArch,
    tarefas: pendingLines.join('\n') || '- Continuar a tarefa atual sem repetir o que já foi entregue.',
    historico_delta: `Checkpoint automático salvo (${usable.length} mensagens compactadas).`,
    pendente_continuacao: objective ? `Continuar e finalizar: ${objective.slice(0, 260)}` : ''
  };
}

/**
 * Monta o bloco enxuto de recuperação para a nova janela de contexto
 */
function buildRecoveryPrompt(checkpoint, { isContinuation = false, taskObjective = '' } = {}) {
  if (!checkpoint) return '';
  const parts = [
    '=== CHECKPOINT RECUPERADO DO OBSIDIAN (CONTEXTO RENOVADO) ===',
    checkpoint.memoria_principal ? `[Memória Principal]\n${String(checkpoint.memoria_principal).trim().slice(0, 550)}` : '',
    checkpoint.arquitetura ? `[Arquitetura e Decisões]\n${String(checkpoint.arquitetura).trim().slice(0, 550)}` : '',
    checkpoint.estado_atual ? `[Estado Atual do Trabalho]\n${String(checkpoint.estado_atual).trim().slice(0, 900)}` : '',
    checkpoint.tarefas ? `[Tarefas e Pendências]\n${String(checkpoint.tarefas).trim().slice(0, 600)}` : ''
  ].filter(Boolean);

  if (isContinuation) {
    parts.push(
      '[INSTRUÇÃO DE CONTINUAÇÃO AUTOMÁTICA]',
      `A janela anterior atingiu o limite durante uma tarefa extensa. Retome EXATAMENTE de onde parou sem repetir o que já foi entregue${taskObjective ? ` (objetivo: ${String(taskObjective).slice(0, 220)})` : ''}. Continue diretamente o conteúdo restante até concluir.`
    );
  }

  return parts.join('\n\n');
}

/**
 * Escrita atômica segura: grava em .tmp -> valida -> faz backup rápido -> substitui nota principal
 */
function atomicWriteMarkdown(targetPath, content) {
  const clean = String(content || '').trim();
  if (!clean) throw new Error(`Conteúdo vazio bloqueado para ${path.basename(targetPath)}.`);

  const dir = path.dirname(targetPath);
  const base = path.basename(targetPath);
  fs.mkdirSync(dir, { recursive: true });

  const tmpPath = path.join(dir, `.${base}.tmp-${process.pid}-${Date.now()}`);
  fs.writeFileSync(tmpPath, clean + '\n', 'utf8');

  const verify = fs.readFileSync(tmpPath, 'utf8');
  if (!verify || verify.trim().length < 10) {
    try { fs.unlinkSync(tmpPath); } catch (_) {}
    throw new Error(`Validação do arquivo temporário falhou para ${base}.`);
  }

  if (fs.existsSync(targetPath)) {
    const backupDir = path.join(dir, '.backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const bakPath = path.join(backupDir, `${base}.bak`);
    try { fs.copyFileSync(targetPath, bakPath); } catch (_) {}
  }

  fs.renameSync(tmpPath, targetPath);
  return { ok: true, path: targetPath, bytes: Buffer.byteLength(verify, 'utf8') };
}

class CheckpointManager {
  constructor({ fallbackDir, getVaultPath, llamaEngine = null, getLanWorker = null } = {}) {
    this.fallbackDir = fallbackDir || path.join(process.cwd(), 'checkpoints');
    this.getVaultPath = typeof getVaultPath === 'function' ? getVaultPath : () => null;
    this.llamaEngine = llamaEngine;
    this.getLanWorker = typeof getLanWorker === 'function' ? getLanWorker : () => null;
    this.statePath = path.join(this.fallbackDir, 'checkpoints-state.json');
    this.state = this._loadState();
  }

  _loadState() {
    try {
      if (fs.existsSync(this.statePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.statePath, 'utf8'));
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (_) {}
    return {
      autoRotate: true,
      autoContinue: true,
      maxAutoContinuations: 4,
      thresholds: { ...DEFAULT_THRESHOLDS },
      byChat: {}
    };
  }

  _saveState() {
    fs.mkdirSync(this.fallbackDir, { recursive: true });
    fs.writeFileSync(this.statePath, JSON.stringify(this.state, null, 2), 'utf8');
  }

  getConfig() {
    return {
      autoRotate: this.state.autoRotate !== false,
      autoContinue: this.state.autoContinue !== false,
      maxAutoContinuations: Math.max(1, Math.min(8, Number(this.state.maxAutoContinuations) || 4)),
      thresholds: { ...DEFAULT_THRESHOLDS, ...(this.state.thresholds || {}) },
      vaultPath: this.getVaultPath() || null,
      storageDir: this.resolveProjectDir('Geral')
    };
  }

  updateConfig(patch = {}) {
    if (typeof patch.autoRotate === 'boolean') this.state.autoRotate = patch.autoRotate;
    if (typeof patch.autoContinue === 'boolean') this.state.autoContinue = patch.autoContinue;
    if (patch.maxAutoContinuations !== undefined) {
      this.state.maxAutoContinuations = Math.max(1, Math.min(8, Number(patch.maxAutoContinuations) || 4));
    }
    if (patch.thresholds && typeof patch.thresholds === 'object') {
      this.state.thresholds = { ...DEFAULT_THRESHOLDS, ...this.state.thresholds, ...patch.thresholds };
    }
    this._saveState();
    return this.getConfig();
  }

  resolveProjectDir(projectName = 'Geral') {
    const safeProj = sanitizeFilename(projectName || 'Geral', 'Geral');
    const vault = this.getVaultPath();
    if (vault && fs.existsSync(vault)) {
      return path.join(vault, 'Projetos', safeProj);
    }
    return path.join(this.fallbackDir, 'Projetos', safeProj);
  }

  getLatestForChat(chatId) {
    return (chatId && this.state.byChat[chatId]) || null;
  }

  async _summarizeWithAI({ messages, projectName, previous, taskObjective, model, ollamaHost, timeoutMs = 15000 }) {
    const transcript = (Array.isArray(messages) ? messages : [])
      .filter((m) => m && m.r !== 'checkpoint')
      .slice(-18)
      .map((m) => {
        const who = (m.r === 'u' || m.role === 'user') ? 'Usuário' : 'Assistente';
        const txt = String(m.t ?? m.content ?? '').trim().slice(0, 700);
        return `${who}: ${txt}`;
      })
      .join('\n\n')
      .slice(-6500);

    if (!transcript.trim()) return null;

    const sys = [
      'Você é o CheckpointManager do Ratel. Comprima o estado atual da conversa/tarefa em UM ÚNICO JSON válido em português.',
      'Mantenha informações técnicas essenciais para a IA continuar exatamente de onde parou sem repetir o que já entregou.',
      'Responda APENAS JSON válido com exatamente estas chaves:',
      '{"memoria_principal":"contexto geral conciso","estado_atual":"o que foi feito até agora e exatamente onde parou","arquitetura":"decisões técnicas/arquivos/regras definidas","tarefas":"lista curta em markdown (- [ ] ...) do que ainda falta concluir","historico_delta":"1 frase resumindo este marco","pendente_continuacao":"instrução curta do próximo trecho a gerar"}'
    ].join('\n');

    const userMsg = [
      `Projeto: ${projectName || 'Geral'}`,
      taskObjective ? `Objetivo principal: ${taskObjective.slice(0, 350)}` : '',
      previous?.estado_atual ? `Estado anterior: ${String(previous.estado_atual).slice(0, 450)}` : '',
      `Conversa recente:\n${transcript}`
    ].filter(Boolean).join('\n\n');

    // 0) Tenta primeiro o Celular 1 (Servidor Auxiliar na LAN) para poupar 100% da RAM/VRAM do PC
    const worker = this.getLanWorker();
    if (worker && typeof worker.runAuxiliaryChat === 'function' && worker.isEnabledFor('checkpoints')) {
      try {
        const lanRes = await worker.runAuxiliaryChat({
          task: 'checkpoints',
          temperature: 0.25,
          maxTokens: 520,
          timeoutMs: 11000,
          messages: [
            { role: 'system', content: sys },
            { role: 'user', content: userMsg }
          ]
        });
        if (lanRes && lanRes.content) {
          const parsed = extractJsonObject(lanRes.content);
          if (parsed && (parsed.estado_atual || parsed.memoria_principal)) {
            return { ...parsed, _via: 'lan-phone' };
          }
        }
      } catch (_) {}
    }

    // Tenta motor nativo llama.cpp (via bridge local) ou Ollama
    const endpoints = [];
    if (this.llamaEngine && typeof this.llamaEngine.isAvailable === 'function' && this.llamaEngine.isAvailable()) {
      try {
        const bridge = await this.llamaEngine.startBridgeServer();
        if (bridge) endpoints.push(bridge);
      } catch (_) {}
    }
    if (ollamaHost) endpoints.push(String(ollamaHost).replace(/\/+$/, ''));
    endpoints.push('http://127.0.0.1:11434');

    const tried = new Set();
    for (const host of endpoints) {
      if (!host || tried.has(host)) continue;
      tried.add(host);
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(`${host}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            model: model || 'qwen3.5:4b',
            stream: false,
            format: 'json',
            think: false,
            options: { temperature: 0.25, num_predict: 520, num_ctx: 4096 },
            messages: [
              { role: 'system', content: sys },
              { role: 'user', content: userMsg }
            ]
          })
        });
        if (!res.ok) continue;
        const data = await res.json();
        const parsed = extractJsonObject(data?.message?.content || '');
        if (parsed && (parsed.estado_atual || parsed.memoria_principal)) {
          return parsed;
        }
      } catch (_) {
        // tenta próximo endpoint ou cai no fallback determinístico
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  }

  /**
   * Atualiza in-place as 5 notas vivas no Obsidian usando escrita atômica
   */
  writeLivingNotes(projectName, checkpoint, { chatTitle = '', model = '' } = {}) {
    const projDir = this.resolveProjectDir(projectName);
    const nowIso = new Date().toISOString();
    const nowBr = new Date().toLocaleString('pt-BR');
    const safeProj = sanitizeFilename(projectName || 'Geral', 'Geral');

    const frontmatter = (tipo) => [
      '---',
      `projeto: ${JSON.stringify(safeProj)}`,
      `tipo: ${JSON.stringify(tipo)}`,
      `atualizado_em: ${JSON.stringify(nowIso)}`,
      ...(chatTitle ? [`conversa: ${JSON.stringify(chatTitle)}`] : []),
      ...(model ? [`modelo: ${JSON.stringify(model)}`] : []),
      'tags: [ratel, checkpoint, memoria-dinamica]',
      '---',
      ''
    ].join('\n');

    const written = [];

    written.push(atomicWriteMarkdown(
      path.join(projDir, 'Memoria_Principal.md'),
      `${frontmatter('memoria_principal')}# Memória Principal — ${safeProj}\n\n${checkpoint.memoria_principal || 'Sem registro.'}\n\n> Vínculos: [[Estado_Atual]] · [[Arquitetura]] · [[Tarefas]] · [[Historico]]`
    ));

    written.push(atomicWriteMarkdown(
      path.join(projDir, 'Estado_Atual.md'),
      `${frontmatter('estado_atual')}# Estado Atual — ${safeProj}\n\n${checkpoint.estado_atual || 'Em andamento.'}\n\n${checkpoint.pendente_continuacao ? `## Próxima Continuação\n\n${checkpoint.pendente_continuacao}` : ''}`
    ));

    written.push(atomicWriteMarkdown(
      path.join(projDir, 'Arquitetura.md'),
      `${frontmatter('arquitetura')}# Arquitetura e Decisões — ${safeProj}\n\n${checkpoint.arquitetura || 'Sem alterações registradas.'}`
    ));

    written.push(atomicWriteMarkdown(
      path.join(projDir, 'Tarefas.md'),
      `${frontmatter('tarefas')}# Tarefas & Pendências — ${safeProj}\n\n${checkpoint.tarefas || '- [ ] Prosseguir com a tarefa atual.'}`
    ));

    // Historico.md: mantém registros anteriores (até 60 linhas recentes) e adiciona o novo marco no topo
    const histPath = path.join(projDir, 'Historico.md');
    let prevBullets = [];
    if (fs.existsSync(histPath)) {
      try {
        const old = fs.readFileSync(histPath, 'utf8');
        prevBullets = old
          .split(/\r?\n/)
          .filter((l) => l.trim().startsWith('- **'))
          .slice(0, 59);
      } catch (_) {}
    }
    const delta = String(checkpoint.historico_delta || 'Checkpoint atualizado.').replace(/\r?\n/g, ' ').trim();
    const newEntry = `- **${nowBr}** (${chatTitle || 'Chat'}): ${delta}`;
    const histBody = [newEntry, ...prevBullets].join('\n');
    written.push(atomicWriteMarkdown(
      histPath,
      `${frontmatter('historico')}# Histórico de Checkpoints — ${safeProj}\n\n${histBody}`
    ));

    return { projDir, files: written.map((w) => w.path) };
  }

  async createCheckpoint({
    chatId = 'default',
    chatTitle = 'Conversa',
    projectName = 'Geral',
    messages = [],
    model = '',
    ollamaHost = '',
    taskObjective = '',
    isContinuation = false,
    useAI = true
  } = {}) {
    const previous = this.getLatestForChat(chatId);
    const deterministic = buildDeterministicCheckpoint({
      projectName,
      messages,
      previous,
      taskObjective
    });

    let aiSummary = null;
    if (useAI) {
      aiSummary = await this._summarizeWithAI({
        messages,
        projectName,
        previous,
        taskObjective,
        model,
        ollamaHost
      });
    }

    const merged = {
      memoria_principal: String(aiSummary?.memoria_principal || deterministic.memoria_principal).trim(),
      estado_atual: String(aiSummary?.estado_atual || deterministic.estado_atual).trim(),
      arquitetura: String(aiSummary?.arquitetura || deterministic.arquitetura).trim(),
      tarefas: String(aiSummary?.tarefas || deterministic.tarefas).trim(),
      historico_delta: String(aiSummary?.historico_delta || deterministic.historico_delta).trim(),
      pendente_continuacao: String(aiSummary?.pendente_continuacao || deterministic.pendente_continuacao).trim(),
      summarizedBy: aiSummary ? 'ai' : 'deterministic',
      savedAt: new Date().toISOString(),
      projectName: projectName || 'Geral',
      chatTitle
    };

    const { projDir, files } = this.writeLivingNotes(projectName, merged, { chatTitle, model });
    const recoveryPrompt = buildRecoveryPrompt(merged, { isContinuation, taskObjective });

    const record = {
      ...merged,
      projDir,
      files,
      recoveryPrompt
    };
    this.state.byChat[chatId] = record;
    this._saveState();

    return {
      ok: true,
      checkpoint: record,
      recoveryPrompt,
      projDir,
      files,
      usingObsidian: Boolean(this.getVaultPath() && fs.existsSync(this.getVaultPath()))
    };
  }
}

module.exports = {
  DEFAULT_THRESHOLDS,
  LIVING_NOTE_FILES,
  estimateTokens,
  evaluateContextOccupancy,
  detectIncompleteResponse,
  buildDeterministicCheckpoint,
  buildRecoveryPrompt,
  atomicWriteMarkdown,
  CheckpointManager
};
