"""Rebuild the bundled lecture-slide corpus from the user-supplied class slide PDFs.

Requires PyMuPDF. One entry per slide page. Logistics-only slides (homework
reminders, exam scheduling, announcements) are skipped so retrieval stays on
mathematics. Mathematical layout is text-extracted, not semantic LaTeX.
"""
import json
import re
from pathlib import Path
import pymupdf

root = Path(__file__).resolve().parents[1]
files = sorted(root.glob("attached_assets/Slides*_nopause_*.pdf"),
               key=lambda p: int(re.match(r"Slides(\d+)", p.name).group(1)))
LOGISTICS = re.compile(r"^(news and notes|notes before we start|some reminders|announcements|reminders)", re.I)
# Deck titles verified against each title slide; the two slide styles don't parse uniformly.
TITLES = {
    1: "Statements, Domains, and Proof",
    2: "Logic, Quantifiers, and Proof Strategy",
    3: "A Deeper Dive into Logic",
    4: "Quantifiers at Work: Bounds, SAT, and Sets",
    5: "Sets, Operations, and Set Proofs",
    6: "Functions, Images, and Preimages",
    7: "Spending Some More Time with Functions",
    8: "Injections, Surjections, and Bijections",
    9: "More on *jections",
    10: "Funky Functions",
    11: "Induction",
    13: "Recurrences and Induction",
    14: "Induction: Smaller Problems",
    15: "Strong Induction and Relations",
    16: "Relations and Equivalence Relations",
    17: "Order, Divisibility, and Euclid",
    18: "Euclid and Bézout",
    19: "All Integer Solutions",
    20: "Why Factorization Is Unique",
    21: "Modular Arithmetic",
    22: "Fermat's Little Theorem",
    23: "Public-Key Encryption with RSA",
    25: "Finite Sets and the Pigeonhole Principle",
    26: "Finite Sets and Counting",
    27: "Permutations and Combinations",
    28: "Clever Counting, Pascal's Triangle, and the Binomial Theorem",
}
pages = []
for pdf in files:
    cls = int(re.match(r"Slides(\d+)", pdf.name).group(1))
    doc = pymupdf.open(pdf)
    title = TITLES[cls]
    total = doc.page_count
    for i in range(total):
        text = doc[i].get_text().strip()
        if not text:
            continue
        # Drop slide counters like "3 / 13" or "1/7" and bare page numbers.
        text = re.sub(r"\n?\b\d+\s*/\s*\d+\s*$", "", text).strip()
        text = re.sub(r"\n\d+\s*$", "", text).strip()
        # Kuszmaul/Mackey decks print the slide number and a stray "/" before the heading.
        text = re.sub(r"^(?:(?:\d+|/)\s*\n)+", "", text).strip()
        heading = next((l.strip() for l in text.splitlines() if l.strip() and not re.fullmatch(r"[\d\s/]+", l.strip())), "")
        prev = pages[-1] if pages and pages[-1]["id"].startswith(f"s{cls}-") else None
        if prev and (prev["text"] == text or (prev["section"].endswith(heading[:80]) and text.startswith(prev["text"][:60]))):
            pages.pop()  # incremental reveal: keep only the fully revealed slide
        if i > 0 and LOGISTICS.match(heading):
            continue
        if len(text) < 40:
            continue
        pages.append({
            "id": f"s{cls}-p{i + 1}",
            "title": f"Class {cls}: {title} · 21-128/15-151 lecture slides",
            "section": f"Class {cls} · slide {i + 1} of {total} · {heading[:80]}",
            "text": text,
        })
out = root / "lib/course-content/src/slides.json"
out.write_text(json.dumps(pages, ensure_ascii=False, indent=2) + "\n")
print(f"Indexed {len(pages)} slides from {len(files)} decks; {out.stat().st_size} bytes")
