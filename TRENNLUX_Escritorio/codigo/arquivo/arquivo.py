"""TRENNLUX — arquivo local de documentos digitalizados."""
import argparse
import base64
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unicodedata
from datetime import date
from pathlib import Path

import fitz
from PIL import Image, ImageOps


SUPPORTED = {".pdf", ".png", ".jpeg", ".jpg", ".tif", ".tiff"}
SCHEMA = "trennlux.arquivo.v1"
MAX_PAGES = 8
BADGE = "DOCUMENTOS POR IDENTIFICAR"


def norm(value):
    value = unicodedata.normalize("NFKD", str(value))
    return " ".join(re.findall(r"[a-z0-9]+", value.encode("ascii", "ignore").decode().lower()))


def classify(text, clients):
    words = " " + norm(text) + " "
    candidates = []
    for c in clients:
        name = norm(c["name"])
        if len(name.split()) < 2 or " " + name + " " not in words:
            continue
        birth = c.get("birthDate") or c.get("dob")
        corroborated = False
        if birth:
            try:
                day = date.fromisoformat(birth)
                corroborated = any(" " + norm(s) + " " in words for s in
                                   (day.isoformat(), day.strftime("%d.%m.%Y"), day.strftime("%d/%m/%Y")))
            except (TypeError, ValueError):
                pass
        candidates.append((str(c["id"]), corroborated))
    if len(candidates) == 1:
        cid, verified = candidates[0]
        return ("green", cid, cid) if verified else ("yellow", None, cid)
    return ("yellow" if candidates else "red", None, None)


def ocr(image, engine, languages):
    data = io.BytesIO()
    image.convert("RGB").save(data, "PNG")
    result = subprocess.run([engine, "stdin", "stdout", "-l", languages],
                            input=data.getvalue(), capture_output=True, timeout=100, check=True)
    return result.stdout.decode("utf-8", "replace")


def thumbnail(image):
    image = ImageOps.exif_transpose(image).convert("RGB")
    image.thumbnail((320, 400))
    out = io.BytesIO()
    image.save(out, "JPEG", quality=83)
    return "data:image/jpeg;base64," + base64.b64encode(out.getvalue()).decode("ascii")


