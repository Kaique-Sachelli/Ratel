'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { TextDecoder } = require('node:util');

const MAX_FILE = 128 * 1024;
const BINARY_EXTENSION = /\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|png|jpe?g|gif|webp|ico|bmp|zip|7z|rar|gz|exe|dll|mp[34]|wav|avi|mov|sqlite|db)$/i;
const definitions = [
  ['list_directory', 'Lista uma pasta, sem recursão. Use offset para paginar.', { path: 'string', offset: 'integer' }, ['path']],
  ['read_file', 'Lê texto UTF-8, até 6000 caracteres por trecho. Não lê PDF/Office.', { path: 'string', offset: 'integer' }, ['path']],
  ['write_file', 'Cria ou substitui um arquivo de texto após confirmação do usuário.', { path: 'string', content: 'string' }, ['path', 'content']],
  ['create_directory', 'Cria uma pasta após confirmação.', { path: 'string' }, ['path']],
  ['move_path', 'Move ou renomeia arquivo ou pasta, sem sobrescrever, após confirmação.', { path: 'string', destination: 'string' }, ['path', 'destination']],
  ['trash_path', 'Envia arquivo ou pasta para a Lixeira após confirmação.', { path: 'string' }, ['path']]
].map(([name, description, fields, required]) => ({ type: 'function', function: {
  name, description, parameters: { type: 'object', properties: Object.fromEntries(
    Object.entries(fields).map(([key, type]) => [key, { type }])
  ), required, additionalProperties: false }
} }));

