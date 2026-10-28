'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { parseFileFromPath, parseFileFromBuffer } = require('../file-reader');

test('lê PNG, TXT UTF-8/Windows-1252, RTF, DOCX, XLSX e SQLite com extração estruturada', async (t) => {
  const parent = path.resolve(__dirname, '.tmp');
  fs.mkdirSync(parent, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(parent, 'ratel-filereader-'));
  t.after(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  // 1. Imagem PNG real do projeto
  const pngRes = await parseFileFromPath(path.resolve(__dirname, '../icon.png'));
  assert.equal(pngRes.isImage, true);
  assert.ok(pngRes.base64.length > 100);
  assert.ok(pngRes.kindBadge.includes('256×256'));

  // 2. Texto Windows-1252 (acentos em ANSI)
  const latinBuf = Buffer.from('Relatório de revisão: coração e ação', 'latin1');
  const txtRes = await parseFileFromBuffer({ name: 'relatorio.txt', buffer: latinBuf });
  assert.equal(txtRes.isImage, false);
  assert.ok(txtRes.content.includes('Relatório de revisão: coração e ação'));

  // 3. RTF
  const rtfBuf = Buffer.from('{\\rtf1\\ansi Ol\\\'e1 Ratel\\par Segunda linha}', 'ascii');
  const rtfRes = await parseFileFromBuffer({ name: 'nota.rtf', buffer: rtfBuf });
  assert.equal(rtfRes.kindBadge, 'RTF');
  assert.ok(rtfRes.content.includes('Olá Ratel'));

  // 4. DOCX, XLSX, ZIP e SQLite gerados via Python local para teste real
  const pySetup = `
import zipfile, sqlite3, os, sys
d = sys.argv[1]

with zipfile.ZipFile(os.path.join(d, 'teste.docx'), 'w') as z:
    z.writestr('word/document.xml', '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Contrato Ratel 2026</w:t></w:r></w:p></w:body></w:document>')

with zipfile.ZipFile(os.path.join(d, 'planilha.xlsx'), 'w') as z:
    z.writestr('xl/sharedStrings.xml', '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Produto</t></si><si><t>Ratel Pro</t></si></sst>')
    z.writestr('xl/worksheets/sheet1.xml', '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row></sheetData></worksheet>')

with zipfile.ZipFile(os.path.join(d, 'pacote.zip'), 'w') as z:
    z.writestr('README.md', '# Pacote Ratel\\nConteudo dentro do zip')

conn = sqlite3.connect(os.path.join(d, 'dados.sqlite'))
conn.execute('CREATE TABLE clientes (id INTEGER PRIMARY KEY, nome TEXT)')
conn.execute("INSERT INTO clientes (nome) VALUES ('Kaique')")
conn.commit()
conn.close()
`;
  const localAppData = process.env.LOCALAPPDATA || '';
  const pyExe = fs.existsSync(path.join(localAppData, 'Programs', 'Python', 'Python312', 'python.exe'))
    ? path.join(localAppData, 'Programs', 'Python', 'Python312', 'python.exe')
    : 'python';
  execFileSync(pyExe, ['-c', pySetup, tempDir]);

  const docxRes = await parseFileFromPath(path.join(tempDir, 'teste.docx'));
  assert.ok(docxRes.content.includes('Contrato Ratel 2026'));

  const xlsxRes = await parseFileFromPath(path.join(tempDir, 'planilha.xlsx'));
  assert.ok(xlsxRes.content.includes('Produto | Ratel Pro'));

  const zipRes = await parseFileFromPath(path.join(tempDir, 'pacote.zip'));
  assert.ok(zipRes.content.includes('README.md'));
  assert.ok(zipRes.content.includes('Conteudo dentro do zip'));

  const sqlRes = await parseFileFromPath(path.join(tempDir, 'dados.sqlite'));
  assert.ok(sqlRes.content.includes('clientes'));
  assert.ok(sqlRes.content.includes('Kaique'));
});
