"""Loader estático imutável do dataset bíblico BLIVRE embarcado."""

import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from types import MappingProxyType

from app.modules.bible.schemas import BibleBookInfo, BibleVerseItem

_DATA_PATH = Path(__file__).resolve().parent / "data" / "blivre_sample.json"


@dataclass(frozen=True)
class BibleDataset:
    """Snapshot imutável em memória do dataset bíblico estático."""

    version: str
    version_name: str
    books: tuple[BibleBookInfo, ...]
    chapters: MappingProxyType[str, MappingProxyType[int, tuple[BibleVerseItem, ...]]]


@lru_cache(maxsize=1)
def load_blivre_dataset(path: Path = _DATA_PATH) -> BibleDataset:
    """Carrega o JSON estático do dataset BLIVRE uma única vez (zero HTTP externo)."""
    raw = json.loads(path.read_text(encoding="utf-8"))

    books = tuple(
        BibleBookInfo(
            order=entry["order"],
            name=entry["name"],
            abbrev=entry["abbrev"],
            testament=entry["testament"],
            chapter_count=entry["chapter_count"],
            aliases=tuple(entry.get("aliases", [])),
        )
        for entry in raw["books"]
    )

    chapters_map: dict[str, MappingProxyType[int, tuple[BibleVerseItem, ...]]] = {}
    for abbrev, raw_chapters in raw["chapters"].items():
        book_chapters: dict[int, tuple[BibleVerseItem, ...]] = {}
        for ch_str, raw_verses in raw_chapters.items():
            verses = tuple(
                BibleVerseItem(number=int(v_num), text=text)
                for v_num, text in sorted(raw_verses.items(), key=lambda kv: int(kv[0]))
            )
            book_chapters[int(ch_str)] = verses
        chapters_map[abbrev] = MappingProxyType(book_chapters)

    return BibleDataset(
        version=raw["version"],
        version_name=raw["version_name"],
        books=books,
        chapters=MappingProxyType(chapters_map),
    )
