'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {
  getFileConversionInfo,
  convertFile,
  inspectFileMetadata
} = require('../file-converter');

async function createTempDir(t) {
  const base = path.resolve(__dirname, '.tmp');
  await fs.mkdir(base, { recursive: true });
  const dir = await fs.mkdtemp(path.join(base, 'ratel-converter-test-'));
  t.after(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });
  return dir;
}

test('FileConverter: getFileConversionInfo identifica categorias e formatos compatíveis', () => {
  const pngInfo = getFileConversionInfo('foto.png');
  assert.equal(pngInfo.category, 'image');
  assert.ok(pngInfo.targets.includes('webp'));
  assert.ok(pngInfo.targets.includes('ico'));
  assert.ok(pngInfo.targets.includes('jpg'));
  assert.ok(pngInfo.targets.includes('pdf'));

  const xlsxInfo = getFileConversionInfo('dados.xlsx');
  assert.equal(xlsxInfo.category, 'data');
  assert.ok(xlsxInfo.targets.includes('csv'));
  assert.ok(xlsxInfo.targets.includes('json'));
  assert.ok(xlsxInfo.targets.includes('md'));
  assert.ok(xlsxInfo.targets.includes('sql'));

  const pdfInfo = getFileConversionInfo('relatorio.pdf');
  assert.equal(pdfInfo.category, 'document');
  assert.ok(pdfInfo.targets.includes('docx'));
  assert.ok(pdfInfo.targets.includes('md'));
  assert.ok(pdfInfo.targets.includes('txt'));
});

test('FileConverter: converte CSV para JSON, Markdown, XLSX e SQL com arredondamento decimal', async (t) => {
  const dir = await createTempDir(t);
  const csvPath = path.join(dir, 'telemetria.csv');
  const csvContent = [
    'RPM,Torque,Potencia',
    '1500,120.456789123,25.123456789',
    '3000,245.987654321,78.555555555'
  ].join('\n');
  await fs.writeFile(csvPath, csvContent, 'utf8');

  // 1. CSV -> JSON com arredondamento de 2 casas decimais
  const toJson = await convertFile({
    sourcePath: csvPath,
    targetFormat: 'json',
    outputDir: dir,
    options: { roundDecimals: 2 }
  });
  assert.equal(toJson.ok, true);
  const parsedJson = JSON.parse(await fs.readFile(toJson.outputPath, 'utf8'));
  assert.equal(parsedJson.length, 2);
  assert.equal(parsedJson[0].Torque, 120.46);
  assert.equal(parsedJson[1].Potencia, 78.56);

  // 2. CSV -> Markdown (.md)
  const toMd = await convertFile({
    sourcePath: csvPath,
    targetFormat: 'md',
    outputDir: dir,
    options: { roundDecimals: 2 }
  });
  assert.equal(toMd.ok, true);
  const mdText = await fs.readFile(toMd.outputPath, 'utf8');
  assert.ok(mdText.includes('| RPM | Torque | Potencia |'));
  assert.ok(mdText.includes('| 1500 | 120.46 | 25.12 |'));

  // 3. CSV -> XLSX e depois XLSX -> CSV
  const toXlsx = await convertFile({
    sourcePath: csvPath,
    targetFormat: 'xlsx',
    outputDir: dir,
    options: { roundDecimals: 2 }
  });
  assert.equal(toXlsx.ok, true);
  assert.ok(toXlsx.outputSize > 100);

  const backToCsv = await convertFile({
    sourcePath: toXlsx.outputPath,
    targetFormat: 'csv',
    outputDir: dir
  });
  assert.equal(backToCsv.ok, true);
  const backCsvText = await fs.readFile(backToCsv.outputPath, 'utf8');
  assert.ok(backCsvText.includes('120.46'));
});

test('FileConverter: converte Imagem PNG para JPG, WebP, ICO e PDF', async (t) => {
  const dir = await createTempDir(t);
  const iconPng = path.join(__dirname, '..', 'icon.png');
  const testPng = path.join(dir, 'amostra.png');
  await fs.copyFile(iconPng, testPng);

  for (const fmt of ['jpg', 'webp', 'ico', 'pdf']) {
    const res = await convertFile({
      sourcePath: testPng,
      targetFormat: fmt,
      outputDir: dir,
      options: { quality: 85, maxWidth: 128 }
    });
    assert.equal(res.ok, true);
    assert.ok(res.outputPath.endsWith(`.${fmt}`));
    assert.ok(res.outputSize > 0);
  }
});

test('FileConverter: converte Texto/Markdown para DOCX, PDF e HTML', async (t) => {
  const dir = await createTempDir(t);
  const mdPath = path.join(dir, 'documento.md');
  await fs.writeFile(mdPath, '# Titulo do Relatorio\n\nPrimeiro paragrafo de teste local no Ratel.\n\nSegundo paragrafo com dados.', 'utf8');

  for (const fmt of ['docx', 'pdf', 'html', 'zip']) {
    const res = await convertFile({
      sourcePath: mdPath,
      targetFormat: fmt,
      outputDir: dir
    });
    assert.equal(res.ok, true);
    assert.ok(res.outputPath.endsWith(`.${fmt}`));
    assert.ok(res.outputSize > 0);
  }

  // Verifica que o DOCX gerado pode ser inspecionado com hash SHA-256 e texto extraído
  const docxPath = path.join(dir, 'documento.docx');
  const meta = await inspectFileMetadata(docxPath);
  assert.equal(meta.ok, true);
  assert.equal(meta.sha256.length, 64);
  assert.ok(meta.extractedPreview.includes('Primeiro paragrafo de teste local no Ratel'));
});

test('Funções Extras UI: tela #extra-tools, botão #extras-nav e botões de descartar ingestão estão presentes', async () => {
  const html = await fs.readFile(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('id="extras-nav"'));
  assert.ok(html.includes('id="extra-tools"'));
  assert.ok(html.includes('id="et-opt-discard-btn"'));
  assert.ok(html.includes('id="et-insp-discard-btn"'));
  assert.ok(html.includes('extra-tools.css'));
  assert.ok(html.includes('extra-tools-ui.js'));

  const { RatelExtraTools } = require('../extra-tools-ui');
  assert.equal(typeof RatelExtraTools.discardOptimizerIngestion, 'function');
  assert.equal(typeof RatelExtraTools.discardInspectorIngestion, 'function');
});
