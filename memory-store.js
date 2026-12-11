'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const {
  evaluateMemoryDeterministically,
  curateWithAI,
  sanitizeFilename
} = require('./memory-curator');

const STOP = new Set('a o as os um uma de do da dos das e em no na nos nas para por com que qual quais como eu voce meu minha seus suas isso esse essa sobre quero pode tem foi ser esta mais muito uma uns umas lembrar lembra conversamos falamos diga saber'.split(' '));
const normalize = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const terms = text => [...new Set(normalize(text).match(/[a-z0-9_]{3,}/g) || [])].filter(t => !STOP.has(t));
const clean = text => String(text || '').replace(/```[\s\S]*?```/g, '[trecho de código na conversa original]').replace(/\s+/g, ' ').trim();
const truncate = (text, max) => text.length <= max ? text : text.slice(0, max - 1).trimEnd() + '…';

function compact(text, max = 500, query = '') {
  const value = clean(text);
  if (value.length <= max) return value;
  const queryTerms = terms(query);
  const sentences = value.match(/[^.!?\n]+(?:[.!?]+|$)/g) || [value];
  const ranked = sentences.map((s, i) => ({ text: s.trim(), i, score: terms(s).filter(t => queryTerms.includes(t)).length }));
  if (!queryTerms.length || !ranked.some(s => s.score)) return truncate(value, max);
  return truncate(ranked.sort((a,b) => b.score - a.score || a.i - b.i).slice(0, 3).sort((a,b) => a.i - b.i).map(s => s.text).join(' '), max);
}

