'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { TextDecoder } = require('node:util');

const MAX_EXTRACTED_CHARS = 180000;
const IMG_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.tiff', '.tif', '.ico'
]);

const PYTHON_EXTRACTOR_SCRIPT = `
import sys, os, json, zipfile, sqlite3, xml.etree.ElementTree as ET

sys.stdout.reconfigure(encoding='utf-8')
target = sys.argv[1]
ext = os.path.splitext(target)[1].lower()
MAX_CHARS = 180000

def clean_xml_text(xml_bytes):
    root = ET.fromstring(xml_bytes)
    parts = []
    for elem in root.iter():
        tag = elem.tag.split('}')[-1] if '}' in elem.tag else elem.tag
        if elem.text and elem.text.strip():
            parts.append(elem.text.strip())
        if tag in ('p', 'br', 'tr', 'row', 'h1', 'h2', 'h3', 'li'):
            parts.append('\\n')
        elif tag in ('tc', 'cell', 'c', 'tab'):
            parts.append('\\t')
    text = ' '.join(parts)
    lines = [ ' '.join(line.split()) for line in text.splitlines() ]
    return '\\n'.join([l for l in lines if l])

def extract_pdf(fp):
    from pypdf import PdfReader
    reader = PdfReader(fp)
    total_pages = len(reader.pages)
    out = []
    meta = reader.metadata
    if meta:
        meta_items = []
        if getattr(meta, 'title', None): meta_items.append(f"Título: {meta.title}")
        if getattr(meta, 'author', None): meta_items.append(f"Autor: {meta.author}")
        if meta_items:
            out.append(" | ".join(meta_items))
    chars = 0
    for idx, page in enumerate(reader.pages):
        try:
            txt = (page.extract_text() or '').strip()
        except Exception:
            txt = ''
        if txt:
            block = f"[Página {idx + 1} de {total_pages}]\\n{txt}"
            out.append(block)
            chars += len(block)
            if chars >= MAX_CHARS:
                out.append(f"\\n[... texto truncado após a página {idx + 1} de {total_pages} ...]")
                break
    content = "\\n\\n".join(out).strip()
    if not content:
        content = f"[Documento PDF com {total_pages} página(s), sem camada de texto selecionável (provável PDF escaneado).]"
    return {
        "ok": True,
        "kindBadge": f"PDF · {total_pages} pág{'s' if total_pages != 1 else ''}",
        "content": content[:MAX_CHARS]
    }

def extract_docx(fp):
    with zipfile.ZipFile(fp, 'r') as z:
        names = z.namelist()
        out = []
        for candidate in ['word/header1.xml', 'word/document.xml', 'word/footer1.xml']:
            if candidate in names:
                txt = clean_xml_text(z.read(candidate))
                if txt:
                    out.append(txt)
        content = "\\n\\n".join(out).strip()
        return {
            "ok": True,
            "kindBadge": "Word (DOCX)",
            "content": (content or "[Documento Word vazio]")[:MAX_CHARS]
        }

def extract_xlsx(fp):
    with zipfile.ZipFile(fp, 'r') as z:
        names = z.namelist()
        shared = []
        if 'xl/sharedStrings.xml' in names:
            root = ET.fromstring(z.read('xl/sharedStrings.xml'))
            for si in root.iter():
                tag = si.tag.split('}')[-1]
                if tag == 'si':
                    texts = [t.text or '' for t in si.iter() if t.tag.split('}')[-1] == 't']
                    shared.append(''.join(texts))
        sheet_files = sorted([n for n in names if n.startswith('xl/worksheets/sheet') and n.endswith('.xml')])
        out = []
        for idx, sf in enumerate(sheet_files):
            root = ET.fromstring(z.read(sf))
            rows_out = []
            for row in root.iter():
                if row.tag.split('}')[-1] == 'row':
                    vals = []
                    for c in row:
                        if c.tag.split('}')[-1] == 'c':
                            t_attr = c.attrib.get('t', '')
                            v_text = ''
                            for child in c:
                                ctag = child.tag.split('}')[-1]
                                if ctag == 'v' and child.text is not None:
                                    v_text = child.text
                                elif ctag == 'is':
                                    v_text = ''.join([x.text or '' for x in child.iter() if x.tag.split('}')[-1] == 't'])
                            if t_attr == 's' and v_text.isdigit():
                                s_idx = int(v_text)
                                if 0 <= s_idx < len(shared):
                                    v_text = shared[s_idx]
                            vals.append(v_text.strip())
                    if any(vals):
                        rows_out.append(" | ".join(vals))
            if rows_out:
                out.append(f"[Planilha {idx + 1} ({len(rows_out)} linhas)]\\n" + "\\n".join(rows_out[:600]))
        content = "\\n\\n".join(out).strip()
        return {
            "ok": True,
            "kindBadge": f"Excel · {len(sheet_files)} aba{'s' if len(sheet_files) != 1 else ''}",
            "content": (content or "[Planilha Excel sem células preenchidas]")[:MAX_CHARS]
        }

def extract_pptx(fp):
    with zipfile.ZipFile(fp, 'r') as z:
        slides = sorted([n for n in z.namelist() if n.startswith('ppt/slides/slide') and n.endswith('.xml')])
        out = []
        for idx, sl in enumerate(slides):
            txt = clean_xml_text(z.read(sl))
            if txt:
                out.append(f"[Slide {idx + 1}]\\n{txt}")
        content = "\\n\\n".join(out).strip()
        return {
            "ok": True,
            "kindBadge": f"Slides · {len(slides)}",
            "content": (content or "[Apresentação sem texto nos slides]")[:MAX_CHARS]
        }

def extract_odf(fp, label):
    with zipfile.ZipFile(fp, 'r') as z:
        if 'content.xml' in z.namelist():
            txt = clean_xml_text(z.read('content.xml'))
            return {"ok": True, "kindBadge": label, "content": (txt or f"[{label} vazio]")[:MAX_CHARS]}
    return {"ok": False, "error": "content.xml ausente"}

def extract_epub(fp):
    with zipfile.ZipFile(fp, 'r') as z:
        chapters = [n for n in z.namelist() if n.lower().endswith(('.xhtml', '.html', '.htm'))]
        out = []
        chars = 0
        for ch in chapters:
            try:
                txt = clean_xml_text(z.read(ch))
                if txt:
                    out.append(txt)
                    chars += len(txt)
                    if chars >= MAX_CHARS:
                        break
            except Exception:
                pass
        return {"ok": True, "kindBadge": "EPUB", "content": ("\\n\\n".join(out) or "[E-book sem texto extraível]")[:MAX_CHARS]}

def extract_zip(fp):
    with zipfile.ZipFile(fp, 'r') as z:
        infos = z.infolist()
        listing = [f"- {i.filename} ({i.file_size} bytes)" for i in infos if not i.is_dir()]
        out = [f"Estrutura do arquivo ZIP ({len(listing)} arquivos):\\n" + "\\n".join(listing[:200])]
        chars = len(out[0])
        TEXT_EXTS = {'.txt', '.md', '.json', '.py', '.js', '.ts', '.jsx', '.tsx', '.html', '.css', '.csv', '.sql', '.xml', '.yaml', '.yml', '.toml', '.ini', '.log', '.c', '.cpp', '.h', '.java', '.cs', '.go', '.rs', '.php', '.rb', '.sh', '.bat', '.ps1'}
        for i in infos:
            if i.is_dir() or i.file_size > 250000:
                continue
            sub_ext = os.path.splitext(i.filename)[1].lower()
            if sub_ext in TEXT_EXTS:
                try:
                    raw = z.read(i.filename)
                    try:
                        txt = raw.decode('utf-8')
                    except Exception:
                        txt = raw.decode('latin-1', errors='replace')
                    block = f"\\n--- Conteúdo de {i.filename} ---\\n{txt[:25000]}"
                    out.append(block)
                    chars += len(block)
                    if chars >= MAX_CHARS:
                        break
                except Exception:
                    pass
        return {"ok": True, "kindBadge": f"ZIP · {len(listing)} arq.", "content": "\\n".join(out)[:MAX_CHARS]}

def extract_sqlite(fp):
    conn = sqlite3.connect(f"file:{fp}?mode=ro", uri=True)
    cur = conn.cursor()
    cur.execute("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    tables = cur.fetchall()
    out = [f"Banco de dados SQLite ({len(tables)} tabela(s)):"]
    for tname, tsql in tables[:25]:
        out.append(f"\\n### Tabela: {tname}\\nSchema: {tsql}")
        try:
            cur.execute(f'SELECT COUNT(*) FROM "{tname}"')
            cnt = cur.fetchone()[0]
            out.append(f"Total de registros: {cnt}")
            cur.execute(f'SELECT * FROM "{tname}" LIMIT 15')
            cols = [d[0] for d in cur.description] if cur.description else []
            rows = cur.fetchall()
            if cols:
                out.append("Colunas: " + " | ".join(cols))
            for r in rows:
                out.append(" | ".join([str(v) for v in r]))
        except Exception as e:
            out.append(f"(Erro ao ler tabela: {e})")
    conn.close()
    return {"ok": True, "kindBadge": f"SQLite · {len(tables)} tab.", "content": "\\n".join(out)[:MAX_CHARS]}

def extract_audio(fp):
    import speech_recognition as sr
    r = sr.Recognizer()
    with sr.AudioFile(fp) as source:
        dur = round(source.DURATION or 0, 1)
        audio = r.record(source, duration=min(180, int(source.DURATION or 180) + 1))
    try:
        text = r.recognize_google(audio, language='pt-BR')
    except Exception:
        text = "[Não foi possível transcrever fala clara neste arquivo de áudio.]"
    return {
        "ok": True,
        "kindBadge": f"Áudio · {dur}s",
        "content": f"[Transcrição do arquivo de áudio ({dur}s)]:\\n{text}"
    }

def inspect_image(fp):
    from PIL import Image
    import io, base64
    with Image.open(fp) as im:
        fmt = im.format or ext.replace('.', '').upper()
        w, h = im.size
        mode = im.mode
        need_convert = ext in ('.bmp', '.tiff', '.tif', '.ico')
        b64 = None
        if need_convert:
            rgb = im.convert('RGBA') if mode in ('RGBA', 'LA', 'P') else im.convert('RGB')
            buf = io.BytesIO()
            rgb.save(buf, format='PNG')
            b64 = base64.b64encode(buf.getvalue()).decode('ascii')
        return {
            "ok": True,
            "width": w,
            "height": h,
            "format": fmt,
            "mode": mode,
            "convertedPngBase64": b64,
            "kindBadge": f"{fmt} · {w}×{h}"
        }

try:
    if ext == '.pdf':
        res = extract_pdf(target)
    elif ext == '.docx':
        res = extract_docx(target)
    elif ext == '.xlsx':
        res = extract_xlsx(target)
    elif ext == '.pptx':
        res = extract_pptx(target)
    elif ext in ('.odt', '.ods', '.odp'):
        res = extract_odf(target, ext.upper().slice(1) if hasattr(ext, 'slice') else ext[1:].upper())
    elif ext == '.epub':
        res = extract_epub(target)
    elif ext == '.zip':
        res = extract_zip(target)
    elif ext in ('.sqlite', '.sqlite3', '.db'):
        res = extract_sqlite(target)
    elif ext in ('.wav', '.flac', '.aiff'):
        res = extract_audio(target)
    elif ext in ('.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.tiff', '.tif', '.ico'):
        res = inspect_image(target)
    else:
        res = {"ok": False, "error": "Unsupported extension"}
    print(json.dumps(res, ensure_ascii=False))
except Exception as e:
    print(json.dumps({"ok": False, "error": str(e)}, ensure_ascii=False))
`;

