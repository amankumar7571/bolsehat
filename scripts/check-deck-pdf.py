#!/usr/bin/env python3
"""Guard the pitch deck PDF against silent clipping and source drift.

The slides use fixed-height CSS with ``overflow: hidden`` — a longer
edit can be clipped without any build error (slide 4 was clipped this
way once). This check extracts the text of the committed PDF and
asserts the key claims are present and the footer is on all 8 pages.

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
    "the app computes the weekly voice-confirmed share",
    "acknowledged on the elder",
    "cannot attribute the tap",
    "opens in the share sheet (or copies, ready to paste)",
    "reaches the family in minutes",
    "Health data stays on-device",
]


def normalize(text: str) -> str:
    text = text.replace("-", "")
    return re.sub(r"\s+", " ", text)


def main() -> int:
    if not PDF.exists():
        print(f"FAIL: {PDF} does not exist — regenerate it from deck-source.html")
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
    if failed:
        print("Regenerate with: weasyprint deck-source.html bolsehat-pitch-deck.pdf")
        return 1
    print(f"OK: deck PDF has 8 pages, {len(REQUIRED)} required phrases, footer on all 8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