def face_portrait(image):
    """Local detector only locates a single face; it does not compare people."""
    try:
        import cv2
        import numpy as np
    except ImportError:
        return None
    reduced = image.convert("RGB")
    reduced.thumbnail((1400, 1400))
    detector = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    faces = detector.detectMultiScale(cv2.cvtColor(np.asarray(reduced), cv2.COLOR_RGB2GRAY),
                                      scaleFactor=1.12, minNeighbors=6, minSize=(32, 32))
    if len(faces) != 1:
        return None
    x, y, w, h = map(int, faces[0])
    return thumbnail(reduced.crop((max(0, x-w//3), max(0, y-h//2),
                                  min(reduced.width, x+w+w//3), min(reduced.height, y+h+h//2))))


def embedded_portrait(pdf, page, text):
    # On a named CV, suggest a single portrait-format inset for human review.
    # The size constraints exclude page scans, headers, icons and tiny signatures.
    if not any(term in norm(text) for term in ("curriculum vitae", "lebenslauf", "curriculo")):
        return None
    candidates = []
    for item in page.get_image_info(xrefs=True):
        box = fitz.Rect(item["bbox"])
        coverage = box.get_area() / max(1, page.rect.get_area())
        width, height = item["width"], item["height"]
        if (item["xref"] and width >= 100 and height >= 140 and .52 <= width / height <= .96
                and .01 <= coverage <= .27 and box.y0 < page.rect.height * .55):
            candidates.append(item["xref"])
    if len(candidates) == 1:
        obj = pdf.extract_image(candidates[0])
        if obj and obj.get("image"):
            with Image.open(io.BytesIO(obj["image"])) as image:
                if image.width * image.height <= 16000000:
                    return thumbnail(image)
    return None


def inspect_file(path, extension, engine, languages):
    chunks, photo, truncated = [], None, False
    if extension == ".pdf":
        with fitz.open(path) as pdf:
            if pdf.needs_pass:
                raise ValueError("PDF protegido por palavra-passe")
            truncated = len(pdf) > MAX_PAGES
            for idx, page in enumerate(pdf):
                if idx >= MAX_PAGES:
                    break
                text = page.get_text().strip()
                scan = len(text) < 60
                if scan or (idx == 0 and not photo):
                    scale = min(2.5, 2400 / max(1, page.rect.width, page.rect.height))
                    pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), colorspace=fitz.csRGB, alpha=False)
                    image = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
                    if scan:
                        text += "\n" + ocr(image, engine, languages)
                    if not photo:
                        photo = face_portrait(image)
                if not photo:
                    photo = embedded_portrait(pdf, page, text)
                chunks.append(text)
    else:
        with Image.open(path) as image:
            truncated = image.n_frames > MAX_PAGES
            for idx in range(min(image.n_frames, MAX_PAGES)):
                image.seek(idx)
                if image.width * image.height > 40000000:
                    raise ValueError("imagem demasiado grande")
                page = ImageOps.exif_transpose(image)
                page.thumbnail((2600, 2600))
                chunks.append(ocr(page, engine, languages))
                if not photo:
                    photo = face_portrait(page)
    return "\n".join(chunks), photo, truncated


def write_json(path, data):
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, encoding="utf8", delete=False) as f:
        tmp = Path(f.name)
        try:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
            f.flush()
            os.fsync(f.fileno())
        except BaseException:
            tmp.unlink(missing_ok=True)
            raise
    try:
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def digest(path):
    with path.open("rb") as f:
        h = hashlib.sha256()
        for chunk in iter(lambda: f.read(1024*1024), b""):
            h.update(chunk)
        return h.hexdigest()


def process(path, root, clients, known, engine, languages):
    before = path.stat()
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td) / ("entrada" + path.suffix.lower())
        shutil.copyfile(path, tmp)
        after = path.stat()
        if (before.st_size, before.st_mtime_ns) != (after.st_size, after.st_mtime_ns):
            raise ValueError("o scanner ainda está a escrever")
        key = digest(tmp)
        if key in known:
            return
        issue = ""
        try:
            text, photo, truncated = inspect_file(tmp, path.suffix.lower(), engine, languages)
            grade, client, suggested = classify(text, clients)
            if truncated:
                issue = "Apenas as primeiras oito páginas foram analisadas"
                if grade == "green":
                    grade, client = "yellow", None
        except (OSError, ValueError, RuntimeError, subprocess.SubprocessError, Image.DecompressionBombError) as err:
            grade, client, suggested, photo = "red", None, None, None
            issue = str(err).splitlines()[0][:150]
        folder = root / ("Clientes/" + hashlib.sha256(client.encode()).hexdigest() if client else BADGE)
        folder.mkdir(parents=True, exist_ok=True)
        dest = folder / (key + path.suffix.lower())
        if dest.exists():
            if digest(dest) != key:
                raise ValueError("a cópia existente não corresponde ao conteúdo original")
        else:
            with tempfile.NamedTemporaryFile(dir=folder, suffix=".parcial", delete=False) as pending:
                partial = Path(pending.name)
                try:
                    with tmp.open("rb") as src:
                        shutil.copyfileobj(src, pending)
                    pending.flush()
                    os.fsync(pending.fileno())
                except BaseException:
                    pending.close()
                    partial.unlink(missing_ok=True)
                    raise
            try:
                if digest(partial) != key:
                    raise ValueError("falhou a verificação da cópia")
                os.replace(partial, dest)
            finally:
                partial.unlink(missing_ok=True)
        return dict(id=key, name=path.name, relativePath=dest.relative_to(root).as_posix(),
                    confidence=grade, clientId=client, suggestedClientId=suggested,
                    photoProposal=photo if suggested else None, reviewNote=issue)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("entrada", "arquivo", "clientes"):
        parser.add_argument("--"+flag, type=Path, required=True)
    parser.add_argument("--tesseract", default="tesseract")
    parser.add_argument("--idiomas", default="deu+por+eng")
    args = parser.parse_args()
    src, root = args.entrada.resolve(), args.arquivo.resolve()
    if src == root or src in root.parents or root in src.parents or not src.is_dir():
        parser.error("escolhe duas pastas separadas e uma pasta de entrada existente")
    engine = shutil.which(args.tesseract)
    if not engine:
        parser.error("instala o Tesseract OCR ou indica o caminho com --tesseract")
    langs = subprocess.run([engine, "--list-langs"], check=True, capture_output=True, text=True)
    if set(args.idiomas.split("+")) - set(langs.stdout.splitlines()):
        parser.error("instala os idiomas de OCR selecionados ou ajusta --idiomas")
    clients = json.loads(args.clientes.read_text(encoding="utf-8-sig"))
    if isinstance(clients, dict):
        clients = clients["clients"]
    if not isinstance(clients, list) or any(not c.get("name") or not c.get("id") for c in clients):
        parser.error("o JSON de clientes deve conter id e name em cada registo")
    root.mkdir(parents=True, exist_ok=True)
    manifest = root / "trennlux-arquivo.json"
    lock = root / ".trennlux-em-processamento"
    try:
        lock.touch(exist_ok=False)
    except FileExistsError:
        parser.error("há um processamento em curso ou um bloqueio de uma execução interrompida")
    try:
        data = json.loads(manifest.read_text(encoding="utf8")) if manifest.exists() else dict(schema=SCHEMA, documents=[])
        if data["schema"] != SCHEMA:
            raise ValueError("versão do índice desconhecida")
        known = {r["id"] for r in data["documents"]}
        errors, pending_count = 0, 0
        for path in sorted(src.rglob("*")):
            if not path.is_file() or path.is_symlink() or not path.resolve().is_relative_to(src) or path.suffix.lower() not in SUPPORTED:
                continue
            if time.time() - path.stat().st_mtime < 10:
                continue
            try:
                if digest(path) in known:
                    continue
                doc = process(path, root, clients, known, engine, args.idiomas)
                if doc:
                    data["documents"].append(doc)
                    known.add(doc["id"])
                    pending_count += 1
                    if pending_count >= 50:
                        write_json(manifest, data)
                        pending_count = 0
            except (OSError, ValueError) as err:
                errors += 1
                print(path.name, str(err), file=sys.stderr)
        if pending_count or not manifest.exists():
            write_json(manifest, data)
        print(f"Documentos no índice: {len(known)}. Erros de cópia: {errors}.")
        return bool(errors)
    finally:
        lock.unlink()


if __name__ == "__main__":
    sys.exit(main())