async function createFileTools({ root, backupDir, approve, trash, signal, journal, beforeTool }) {
  const base = await fs.realpath(root);
  if (!(await fs.stat(base)).isDirectory()) throw new Error('Selecione uma pasta válida.');
  const checkAbort = () => { if (signal) signal.throwIfAborted(); };
  function inside(target) {
    const rel = path.relative(base, target);
    if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) {
      throw new Error('Acesso fora da pasta autorizada foi bloqueado.');
    }
    return rel;
  }
  async function resolve(input, allowRoot = false) {
    checkAbort();
    if (typeof input !== 'string' || !input.trim() || /[\x00-\x1f]/.test(input)) throw new Error('Caminho inválido.');
    // Bloqueia streams NTFS, namespaces de dispositivo e caminhos ambíguos do Windows.
    const localInput = path.isAbsolute(input) ? input.slice(path.parse(input).root.length) : input;
    if (localInput.includes(':') || input.startsWith('\\\\?\\') || input.startsWith('\\\\.\\')) throw new Error('Caminho não permitido.');
    const target = path.resolve(base, input);
    const rel = inside(target);
    if (!rel && !allowRoot) throw new Error('A pasta raiz autorizada não pode ser alterada.');
    let current = base;
    for (const part of rel.split(path.sep).filter(Boolean)) {
      if (process.platform === 'win32' && (/[. ]$/.test(part) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))) throw new Error('Nome reservado pelo Windows.');
      current = path.join(current, part);
      try {
        const stat = await fs.lstat(current);
        if (stat.isSymbolicLink()) throw new Error('Links e junções não são acessados pelo agente.');
        inside(await fs.realpath(current));
      } catch (err) { if (err.code !== 'ENOENT') throw err; }
    }
    return target;
  }
  async function textFile(target) {
    if (BINARY_EXTENSION.test(target)) throw new Error('Este formato não é editado como texto; você pode listar e organizar o arquivo.');
    const stat = await fs.stat(target);
    if (!stat.isFile() || stat.size > MAX_FILE) throw new Error('Use um arquivo de texto de até 128 KB.');
    const buffer = await fs.readFile(target);
    if (buffer.length > MAX_FILE || buffer.includes(0)) throw new Error('Arquivo binário ou grande demais para edição de texto.');
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
    catch (_) { throw new Error('O arquivo não está em UTF-8. Converta-o antes de editar.'); }
  }
  async function exists(target) {
    try { await fs.lstat(target); return true; } catch (err) { if (err.code === 'ENOENT') return false; throw err; }
  }
  async function confirm(operation, details) {
    checkAbort();
    const approved = await approve({ operation, root: base, ...details });
    checkAbort();
    if (!approved) throw new Error('Operação recusada pelo usuário. Não tente executá-la novamente.');
  }
  async function backup(target) {
    await fs.mkdir(backupDir, { recursive: true });
    const filename = `${Date.now()}-${crypto.randomUUID()}-${path.basename(target)}.bak`;
    const saved = path.join(backupDir, filename);
    await fs.copyFile(target, saved, fs.constants.COPYFILE_EXCL);
    return saved;
  }
  async function execute(name, args) {
    if (!definitions.some(d => d.function.name === name)) throw new Error('Ferramenta desconhecida.');
    if (!args || typeof args !== 'object') throw new Error('Argumentos inválidos.');
    if (beforeTool) await beforeTool(name, args);
    const target = await resolve(args.path, name === 'list_directory' || name === 'read_file');
    if (name === 'list_directory') {
      const entries = (await fs.readdir(target, { withFileTypes: true })).sort((a,b) => a.name.localeCompare(b.name));
      const offset = Math.max(0, Math.floor(Number(args.offset) || 0));
      return { path: target, entries: entries.slice(offset, offset + 80).map(e => ({ name: e.name, type: e.isSymbolicLink() ? 'link-bloqueado' : e.isDirectory() ? 'pasta' : 'arquivo' })), total: entries.length, nextOffset: offset + 80 < entries.length ? offset + 80 : null };
    }
    if (name === 'read_file') {
      const content = await textFile(target);
      const offset = Math.max(0, Math.floor(Number(args.offset) || 0));
      return { path: target, content: content.slice(offset, offset + 6000), totalCharacters: content.length, nextOffset: offset + 6000 < content.length ? offset + 6000 : null };
    }
    if (name === 'write_file') {
      if (BINARY_EXTENSION.test(target)) throw new Error('Este formato exige um editor específico; escolha um arquivo de texto.');
      if (typeof args.content !== 'string' || Buffer.byteLength(args.content) > MAX_FILE || args.content.includes('\0')) throw new Error('Conteúdo inválido ou maior que 128 KB.');
      const hadFile = await exists(target);
      const previous = hadFile ? await textFile(target) : null;
      await confirm(hadFile ? 'Substituir arquivo' : 'Criar arquivo', { path: target, before: previous, after: args.content });
      await resolve(args.path);
      if ((await exists(target)) !== hadFile || (hadFile && (await textFile(target)) !== previous)) throw new Error('O arquivo mudou durante a confirmação. Releia antes de editar.');
      const historyId = journal?.begin({operation:name,root:base,path:target,before:previous,after:args.content});
      const saved = hadFile ? await backup(target) : null;
      const temp = path.join(path.dirname(target), `.ratel-${crypto.randomUUID()}.tmp`);
      try {
        checkAbort();
        await fs.writeFile(temp, args.content, { encoding: 'utf8', flag: 'wx' });
        checkAbort();
        if (hadFile) await fs.rename(temp, target);
        else { await fs.copyFile(temp, target, fs.constants.COPYFILE_EXCL); }
      } finally { await fs.unlink(temp).catch(() => {}); }
      if (historyId) await journal.complete(historyId,{backup:saved});
      return { ok: true, path: target, backup: saved };
    }
    if (name === 'create_directory') {
      if (await exists(target)) throw new Error('O destino já existe.');
      await confirm('Criar pasta', { path: target });
      await resolve(args.path);
      checkAbort();
      const historyId = journal?.begin({operation:name,root:base,path:target});
      await fs.mkdir(target);
      if (historyId) await journal.complete(historyId,{}); // Cria apenas a pasta solicitada, não uma árvore implícita.
      return { ok: true, path: target };
    }
    if (name === 'move_path') {
      const destination = await resolve(args.destination);
      if (!await exists(target)) throw new Error('Origem não encontrada.');
      if (await exists(destination)) throw new Error('O destino já existe; não será sobrescrito.');
      await confirm('Mover ou renomear', { path: target, destination });
      await resolve(args.path);
      await resolve(args.destination);
      if (await exists(destination)) throw new Error('O destino passou a existir.');
      checkAbort();
      const historyId = journal?.begin({operation:name,root:base,path:target,destination});
      await fs.rename(target, destination);
      if (historyId) await journal.complete(historyId,{});
      return { ok: true, path: target, destination };
    }
    if (name === 'trash_path') {
      if (!await exists(target)) throw new Error('Arquivo ou pasta não encontrado.');
      if (typeof trash !== 'function') throw new Error('Lixeira indisponível.');
      await confirm('Enviar para a Lixeira', { path: target });
      await resolve(args.path);
      checkAbort();
      const historyId = journal?.begin({operation:name,root:base,path:target});
      await trash(target);
      if (historyId) await journal.complete(historyId,{});
      return { ok: true, path: target, action: 'Enviado para a Lixeira' };
    }
  }
  return { root: base, execute };
}
module.exports = { createFileTools, definitions };
