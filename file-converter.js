'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { parseFileFromPath } = require('./file-reader');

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

/**
 * Matriz de categorias e formatos suportados pelo Conversor Universal do Ratel (100% Local).
 */
const CONVERSION_MATRIX = {
  // Imagens
  '.png':  { category: 'image', label: 'Imagem PNG', targets: ['jpg', 'webp', 'bmp', 'ico', 'gif', 'tiff', 'pdf'] },
  '.jpg':  { category: 'image', label: 'Imagem JPEG', targets: ['png', 'webp', 'bmp', 'ico', 'gif', 'tiff', 'pdf'] },
  '.jpeg': { category: 'image', label: 'Imagem JPEG', targets: ['png', 'webp', 'bmp', 'ico', 'gif', 'tiff', 'pdf'] },
  '.webp': { category: 'image', label: 'Imagem WebP', targets: ['png', 'jpg', 'bmp', 'ico', 'gif', 'tiff', 'pdf'] },
  '.bmp':  { category: 'image', label: 'Imagem Bitmap', targets: ['png', 'jpg', 'webp', 'ico', 'gif', 'tiff', 'pdf'] },
  '.gif':  { category: 'image', label: 'Imagem GIF', targets: ['png', 'jpg', 'webp', 'bmp', 'ico', 'pdf'] },
  '.tiff': { category: 'image', label: 'Imagem TIFF', targets: ['png', 'jpg', 'webp', 'bmp', 'pdf'] },
  '.tif':  { category: 'image', label: 'Imagem TIFF', targets: ['png', 'jpg', 'webp', 'bmp', 'pdf'] },
  '.ico':  { category: 'image', label: 'Ícone Windows', targets: ['png', 'jpg', 'webp', 'bmp'] },

  // Planilhas & Dados Tabulares
  '.xlsx': { category: 'data', label: 'Planilha Excel', targets: ['csv', 'tsv', 'json', 'md', 'html', 'xml', 'sql', 'txt'] },
  '.csv':  { category: 'data', label: 'Dados CSV', targets: ['xlsx', 'tsv', 'json', 'md', 'html', 'xml', 'sql', 'txt'] },
  '.tsv':  { category: 'data', label: 'Dados TSV', targets: ['xlsx', 'csv', 'json', 'md', 'html', 'xml', 'sql', 'txt'] },
  '.json': { category: 'data', label: 'Dados JSON', targets: ['csv', 'tsv', 'xlsx', 'md', 'html', 'xml', 'txt'] },
  '.jsonl':{ category: 'data', label: 'JSON Lines', targets: ['json', 'csv', 'tsv', 'xlsx', 'md', 'html', 'txt'] },
  '.sqlite':{ category: 'data', label: 'Banco SQLite', targets: ['json', 'csv', 'xlsx', 'md', 'html', 'sql'] },
  '.db':   { category: 'data', label: 'Banco SQLite', targets: ['json', 'csv', 'xlsx', 'md', 'html', 'sql'] },

  // Documentos & Texto
  '.pdf':  { category: 'document', label: 'Documento PDF', targets: ['txt', 'md', 'html', 'docx', 'json'] },
  '.docx': { category: 'document', label: 'Word (DOCX)', targets: ['pdf', 'txt', 'md', 'html', 'json'] },
  '.odt':  { category: 'document', label: 'OpenDocument Text', targets: ['pdf', 'docx', 'txt', 'md', 'html'] },
  '.rtf':  { category: 'document', label: 'Rich Text (RTF)', targets: ['pdf', 'docx', 'txt', 'md', 'html'] },
  '.txt':  { category: 'document', label: 'Texto Puro', targets: ['pdf', 'docx', 'md', 'html', 'json', 'csv'] },
  '.md':   { category: 'document', label: 'Markdown', targets: ['html', 'pdf', 'docx', 'txt', 'json'] },
  '.html': { category: 'document', label: 'Página HTML', targets: ['md', 'txt', 'pdf', 'docx', 'json'] },
  '.htm':  { category: 'document', label: 'Página HTML', targets: ['md', 'txt', 'pdf', 'docx', 'json'] },
  '.xml':  { category: 'data', label: 'Arquivo XML', targets: ['json', 'txt', 'html', 'md'] }
};

