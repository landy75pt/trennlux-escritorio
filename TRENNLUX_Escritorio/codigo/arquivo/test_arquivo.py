import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest

import fitz
from PIL import Image, ImageDraw, ImageFont

from arquivo import classify, thumbnail


class ArquivoTest(unittest.TestCase):
    def test_classificacao_fotografia(self):
        c = [{"id": "a", "name": "Cliente Fictício", "birthDate": "1990-03-02"}]
        self.assertEqual(classify("Cliente Fictício, 02.03.1990", c), ("green", "a", "a"))
        self.assertEqual(classify("Cliente Fictício", c)[0], "yellow")
        self.assertEqual(classify("Cliente Fictício", c + c)[2], None)
        self.assertEqual(classify("Entidade diferente", c)[0], "red")
        self.assertTrue(thumbnail(Image.new("RGB", (100, 160))).startswith("data:image/jpeg;base64,"))

    def test_scanner_e_reexecucao(self):
        with tempfile.TemporaryDirectory() as td:
            base = Path(td)
            src, out = base / "scanner", base / "arquivo"
            src.mkdir()
            c = base / "clientes.json"
            c.write_text(json.dumps([{"id": "a", "name": "Cliente Ficticio", "birthDate": "1990-03-02"}]))
            d = fitz.open()
            page = d.new_page()
            page.insert_text((75, 75), "Curriculum Vitae. Cliente Ficticio. Data de nascimento 02.03.1990.")
            portrait = Image.new("RGB", (180, 220), "#dce1ed")
            pen = ImageDraw.Draw(portrait)
            pen.ellipse((50, 35, 130, 120), fill="#cca892")
            pen.ellipse((15, 135, 165, 270), fill="#9facae")
            buf = io.BytesIO()
            portrait.save(buf, "JPEG")
            page.insert_image(fitz.Rect(375, 50, 465, 160), stream=buf.getvalue())
            d.save(src / "original.pdf")
            d.close()
            page = Image.new("RGB", (800, 150), "white")
            draw = ImageDraw.Draw(page)
            try:
                font = ImageFont.truetype("DejaVuSans.ttf", 32)
            except OSError:
                font = ImageFont.load_default()
            draw.text((40, 45), "Cliente Ficticio", fill="black", font=font)
            page.save(src / "scanner.png")
            for f in src.iterdir():
                os.utime(f, (time.time()-60, time.time()-60))
            cmd = [sys.executable, str(Path(__file__).with_name("arquivo.py")),
                   "--entrada", str(src), "--arquivo", str(out), "--clientes", str(c), "--idiomas", "eng"]
            subprocess.run(cmd, check=True)
            manifest = out / "trennlux-arquivo.json"
            first = manifest.read_bytes()
            subprocess.run(cmd, check=True)
            self.assertEqual(first, manifest.read_bytes())
            docs = json.loads(first)["documents"]
            self.assertEqual({r["confidence"] for r in docs}, {"green", "yellow"})
            pdf = next(r for r in docs if r["name"] == "original.pdf")
            self.assertTrue(pdf["photoProposal"].startswith("data:image/jpeg;base64,"))
            for r in docs:
                self.assertEqual((src / r["name"]).read_bytes(), (out / r["relativePath"]).read_bytes())


if __name__ == "__main__":
    unittest.main()
