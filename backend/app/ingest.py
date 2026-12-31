"""Turn a PDF or Word file into chunks of text that remember their page number."""
import re
from collections import Counter
from pathlib import Path
from threading import Lock

import pymupdf

# PyMuPDF can crash if two requests use it at the same time.
_pdf_lock = Lock()

# The embedding model reads at most 512 tokens, which is roughly 350 English words.
# Longer chunks would have their ends silently ignored by search.
CHUNK_WORDS = 300
OVERLAP_WORDS = 50
MIN_WORDS = 40

# Without this flag, "fi" and "fl" can come out as a single unusual character that search doesn't match.
TEXT_FLAGS = pymupdf.TEXTFLAGS_TEXT & ~pymupdf.TEXT_PRESERVE_LIGATURES


class UnreadablePdf(Exception):
    """The message is shown to the person who uploaded the file."""


def to_pdf(data: bytes) -> bytes:
    """Word files become PDFs, so every answer can point to a page. Anything else is returned as it is."""
    if not data.startswith(b"PK"):
        return data
    try:
        with _pdf_lock, pymupdf.open(stream=data, filetype="docx") as doc:
            doc.layout(rect=pymupdf.paper_rect("a4"), fontsize=12)
            return doc.convert_to_pdf()
    except (RuntimeError, ValueError, pymupdf.mupdf.FzErrorBase):
        raise UnreadablePdf("This file isn't a valid Word document.")


def read_pages(pdf: bytes) -> tuple[list[str], set[str]]:
    """Return the cleaned text of every page, in order, and the headings used in the document."""
    with _pdf_lock:
        pages, headings = _extract(pdf)
    if not any(text.strip() for text in pages):
        raise UnreadablePdf("This PDF has no readable text. It is probably scanned, which isn't supported yet.")
    return _clean(pages), headings


def page_image(path: Path, page: int) -> bytes | None:
    """One page as a PNG, or None if there is no such page."""
    with _pdf_lock, pymupdf.open(path) as doc:
        if not 1 <= page <= len(doc):
            return None
        return doc[page - 1].get_pixmap(dpi=150).tobytes("png")


def _extract(pdf: bytes) -> tuple[list[str], set[str]]:
    try:
        doc = pymupdf.open(stream=pdf, filetype="pdf")
    except pymupdf.FileDataError:
        raise UnreadablePdf("This file isn't a valid PDF.")
    with doc:
        if not doc.is_pdf:
            raise UnreadablePdf("This file isn't a valid PDF.")
        if doc.needs_pass:
            raise UnreadablePdf("This PDF is password protected. Remove the password and try again.")
        pages = [page.get_text(sort=True, flags=TEXT_FLAGS) for page in doc]
        return pages, _find_headings(doc)


def _find_headings(doc: pymupdf.Document) -> set[str]:
    """Short lines that are larger than the normal text, or bold when the normal text isn't."""
    lines = []  # (text, size, bold)
    letters = Counter()  # how much text there is in each style
    for page in doc:
        for block in page.get_text("dict", flags=TEXT_FLAGS)["blocks"]:
            for line in block.get("lines", []):
                spans = [s for s in line["spans"] if s["text"].strip()]
                if not spans:
                    continue
                size = round(max(s["size"] for s in spans))
                bold = all(s["flags"] & pymupdf.TEXT_FONT_BOLD for s in spans)
                text = _heading_key("".join(s["text"] for s in spans))
                lines.append((text, size, bold))
                letters[size, bold] += len(text)
    if not lines:
        return set()
    normal_size, normal_bold = letters.most_common(1)[0][0]
    return {
        text
        for text, size, bold in lines
        if (size > normal_size or (size == normal_size and bold and not normal_bold))
        and len(text) > 2
        and len(text.split()) <= 12
    }


def _heading_key(line: str) -> str:
    """The line without its number, which PDFs often store separately ("2.1   Intelligent agents")."""
    return " ".join(re.sub(r"^[\W\d]+", "", line).split())


def _clean(pages: list[str]) -> list[str]:
    # PostgreSQL and ChromaDB can't hold some of the invisible characters found in PDFs.
    pages = [re.sub(r"[\x00-\x08\x0b-\x1f\u00ad\u200b\ufeff\ufffd]", "", text).replace("\xa0", " ") for text in pages]
    pages = _remove_repeated_lines(pages)

    # Join words that were split at the end of a line, unless the word is written with a hyphen elsewhere.
    everything = "\n".join(pages).lower()

    def join(match: re.Match) -> str:
        start, end = match.groups()
        hyphen = "-" if f"{start}-{end}".lower() in everything else ""
        return f"{start}{hyphen}{end}\n"

    return [re.sub(r"(\w+)-[ \t]*\n[ \t]*([a-z]+)[ \t]*", join, text) for text in pages]


def _remove_repeated_lines(pages: list[str]) -> list[str]:
    """Remove headers, footers and page numbers: lines at the edge of most pages, ignoring digits."""
    def key(line: str) -> str:
        return re.sub(r"\d+", "#", " ".join(line.split()))

    split = [[line for line in text.splitlines() if line.strip()] for text in pages]
    seen = Counter(k for lines in split for k in {key(line) for line in lines[:2] + lines[-2:]})
    repeated = {k for k, count in seen.items() if count >= 3 and count > len(pages) / 2}
    cleaned = []
    for lines in split:
        kept = [line for i, line in enumerate(lines) if not (key(line) in repeated and (i < 2 or i >= len(lines) - 2))]
        cleaned.append("\n".join(kept or lines))
    return cleaned


def make_chunks(pages: list[str], headings: set[str]) -> list[dict]:
    """Split a document into chunks, starting a new one at each heading.

    Chunks never cross pages, so every chunk has exactly one page number.
    """
    chunks = []
    section = ""
    for number, text in enumerate(pages, 1):
        part: list[str] = []
        parts = [(section, part)]
        for line in text.splitlines():
            if _heading_key(line) in headings:
                section = " ".join(line.split())
                # A very short section stays with the one before it.
                if sum(len(p.split()) for p in part) >= MIN_WORDS:
                    part = []
                    parts.append((section, part))
                elif not part or not parts[-1][0]:
                    parts[-1] = (section, part)
            part.append(line)
        for name, lines in parts:
            chunks += [{"page": number, "section": name, "content": c} for c in _split_by_length(lines)]
    return chunks


def _split_by_length(lines: list[str]) -> list[str]:
    """Split a section into overlapping chunks, keeping its line breaks."""
    chunks: list[str] = []
    current: list[str] = []
    count = 0
    for line in lines:
        words = line.split()
        if not words:
            continue
        # A PDF line is normally short, but guard against one that isn't.
        for start in range(0, len(words), OVERLAP_WORDS):
            part = words[start : start + OVERLAP_WORDS]
            if count + len(part) > CHUNK_WORDS:
                chunks.append("\n".join(current))
                current, count = _tail(current)
            current.append(" ".join(part))
            count += len(part)
    if current:
        chunks.append("\n".join(current))
    return chunks


def _tail(lines: list[str]) -> tuple[list[str], int]:
    """The last lines of a chunk, up to OVERLAP_WORDS, to repeat in the next one."""
    kept: list[str] = []
    count = 0
    for line in reversed(lines):
        size = len(line.split())
        if count + size > OVERLAP_WORDS:
            break
        kept.insert(0, line)
        count += size
    return kept, count