const FORMAT_LABELS = {
  png: 'PNG (Sem perda)',
  jpg: 'JPG (Compactado)',
  webp: 'WebP (Moderno)',
  bmp: 'BMP (Bitmap)',
  ico: 'ICO (Ícone Multi-tam.)',
  gif: 'GIF',
  tiff: 'TIFF',
  pdf: 'PDF (Documento)',
  docx: 'DOCX (Microsoft Word)',
  xlsx: 'XLSX (Microsoft Excel)',
  csv: 'CSV (Valores sep. por vírgula)',
  tsv: 'TSV (Valores sep. por tabulação)',
  json: 'JSON (Estruturado)',
  md: 'MD (Markdown)',
  html: 'HTML (Página Web)',
  xml: 'XML',
  sql: 'SQL (Script de Tabela)',
  txt: 'TXT (Texto UTF-8)',
  zip: 'ZIP (Arquivo Compactado)'
};

function getFileConversionInfo(filePath) {
  const ext = path.extname(filePath || '').toLowerCase();
  const base = CONVERSION_MATRIX[ext];
  if (base) {
    const targets = [...base.targets];
    if (!targets.includes('zip')) targets.push('zip');
    return {
      ext,
      category: base.category,
      label: base.label,
      targets,
      defaultTarget: targets[0]
    };
  }
  return {
    ext: ext || '.arq',
    category: 'other',
    label: ext ? `Arquivo ${ext.slice(1).toUpperCase()}` : 'Arquivo',
    targets: ['zip', 'txt'],
    defaultTarget: 'zip'
  };
}

function resolveUniqueOutputPath(outputDir, baseName, targetFormat) {
  const cleanFormat = String(targetFormat || '').toLowerCase().replace(/^\./, '');
  let candidate = path.join(outputDir, `${baseName}.${cleanFormat}`);
  if (!fs.existsSync(candidate)) return candidate;

  let counter = 1;
  while (counter < 1000) {
    const alt = path.join(outputDir, `${baseName}-convertido${counter > 1 ? '-' + counter : ''}.${cleanFormat}`);
    if (!fs.existsSync(alt)) return alt;
    counter++;
  }
  return path.join(outputDir, `${baseName}-${Date.now()}.${cleanFormat}`);
}

