#!/usr/bin/env python3
"""Render cover via html2poster.js, merge with body, output final exec summary PDF."""
import subprocess, os
from pypdf import PdfReader, PdfWriter

SKILL = "/home/z/my-project/skills/pdf"
COVER_HTML = "/home/z/my-project/scripts/exec_cover.html"
COVER_PDF = "/home/z/my-project/scripts/exec_cover.pdf"
BODY_PDF = "/home/z/my-project/scripts/exec_body.pdf"
OUT = "/home/z/my-project/download/MAITERYA_Executive_Summary.pdf"

A4_W, A4_H = 595.28, 841.89

subprocess.run(["node", f"{SKILL}/scripts/html2poster.js", COVER_HTML,
                "--output", COVER_PDF, "--width", "794px"], check=True)

def normalize(page):
    box = page.mediabox
    w, h = float(box.width), float(box.height)
    if abs(w - A4_W) > 0.3 or abs(h - A4_H) > 0.3:
        page.scale_to(A4_W, A4_H)
        page.mediabox.lower_left = (0, 0)
        page.mediabox.upper_right = (A4_W, A4_H)
    return page

writer = PdfWriter()
writer.add_page(normalize(PdfReader(COVER_PDF).pages[0]))
for p in PdfReader(BODY_PDF).pages:
    writer.add_page(normalize(p))
writer.add_metadata({"/Title": "MAITERYA Web Platform — Executive Summary",
                     "/Author": "Z.ai", "/Creator": "Z.ai",
                     "/Subject": "Pre-development documentation package executive summary"})
os.makedirs("/home/z/my-project/download", exist_ok=True)
with open(OUT, "wb") as f:
    writer.write(f)
print("final:", OUT, os.path.getsize(OUT), "bytes,", len(writer.pages), "pages")