function findPythonExe() {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const candidates = [
    path.join(localAppData, 'Programs', 'Python', 'Python312', 'python.exe'),
    path.join(localAppData, 'Programs', 'Python', 'Python311', 'python.exe'),
    path.join(localAppData, 'Programs', 'Python', 'Python313', 'python.exe'),
    path.join(localAppData, 'Programs', 'Python', 'Python310', 'python.exe')
  ];
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch (_) {}
  }
  return 'python';
}

function runPythonExtractor(filePath, timeoutMs = 20000) {
  return new Promise((resolve) => {
    const pyBin = findPythonExe();
    execFile(
      pyBin,
      ['-c', PYTHON_EXTRACTOR_SCRIPT, filePath],
      {
        timeout: timeoutMs,
        windowsHide: true,
        maxBuffer: 16 * 1024 * 1024,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
      },
      (err, stdout) => {
        if (err && !stdout) {
          resolve({ ok: false, error: err.message });
          return;
        }
        try {
          const lines = String(stdout || '').trim().split(/\r?\n/).filter(Boolean);
          const last = lines[lines.length - 1] || '{}';
          resolve(JSON.parse(last));
        } catch (parseErr) {
          resolve({ ok: false, error: parseErr.message });
        }
      }
    );
  });
}

function runWindowsOcr(imagePath, timeoutMs = 10000) {
  if (process.platform !== 'win32') return Promise.resolve('');
  return new Promise((resolve) => {
    const psScript = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
  $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
  $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
  $null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Foundation, ContentType = WindowsRuntime]

  $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name.StartsWith('IAsyncOperation')
  })[0]
  $imgPath = [System.IO.Path]::GetFullPath(${JSON.stringify(imagePath)})
  Function Await($WinRtTask, $ResultType) {
    $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
    $netTask = $asTask.Invoke($null, @($WinRtTask))
    $netTask.Wait(8000) | Out-Null
    $netTask.Result
  }

  $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($imgPath)) ([Windows.Storage.StorageFile])
  $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
  if (-not $engine) {
    $lang = New-Object Windows.Globalization.Language('pt-BR')
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
  }
  if ($engine) {
    $ocrResult = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    Write-Output ($ocrResult.Text)
  }
  $stream.Dispose()
} catch {
  Write-Output ""
}
`;
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
      { timeout: timeoutMs, windowsHide: true },
      (_err, stdout) => {
        resolve(String(stdout || '').trim());
      }
    );
  });
}

function decodeSmartText(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch (_) {
    try {
      return new TextDecoder('windows-1252').decode(buffer);
    } catch (_2) {
      return buffer.toString('latin1');
    }
  }
}

function stripRtfToText(rtfRaw) {
  return String(rtfRaw || '')
    .replace(/\\par[d]?/gi, '\n')
    .replace(/\\tab/gi, '\t')
    .replace(/\\line/gi, '\n')
    .replace(/\\'([0-9a-fA-F]{2})/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\u(-?\d+)\??/g, (_m, code) => {
      const c = Number(code);
      return String.fromCharCode(c < 0 ? c + 65536 : c);
    })
    .replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|pict|object)[^}]*\}/gi, '')
    .replace(/\\[a-zA-Z]+-?\d*\s?/g, '')
    .replace(/[{}]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function parseFileFromPath(filePath, displayName) {
  const name = displayName || path.basename(filePath);
  const stat = fs.statSync(filePath);
  const size = stat.size;
  const ext = path.extname(name || filePath).toLowerCase();

  // 1. Imagens (PNG, JPG, WEBP, GIF, BMP, TIFF, ICO)
  if (IMG_EXTENSIONS.has(ext)) {
    const rawBuf = fs.readFileSync(filePath);
    let mime =
      ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.webp'
          ? 'image/webp'
          : ext === '.gif'
            ? 'image/gif'
            : 'image/png';
    let base64 = rawBuf.toString('base64');
    let kindBadge = ext.slice(1).toUpperCase();
    let metaLine = `Imagem ${name} (${kindBadge})`;

    const [imgInfo, ocrText] = await Promise.all([
      runPythonExtractor(filePath, 8000),
      runWindowsOcr(filePath, 8000)
    ]);

    if (imgInfo && imgInfo.ok) {
      if (imgInfo.convertedPngBase64) {
        base64 = imgInfo.convertedPngBase64;
        mime = 'image/png';
      }
      if (imgInfo.kindBadge) kindBadge = imgInfo.kindBadge;
      if (imgInfo.width && imgInfo.height) {
        metaLine = `Imagem ${name} (${imgInfo.format || kindBadge}, ${imgInfo.width}×${imgInfo.height}px)`;
      }
    }

    const ocrClean = String(ocrText || '').trim();
    const extractedContent = ocrClean
      ? `[${metaLine}]\n[Texto detectado na imagem (OCR)]:\n${ocrClean}`
      : `[${metaLine}]`;

    return {
      name,
      size,
      isImage: true,
      kindBadge,
      base64,
      dataUrl: `data:${mime};base64,${base64}`,
      content: extractedContent
    };
  }

  // 2. SVG (Imagem vetorial + código XML)
  if (ext === '.svg') {
    const rawBuf = fs.readFileSync(filePath);
    const svgText = decodeSmartText(rawBuf).slice(0, MAX_EXTRACTED_CHARS);
    const base64 = rawBuf.toString('base64');
    return {
      name,
      size,
      isImage: false,
      kindBadge: 'SVG',
      dataUrl: `data:image/svg+xml;base64,${base64}`,
      content: svgText
    };
  }

  // 3. RTF
  if (ext === '.rtf') {
    const rawBuf = fs.readFileSync(filePath);
    const text = stripRtfToText(decodeSmartText(rawBuf));
    return {
      name,
      size,
      isImage: false,
      kindBadge: 'RTF',
      truncated: text.length > MAX_EXTRACTED_CHARS,
      content: text.slice(0, MAX_EXTRACTED_CHARS)
    };
  }

  // 4. Formatos ricos suportados pelo extrator Python (PDF, DOCX, XLSX, PPTX, ODT, ODS, ODP, EPUB, ZIP, SQLite, WAV/FLAC)
  const RICH_EXTENSIONS = new Set([
    '.pdf', '.docx', '.xlsx', '.pptx', '.odt', '.ods', '.odp',
    '.epub', '.zip', '.sqlite', '.sqlite3', '.db', '.wav', '.flac', '.aiff'
  ]);

  if (RICH_EXTENSIONS.has(ext)) {
    const pyRes = await runPythonExtractor(filePath, 25000);
    if (pyRes && pyRes.ok && typeof pyRes.content === 'string') {
      return {
        name,
        size,
        isImage: false,
        kindBadge: pyRes.kindBadge || ext.slice(1).toUpperCase(),
        truncated: pyRes.content.length >= MAX_EXTRACTED_CHARS,
        content: pyRes.content.slice(0, MAX_EXTRACTED_CHARS)
      };
    }
    return {
      name,
      size,
      isImage: false,
      kindBadge: ext.slice(1).toUpperCase(),
      content: `[Não foi possível extrair texto completo de ${name}: ${(pyRes && pyRes.error) || 'formato binário'}]`
    };
  }

  // 5. Texto puro, código-fonte, CSV, JSON, Markdown, XML, HTML, etc.
  const MAX_TEXT_BYTES = 250 * 1024;
  const rawBuf = fs.readFileSync(filePath);
  const sliceBuf = rawBuf.subarray(0, MAX_TEXT_BYTES);

  // Evita despejar lixo binário caso o usuário selecione um executável (.exe, .dll, .bin)
  const nullCount = sliceBuf.reduce((acc, b) => acc + (b === 0 ? 1 : 0), 0);
  if (nullCount > 8 && ext !== '.utf16') {
    return {
      name,
      size,
      isImage: false,
      kindBadge: (ext.slice(1) || 'BIN').toUpperCase(),
      content: `[Arquivo binário "${name}" (${size} bytes). Formato não textual.]`
    };
  }

  const content = decodeSmartText(sliceBuf);
  return {
    name,
    size,
    isImage: false,
    kindBadge: (ext.slice(1) || 'TXT').toUpperCase(),
    truncated: size > MAX_TEXT_BYTES,
    content
  };
}

async function parseFileFromBuffer({ name = 'arquivo', buffer }) {
  const rawBuf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
  const ext = path.extname(name).toLowerCase() || '.bin';
  const tempFile = path.join(os.tmpdir(), `ratel-att-${Date.now()}-${crypto.randomUUID()}${ext}`);
  try {
    fs.writeFileSync(tempFile, rawBuf);
    return await parseFileFromPath(tempFile, name);
  } finally {
    try {
      if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
    } catch (_) {}
  }
}

module.exports = {
  IMG_EXTENSIONS,
  parseFileFromPath,
  parseFileFromBuffer
};