class MemoryStore {
  constructor(file) {
    this.file = file;
    this.sources = new Map();
    this.data = { version: 1, enabled: true, entries: [], deleted: [], rejected: [] };
    if (fs.existsSync(file)) {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (saved.version !== 1 || !Array.isArray(saved.entries) || !Array.isArray(saved.deleted)) {
        throw new Error('Arquivo de memórias inválido. O original foi preservado.');
      }
      if (!Array.isArray(saved.rejected)) saved.rejected = [];
      this.data = saved;
    }
  }
  persist() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const temp = this.file + '.' + randomUUID() + '.tmp';
    try {
      fs.writeFileSync(temp, JSON.stringify(this.data, null, 2), { encoding: 'utf8', flag: 'wx' });
      fs.renameSync(temp, this.file);
    } finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
  }
  getActiveGroups() {
    const groups = new Set();
    for (const m of this.data.entries) {
      if (m.group && m.group !== 'Geral') groups.add(m.group);
    }
    return [...groups];
  }
  sync(chats) {
    if (!Array.isArray(chats)) return;
    let changed = false;
    const suppressed = new Set(this.data.deleted);
    const rejected = new Set(this.data.rejected || []);
    const existing = new Map(this.data.entries.map(m => [m.id, m]));
    const activeGroups = this.getActiveGroups();

    for (const chat of chats) {
      if (!chat || typeof chat.id !== 'string' || !Array.isArray(chat.msgs)) continue;
      if (chat.anonymous || chat.id.startsWith('anon_') || (this.data.excludedChats || []).includes(chat.id)) continue;
      const live = new Set();
      for (let i = 0; i < chat.msgs.length; i++) {
        const user = chat.msgs[i];
        if (user?.r !== 'u' || typeof user.t !== 'string' || !user.t.trim() || user.err) continue;
        const id = createHash('sha256').update(JSON.stringify([chat.id, i, user.t])).digest('hex');
        live.add(id);
        if (suppressed.has(id) || rejected.has(id)) continue;

        let answer = '';
        for (let j = i + 1; j < chat.msgs.length && chat.msgs[j]?.r !== 'u'; j++) {
          const next = chat.msgs[j];
          if (next?.r === 'a' && !next.err && typeof next.t === 'string') answer += (answer ? '\n' : '') + next.t;
        }

        const previous = existing.get(id);
        if (previous?.manual) {
          this.sources.delete(id);
          continue;
        }

        // Filtro inteligente de relevância: o Ratel decide se vale a pena salvar esta memória
        const decision = evaluateMemoryDeterministically({
          user: user.t,
          answer,
          chatTitle: chat.title || '',
          existingGroups: activeGroups
        });

        if (!decision.shouldSave) {
          if (previous && !previous.pinned) {
            existing.delete(id);
            this.sources.delete(id);
            suppressed.add(id);
            changed = true;
          } else if (!previous) {
            rejected.add(id);
            changed = true;
          }
          continue;
        }

        this.sources.set(id, { user: user.t, answer, chatTitle: clean(chat.title || 'Conversa') });
        const summary = `Você: ${compact(user.t, 350)}${answer ? '\nRatel: ' + compact(answer, 550, user.t) : ''}`;
        const keepAiMeta = previous && previous.curatedBy === 'ai';
        const memoryName = keepAiMeta ? previous.title : decision.memoryName;
        const group = keepAiMeta ? (previous.group || decision.group) : decision.group;

        if (group && group !== 'Geral' && !activeGroups.includes(group)) {
          activeGroups.push(group);
        }

        if (
          !previous ||
          previous.summary !== summary ||
          previous.title !== memoryName ||
          previous.group !== group
        ) {
          const now = new Date().toISOString();
          existing.set(id, {
            pinned: previous?.pinned || false,
            id,
            chatId: chat.id,
            sourceIndex: i,
            title: memoryName,
            group,
            summary,
            curatedBy: previous?.curatedBy || 'heuristic',
            createdAt: previous?.createdAt || now,
            updatedAt: now
          });
          changed = true;
        }
      }
      // Edições e truncamentos da conversa substituem as lembranças antigas correspondentes.
      for (const [id, entry] of existing) {
        if (entry.chatId === chat.id && !live.has(id) && !entry.manual) {
          existing.delete(id);
          this.sources.delete(id);
          suppressed.add(id);
          changed = true;
        }
      }
    }

    // Saneia entradas legadas sem grupo ou com títulos triviais (como "Bom dia" / "Testes")
    for (const [id, entry] of existing) {
      if (entry.manual || entry.pinned) {
        if (!entry.group) {
          const ev = evaluateMemoryDeterministically({ user: entry.summary, chatTitle: entry.title, existingGroups: activeGroups });
          entry.group = ev.group || 'Geral';
          changed = true;
        }
        continue;
      }
      if (!entry.group) {
        const userPart = String(entry.summary || '').replace(/^Você:\s*/i, '').split(/\nRatel:/i)[0] || entry.title;
        const ev = evaluateMemoryDeterministically({ user: userPart, chatTitle: entry.title, existingGroups: activeGroups });
        if (!ev.shouldSave) {
          existing.delete(id);
          this.sources.delete(id);
          suppressed.add(id);
          changed = true;
          continue;
        }
        entry.title = ev.memoryName;
        entry.group = ev.group;
        changed = true;
      }
    }

    if (changed) {
      this.data.entries = [...existing.values()];
      this.data.deleted = [...suppressed];
      this.data.rejected = [...rejected].slice(-2000);
      this.persist();
    }
  }

  /**
   * Coleta candidatos pendentes para curadoria IA sem bloquear a fila de sincronização.
   */
  getPendingAICandidates(maxBatch = 4) {
    const existingGroups = this.getActiveGroups();
    return this.data.entries
      .filter((m) => !m.manual && !m.pinned && m.curatedBy !== 'ai' && this.sources.has(m.id))
      .slice(0, maxBatch)
      .map((entry) => {
        const src = this.sources.get(entry.id);
        return {
          id: entry.id,
          user: src.user,
          answer: src.answer,
          chatTitle: src.chatTitle || entry.title,
          existingGroups
        };
      });
  }

  applyAICurationResult(id, res) {
    if (!res || res.curatedBy !== 'ai') return false;
    const target = this.data.entries.find((m) => m.id === id);
    if (!target || target.manual || target.pinned) return false;

    if (!res.shouldSave) {
      this.data.entries = this.data.entries.filter((m) => m.id !== id);
      if (!this.data.deleted.includes(id)) this.data.deleted.push(id);
      this.sources.delete(id);
      this.persist();
      return true;
    }

    target.title = sanitizeFilename(res.memoryName || target.title, target.title);
    target.group = sanitizeFilename(res.group || target.group || 'Geral', 'Geral');
    target.curatedBy = 'ai';
    target.updatedAt = new Date().toISOString();
    this.persist();
    return true;
  }

  /**
   * Processamento assíncrono com o modelo local do Ratel (Ollama):
   * Refina decisão de relevância, estipula nome representativo e atribui/cria o grupo ideal.
   */
  async curatePendingWithAI({ ollamaHost, model, maxBatch = 4 } = {}) {
    const batch = this.getPendingAICandidates(maxBatch);
    if (!batch.length) return { changed: false, processed: 0 };

    let changed = false;
    let processed = 0;

    for (const item of batch) {
      const res = await curateWithAI({ ...item, ollamaHost, model });
      processed++;
      if (res.curatedBy !== 'ai') break;
      if (this.applyAICurationResult(item.id, res)) changed = true;
    }

    return { changed, processed };
  }

  list(query = '', page = 0) {
    const q = normalize(query.trim());
    const all = this.data.entries
      .filter(m => !q || normalize(`${m.title} ${m.group || ''} ${m.summary} ${this.sources.get(m.id)?.user || ''} ${this.sources.get(m.id)?.answer || ''}`).includes(q))
      .sort((a,b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));
    const offset = Math.max(0, Math.floor(Number(page) || 0)) * 40;
    return {
      entries: all.slice(offset, offset + 40),
      groups: this.getActiveGroups(),
      total: this.data.entries.length,
      matched: all.length,
      page: offset / 40,
      enabled: this.data.enabled !== false,
      path: this.file
    };
  }
  update({ id, title, group, summary, pinned }) {
    const entry = this.data.entries.find(m => m.id === id);
    if (!entry) throw Error('Memória não encontrada.');
    if (title !== undefined && typeof title === 'string' && title.trim()) {
      entry.title = sanitizeFilename(title.trim(), entry.title);
      entry.manual = true;
    }
    if (group !== undefined && typeof group === 'string' && group.trim()) {
      entry.group = sanitizeFilename(group.trim(), 'Geral');
      entry.manual = true;
    }
    if (summary !== undefined) {
      if (typeof summary !== 'string' || !summary.trim() || summary.length > 4000) {
        throw Error('Escreva um resumo entre 1 e 4.000 caracteres.');
      }
      entry.summary = summary.trim();
      entry.manual = true;
      this.sources.delete(id);
    }
    if (pinned !== undefined) entry.pinned = !!pinned;
    entry.updatedAt = new Date().toISOString();
    this.persist();
    return entry;
  }
  setChatPolicy(chatId, excluded) {
    if (typeof chatId !== 'string' || !chatId) throw Error('Conversa inválida.');
    const set = new Set(this.data.excludedChats || []);
    if (excluded) {
      set.add(chatId);
      for (const m of this.data.entries.filter(x => x.chatId === chatId)) {
        this.sources.delete(m.id);
        if (!this.data.deleted.includes(m.id)) this.data.deleted.push(m.id);
      }
      this.data.entries = this.data.entries.filter(x => x.chatId !== chatId);
    } else set.delete(chatId);
    this.data.excludedChats = [...set];
    this.persist();
  }
  remove(id) {
    if (!this.data.entries.some(m => m.id === id)) return false;
    this.data.entries = this.data.entries.filter(m => m.id !== id);
    if (!this.data.deleted.includes(id)) this.data.deleted.push(id);
    this.sources.delete(id);
    this.persist();
    return true;
  }
  clear() {
    this.data.deleted = [...new Set([...this.data.deleted, ...this.data.entries.map(m => m.id)])];
    this.data.entries = [];
    this.sources.clear();
    this.persist();
  }
  setEnabled(enabled) { this.data.enabled = Boolean(enabled); this.persist(); }
  context(query, chatId, budget = 3200) {
    if (String(chatId || '').startsWith('anon_') || (this.data.excludedChats || []).includes(chatId)) return { text: '', count: 0 };
    if (this.data.enabled === false) return { text: '', count: 0 };
    const q = terms(query);
    const ranked = this.data.entries
      .filter(m => !(m.chatId === chatId && this.sources.get(m.id)?.answer === ''))
      .map(m => {
        const source = this.sources.get(m.id);
        const words = new Set(terms(`${m.title} ${m.group || ''} ${m.summary} ${source?.user || ''} ${source?.answer || ''}`));
        const score = q.reduce((n, t) => n + (words.has(t) ? 1 : 0), 0);
        return { m, source, score };
      })
      .sort((a, b) => b.score - a.score || b.m.updatedAt.localeCompare(a.m.updatedAt));
    const selected = ranked.filter(x => x.m.pinned).slice(0, 3);
    selected.push(...ranked.filter(x => x.score > 0 && !selected.some(y => y.m.id === x.m.id)).slice(0, 6 - selected.length));
    if (!selected.length) selected.push(...ranked.filter(x => x.m.chatId !== chatId).slice(0, 3));
    let text = '', count = 0;
    for (const { m, source } of selected) {
      const summary = source
        ? `Você: ${compact(source.user, 350, query)}\nRatel: ${compact(source.answer, 650, query)}`
        : compact(m.summary, 1000, query);
      const grpTag = m.group ? ` · Grupo: ${m.group}` : '';
      const block = `[Memória: ${compact(m.title, 140)}${grpTag}]\n${summary}\n\n`;
      if (text.length + block.length > budget) break;
      text += block;
      count++;
    }
    return { text: text.trim(), count };
  }
}

