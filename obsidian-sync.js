'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { sanitizeFilename } = require('./memory-curator');

const hash = text => createHash('sha256').update(text).digest('hex');
const memoryHash = entry => hash(JSON.stringify([entry.title, entry.summary, entry.group || 'Geral']));
const quote = value => JSON.stringify(String(value || ''));
const unescapeExport = value => value.replace(/\\([\\\[\]])/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const slugTag = text => String(text || 'geral')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '') || 'geral';

function parseNote(raw) {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const header = text.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!header) return null;
  const match = header[1].match(/^ratel_memory_id:\s*["']?([a-f0-9]{64})["']?\s*$/m);
  if (!match) return null;
  const groupMatch = header[1].match(/^ratel_grupo:\s*["']?([^\n"']+)["']?\s*$/m);
  const group = groupMatch ? sanitizeFilename(groupMatch[1].trim(), 'Geral') : null;
  const body = text.slice(header[0].length).trim();
  const titleMatch = body.match(/^# (.+)$/m);
  const title = unescapeExport(titleMatch ? titleMatch[1].trim() : 'Memória');
  const marker = /^## Memória resumida\s*$/m.exec(body);
  let summary = marker ? body.slice(marker.index + marker[0].length).trim() : body.replace(/^# .+\n?/, '').trim();
  summary = summary.replace(/^>\s*Grupo:\s*\[\[[^\]]+\]\]\s*\n*/m, '').trim();
  summary = summary.replace(/\n---\nCópia exportada do Ratel\. A conversa completa continua no aplicativo\.\s*$/, '').trim();
  if (!summary) throw new Error(`A nota ${title} está sem conteúdo. Para esquecer a memória, exclua o arquivo.`);
  return { id: match[1], title, group, summary: unescapeExport(summary) };
}

function renderNote(entry, managed = true) {
  const escaped = text => String(text || '').replace(/\\/g, '\\\\').replace(/\[/g, '\\[').replace(/\]/g, '\\]').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const group = sanitizeFilename(entry.group || 'Geral', 'Geral');
  const tagSlug = slugTag(group);
  const tags = tagSlug === 'geral' ? '[ratel, memoria]' : `[ratel, memoria, ${tagSlug}]`;
  return [
    '---',
    ...(managed ? [`ratel_memory_id: ${quote(entry.id)}`] : []),
    `ratel_chat_id: ${quote(entry.chatId)}`,
    `ratel_grupo: ${quote(group)}`,
    `atualizado_em: ${quote(entry.updatedAt)}`,
    `tags: ${tags}`,
    '---',
    '',
    `# ${escaped(entry.title).replace(/\r?\n/g, ' ')}`,
    '',
    `> Grupo: [[${group}]]`,
    '',
    '## Memória resumida',
    '',
    escaped(entry.summary),
    ''
  ].join('\n');
}

function isLegacyHashFilename(relPath) {
  const base = path.basename(String(relPath || ''));
  return /^Ratel - [a-f0-9]{64}\.md$/i.test(base);
}

function isManagedAutoPath(relPath) {
  const normalized = String(relPath || '').replace(/\\/g, '/');
  return isLegacyHashFilename(normalized) || normalized.startsWith('Memorias/');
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
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = path.join(path.dirname(file), `.ratel-${randomUUID()}.tmp`);
    try { fs.writeFileSync(temp, text, { encoding: 'utf8', flag: 'wx' }); fs.renameSync(temp, file); }
    finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
  }
  allocateSemanticPath(root, entry, occupiedPaths, currentFile = null) {
    const group = sanitizeFilename(entry.group || 'Geral', 'Geral');
    const baseName = sanitizeFilename(entry.title || 'Memória do Ratel', 'Memória do Ratel');
    const relDir = path.join('Memorias', group);

    for (let n = 1; n <= 99; n++) {
      const candidateName = n === 1 ? `${baseName}.md` : `${baseName} (${n}).md`;
      const rel = path.join(relDir, candidateName);
      const normRel = rel.toLowerCase();
      if (currentFile && normRel === currentFile.toLowerCase()) return rel;
      if (occupiedPaths.has(normRel)) continue;
      const full = this.safePath(root, rel);
      if (!fs.existsSync(full)) return rel;
    }
    return path.join(relDir, `${baseName} (${entry.id.slice(0, 6)}).md`);
  }
  scan(root) {
    const notes = new Map();
    let count = 0;
    const walk = (dir, depth = 0) => {
      if (depth > 30) throw new Error('O cofre possui subpastas demais para sincronizar.');
      for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
        if (++count > 20000) throw new Error('Cofre grande demais. Selecione uma pasta de memórias menor.');
        if (item.name.startsWith('.') || item.name === 'Conflitos Ratel' || item.name === 'Grupos' || item.isSymbolicLink()) continue;
        const file = path.join(dir, item.name);
        if (item.isDirectory()) { walk(file, depth + 1); continue; }
        if (!item.isFile() || !/\.md$/i.test(item.name)) continue;
        if (fs.statSync(file).size > 1024 * 1024) continue;
        const raw = fs.readFileSync(file, 'utf8');
        const parsed = parseNote(raw);
        if (!parsed) continue;
        if (notes.has(parsed.id)) throw new Error(`Duas notas usam a mesma memória: ${path.basename(file)}. Remova o campo ratel_memory_id da cópia.`);
        notes.set(parsed.id, { ...parsed, file: path.relative(root, file), raw, hash: hash(raw) });
      }
    };
    walk(root);
    return notes;
  }
  conflict(root, entry) {
    const folder = this.safePath(root, 'Conflitos Ratel');
    fs.mkdirSync(folder, { recursive: true });
    const filename = `${Date.now()}-${randomUUID().slice(0, 8)}.md`;
    const file = this.safePath(root, path.join('Conflitos Ratel', filename));
    fs.writeFileSync(file, renderNote(entry, false), { encoding: 'utf8', flag: 'wx' });
  }
  /**
   * Cria e mantém notas-hub em Grupos/<Grupo>.md APENAS para grupos que possuem memórias ativas,
   * removendo grupos vazios e ligando o Índice diretamente aos grupos (grafo limpo no Obsidian).
   */
  writeGroupsAndIndex(root, entries, records) {
    const byGroup = new Map();
    for (const entry of entries.values()) {
      const record = records[entry.id];
      if (!record) continue;
      const group = sanitizeFilename(entry.group || 'Geral', 'Geral');
      if (!byGroup.has(group)) byGroup.set(group, []);
      byGroup.get(group).push({ entry, record });
    }

    const groupsDir = this.safePath(root, 'Grupos');
    const activeGroupFiles = new Set();

    if (byGroup.size > 0) {
      fs.mkdirSync(groupsDir, { recursive: true });
      for (const [group, items] of [...byGroup.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))) {
        const groupFilename = `${group}.md`;
        activeGroupFiles.add(groupFilename.toLowerCase());
        const groupFile = this.safePath(root, path.join('Grupos', groupFilename));
        const begin = '<!-- ratel:group:start -->';
        const end = '<!-- ratel:group:end -->';
        const links = items
          .sort((a, b) => (b.entry.updatedAt || '').localeCompare(a.entry.updatedAt || ''))
          .map(({ entry, record }) => {
            const noteTarget = path.basename(record.file, '.md');
            const label = entry.title.replace(/[\[\]\r\n|]/g, ' ');
            return noteTarget === label ? `- [[${noteTarget}]]` : `- [[${noteTarget}|${label}]]`;
          });
        const block = [begin, `## ${links.length} memória${links.length === 1 ? '' : 's'} neste grupo`, '', ...links, end].join('\n');

        let next;
        if (fs.existsSync(groupFile)) {
          const prev = fs.readFileSync(groupFile, 'utf8');
          const s = prev.indexOf(begin), e = prev.indexOf(end);
          if (s < 0 || e < s) continue;
          next = prev.slice(0, s) + block + prev.slice(e + end.length);
          if (next === prev) continue;
        } else {
          next = [
            '---',
            'ratel_group_hub: true',
            `grupo: ${quote(group)}`,
            `tags: [ratel, grupo, ${slugTag(group)}]`,
            '---',
            '',
            `# ${group}`,
            '',
            'Grupo criado automaticamente pelo Ratel para agrupar memórias relacionadas a este tema.',
            '',
            block,
            ''
          ].join('\n');
        }
        this.atomic(groupFile, next);
      }
    }

    // Remove hubs de grupos gerenciados que ficaram vazios (usados apenas quando necessários)
    if (fs.existsSync(groupsDir)) {
      for (const item of fs.readdirSync(groupsDir, { withFileTypes: true })) {
        if (!item.isFile() || !/\.md$/i.test(item.name)) continue;
        if (activeGroupFiles.has(item.name.toLowerCase())) continue;
        const full = path.join(groupsDir, item.name);
        try {
          const raw = fs.readFileSync(full, 'utf8');
          if (/^ratel_group_hub:\s*true\s*$/m.test(raw)) {
            fs.unlinkSync(full);
          }
        } catch (_) {}
      }
    }

    // Índice principal conectado aos Grupos (evita a bola caótica no Graph View do Obsidian)
    const begin = '<!-- ratel:index:start -->';
    const end = '<!-- ratel:index:end -->';
    const file = this.safePath(root, 'Ratel - Índice.md');
    const groupLinks = [...byGroup.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
      .map(([group, items]) => `- [[${group}]] (${items.length} memória${items.length === 1 ? '' : 's'})`);
    const totalCount = [...byGroup.values()].reduce((acc, arr) => acc + arr.length, 0);
    const block = [
      begin,
      `## ${groupLinks.length} grupo${groupLinks.length === 1 ? '' : 's'} ativo${groupLinks.length === 1 ? '' : 's'} · ${totalCount} memória${totalCount === 1 ? '' : 's'} selecionada${totalCount === 1 ? '' : 's'}`,
      '',
      ...(groupLinks.length ? groupLinks : ['*Nenhuma memória relevante salva ainda.*']),
      end
    ].join('\n');

    let next;
    if (fs.existsSync(file)) {
      const previous = fs.readFileSync(file, 'utf8');
      const start = previous.indexOf(begin), finish = previous.indexOf(end);
      if (start < 0 || finish < start) return;
      next = previous.slice(0, start) + block + previous.slice(finish + end.length);
      if (next === previous) return;
    } else {
      next = `# Memórias organizadas do Ratel\n\nO Ratel filtra automaticamente o que realmente importa lembrar, dá um nome descritivo a cada memória e cria grupos temáticos apenas quando necessários.\n\n${block}\n`;
    }
    this.atomic(file, next);
  }
  async reconcile() {
    const config = this.config();
    this.status.enabled = Boolean(config?.enabled);
    this.status.path = config?.path || null;
    if (!config?.enabled) return { changed: false };
    try {
      if (!fs.existsSync(config.path) || !fs.statSync(config.path).isDirectory()) {
        throw new Error('O cofre não está disponível. Nenhuma memória foi removida.');
      }
      const root = fs.realpathSync(config.path);
      const manifestPath = this.safePath(root, '.ratel-sync.json');
      let manifest = { version: 1, records: {} };
      if (fs.existsSync(manifestPath)) {
        manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        if (manifest.version !== 1 || !manifest.records || typeof manifest.records !== 'object' || Array.isArray(manifest.records)) {
          throw new Error('Registro de sincronização inválido. Os arquivos foram preservados.');
        }
      }
      const notes = this.scan(root);
      for (const [id, record] of Object.entries(manifest.records)) {
        const file = this.safePath(root, record.file);
        if (!notes.has(id) && fs.existsSync(file)) {
          throw new Error(`A nota ${record.file} perdeu seu identificador ou ficou ilegível. Corrija-a antes de sincronizar.`);
        }
      }
      let changed = false, manifestChanged = false;
      const records = manifest.records;
      const entries = new Map(this.store.data.entries.map(entry => [entry.id, entry]));
      const deleted = new Set(this.store.data.deleted);

      // Importa edições e renomeações feitas no Obsidian
      for (const [id, note] of notes) {
        const entry = entries.get(id);
        if (!entry || deleted.has(id)) continue;
        const record = records[id];
        if (record?.missingSince !== undefined) { delete record.missingSince; manifestChanged = true; }
        const noteGroup = note.group || entry.group || 'Geral';
        const contentDiffers = entry.title !== note.title || entry.summary !== note.summary || (note.group && entry.group !== note.group);
        const externalChanged = record ? note.hash !== record.noteHash : contentDiffers;
        const internalChanged = record && memoryHash(entry) !== record.memoryHash;
        if (externalChanged && contentDiffers) {
          if (internalChanged) this.conflict(root, entry);
          entry.title = note.title;
          entry.summary = note.summary;
          if (note.group) entry.group = noteGroup;
          entry.manual = true;
          entry.updatedAt = new Date().toISOString();
          this.store.sources.delete(id);
          changed = true;
        }
        if (!record || externalChanged || record.file !== note.file) {
          records[id] = {
            file: note.file,
            noteHash: note.hash,
            memoryHash: internalChanged && !externalChanged ? record.memoryHash : memoryHash(entry)
          };
          manifestChanged = true;
        }
      }

      // Detecta exclusões feitas no Obsidian (com proteção de 2s contra salvamento atômico de editores)
      for (const [id, record] of Object.entries(records)) {
        if (entries.has(id) && !notes.has(id)) {
          if (record.missingSince === undefined) { record.missingSince = this.now(); manifestChanged = true; continue; }
          if (this.now() - record.missingSince < 2000) continue;
          const entry = entries.get(id);
          if (memoryHash(entry) !== record.memoryHash) this.conflict(root, entry);
          entries.delete(id); deleted.add(id); this.store.sources.delete(id); changed = true;
          delete records[id]; manifestChanged = true;
        }
      }

      if (changed) {
        this.store.data.entries = [...entries.values()];
        this.store.data.deleted = [...deleted];
        this.store.persist();
      }

      const occupied = new Set(Object.values(records).map(r => String(r.file || '').toLowerCase()));

      // Exporta novas memórias com nomes semânticos e migra arquivos legados "Ratel - <hash>.md"
      for (const entry of entries.values()) {
        let record = records[entry.id];
        if (record?.missingSince !== undefined) continue;
        const needsHashMigration = Boolean(record?.file && isLegacyHashFilename(record.file));
        const needsGroupMove = Boolean(
          record?.file &&
          isManagedAutoPath(record.file) &&
          record.memoryHash !== memoryHash(entry)
        );
        if (record && !needsHashMigration && record.memoryHash === memoryHash(entry)) continue;

        let targetRel;
        if (!record || needsHashMigration || needsGroupMove) {
          targetRel = this.allocateSemanticPath(root, entry, occupied, record?.file || null);
        } else {
          // Preserva o caminho/nome escolhido manualmente pelo usuário no Obsidian
          targetRel = record.file;
        }

        const oldFile = record?.file ? this.safePath(root, record.file) : null;
        if (oldFile && fs.existsSync(oldFile)) {
          const current = fs.readFileSync(oldFile, 'utf8');
          if (!record || hash(current) !== record.noteHash) {
            throw new Error('Uma nota mudou durante a sincronização. A operação será tentada novamente.');
          }
        }

        const targetFile = this.safePath(root, targetRel);
        const output = renderNote(entry);
        this.atomic(targetFile, output);

        // Remove o arquivo antigo se o nome/pasta mudou na migração automática
        if (oldFile && targetFile.toLowerCase() !== oldFile.toLowerCase() && fs.existsSync(oldFile)) {
          try { fs.unlinkSync(oldFile); } catch (_) {}
          occupied.delete(String(record.file).toLowerCase());
        }

        occupied.add(targetRel.toLowerCase());
        records[entry.id] = { file: targetRel, noteHash: hash(output), memoryHash: memoryHash(entry) };
        manifestChanged = true;
      }

      // Exclusões feitas no Ratel (ou itens rejeitados pelo filtro de relevância) vão para a Lixeira
      for (const [id, note] of notes) {
        if (entries.has(id) || !deleted.has(id)) continue;
        const file = this.safePath(root, note.file);
        if (!fs.existsSync(file)) continue;
        if (hash(fs.readFileSync(file, 'utf8')) !== note.hash) {
          throw new Error('Uma nota foi editada durante a exclusão. Tente sincronizar novamente.');
        }
        if (records[id] && note.hash !== records[id].noteHash) {
          this.conflict(root, { id, title: note.title, group: note.group || 'Geral', summary: note.summary, updatedAt: new Date().toISOString() });
        }
        if (typeof this.trash !== 'function') throw new Error('Lixeira indisponível. A nota foi preservada.');
        await this.trash(file);
        delete records[id];
        manifestChanged = true;
      }

      if (manifestChanged || !fs.existsSync(manifestPath)) {
        this.atomic(manifestPath, JSON.stringify(manifest, null, 2));
      }
      this.writeGroupsAndIndex(root, entries, records);
      this.status.lastSync = new Date().toISOString();
      this.status.error = null;
      return { changed };
    } catch (err) {
      this.status.error = err.message;
      throw err;
    }
  }
}
module.exports = { ObsidianSync, parseNote, renderNote };
