"""Prepare page text and visual context for the supplementary study-note batch."""
import hashlib
import json
from pathlib import Path
import pymupdf

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "generated-artifacts/supplementary-inputs"
OUT.mkdir(parents=True, exist_ok=True)
SOURCES = {
    "supp-yeet-session": "Yeet_Session_9_5_1794084931914.pdf",
    "supp-sprague-grundy": "Combinatorial_Game_Theory___Sprague_Grundy_Theorem_1794084931914.pdf",
}
for source_id, filename in SOURCES.items():
    source = ROOT / "artifacts/coursebound/src/assets/supplementary" / filename
    document = pymupdf.open(source)
    pages = []
    for number, page in enumerate(document, 1):
        image = OUT / f"{source_id}-{number}.png"
        page.get_pixmap(matrix=pymupdf.Matrix(1.4, 1.4), alpha=False).save(image)
        pages.append({"number": number, "text": page.get_text(), "image": str(image.relative_to(ROOT))})
    (OUT / f"{source_id}.json").write_text(json.dumps({
        "sourceSha256": hashlib.sha256(source.read_bytes()).hexdigest(),
        "pages": pages,
    }, ensure_ascii=False), encoding="utf-8")
    print(f"{source_id}: {len(pages)} pages prepared")
