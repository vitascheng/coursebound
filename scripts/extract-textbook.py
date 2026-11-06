"""Rebuild the bundled, page-addressable textbook corpus from the supplied PDF.

Requires PyMuPDF. Mathematical layout is text-extracted, not semantic LaTeX.
Appendix C answers and end-of-chapter exercise banks are intentionally excluded.
"""
import json
from pathlib import Path
import pymupdf

root = Path(__file__).resolve().parents[1]
pdf = root / "attached_assets/infdesc_v0.7_(1)_1794003518054.pdf"
doc = pymupdf.open(pdf)
toc = doc.get_toc()
sections = [r for r in toc if r[0] >= 2 and 45 <= r[2] < 508]
pages = []
for number in range(45, 508):
    active = [r for r in sections if r[2] <= number]
    section = active[-1][1] if active else "Logical structure"
    if "exercises" in section.lower() or number >= 507:
        continue
    text = doc[number - 1].get_text().strip()
    if not text:
        continue
    pages.append({
        "id": f"tb-p{number}",
        "title": "An Infinite Descent into Pure Mathematics · Clive Newstead · v0.7",
        "section": f"{section} · book p. {number - 14} / PDF p. {number}",
        "text": text,
    })
out = root / "lib/course-content/src/textbook.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(pages, ensure_ascii=False, indent=2) + "\n")
print(f"Indexed {len(pages)} textbook pages; {out.stat().st_size} bytes")