function registerMemory({ app, ipcMain, dialog, BrowserWindow, shell, getLanWorker = null }) {
  const { ObsidianSync } = require('./obsidian-sync');
  let store, vault, timer;
  let queue = Promise.resolve();
  let curatingAI = false;

  const get = () => store || (store = new MemoryStore(path.join(app.getPath('userData'), 'ratel-memories.json')));
  const getVault = () => vault || (vault = new ObsidianSync(get(), { trash: shell?.trashItem ? file => shell.trashItem(file) : undefined }));
  const enqueue = task => {
    const next = queue.then(task);
    queue = next.catch(() => {});
    return next;
  };
  const notify = () => {
    for (const win of BrowserWindow.getAllWindows?.() || []) {
      if (!win.isDestroyed()) win.webContents.send('memory:changed', { external: true });
    }
  };
  function readSavedAppState() {
    const file = path.join(app.getPath('userData'), 'ratel-state.json');
    if (!fs.existsSync(file)) return { chats: [] };
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8')) || { chats: [] };
    } catch (_) {
      return { chats: [] };
    }
  }
  async function reconcile() {
    const result = await getVault().reconcile();
    if (result.changed) notify();
  }
  function scheduleAICuration() {
    if (curatingAI) return;
    curatingAI = true;
    setImmediate(async () => {
      try {
        const saved = readSavedAppState();
        const ollamaHost = saved.ollamaHost || 'http://127.0.0.1:11434';
        const model = (saved.model && !String(saved.model).startsWith('agent:')) ? saved.model : 'qwen3.5:4b';
        // Pega candidatos sem segurar a fila durante a chamada HTTP ao Ollama
        const candidates = get().getPendingAICandidates(4);
        for (const item of candidates) {
          const lanWorker = typeof getLanWorker === 'function' ? getLanWorker() : null;
          const res = await curateWithAI({ ...item, ollamaHost, model, timeoutMs: 8000, lanWorker });
          if (res.curatedBy !== 'ai') break;
          await enqueue(async () => {
            if (get().applyAICurationResult(item.id, res)) {
              try { await reconcile(); } catch (_) {}
              notify();
            }
          });
        }
      } catch (_) {}
      finally { curatingAI = false; }
    });
  }
  async function syncChats(chats) {
    await reconcile();
    get().sync(chats);
    await reconcile();
    scheduleAICuration();
  }
  async function syncSaved() {
    const saved = readSavedAppState();
    await syncChats(saved.chats || []);
  }
  const guard = fn => async (...args) => {
    try { return await enqueue(() => fn(...args)); }
    catch (err) { return { error: err.message }; }
  };
  const quietReconcile = async () => { try { await reconcile(); } catch (_) {} };

  ipcMain.handle('memory:list', guard(async (_event, payload = {}) => {
    try { await syncSaved(); } catch (_) {}
    return { ...get().list(payload.query || '', payload.page), excludedChats: get().data.excludedChats || [], obsidian: { ...getVault().status } };
  }));
  ipcMain.handle('memory:context', guard(async (_event, payload = {}) => {
    try { await syncSaved(); } catch (_) {}
    return get().context(payload.query || '', payload.chatId, payload.budget === 1400 ? 1400 : 3200);
  }));
  ipcMain.handle('memory:update', guard(async (_event, payload) => {
    await quietReconcile();
    const entry = get().update(payload);
    await quietReconcile();
    notify();
    return { ok: true, entry };
  }));
  ipcMain.handle('memory:chat-policy', guard(async (_event, payload) => {
    await quietReconcile();
    get().setChatPolicy(payload?.chatId, !!payload?.excluded);
    await quietReconcile();
    notify();
    return { ok: true };
  }));
  ipcMain.handle('memory:delete', guard(async (_event, id) => {
    await quietReconcile();
    const ok = get().remove(id);
    await quietReconcile();
    return { ok, syncError: getVault().status.error };
  }));
  ipcMain.handle('memory:enabled', guard((_event, enabled) => { get().setEnabled(enabled); return { ok: true }; }));
  ipcMain.handle('memory:clear', guard(async event => {
    try { await syncSaved(); } catch (_) {}
    const result = await dialog.showMessageBox(BrowserWindow.fromWebContents(event.sender), {
      type: 'question',
      title: 'Limpar memórias',
      message: 'Excluir todas as memórias salvas?',
      detail: 'As conversas originais continuam. As notas sincronizadas serão enviadas à Lixeira; outras notas do cofre serão preservadas.',
      buttons: ['Cancelar', 'Excluir memórias'],
      defaultId: 0,
      cancelId: 0
    });
    if (result.response !== 1) return { ok: false };
    get().clear();
    await quietReconcile();
    return { ok: true, syncError: getVault().status.error };
  }));
  ipcMain.handle('memory:obsidian-connect', guard(async (event, initialPath) => {
    const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
      title: 'Selecionar cofre do Obsidian',
      defaultPath: get().data.obsidian?.path || initialPath || app.getPath('documents'),
      buttonLabel: 'Sincronizar neste cofre',
      properties: ['openDirectory']
    });
    if (result.canceled || !result.filePaths[0]) return { ok: false };
    get().data.obsidian = { enabled: true, path: fs.realpathSync(result.filePaths[0]) };
    get().persist();
    await syncSaved();
    return { ok: true, obsidian: { ...getVault().status } };
  }));
  ipcMain.handle('memory:obsidian-disconnect', guard(() => {
    if (get().data.obsidian) get().data.obsidian.enabled = false;
    get().persist();
    getVault().status.enabled = false;
    return { ok: true };
  }));
  ipcMain.handle('memory:obsidian-sync', guard(async () => {
    await syncSaved();
    return { ok: true, obsidian: { ...getVault().status } };
  }));

  return {
    sync: chats => enqueue(async () => {
      await quietReconcile();
      get().sync(chats);
      await quietReconcile();
      scheduleAICuration();
    }),
    start: async () => {
      if (!get().data.obsidian) {
        const defaults = path.join(__dirname, 'obsidian-default.json');
        if (fs.existsSync(defaults)) {
          get().data.obsidian = { enabled: true, path: JSON.parse(fs.readFileSync(defaults, 'utf8')).path };
          get().persist();
        }
      }
      if (!timer) {
        let pending = false;
        timer = setInterval(() => {
          if (pending || !get().data.obsidian?.enabled) return;
          pending = true;
          enqueue(syncSaved).catch(() => {}).finally(() => { pending = false; });
        }, 3000);
        timer.unref();
        app.on('before-quit', () => clearInterval(timer));
      }
      return enqueue(syncSaved);
    }
  };
}
module.exports = { MemoryStore, compact, registerMemory };
