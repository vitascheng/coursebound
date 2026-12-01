"""Build CourseBound's reporting files without changing the prototype.

Uses the installed Chromium for paginated HTML-to-PDF and Python's standard
library for editable Word templates. Source Markdown remains the editable record.
"""

from __future__ import annotations

import base64
import concurrent.futures
import html
import json
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent
WORKSPACE = ROOT.parents[1]
OUTPUT = ROOT / "files"
TIMES = [30, 60, 50, 55, 120, 70, 75, 75, 80, 70, 50, 75, 60, 30]
PREVIEW = "https://33d004f0-ad94-432e-822a-434f2bc91639-00-249twuu2fveeu.spock.replit.dev/"
CSS = """
@page { size:A4; margin:18mm 17mm 19mm; }
* { box-sizing:border-box; }
html { background:#faf9f5; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
body { margin:0; color:#23332d; font:10.5pt/1.36 'DejaVu Sans',sans-serif; }
h1,h2,h3 { color:#1a6152; break-after:avoid; }
h1 { font:700 27pt/1.12 'DejaVu Serif',serif; margin:0 0 3mm; }
h2 { font:700 20pt/1.2 'DejaVu Serif',serif; margin:4mm 0 4mm; }
h3 { font-size:11.5pt; margin:4mm 0 2mm; }
p { margin:0 0 3mm; orphans:3; widows:3; }
ul { margin:2mm 0 4mm; padding-left:5mm; }
li { margin:0 0 2.3mm; }
strong { font-weight:700; }
a { color:#1a6152; text-decoration:underline; overflow-wrap:anywhere; }
code { font:9pt/1.4 'DejaVu Sans Mono',monospace; overflow-wrap:anywhere; }
table { width:100%; border-collapse:collapse; margin:4mm 0 5mm; table-layout:fixed; font-size:9.2pt; line-height:1.38; }
th { text-align:left; color:#faf9f5; background:#1a6152; font-weight:700; padding:2mm; }
td { padding:2mm; border-bottom:.4pt solid #d8e1da; vertical-align:top; overflow-wrap:anywhere; }
tr { break-inside:avoid; }
tr:nth-child(even) td { background:#eef3ed; }
.prototype-guide th:first-child { width:25%; }
.prototype-guide table:nth-of-type(2) th:first-child { width:17%; }
.compact-report { font-size:10pt; line-height:1.32; }
.compact-report h2 { font-size:18pt; margin:3mm 0; }
.compact-report h3 { margin:3mm 0 1.7mm; }
.compact-report p { margin-bottom:2.5mm; }
.compact-report li { margin-bottom:1.7mm; }
.compact-report table { font-size:9.1pt; line-height:1.3; margin:3mm 0 4mm; }
.compact-report th,.compact-report td { padding:1.6mm; }
.pagebreak { break-before:page; }
.running { display:none; }
.brand { display:none; }
"""


def inline(text: str) -> str:
    text = html.escape(text)
    text = re.sub(r"`([^`]+)`", r"<code>\1</code>", text)
    text = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", text)
    return re.sub(r"https://[^\s<]+", lambda m: f'<a href="{m[0]}">{m[0]}</a>', text)


def markdown_body(text: str) -> str:
    lines = text.splitlines()
    result, paragraph = [], []
    in_list = False

    def flush() -> None:
        if paragraph:
            result.append("<p>" + inline(" ".join(paragraph)) + "</p>")
            paragraph.clear()

    i = 0
    while i < len(lines):
        line = lines[i].strip()
        if not line or not line.startswith("- "):
            if in_list:
                result.append("</ul>")
                in_list = False
        if not line:
            flush()
        elif line == "<!-- pagebreak -->":
            flush()
            result.append('<div class="pagebreak"></div>')
        elif line.startswith("#"):
            flush()
            level = min(3, len(line) - len(line.lstrip("#")))
            result.append(f"<h{level}>" + inline(line[level:].strip()) + f"</h{level}>")
        elif line.startswith("|"):
            flush()
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                cells = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                if not all(re.fullmatch(r":?-+:?", c.replace(" ", "")) for c in cells):
                    rows.append(cells)
                i += 1
            result.append("<table><thead><tr>" + "".join("<th>" + inline(c) + "</th>" for c in rows[0]) + "</tr></thead><tbody>")
            for row in rows[1:]:
                result.append("<tr>" + "".join("<td>" + inline(c) + "</td>" for c in row) + "</tr>")
            result.append("</tbody></table>")
            continue
        elif line.startswith("- "):
            flush()
            if not in_list:
                result.append("<ul>")
                in_list = True
            result.append("<li>" + inline(line[2:]) + "</li>")
        else:
            paragraph.append(line)
        i += 1
    flush()
    if in_list:
        result.append("</ul>")
    return "\n".join(result)


