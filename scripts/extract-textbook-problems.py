"""Extract exact exercise boxes and chapter-end banks, separately from tutor retrieval.

The PDF uses a brown vertical rule for exercise boxes. Following that rule rather
than prose mentions of "Exercise" avoids turning citations into fake questions.
Appendix C is matched by exact exercise number, never by approximate similarity.
"""
import json
import re
from pathlib import Path
import pymupdf

root = Path(__file__).resolve().parents[1]
doc = pymupdf.open(root / "attached_assets/infdesc_v0.7_(1)_1794003518054.pdf")
toc = doc.get_toc()
image_dir = root / ".local/textbook-problems/images"
image_dir.mkdir(parents=True, exist_ok=True)


def image(number, rect, key):
    name = f"{key}-{number}.png"
    doc[number - 1].get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5), clip=rect).save(image_dir / name)
    return str((image_dir / name).relative_to(root))


def clean(text):
    lines = text.strip().splitlines()
    # Only outer page counters are removable. A standalone digit inside a
    # fraction or matrix is mathematical content, never a running page number.
    if lines and lines[0].strip().isdigit():
        lines.pop(0)
    if lines and lines[-1].strip().isdigit():
        lines.pop()
    return "\n".join(line for line in lines if not re.match(r"^(Chapter|Section|Appendix) [0-9A-Z].*\.", line)).strip()


items = {}
last_box = None
for number in range(15, 533):
    page = doc[number - 1]
    boxes = []
    for drawing in page.get_drawings():
        color, rect = drawing["color"], drawing["rect"]
        if color and all(abs(a - b) < .01 for a, b in zip(color, (.8, .6, .4))) and rect.width < 1 and rect.x0 > 0:
            boxes.append(rect)
    for rect in sorted(boxes, key=lambda r: r.y0):
        text = page.get_text(clip=pymupdf.Rect(20, rect.y0 - 1, page.rect.width - 30, rect.y1 + 1)).strip()
        match = re.match(r"[^A-Za-z]*Exercise ([0-9AB]+(?:\.[0-9]+){1,2})\b", text)
        if match:
            key = match[1]
            active = [r for r in toc if r[2] <= number and r[0] >= 2]
            section = active[-1][1].split()[0] if active else "0"
            items[key] = {"number": key, "sectionId": section, "rawText": text, "sourcePages": [number],
                          "images": [image(number, pymupdf.Rect(20, rect.y0 - 2, page.rect.width - 30, rect.y1 + 2), key)]}
            last_box = key
        elif not re.match(r"[^A-Za-z]*Discussion\b", text) and last_box and items[last_box]["sourcePages"][-1] == number - 1:
            items[last_box]["rawText"] += "\n" + text
            items[last_box]["sourcePages"].append(number)
            items[last_box]["images"].append(image(number, pymupdf.Rect(20, rect.y0 - 2, page.rect.width - 30, rect.y1 + 2), last_box))
        else:
            last_box = None

# Chapter-end questions are not boxed. Keep multi-page questions and shared
# instructions such as True/False and Always/Sometimes/Never.
for index, row in enumerate(toc):
    if not re.match(r"\d+\.E ", row[1]):
        continue
    end = toc[index + 1][2]
    lines = []
    for n in range(row[2], end):
        for line in clean(doc[n - 1].get_text()).splitlines():
            lines.append((n, line))
    text = "\n".join(line for _, line in lines)
    matches = list(re.finditer(r"^(\d+\.E\.\d+)\.\s*", text, re.M))
    instructions = []
    for instruction in re.finditer(r"In Questions (\d+\.E\.\d+) to (\d+\.E\.\d+),([\s\S]*?)(?=^\d+\.E\.\d+\.\s)", text, re.M):
        instructions.append((int(instruction[1].split(".")[-1]), int(instruction[2].split(".")[-1]), instruction[0].strip()))
    offsets, cursor = [], 0
    for n, line in lines:
        offsets.append((cursor, n))
        cursor += len(line) + 1
    for i, match in enumerate(matches):
        stop = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        body = text[match.end():stop].strip()
        # A group's instructions precede the next question, not the previous one.
        body = re.split(r"\n(?:In Questions |True[–-]False questions|Always[–-]Sometimes[–-]Never questions)", body)[0].strip()
        num = int(match[1].split(".")[-1])
        shared = next((s for a, b, s in instructions if a <= num <= b), "")
        source_pages = sorted({n for off, n in offsets if match.start() <= off < stop})
        if not source_pages:
            source_pages = [row[2]]
        items[match[1]] = {"number": match[1], "sectionId": row[1].split()[0],
                             "rawText": (shared + "\n\n" + match[1] + ". " + body).strip(),
                             "sourcePages": source_pages, "images": []}
        for n in source_pages:
            page = doc[n - 1]
            # A question number can sit midway down a truth table rather than
            # above it. A full page preserves column headers/side-by-side tables.
            items[match[1]]["images"].append(image(n, pymupdf.Rect(22, 40, page.rect.width - 22, 672), match[1]))

# Exact-number published hints and solutions; blank appendix headings do not
# imply that a solution exists.
answer_text = ""
offsets = []
for n in range(534, 555):
    offsets.append((len(answer_text), n))
    answer_text += clean(doc[n - 1].get_text()) + "\n"
answers = list(re.finditer(r"^(Hint for|Solution to) Exercise ([0-9AB]+(?:\.[0-9E]+){1,2})\s*\n", answer_text, re.M))
for i, match in enumerate(answers):
    stop = answers[i + 1].start() if i + 1 < len(answers) else len(answer_text)
    body = answer_text[match.end():stop].strip()
    body = re.sub(r"\nSection [0-9AB]+\.\d+\s*", "\n", body).strip()
    key = match[2]
    if key not in items:
        continue
    field = "publishedSolution" if match[1] == "Solution to" else "publishedHint"
    items[key][field] = body
    start_page = max((n for off, n in offsets if off <= match.start()), default=534)
    items[key].setdefault("answerPages", [])
    items[key]["answerPages"] = sorted(set(items[key]["answerPages"] + [start_page] + [n for off, n in offsets if match.start() < off < stop]))

ordered = list(items.values())
out = root / ".local/textbook-problems/raw.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(ordered, ensure_ascii=False, indent=2) + "\n")
context = {}
for row in toc:
    match = re.match(r"([0-9AB]+)(?:\.\d+)? ", row[1])
    if match and 15 <= row[2] < 533 and "exercises" not in row[1].lower():
        context.setdefault(match[1], []).append({"section": row[1], "page": row[2], "text": clean(doc[row[2] - 1].get_text())})
(out.parent / "teaching-context.json").write_text(json.dumps(context, ensure_ascii=False, indent=1) + "\n")
print(f"Extracted {len(ordered)} exercises: {sum('.E.' in p['number'] for p in ordered)} chapter-end; "
      f"{sum('publishedSolution' in p for p in ordered)} published solutions; "
      f"{sum('publishedHint' in p for p in ordered)} published hints.")
