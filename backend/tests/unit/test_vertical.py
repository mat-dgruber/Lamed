"""Testes unitários para tipo Vertical e script de backfill (TDD)."""

from __future__ import annotations

from typing import get_args

import pytest

from app.core.vertical import (
    DEFAULT_VERTICAL,
    VALID_VERTICALS,
    Vertical,
    normalize_vertical,
)
from scripts.backfill_vertical import (
    MAX_BATCH_OPS,
    TARGET_COLLECTIONS,
    InMemoryVerticalBackfillStore,
    backfill_vertical,
    main,
)


def test_vertical_constants_and_literal() -> None:
    assert DEFAULT_VERTICAL == "adolescentes"
    assert set(VALID_VERTICALS) == {"adolescentes", "exploradores"}
    assert set(get_args(Vertical)) == {"adolescentes", "exploradores"}


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        (None, "adolescentes"),
        ("", "adolescentes"),
        ("   ", "adolescentes"),
        ("adolescentes", "adolescentes"),
        ("exploradores", "exploradores"),
        ("  EXPLORADORES ", "exploradores"),
    ],
)
def test_normalize_vertical_valid_and_defaults(raw: str | None, expected: str) -> None:
    assert normalize_vertical(raw) == expected


def test_normalize_vertical_invalid_raises_value_error() -> None:
    with pytest.raises(ValueError):
        normalize_vertical("invalido")


def test_backfill_vertical_touches_only_target_collections() -> None:
    assert TARGET_COLLECTIONS == ("articles", "bundles", "videos")

    store = InMemoryVerticalBackfillStore(
        articles=[{"id": "a1", "title": "Artigo"}],
        bundles=[{"id": "b1", "title": "Pacote"}],
        videos=[{"id": "v1", "title": "Vídeo"}],
        other_collections={"study_trails": [{"id": "st1", "title": "Trilha"}]},
    )

    summary = backfill_vertical(store, dry_run=False)

    assert set(summary.keys()) == {"articles", "bundles", "videos"}
    assert set(store.touched_collections) == {"articles", "bundles", "videos"}
    assert "study_trails" not in store.touched_collections
    assert "vertical" not in store.other_collections["study_trails"][0]


def test_backfill_vertical_dry_run_apply_and_idempotency() -> None:
    store = InMemoryVerticalBackfillStore(
        articles=[
            {"id": "a1", "title": "Sem vertical"},
            {"id": "a2", "title": "Já exploradores", "vertical": "exploradores"},
        ],
        bundles=[
            {"id": "b1", "title": "Vertical vazia", "vertical": ""},
            {"id": "b2", "title": "Já adolescentes", "vertical": "adolescentes"},
        ],
        videos=[
            {"id": "v1", "title": "Vertical None", "vertical": None},
        ],
    )

    dry = backfill_vertical(store, dry_run=True)
    assert dry["articles"] == {"scanned": 2, "planned": 1, "skipped": 1, "committed": 0}
    assert dry["bundles"] == {"scanned": 2, "planned": 1, "skipped": 1, "committed": 0}
    assert dry["videos"] == {"scanned": 1, "planned": 1, "skipped": 0, "committed": 0}
    assert "vertical" not in store.articles[0]

    applied = backfill_vertical(store, dry_run=False)
    assert applied["articles"] == {"scanned": 2, "planned": 1, "skipped": 1, "committed": 1}
    assert applied["bundles"] == {"scanned": 2, "planned": 1, "skipped": 1, "committed": 1}
    assert applied["videos"] == {"scanned": 1, "planned": 1, "skipped": 0, "committed": 1}
    assert store.articles[0]["vertical"] == "adolescentes"
    assert store.articles[1]["vertical"] == "exploradores"
    assert store.bundles[0]["vertical"] == "adolescentes"
    assert store.bundles[1]["vertical"] == "adolescentes"
    assert store.videos[0]["vertical"] == "adolescentes"

    # Idempotente na segunda execução
    second = backfill_vertical(store, dry_run=False)
    assert second["articles"] == {"scanned": 2, "planned": 0, "skipped": 2, "committed": 0}
    assert second["bundles"] == {"scanned": 2, "planned": 0, "skipped": 2, "committed": 0}
    assert second["videos"] == {"scanned": 1, "planned": 0, "skipped": 1, "committed": 0}


def test_backfill_vertical_chunks_at_max_400_ops() -> None:
    store = InMemoryVerticalBackfillStore(
        articles=[{"id": f"a{idx}", "title": f"Artigo {idx}"} for idx in range(450)],
    )

    summary = backfill_vertical(store, dry_run=False)

    assert MAX_BATCH_OPS == 400
    assert summary["articles"]["planned"] == 450
    assert summary["articles"]["committed"] == 450
    assert store.batch_sizes == [400, 50]
    assert all(size <= 400 for size in store.batch_sizes)


def test_cli_main_dry_run_and_apply() -> None:
    assert main([]) == 0
    assert main(["--dry-run"]) == 0

    store = InMemoryVerticalBackfillStore(articles=[{"id": "a1"}])
    assert main(["--apply"], store=store) == 0
    assert store.articles[0]["vertical"] == "adolescentes"