def document_html(title: str, body: str, extra_css: str = "") -> str:
    classes = []
    if "prototype" in title.lower():
        classes.append("prototype-guide")
    if any(name in title.lower() for name in ["production-plan", "prototype-guide", "rehearsal-and-submission"]):
        classes.append("compact-report")
    body_class = " ".join(classes)
    return f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{html.escape(title)}</title><style>{CSS}{extra_css}</style></head><body class="{body_class}"><div class="brand">CourseBound / Final project submission</div>{body}<div class="running">CourseBound · Ray Zhu and Vitas Cheng · Evidence and prototype limits remain as stated</div></body></html>'


def print_pdf(path: Path) -> None:
    chromium = shutil.which("chromium")
    if not chromium:
        raise RuntimeError("Chromium is required for reporting PDF exports.")
    target = path.with_suffix(".pdf")
    with tempfile.TemporaryDirectory(prefix="coursebound-print-") as profile:
        command = [chromium, "--headless", "--no-sandbox", "--disable-gpu",
                   "--disable-dev-shm-usage", "--no-pdf-header-footer",
                   f"--user-data-dir={profile}", f"--print-to-pdf={target}", path.as_uri()]
        result = subprocess.run(command, capture_output=True, text=True, timeout=90)
        if result.returncode or not target.exists() or target.stat().st_size < 5000:
            raise RuntimeError(f"PDF creation failed for {path.name}: {result.stderr[-1000:]}")
    print(f"Created {target.relative_to(WORKSPACE)} ({target.stat().st_size:,} bytes)")


def word_document(path: Path, title: str, paragraphs: list[tuple[str, str]]) -> None:
    def p(text: str, style: str = "Normal") -> str:
        return f'<w:p><w:pPr><w:pStyle w:val="{style}"/></w:pPr><w:r><w:t xml:space="preserve">{escape(text)}</w:t></w:r></w:p>'
    body = p(title, "Title") + "".join(p(text, style) for style, text in paragraphs)
    document = f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>{body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1020" w:right="1020" w:bottom="1020" w:left="1020"/></w:sectPr></w:body></w:document>'
    styles = '''<?xml version="1.0" encoding="UTF-8"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="150" w:line="290" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/><w:color w:val="23332D"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="38"/><w:color w:val="1A6152"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="220" w:after="100"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/><w:color w:val="1A6152"/></w:rPr></w:style></w:styles>'''
    types = '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'
    rels = '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
    docrels = '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for name, content in {"[Content_Types].xml": types, "_rels/.rels": rels,
                              "word/document.xml": document, "word/styles.xml": styles,
                              "word/_rels/document.xml.rels": docrels}.items():
            z.writestr(name, content)


def reflection_documents() -> None:
    text = (ROOT / "reflection-template.md").read_text()
    for name, role in [
        ("Ray Zhu", "Project direction, overall planning and initial prototype."),
        ("Vitas Cheng", "Practical prototype modification and implementation of the project plan."),
    ]:
        paragraphs = [("Normal", "Template — not a completed weekly submission."),
                      ("Normal", f"Member: {name}"), ("Normal", f"Confirmed overall role: {role}")]
        for line in text.splitlines():
            if line.startswith("## Optional starting prompts"):
                break
            if line.startswith("## "):
                paragraphs.append(("Heading1", line[3:]))
            elif line and not line.startswith("#") and not line.startswith("**Template"):
                paragraphs.append(("Normal", line.replace("**", "").lstrip("- ")))
        word_document(OUTPUT / f"{name.replace(' ', '-')}_Weekly-Reflection_Template.docx",
                      "Weekly Individual Reflection", paragraphs)


def promotional_page() -> str:
    screenshot = base64.b64encode((ROOT / "assets/student-workspace.jpg").read_bytes()).decode()
    css = """
@page { margin:14mm; }
body { font-size:10.4pt; }
.brand,.running { display:none; }
.poster-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:8mm; }
.wordmark { color:#1a6152; font:700 20pt 'DejaVu Serif',serif; }
.tag { color:#627568; font-size:9pt; }
.poster-title { font-size:32pt; line-height:1.12; max-width:165mm; margin:0 0 5mm; }
.intro { font-size:12pt; line-height:1.45; max-width:175mm; margin-bottom:6mm; }
.screen { width:100%; height:69mm; object-fit:cover; object-position:top; border:.7pt solid #cfded5; border-radius:3mm; }
.caption { font-size:8.5pt; color:#627568; margin:2mm 0 6mm; }
.values { display:grid; grid-template-columns:repeat(3,1fr); gap:6mm; margin-bottom:6mm; }
.values h3 { font-size:11.6pt; margin:0 0 2mm; }
.values p { font-size:9.6pt; line-height:1.45; }
.boundary { padding:4mm; background:#e8f0e9; color:#244e3f; margin:0 0 5mm; }
.access { padding-top:4mm; border-top:.7pt solid #cfded5; }
.credit { margin-top:3mm; color:#627568; font-size:8.5pt; }
"""
    body = f'''<div class="poster-head"><div class="wordmark">CourseBound</div><div class="tag">A functional coursework prototype</div></div>
<h1 class="poster-title">Helping students be heard—not just answered.</h1>
<p class="intro">An AI-supported interaction platform for students and teachers. Explore questions privately, choose what to share and help teachers understand what might otherwise stay unspoken.</p>
<img class="screen" src="data:image/jpeg;base64,{screenshot}" alt="Actual signed-out CourseBound reasoning workspace; no private messages.">
<p class="caption">Actual MATH 128 prototype · signed-out workspace · no private learner conversations shown</p>
<div class="values"><section><h3>Start privately</h3><p>Explore confusion and clarify a question before deciding whether to approach an instructor.</p></section><section><h3>Share by choice</h3><p>Post to Class Q&amp;A or opt future exchanges into teaching insights. Saving a private topic is not sharing.</p></section><section><h3>Help teachers respond</h3><p>Explicit posts and paraphrased insights can support human responses, not access to private chat histories.</p></section></div>
<p class="boundary"><strong>Student choice comes first.</strong> AI can misread intent. Shared evidence is partial, not the whole class. Online prompts reach an external AI service.</p>
<div class="access"><strong>Explore the prototype with the team.</strong><p>See the accompanying Prototype Guide for the current development preview and access requirements. No public production URL is currently available.</p></div>
<p class="credit">Ray Zhu · Vitas Cheng | Intended across course subjects; current demo: MATH 128. Other courses need adaptation and validation. No proven communication or learning-gain claim.</p>'''
    return document_html("CourseBound — Product Overview", body, css)


