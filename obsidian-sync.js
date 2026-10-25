'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const hash = text => createHash('sha256').update(text).digest('hex');
const memoryHash = entry => hash(JSON.stringify([entry.title, entry.summary]));
const quote = value => JSON.stringify(String(value || ''));
const unescapeExport = value => value.replace(/\\([\\\[\]])/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

function parseNote(raw) {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const header = text.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!header) return null;
  const match = header[1].match(/^ratel_memory_id:\s*["']?([a-f0-9]{64})["']?\s*$/m);
  if (!match) return null;
  const body = text.slice(header[0].length).trim();
  const titleMatch = body.match(/^# (.+)$/m);
  const title = unescapeExport(titleMatch ? titleMatch[1].trim() : 'Memória');
  const marker = /^## Memória resumida\s*$/m.exec(body);
  let summary = marker ? body.slice(marker.index + marker[0].length).trim() : body.replace(/^# .+\n?/, '').trim();
  summary = summary.replace(/\n---\nCópia exportada do Ratel\. A conversa completa continua no aplicativo\.\s*$/, '').trim();
  if (!summary) throw new Error(`A nota ${title} está sem conteúdo. Para esquecer a memória, exclua o arquivo.`);
  return { id: match[1], title, summary: unescapeExport(summary) };
}
function renderNote(entry, managed = true) {
  const escaped = text => String(text || '').replace(/\\/g, '\\\\').replace(/\[/g, '\\[').replace(/\]/g, '\\]').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return ['---', ...(managed ? [`ratel_memory_id: ${quote(entry.id)}`] : []), `ratel_chat_id: ${quote(entry.chatId)}`, `atualizado_em: ${quote(entry.updatedAt)}`, 'tags: [ratel, memoria]', '---', '', `# ${escaped(entry.title).replace(/\r?\n/g, ' ')}`, '', '## Memória resumida', '', escaped(entry.summary), ''].join('\n');
}

class ObsidianSync {
  constructor(store, { trash, now = Date.now } = {}) {
    this.store = store;
    this.trash = trash;
    this.now = now;
    this.status = { enabled: false, path: null, lastSync: null, error: null };
  }
  config() { return this.store.data.obsidian; }
  safePath(root, relative) {
    if (typeof relative !== 'string' || !relative || relative.includes(':') || path.isAbsolute(relative)) throw new Error('Caminho inválido no registro de sincronização.');
    const full = path.resolve(root, relative);
    const rel = path.relative(root, full);
    if (rel.startsWith('..' + path.sep) || rel === '..' || path.isAbsolute(rel)) throw new Error('Nota fora do cofre bloqueada.');
    let current = root;
    for (const part of rel.split(path.sep)) {
      if (!part || part === '.' || /[. ]$/.test(part)) throw new Error('Nome de nota inválido.');
      current = path.join(current, part);
      if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink()) throw new Error('Links e junções não são sincronizados.');
    }
    return full;
  }
  atomic(file, text) {
    const temp = path.join(path.dirname(file), `.ratel-${randomUUID()}.tmp`);
    try { fs.writeFileSync(temp, text, { encoding: 'utf8', flag: 'wx' }); fs.renameSync(temp, file); }
    finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
  }
  scan(root) {
    const notes = new Map(); let count = 0;
    const walk = (dir, depth = 0) => {
      if (depth > 30) throw new Error('O cofre possui subpastas demais para sincronizar.');
      for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
        if (++count > 20000) throw new Error('Cofre grande demais. Selecione uma pasta de memórias menor.');
        if (item.name.startsWith('.') || item.name === 'Conflitos Ratel' || item.isSymbolicLink()) continue;
        const file = path.join(dir, item.name);
        if (item.isDirectory()) { walk(file, depth + 1); continue; }
        if (!item.isFile() || !/\.md$/i.test(item.name)) continue;
        // Não toca em notas comuns, mesmo que sejam grandes.
        if (fs.statSync(file).size > 1024 * 1024) continue;
        const raw = fs.readFileSync(file, 'utf8');
        const parsed = parseNote(raw);
        if (!parsed) continue;
        if (notes.has(parsed.id)) throw new Error(`Duas notas usam a mesma memória: ${path.basename(file)}. Remova o campo ratel_memory_id da cópia.`);
        notes.set(parsed.id, { ...parsed, file: path.relative(root, file), raw, hash: hash(raw) });
      }
    };
    walk(root); return notes;
  }
  conflict(root, entry) {
    const folder = this.safePath(root, 'Conflitos Ratel');
    fs.mkdirSync(folder, { recursive: true });
    const filename = `${Date.now()}-${randomUUID().slice(0,8)}.md`;
    const file = this.safePath(root, path.join('Conflitos Ratel', filename));
    fs.writeFileSync(file, renderNote(entry, false), { encoding: 'utf8', flag: 'wx' });
  }
  writeIndex(root, entries, records) {
    const begin = '<!-- ratel:index:start -->';
    const end = '<!-- ratel:index:end -->';
    const file = this.safePath(root, 'Ratel - Índice.md');
    const links = [...entries.values()].map(entry => {
      const record = records[entry.id];
      if (!record) return null;
      const destination = record.file.split(path.sep).map(encodeURIComponent).join('/');
      return `- [${entry.title.replace(/[\[\]\r\n]/g, ' ')}](${destination})`;
    }).filter(Boolean);
    const block = [begin, `## ${links.length} memórias sincronizadas`, '', ...links, end].join('\n');
    let next;
    if (fs.existsSync(file)) {
      const previous = fs.readFileSync(file, 'utf8');
      const start = previous.indexOf(begin), finish = previous.indexOf(end);
      // Uma nota comum com o mesmo nome não é sobrescrita.
      if (start < 0 || finish < start) return;
      next = previous.slice(0, start) + block + previous.slice(finish + end.length);
      if (next === previous) return;
    } else {
      next = `# Memórias sincronizadas do Ratel\n\nO Ratel atualiza estas notas enquanto está aberto. Edite o conteúdo das notas para corrigir lembranças; exclua uma nota para esquecê-la. Não remova o campo ratel_memory_id. Notas comuns do cofre não são alteradas.\n\n${block}\n`;
    }
    this.atomic(file, next);
  }
  async reconcile() {
    const config = this.config();
    this.status.enabled = Boolean(config?.enabled);
    this.status.path = config?.path || null;
    if (!config?.enabled) return { changed: false };
    try {
      // Um disco desconectado não equivale a todas as notas terem sido excluídas.
      if (!fs.existsSync(config.path) || !fs.statSync(config.path).isDirectory()) throw new Error('O cofre não está disponível. Nenhuma memória foi removida.');
      const root = fs.realpathSync(config.path);
      const manifestPath = this.safePath(root, '.ratel-sync.json');
      let manifest = { version: 1, records: {} };
      if (fs.existsSync(manifestPath)) {
        manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        if (manifest.version !== 1 || !manifest.records || typeof manifest.records !== 'object' || Array.isArray(manifest.records)) throw new Error('Registro de sincronização inválido. Os arquivos foram preservados.');
      }
      const notes = this.scan(root);
      // Valida o lote inteiro antes de importar exclusões ou sobrescrever conteúdo.
      for (const [id, record] of Object.entries(manifest.records)) {
        const file = this.safePath(root, record.file);
        if (!notes.has(id) && fs.existsSync(file)) throw new Error(`A nota ${record.file} perdeu seu identificador ou ficou ilegível. Corrija-a antes de sincronizar.`);
      }
      let changed = false, manifestChanged = false;
      const records = manifest.records;
      const entries = new Map(this.store.data.entries.map(entry => [entry.id, entry]));
      const deleted = new Set(this.store.data.deleted);
      // Importa edições e renomeações do Obsidian. Notas sem ID do Ratel são ignoradas.
      for (const [id, note] of notes) {
        const entry = entries.get(id);
        if (!entry || deleted.has(id)) continue;
        const record = records[id];
        if (record?.missingSince !== undefined) { delete record.missingSince; manifestChanged = true; }
        const contentDiffers = entry.title !== note.title || entry.summary !== note.summary;
        const externalChanged = record ? note.hash !== record.noteHash : contentDiffers;
        const internalChanged = record && memoryHash(entry) !== record.memoryHash;
        if (externalChanged && contentDiffers) {
          if (internalChanged) this.conflict(root, entry);
          entry.title = note.title;
          entry.summary = note.summary;
          entry.manual = true;
          entry.updatedAt = new Date().toISOString();
          this.store.sources.delete(id);
          changed = true;
        }
        // Não atualiza o hash de memória quando só o Ratel mudou: precisa exportar abaixo.
        if (!record || externalChanged || record.file !== note.file) {
          records[id] = { file: note.file, noteHash: note.hash, memoryHash: internalChanged && !externalChanged ? record.memoryHash : memoryHash(entry) };
          manifestChanged = true;
        }
      }
      for (const [id, record] of Object.entries(records)) {
        if (entries.has(id) && !notes.has(id)) {
          // Editores podem substituir o arquivo durante o salvamento. Só esquece
          // após uma segunda observação, pelo menos dois segundos depois.
          if (record.missingSince === undefined) { record.missingSince = this.now(); manifestChanged = true; continue; }
          if (this.now() - record.missingSince < 2000) continue;
          const entry = entries.get(id);
          if (memoryHash(entry) !== record.memoryHash) this.conflict(root, entry);
          entries.delete(id); deleted.add(id); this.store.sources.delete(id); changed = true;
          delete records[id]; manifestChanged = true;
        }
      }
      // Persiste as importações antes de exportar, para suportar retomada após uma falha de I/O.
      if (changed) {
        this.store.data.entries = [...entries.values()];
        this.store.data.deleted = [...deleted];
        this.store.persist();
      }
      for (const entry of entries.values()) {
        let record = records[entry.id];
        if (record?.missingSince !== undefined) continue;
        if (record && record.memoryHash === memoryHash(entry)) continue;
        const filename = record?.file || `Ratel - ${entry.id}.md`;
        const file = this.safePath(root, filename);
        if (fs.existsSync(file)) {
          const current = fs.readFileSync(file, 'utf8');
          if (!record || hash(current) !== record.noteHash) throw new Error('Uma nota mudou durante a sincronização. A operação será tentada novamente.');
        }
        const output = renderNote(entry);
        this.atomic(file, output);
        records[entry.id] = { file: filename, noteHash: hash(output), memoryHash: memoryHash(entry) };
        manifestChanged = true;
      }
      // Exclusões feitas no Ratel só atingem notas identificadas, nunca notas comuns do cofre.
      for (const [id, note] of notes) {
        if (entries.has(id) || !deleted.has(id)) continue;
        const file = this.safePath(root, note.file);
        if (!fs.existsSync(file)) continue;
        if (hash(fs.readFileSync(file, 'utf8')) !== note.hash) throw new Error('Uma nota foi editada durante a exclusão. Tente sincronizar novamente.');
        if (records[id] && note.hash !== records[id].noteHash) this.conflict(root, { id, title: note.title, summary: note.summary, updatedAt: new Date().toISOString() });
        if (typeof this.trash !== 'function') throw new Error('Lixeira indisponível. A nota foi preservada.');
        await this.trash(file);
        delete records[id]; manifestChanged = true;
      }
      if (manifestChanged || !fs.existsSync(manifestPath)) this.atomic(manifestPath, JSON.stringify(manifest, null, 2));
      this.writeIndex(root, entries, records);
      this.status.lastSync = new Date().toISOString();
      this.status.error = null;
      return { changed };
    } catch (err) { this.status.error = err.message; throw err; }
  }
}
module.exports = { ObsidianSync, parseNote, renderNote };