const PYTHON_CONVERTER_SCRIPT = `
import sys, os, json, csv, zipfile, sqlite3, xml.etree.ElementTree as ET
from xml.sax.saxutils import escape as xml_escape

sys.stdout.reconfigure(encoding='utf-8')

payload = json.loads(sys.argv[1])
source_path = payload["sourcePath"]
output_path = payload["outputPath"]
target_fmt = payload["targetFormat"].lower().lstrip('.')
options = payload.get("options") or {}
ext = os.path.splitext(source_path)[1].lower()

def round_num_str(val, decimals):
    if decimals is None or decimals < 0:
        return val
    try:
        if '.' in str(val):
            f = float(val)
            return str(round(f, int(decimals)))
    except Exception:
        pass
    return val

def convert_image():
    from PIL import Image
    with Image.open(source_path) as img:
        max_w = int(options.get("maxWidth") or 0)
        if max_w > 0 and img.width > max_w:
            ratio = max_w / float(img.width)
            new_h = max(1, int(round(img.height * ratio)))
            img = img.resize((max_w, new_h), Image.Resampling.LANCZOS)

        quality = max(10, min(100, int(options.get("quality") or 92)))

        if target_fmt in ('jpg', 'jpeg', 'bmp', 'pdf'):
            if img.mode in ('RGBA', 'LA') or (img.mode == 'P' and 'transparency' in img.info):
                alpha = img.convert('RGBA')
                bg = Image.new('RGB', alpha.size, (255, 255, 255))
                bg.paste(alpha, mask=alpha.split()[3])
                img = bg
            elif img.mode != 'RGB':
                img = img.convert('RGB')

        if target_fmt in ('jpg', 'jpeg'):
            img.save(output_path, format='JPEG', quality=quality, optimize=True)
        elif target_fmt == 'png':
            img.save(output_path, format='PNG', optimize=True)
        elif target_fmt == 'webp':
            img.save(output_path, format='WEBP', quality=quality)
        elif target_fmt == 'bmp':
            img.save(output_path, format='BMP')
        elif target_fmt == 'gif':
            img.save(output_path, format='GIF')
        elif target_fmt in ('tiff', 'tif'):
            img.save(output_path, format='TIFF')
        elif target_fmt == 'ico':
            sizes = [(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)]
            img.save(output_path, format='ICO', sizes=sizes)
        elif target_fmt == 'pdf':
            img.save(output_path, format='PDF', resolution=150.0)
        else:
            raise ValueError(f"Formato de imagem não suportado: {target_fmt}")

def read_tabular_data():
    decimals = options.get("roundDecimals")
    if ext == '.xlsx':
        import openpyxl
        wb = openpyxl.load_workbook(source_path, data_only=True)
        sheet = wb.active
        rows = []
        for r in sheet.iter_rows(values_only=True):
            cleaned = [("" if cell is None else round_num_str(str(cell).strip(), decimals)) for cell in r]
            if any(cleaned):
                rows.append(cleaned)
        headers = rows[0] if rows else ["Coluna_1"]
        data_rows = rows[1:] if len(rows) > 1 else []
        return headers, data_rows
    elif ext in ('.csv', '.tsv', '.txt'):
        delim = '\\t' if ext == '.tsv' else ','
        with open(source_path, 'r', encoding='utf-8-sig', errors='replace') as f:
            sample = f.read(4096)
            f.seek(0)
            if ext == '.csv':
                try:
                    dialect = csv.Sniffer().sniff(sample, delimiters=',;\\t|')
                    delim = dialect.delimiter
                except Exception:
                    delim = ';' if sample.count(';') > sample.count(',') else ','
            reader = csv.reader(f, delimiter=delim)
            rows = []
            for r in reader:
                cleaned = [round_num_str(c.strip(), decimals) for c in r]
                if any(cleaned):
                    rows.append(cleaned)
        headers = rows[0] if rows else ["Texto"]
        data_rows = rows[1:] if len(rows) > 1 else []
        return headers, data_rows
    elif ext in ('.json', '.jsonl'):
        with open(source_path, 'r', encoding='utf-8-sig', errors='replace') as f:
            if ext == '.jsonl':
                items = [json.loads(line) for line in f if line.strip()]
            else:
                raw = json.load(f)
                if isinstance(raw, list):
                    items = raw
                elif isinstance(raw, dict):
                    list_val = next((v for v in raw.values() if isinstance(v, list)), None)
                    items = list_val if list_val is not None else [raw]
                else:
                    items = [{"valor": raw}]
        if not items:
            return ["vazio"], []
        if isinstance(items[0], dict):
            headers = []
            for it in items:
                if isinstance(it, dict):
                    for k in it.keys():
                        if str(k) not in headers:
                            headers.append(str(k))
            data_rows = []
            for it in items:
                if isinstance(it, dict):
                    data_rows.append([round_num_str(str(it.get(h, '') if it.get(h, '') is not None else ''), decimals) for h in headers])
            return headers, data_rows
        else:
            return ["Valor"], [[round_num_str(str(x), decimals)] for x in items]
    elif ext in ('.sqlite', '.db', '.sqlite3'):
        conn = sqlite3.connect(f"file:{source_path}?mode=ro", uri=True)
        cur = conn.cursor()
        tables = [r[0] for r in cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").fetchall()]
        if not tables:
            conn.close()
            return ["Tabela"], []
        tname = tables[0]
        cols = [c[1] for c in cur.execute(f'PRAGMA table_info("{tname}")').fetchall()]
        raw_rows = cur.execute(f'SELECT * FROM "{tname}" LIMIT 10000').fetchall()
        conn.close()
        data_rows = [[round_num_str(str(c if c is not None else ''), decimals) for c in r] for r in raw_rows]
        return cols, data_rows
    elif ext == '.xml':
        tree = ET.parse(source_path)
        root = tree.getroot()
        items = []
        for child in root:
            row_dict = dict(child.attrib)
            for sub in child:
                tag = sub.tag.split('}')[-1]
                row_dict[tag] = (sub.text or '').strip()
            if not row_dict and (child.text or '').strip():
                row_dict[child.tag.split('}')[-1]] = child.text.strip()
            if row_dict:
                items.append(row_dict)
        if not items:
            return ["XML"], [[ET.tostring(root, encoding='unicode')]]
        headers = []
        for it in items:
            for k in it.keys():
                if k not in headers:
                    headers.append(k)
        data_rows = [[str(it.get(h, '')) for h in headers] for it in items]
        return headers, data_rows
    raise ValueError(f"Não foi possível ler dados tabulares de {ext}")

def write_tabular_data(headers, data_rows):
    if target_fmt == 'csv':
        with open(output_path, 'w', encoding='utf-8-sig', newline='') as f:
            w = csv.writer(f, delimiter=',')
            w.writerow(headers)
            w.writerows(data_rows)
    elif target_fmt == 'tsv':
        with open(output_path, 'w', encoding='utf-8', newline='') as f:
            w = csv.writer(f, delimiter='\\t')
            w.writerow(headers)
            w.writerows(data_rows)
    elif target_fmt == 'xlsx':
        import openpyxl
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Dados"
        ws.append(headers)
        for r in data_rows:
            converted_row = []
            for cell in r:
                try:
                    if cell != '' and (cell.isdigit() or (cell.replace('.', '', 1).replace('-', '', 1).isdigit())):
                        converted_row.append(float(cell) if '.' in cell else int(cell))
                    else:
                        converted_row.append(cell)
                except Exception:
                    converted_row.append(cell)
            ws.append(converted_row)
        wb.save(output_path)
    elif target_fmt == 'json':
        records = []
        for r in data_rows:
            obj = {}
            for i, h in enumerate(headers):
                val = r[i] if i < len(r) else ""
                try:
                    if val != '' and val.replace('.', '', 1).replace('-', '', 1).isdigit():
                        val = float(val) if '.' in val else int(val)
                except Exception:
                    pass
                obj[h] = val
            records.append(obj)
        with open(output_path, 'w', encoding='utf-8') as f:
            json.dump(records, f, ensure_ascii=False, indent=2)
    elif target_fmt == 'md':
        lines = []
        lines.append("| " + " | ".join(str(h).replace("|", "\\\\|") for h in headers) + " |")
        lines.append("| " + " | ".join("---" for _ in headers) + " |")
        for r in data_rows:
            padded = [str(r[i] if i < len(r) else "").replace("|", "\\\\|") for i in range(len(headers))]
            lines.append("| " + " | ".join(padded) + " |")
        with open(output_path, 'w', encoding='utf-8') as f:
            f.write("\\n".join(lines) + "\\n")
    elif target_fmt == 'html':
        th = "".join(f"<th>{xml_escape(str(h))}</th>" for h in headers)
        trs = []
        for r in data_rows:
            tds = "".join(f"<td>{xml_escape(str(r[i] if i < len(r) else ''))}</td>" for i in range(len(headers)))
            trs.append(f"<tr>{tds}</tr>")
        body = "\\n".join(trs)
        html = f"""<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>{xml_escape(os.path.basename(source_path))}</title>
<style>
  body {{ font-family: system-ui, sans-serif; background: #0d0d12; color: #f2eef4; padding: 24px; }}
  table {{ border-collapse: collapse; width: 100%; font-size: 13px; }}
  th, td {{ border: 1px solid #2d2534; padding: 8px 10px; text-align: left; }}
  th {{ background: #1a1520; color: #ff5b73; }}
  tr:nth-child(even) {{ background: #131118; }}
</style>
</head>
<body>
  <h2>{xml_escape(os.path.basename(source_path))}</h2>
  <table>
    <thead><tr>{th}</tr></thead>
    <tbody>{body}</tbody>
  </table>
</body>
</html>"""
        with open(output_path, 'w', encoding='utf-8') as f:
            f.write(html)
    elif target_fmt == 'xml':
        lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<dataset>']
        for r in data_rows:
            lines.append('  <row>')
            for i, h in enumerate(headers):
                tag = "".join(c if c.isalnum() or c == '_' else '_' for c in str(h)) or f"col_{i}"
                if tag[0].isdigit():
                    tag = "c_" + tag
                val = xml_escape(str(r[i] if i < len(r) else ''))
                lines.append(f'    <{tag}>{val}</{tag}>')
            lines.append('  </row>')
        lines.append('</dataset>')
        with open(output_path, 'w', encoding='utf-8') as f:
            f.write("\\n".join(lines))
    elif target_fmt == 'sql':
        tname = "".join(c if c.isalnum() else '_' for c in os.path.splitext(os.path.basename(source_path))[0]) or "dados_exportados"
        col_defs = ", ".join(f'"{h}" TEXT' for h in headers)
        lines = [f'CREATE TABLE IF NOT EXISTS "{tname}" ({col_defs});']
        for r in data_rows:
            vals = ", ".join("'" + str(r[i] if i < len(r) else '').replace("'", "''") + "'" for i in range(len(headers)))
            lines.append(f'INSERT INTO "{tname}" VALUES ({vals});')
        with open(output_path, 'w', encoding='utf-8') as f:
            f.write("\\n".join(lines) + "\\n")
    elif target_fmt == 'txt':
        lines = ["\\t".join(str(h) for h in headers)]
        for r in data_rows:
            lines.append("\\t".join(str(c) for c in r))
        with open(output_path, 'w', encoding='utf-8') as f:
            f.write("\\n".join(lines) + "\\n")
    else:
        raise ValueError(f"Formato tabular de saída não suportado: {target_fmt}")

def write_docx_from_text(title, text_content):
    paragraphs = [p.strip() for p in text_content.replace('\\r\\n', '\\n').split('\\n')]
    p_xml_list = []
    if title:
        p_xml_list.append(f'<w:p><w:r><w:rPr><w:b/><w:sz w:val="32"/></w:rPr><w:t>{xml_escape(title)}</w:t></w:r></w:p>')
    for p in paragraphs:
        if not p:
            p_xml_list.append('<w:p/>')
        else:
            clean_p = p.lstrip('#').strip() if p.startswith('#') else p
            is_heading = p.startswith('#')
            rpr = '<w:rPr><w:b/><w:sz w:val="26"/></w:rPr>' if is_heading else ''
            p_xml_list.append(f'<w:p><w:r>{rpr}<w:t xml:space="preserve">{xml_escape(clean_p)}</w:t></w:r></w:p>')

    body_xml = "".join(p_xml_list)
    document_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    {body_xml}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>"""

    content_types_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>"""

    rels_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"""

    with zipfile.ZipFile(output_path, 'w', zipfile.ZIP_DEFLATED) as zf:
        zf.writestr('[Content_Types].xml', content_types_xml)
        zf.writestr('_rels/.rels', rels_xml)
        zf.writestr('word/document.xml', document_xml)

def write_pdf_from_text(title, text_content):
    from reportlab.lib.pagesizes import A4
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import mm

    doc = SimpleDocTemplate(
        output_path,
        pagesize=A4,
        leftMargin=20*mm,
        rightMargin=20*mm,
        topMargin=20*mm,
        bottomMargin=20*mm,
        title=title or "Documento Ratel"
    )
    styles = getSampleStyleSheet()
    body_style = ParagraphStyle(
        'RatelBody',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=10.5,
        leading=15,
        spaceAfter=8
    )
    heading_style = ParagraphStyle(
        'RatelHeading',
        parent=styles['Heading2'],
        fontName='Helvetica-Bold',
        fontSize=14,
        leading=18,
        spaceBefore=10,
        spaceAfter=8
    )
    story = []
    if title:
        story.append(Paragraph(xml_escape(title), styles['Title']))
        story.append(Spacer(1, 6*mm))

    for line in text_content.replace('\\r\\n', '\\n').split('\\n'):
        stripped = line.strip()
        if not stripped:
            story.append(Spacer(1, 3*mm))
            continue
        if stripped.startswith('#'):
            clean_h = stripped.lstrip('#').strip()
            story.append(Paragraph(xml_escape(clean_h), heading_style))
        else:
            story.append(Paragraph(xml_escape(stripped), body_style))

    if not story:
        story.append(Paragraph(xml_escape("(Documento sem texto)"), body_style))
    doc.build(story)

try:
    if target_fmt == 'zip':
        with zipfile.ZipFile(output_path, 'w', zipfile.ZIP_DEFLATED) as zf:
            zf.write(source_path, arcname=os.path.basename(source_path))
        print(json.dumps({"ok": True}))
        sys.exit(0)

    img_exts = ('.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif', '.tiff', '.tif', '.ico')
    data_exts = ('.xlsx', '.csv', '.tsv', '.json', '.jsonl', '.sqlite', '.db', '.sqlite3', '.xml')

    if ext in img_exts:
        convert_image()
        print(json.dumps({"ok": True}))
        sys.exit(0)

    if ext in data_exts and target_fmt in ('csv', 'tsv', 'xlsx', 'json', 'md', 'html', 'xml', 'sql', 'txt'):
        headers, data_rows = read_tabular_data()
        write_tabular_data(headers, data_rows)
        print(json.dumps({"ok": True, "rowCount": len(data_rows), "colCount": len(headers)}))
        sys.exit(0)

    # Documentos e textos (usa texto extraído enviado no payload ou lê do arquivo)
    extracted_text = payload.get("extractedText")
    if not extracted_text:
        with open(source_path, 'r', encoding='utf-8', errors='replace') as f:
            extracted_text = f.read()

    doc_title = os.path.splitext(os.path.basename(source_path))[0]

    if target_fmt == 'txt':
        with open(output_path, 'w', encoding='utf-8') as f:
            f.write(extracted_text)
    elif target_fmt == 'md':
        with open(output_path, 'w', encoding='utf-8') as f:
            f.write(f"# {doc_title}\\n\\n{extracted_text}\\n")
    elif target_fmt == 'html':
        paras = "\\n".join(f"<p>{xml_escape(line)}</p>" if line.strip() else "<br>" for line in extracted_text.splitlines())
        html = f"""<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>{xml_escape(doc_title)}</title>
<style>
  body {{ font-family: system-ui, -apple-system, sans-serif; max-width: 820px; margin: 32px auto; padding: 0 20px; line-height: 1.65; background: #0f0e15; color: #f3eef2; }}
  h1 {{ color: #ff4056; border-bottom: 1px solid #2c2231; padding-bottom: 10px; }}
  p {{ margin: 0.6em 0; }}
</style>
</head>
<body>
  <h1>{xml_escape(doc_title)}</h1>
  {paras}
</body>
</html>"""
        with open(output_path, 'w', encoding='utf-8') as f:
            f.write(html)
    elif target_fmt == 'docx':
        write_docx_from_text(doc_title, extracted_text)
    elif target_fmt == 'pdf':
        write_pdf_from_text(doc_title, extracted_text)
    elif target_fmt == 'json':
        lines = [l for l in extracted_text.splitlines() if l.strip()]
        with open(output_path, 'w', encoding='utf-8') as f:
            json.dump({"title": doc_title, "source": os.path.basename(source_path), "lines": lines, "text": extracted_text}, f, ensure_ascii=False, indent=2)
    elif target_fmt == 'csv':
        lines = [l for l in extracted_text.splitlines() if l.strip()]
        with open(output_path, 'w', encoding='utf-8-sig', newline='') as f:
            w = csv.writer(f)
            w.writerow(["Linha", "Conteudo"])
            for idx, l in enumerate(lines, 1):
                w.writerow([idx, l])
    else:
        raise ValueError(f"Conversão de {ext} para {target_fmt} não suportada.")

    print(json.dumps({"ok": True}))
except Exception as e:
    print(json.dumps({"ok": False, "error": str(e)}))
`;

