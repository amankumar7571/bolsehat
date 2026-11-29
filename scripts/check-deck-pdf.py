#!/usr/bin/env python3
"""Guard the pitch deck PDF against silent clipping and source drift.

The slides use fixed-height CSS with ``overflow: hidden`` — a longer
edit can be clipped without any build error (slide 4 was clipped this
way once). This check extracts the text of the committed PDF and
asserts the key claims are present and the footer is on all 8 pages.

It also pins the symptom count: slide 8 once said "29-symptom" while
the code understood 30 (and slide 4 said 30), and this check could not
see it because source and PDF agreed with each other — both wrong. The
count is now read from the parsers themselves (SYMPTOMS in
parseHindi.js, SYMPTOMS_EN in parseEnglish.js) and the PDF + the deck
source must state that exact number, no other.

Needs ``pdftotext`` and ``pdfinfo`` (poppler-utils — installed by the
CI test-lint job; on a local machine, ``sudo apt-get install -y
poppler-utils``). Not preinstalled on the GitHub runner image.

Usage: python3 scripts/check-deck-pdf.py
"""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PDF = ROOT / "bolsehat-pitch-deck.pdf"

# Phrases that must survive in the PDF, in the exact honest wording.
# (Hyphens are stripped before comparing: pdftotext drops the soft
# hyphen at a line break, so "voice-confirmed" extracts as
# "voiceconfirmed".)
REQUIRED = [
    "Prototype — not a medical device",
    "no tracking of your logged health data",
    "the app computes the weekly voice-initiated share",
    "acknowledged on the elder",
    "cannot attribute the tap",
    "opens in the share sheet (or copies, ready to paste)",
    "reaches the family in minutes",
    "Health data stays on-device",
]


def normalize(text: str) -> str:
    text = text.replace("-", "")
    return re.sub(r"\s+", " ", text)


def symptom_count(path: str, const: str) -> int | None:
    """Count the symptom entries in a parser's SYMPTOMS array.

    Scoped to the array block (``export const SYMPTOMS = [...]``) — a
    whole-file ``key:`` count is wrong, other objects use ``key:`` too.
    Returns None when the array cannot be found.
    """
    src = (ROOT / path).read_text(encoding="utf-8")
    block = re.search(rf"export const {const} = \[(.*?)\n\]", src, re.S)
    if not block:
        return None
    return len(re.findall(r"\bkey\s*:", block.group(1)))


def main() -> int:
    if not PDF.exists():
        print(f"FAIL: {PDF} does not exist — regenerate it from deck-source.html")
        return 1
    # The deck must state the symptom count the parsers actually have.
    # Both parsers must agree with each other first — a drift between
    # Hindi and English is a bug in itself.
    n_hi = symptom_count("src/lib/parseHindi.js", "SYMPTOMS")
    n_en = symptom_count("src/lib/parseEnglish.js", "SYMPTOMS_EN")
    if n_hi is None or n_en is None:
        print("FAIL: could not find the SYMPTOMS array in the parsers")
        return 1
    if n_hi != n_en:
        print(f"FAIL: Hindi parser has {n_hi} symptoms, English has {n_en} — they must match")
        return 1
    html = (ROOT / "deck-source.html").read_text(encoding="utf-8")
    if f"{n_hi}-symptom" not in html:
        print(f"FAIL: deck-source.html does not state the true count ({n_hi}-symptom)")
        return 1
    pages = subprocess.run(
        ["pdfinfo", str(PDF)], capture_output=True, text=True, check=True
    ).stdout
    match = re.search(r"^Pages:\s+(\d+)", pages, re.M)
    if not match or int(match.group(1)) != 8:
        print(f"FAIL: expected 8 pages, pdfinfo says: {match.group(0) if match else 'unknown'}")
        return 1
    text = subprocess.run(
        ["pdftotext", str(PDF), "-"], capture_output=True, text=True, check=True
    ).stdout
    flat = normalize(text)
    failed = False
    for phrase in REQUIRED:
        if normalize(phrase) not in flat:
            print(f"FAIL: phrase missing from the PDF: {phrase!r}")
            failed = True
    footer_count = flat.count(normalize("Prototype — not a medical device"))
    if footer_count != 8:
        print(f"FAIL: prototype footer found on {footer_count} pages, expected 8")
        failed = True
    # Every "<number>-symptom" in the PDF must be the true count — a stale
    # "29-symptom" on any slide fails, even if "30-symptom" is also there.
    stated = sorted({int(x) for x in re.findall(r"(\d+)symptom", flat)})
    if stated != [n_hi]:
        print(f"FAIL: PDF states symptom count(s) {stated}, parsers have {n_hi}")
        failed = True
    if failed:
        print("Regenerate with: weasyprint deck-source.html bolsehat-pitch-deck.pdf")
        return 1
    print(f"OK: deck PDF has 8 pages, {len(REQUIRED)} required phrases, footer on all 8, symptom count {n_hi}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
