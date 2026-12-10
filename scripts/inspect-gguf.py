#!/usr/bin/env python3
"""
Leitor somente-leitura de cabeçalho, metadados e tabela de tensores de arquivos GGUF.
Uso:
  python scripts/inspect-gguf.py
  python scripts/inspect-gguf.py "C:\\caminho\\para\\modelo.gguf"
  python scripts/inspect-gguf.py --json "C:\\caminho\\para\\modelo.gguf"
"""

import json
import os
import struct
import sys
from pathlib import Path

GGUF_MAGIC = b"GGUF"

SCALAR_FORMATS = {
    0: ("<B", 1),   # UINT8
    1: ("<b", 1),   # INT8
    2: ("<H", 2),   # UINT16
    3: ("<h", 2),   # INT16
    4: ("<I", 4),   # UINT32
    5: ("<i", 4),   # INT32
    6: ("<f", 4),   # FLOAT32
    7: ("<?", 1),   # BOOL
    10: ("<Q", 8),  # UINT64
    11: ("<q", 8),  # INT64
    12: ("<d", 8),  # FLOAT64
}

GGML_TYPES = {
    0: "F32", 1: "F16", 2: "Q4_0", 3: "Q4_1",
    6: "Q5_0", 7: "Q5_1", 8: "Q8_0", 9: "Q8_1",
    10: "Q2_K", 11: "Q3_K", 12: "Q4_K", 13: "Q5_K", 14: "Q6_K", 15: "Q8_K",
    16: "IQ2_XXS", 17: "IQ2_XS", 18: "IQ3_XXS", 19: "IQ1_S", 20: "IQ4_NL",
    21: "IQ3_S", 22: "IQ2_S", 23: "IQ4_XS", 24: "I8", 25: "I16", 26: "I32",
    27: "I64", 28: "F64", 29: "IQ1_M", 30: "BF16",
}


def read_exact(f, n):
    data = f.read(n)
    if len(data) != n:
        raise EOFError(f"Fim inesperado do arquivo (esperado {n} bytes, lido {len(data)}).")
    return data


def read_string(f):
    (length,) = struct.unpack("<Q", read_exact(f, 8))
    raw = read_exact(f, length)
    return raw.decode("utf-8", errors="replace")


def read_value(f, vtype, max_preview=6):
    if vtype in SCALAR_FORMATS:
        fmt, size = SCALAR_FORMATS[vtype]
        return struct.unpack(fmt, read_exact(f, size))[0]
    if vtype == 8:
        return read_string(f)
    if vtype == 9:
        elem_type, count = struct.unpack("<IQ", read_exact(f, 12))
        if elem_type in SCALAR_FORMATS:
            fmt, size = SCALAR_FORMATS[elem_type]
            if count <= max_preview:
                return [struct.unpack(fmt, read_exact(f, size))[0] for _ in range(count)]
            sample = [struct.unpack(fmt, read_exact(f, size))[0] for _ in range(max_preview)]
            f.seek((count - max_preview) * size, os.SEEK_CUR)
            return {"_array_count": count, "amostra": sample}
        sample = []
        for i in range(count):
            val = read_value(f, elem_type, max_preview=max_preview)
            if i < max_preview:
                sample.append(val)
        if count <= max_preview:
            return sample
        return {"_array_count": count, "amostra": sample}
    raise ValueError(f"Tipo GGUF desconhecido: {vtype}")