function runPythonConverter(payload, timeoutMs = 45000) {
  return new Promise((resolve) => {
    const pyBin = findPythonExe();
    execFile(
      pyBin,
      ['-c', PYTHON_CONVERTER_SCRIPT, JSON.stringify(payload)],
      {
        timeout: timeoutMs,
        windowsHide: true,
        maxBuffer: 16 * 1024 * 1024,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
      },
      (err, stdout, stderr) => {
        if (err && !stdout) {
          resolve({ ok: false, error: stderr ? String(stderr).trim() : err.message });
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

async function convertFile({ sourcePath, targetFormat, outputDir, options = {} }) {
  const startedAt = Date.now();
  if (!sourcePath || typeof sourcePath !== 'string') {
    throw new Error('Caminho do arquivo de origem inválido.');
  }
  if (!fs.existsSync(sourcePath)) {
    throw new Error('O arquivo de origem não foi encontrado.');
  }
  const stat = await fsp.stat(sourcePath);
  if (!stat.isFile()) {
    throw new Error('O caminho selecionado não é um arquivo válido.');
  }

  const info = getFileConversionInfo(sourcePath);
  const cleanTarget = String(targetFormat || info.defaultTarget || '').toLowerCase().replace(/^\./, '');
  if (!cleanTarget) {
    throw new Error('Selecione o formato de destino para converter.');
  }

  const resolvedOutputDir = outputDir && fs.existsSync(outputDir) ? outputDir : path.dirname(sourcePath);
  const baseName = path.basename(sourcePath, path.extname(sourcePath));
  const outputPath = resolveUniqueOutputPath(resolvedOutputDir, baseName, cleanTarget);

  let extractedText = null;
  if (info.category === 'document' && cleanTarget !== 'zip') {
    const parsed = await parseFileFromPath(sourcePath);
    if (parsed && typeof parsed.content === 'string') {
      extractedText = parsed.content;
    }
  }

  const res = await runPythonConverter({
    sourcePath,
    outputPath,
    targetFormat: cleanTarget,
    options,
    extractedText
  });

  if (!res || !res.ok) {
    throw new Error(res?.error || 'Falha durante a conversão do arquivo.');
  }

  const outStat = await fsp.stat(outputPath);
  return {
    ok: true,
    sourcePath,
    sourceName: path.basename(sourcePath),
    sourceSize: stat.size,
    outputPath,
    outputName: path.basename(outputPath),
    outputSize: outStat.size,
    targetFormat: cleanTarget,
    category: info.category,
    durationMs: Date.now() - startedAt,
    rowCount: res.rowCount,
    colCount: res.colCount
  };
}

async function inspectFileMetadata(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error('Arquivo não encontrado.');
  }
  const stat = await fsp.stat(filePath);
  if (!stat.isFile()) throw new Error('Selecione um arquivo válido.');

  const hashSha256 = crypto.createHash('sha256');
  const hashMd5 = crypto.createHash('md5');

  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => {
      hashSha256.update(chunk);
      hashMd5.update(chunk);
    });
    stream.on('end', resolve);
    stream.on('error', reject);
  });

  const info = getFileConversionInfo(filePath);
  let extractedPreview = '';
  let kindBadge = info.label;
  try {
    const parsed = await parseFileFromPath(filePath);
    if (parsed) {
      kindBadge = parsed.kindBadge || kindBadge;
      extractedPreview = String(parsed.content || '').slice(0, 12000);
    }
  } catch (_) {}

  return {
    ok: true,
    path: filePath,
    name: path.basename(filePath),
    ext: info.ext,
    category: info.category,
    label: kindBadge,
    size: stat.size,
    modifiedAt: stat.mtime.toISOString(),
    createdAt: stat.birthtime.toISOString(),
    sha256: hashSha256.digest('hex'),
    md5: hashMd5.digest('hex'),
    targets: info.targets,
    defaultTarget: info.defaultTarget,
    extractedPreview
  };
}

function registerFileConverter({ ipcMain, BrowserWindow, dialog, shell }) {
  function windowFor(sender) {
    return BrowserWindow.fromWebContents(sender) || BrowserWindow.getFocusedWindow();
  }

  ipcMain.handle('converter:pick-files', async (event) => {
    const result = await dialog.showOpenDialog(windowFor(event.sender), {
      title: 'Selecionar arquivos para converter',
      buttonLabel: 'Adicionar ao Conversor',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Todos os arquivos suportados',
          extensions: [
            'png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'tiff', 'tif', 'ico',
            'xlsx', 'csv', 'tsv', 'json', 'jsonl', 'sqlite', 'db', 'xml',
            'pdf', 'docx', 'odt', 'rtf', 'txt', 'md', 'html', 'htm'
          ]
        },
        { name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'tiff', 'tif', 'ico'] },
        { name: 'Planilhas e Dados', extensions: ['xlsx', 'csv', 'tsv', 'json', 'jsonl', 'sqlite', 'db', 'xml'] },
        { name: 'Documentos e Texto', extensions: ['pdf', 'docx', 'odt', 'rtf', 'txt', 'md', 'html', 'htm'] },
        { name: 'Todos os arquivos', extensions: ['*'] }
      ]
    });
    if (result.canceled || !result.filePaths?.length) {
      return { ok: true, canceled: true, files: [] };
    }
    const files = [];
    for (const fp of result.filePaths) {
      try {
        const st = await fsp.stat(fp);
        if (!st.isFile()) continue;
        const info = getFileConversionInfo(fp);
        files.push({
          path: fp,
          name: path.basename(fp),
          size: st.size,
          ext: info.ext,
          category: info.category,
          label: info.label,
          targets: info.targets,
          defaultTarget: info.defaultTarget
        });
      } catch (_) {}
    }
    return { ok: true, canceled: false, files };
  });

  ipcMain.handle('converter:inspect-paths', async (_event, filePaths = []) => {
    const files = [];
    for (const fp of (Array.isArray(filePaths) ? filePaths : [])) {
      try {
        if (!fp || typeof fp !== 'string' || !fs.existsSync(fp)) continue;
        const st = await fsp.stat(fp);
        if (!st.isFile()) continue;
        const info = getFileConversionInfo(fp);
        files.push({
          path: fp,
          name: path.basename(fp),
          size: st.size,
          ext: info.ext,
          category: info.category,
          label: info.label,
          targets: info.targets,
          defaultTarget: info.defaultTarget
        });
      } catch (_) {}
    }
    return { ok: true, files };
  });

  ipcMain.handle('converter:pick-output-dir', async (event, currentDir) => {
    const result = await dialog.showOpenDialog(windowFor(event.sender), {
      title: 'Escolher pasta de saída das conversões',
      buttonLabel: 'Usar esta pasta',
      defaultPath: currentDir || undefined,
      properties: ['openDirectory', 'createDirectory']
    });
    if (result.canceled || !result.filePaths?.[0]) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('converter:convert', async (_event, payload = {}) => {
    try {
      return await convertFile(payload);
    } catch (err) {
      return { ok: false, error: err.message || 'Erro ao converter arquivo.' };
    }
  });

  ipcMain.handle('converter:inspect-file', async (_event, filePath) => {
    try {
      return await inspectFileMetadata(filePath);
    } catch (err) {
      return { ok: false, error: err.message || 'Erro ao inspecionar arquivo.' };
    }
  });

  ipcMain.handle('converter:reveal-file', async (_event, targetPath) => {
    if (!targetPath || !fs.existsSync(targetPath)) return false;
    try {
      shell.showItemInFolder(targetPath);
      return true;
    } catch (_) {
      return false;
    }
  });

  ipcMain.handle('converter:open-file', async (_event, targetPath) => {
    if (!targetPath || !fs.existsSync(targetPath)) return false;
    try {
      await shell.openPath(targetPath);
      return true;
    } catch (_) {
      return false;
    }
  });
}

module.exports = {
  CONVERSION_MATRIX,
  FORMAT_LABELS,
  getFileConversionInfo,
  convertFile,
  inspectFileMetadata,
  registerFileConverter
};