def speaker_documents(source_only: bool = False) -> Path | None:
    path = WORKSPACE / "artifacts/coursebound-presentation/src/data/slides-manifest.json"
    if not path.exists():
        return None
    manifest = json.loads(path.read_text())
    if len(manifest) != 14 or any(not slide.get("speakerNotes", "").strip() for slide in manifest):
        return None
    lines = ["# CourseBound", "## English Speaker Script", "",
             "One slide per cue sheet. Timing targets total 15 minutes, including the two-minute demonstration. Rehearse aloud; budgets are not measured speaking times.", "",
             "**Demo safeguard:** Only the sample question and the read-only preview records are fictional; the interface and course sources are real. Narrate the output actually shown. Live replies can differ or report insufficient evidence.", ""]
    paragraphs = [("Normal", "15-minute timing plan, including a 2-minute demonstration. Rehearse aloud; timings are targets."),
                  ("Normal", "Demo safeguard: Only the sample question and the read-only preview records are fictional; the interface and course sources are real. Narrate the output actually shown. Live replies can differ or report insufficient evidence.")]
    elapsed = 0
    for i, slide in enumerate(sorted(manifest, key=lambda x: x["position"])):
        start, elapsed = elapsed, elapsed + TIMES[i]
        timing = f"{start//60}:{start%60:02d}–{elapsed//60}:{elapsed%60:02d} | target {TIMES[i]} seconds"
        if i:
            lines += ["<!-- pagebreak -->", ""]
        lines += [f"### {i+1}. {slide['title']}", f"**{timing}**", "", slide["speakerNotes"], ""]
        paragraphs += [("Heading1", f"{i+1}. {slide['title']}"), ("Normal", timing)]
        paragraphs += [("Normal", line.lstrip("- ")) for line in slide["speakerNotes"].splitlines() if line.strip()]
    (ROOT / "speaker-script.md").write_text("\n".join(lines))
    if not source_only:
        word_document(OUTPUT / "CourseBound_English-Speaker-Script.docx", "CourseBound — English Speaker Script", paragraphs)
    target = OUTPUT / "CourseBound_English-Speaker-Script.html"
    target.write_text(document_html("CourseBound — English Speaker Script", markdown_body("\n".join(lines))))
    return target


def main(source_only: bool = False) -> None:
    OUTPUT.mkdir(exist_ok=True)
    jobs = []
    for source, filename in [
        ("production-plan.md", "CourseBound_Production-Plan"),
        ("prototype-guide.md", "CourseBound_Prototype-Guide"),
        ("reflection-template.md", "CourseBound_Weekly-Reflection-Template"),
        ("rehearsal-and-submission.md", "CourseBound_Rehearsal-and-Submission"),
        ("evidence-index.md", "CourseBound_Evidence-Index"),
    ]:
        target = OUTPUT / f"{filename}.html"
        target.write_text(document_html(filename.replace("_", " "), markdown_body((ROOT / source).read_text())))
        jobs.append(target)
    promotional = OUTPUT / "CourseBound_Product-Overview.html"
    promotional.write_text(promotional_page())
    jobs.append(promotional)
    if not source_only:
        reflection_documents()
    notes = speaker_documents(source_only=source_only)
    if notes:
        jobs.append(notes)
    else:
        print("Speaker script pending the slide manifest; run --notes-only after the deck is ready.")
    if source_only:
        print("Updated reporting text/HTML sources only; existing PDF, PPTX, Word and ZIP downloads were not refreshed.")
    else:
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
            list(executor.map(print_pdf, jobs))


if __name__ == "__main__":
    import sys
    if "--notes-only" in sys.argv:
        OUTPUT.mkdir(exist_ok=True)
        notes = speaker_documents()
        if not notes:
            raise SystemExit("The approved 14-slide speaker notes are not ready.")
        print_pdf(notes)
    elif "--sources-only" in sys.argv:
        main(source_only=True)
    else:
        main()