def inspect_gguf(file_path, max_tensors=20):
    p = Path(file_path)
    size_bytes = p.stat().st_size
    with p.open("rb") as f:
        magic = read_exact(f, 4)
        if magic != GGUF_MAGIC:
            raise ValueError(f"Arquivo não é GGUF válido (magic={magic!r}).")
        version, tensor_count, kv_count = struct.unpack("<IQQ", read_exact(f, 20))

        metadata = {}
        for _ in range(kv_count):
            key = read_string(f)
            (vtype,) = struct.unpack("<I", read_exact(f, 4))
            metadata[key] = read_value(f, vtype)

        tensors = []
        for idx in range(tensor_count):
            name = read_string(f)
            (n_dims,) = struct.unpack("<I", read_exact(f, 4))
            dims = list(struct.unpack(f"<{n_dims}Q", read_exact(f, 8 * n_dims)))
            ggml_type, offset = struct.unpack("<IQ", read_exact(f, 12))
            if idx < max_tensors:
                tensors.append({
                    "name": name,
                    "dims": dims,
                    "type": GGML_TYPES.get(ggml_type, f"TYPE_{ggml_type}"),
                    "offset": offset,
                })

    return {
        "file": str(p),
        "size_gb": round(size_bytes / (1024 ** 3), 2),
        "gguf_version": version,
        "tensor_count": tensor_count,
        "metadata_count": kv_count,
        "metadata": metadata,
        "sample_tensors": tensors,
    }


def is_gguf_file(p: Path) -> bool:
    try:
        if not p.is_file() or p.stat().st_size < 32:
            return False
        with p.open("rb") as f:
            return f.read(4) == GGUF_MAGIC
    except OSError:
        return False


def discover_local_ggufs():
    found = []
    search_roots = [
        Path(__file__).resolve().parent.parent / "models",
        Path.home() / ".ollama" / "models" / "blobs",
    ]
    for root in search_roots:
        if not root.exists():
            continue
        for item in root.rglob("*"):
            if is_gguf_file(item):
                found.append(item)
    return sorted(found, key=lambda p: p.stat().st_size, reverse=True)


def print_readable(info):
    print("=" * 72)
    print(f"Arquivo     : {info['file']}")
    print(f"Tamanho     : {info['size_gb']} GB")
    print(f"Versão GGUF : v{info['gguf_version']}")
    print(f"Metadados   : {info['metadata_count']} chaves")
    print(f"Tensores    : {info['tensor_count']} matrizes numéricas de pesos")
    print("=" * 72)

    print("\n--- METADADOS LEGÍVEIS ---")
    for k, v in info["metadata"].items():
        if isinstance(v, str) and len(v) > 300:
            print(f"  {k}:")
            for line in v.splitlines()[:25]:
                print(f"    | {line}")
            if len(v.splitlines()) > 25:
                print(f"    | ... ({len(v)} chars no total)")
        elif isinstance(v, dict) and "_array_count" in v:
            print(f"  {k}: [array com {v['_array_count']} itens | amostra: {v['amostra']}]")
        else:
            print(f"  {k}: {v}")

    print(f"\n--- AMOSTRA DE TENSORES (primeiros {len(info['sample_tensors'])} de {info['tensor_count']}) ---")
    for t in info["sample_tensors"]:
        print(f"  {t['name']:42s} shape={str(t['dims']):16s} tipo={t['type']}")
    if info["tensor_count"] > len(info["sample_tensors"]):
        print(f"  ... e mais {info['tensor_count'] - len(info['sample_tensors'])} tensores numéricos binários.")


def main():
    args = sys.argv[1:]
    as_json = False
    if "--json" in args:
        as_json = True
        args.remove("--json")

    if args:
        target = Path(args[0])
        if not target.exists():
            print(f"Erro: arquivo não encontrado: {target}", file=sys.stderr)
            sys.exit(1)
    else:
        candidates = discover_local_ggufs()
        if not candidates:
            print("Nenhum arquivo GGUF encontrado em models/ ou ~/.ollama/models/blobs.")
            print("Passe o caminho manualmente: python scripts/inspect-gguf.py <caminho>")
            sys.exit(1)
        if len(candidates) > 1 and not as_json:
            print("Modelos GGUF encontrados neste PC:")
            for i, c in enumerate(candidates, 1):
                gb = c.stat().st_size / (1024 ** 3)
                print(f"  {i}. {c} ({gb:.2f} GB)")
            print("\nExibindo o primeiro (maior). Para escolher outro, passe o caminho como argumento.\n")
        target = candidates[0]

    info = inspect_gguf(target)
    if as_json:
        print(json.dumps(info, ensure_ascii=False, indent=2))
    else:
        print_readable(info)


if __name__ == "__main__":
    main()
