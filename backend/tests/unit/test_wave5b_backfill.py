"""Testes unitários do script one-shot de backfill Lamed v2 (Onda 5B — TDD)."""

from scripts.backfill_v2 import (
    MAX_BATCH_OPS,
    InMemoryBackfillStore,
    backfill_bundles_resource_types,
    import_teen_bases_csv,
    main,
    rebuild_meta_summaries,
)


def test_backfill_bundles_resource_types_dry_run_and_apply() -> None:
    store = InMemoryBackfillStore(
        bundles=[
            {
                "id": "b1",
                "resources": [
                    {"type": "pdf", "title": "Lição"},
                    {"type": "slides", "title": "PPT"},
                    {"type": "pdf", "title": "Extra"},
                ],
                "is_active": True,
            }
        ]
    )

    dry = backfill_bundles_resource_types(store, dry_run=True)
    assert dry == {"planned": 1, "committed": 0}
    assert "resource_types" not in store.bundles[0]

    applied = backfill_bundles_resource_types(store, dry_run=False)
    assert applied == {"planned": 1, "committed": 1}
    assert store.bundles[0]["resource_types"] == ["pdf", "slides"]

    # Idempotente na segunda execução
    second = backfill_bundles_resource_types(store, dry_run=False)
    assert second == {"planned": 0, "committed": 0}


def test_import_teen_bases_csv_chunks_at_max_400_ops() -> None:
    rows = ["name,church_or_district,city,state_code,country_code,hugs_count"]
    for idx in range(450):
        rows.append(f"Base {idx},IASD {idx},Campinas,SP,BR,{idx + 1}")
    csv_text = "\n".join(rows)

    store = InMemoryBackfillStore()
    res = import_teen_bases_csv(store, csv_text, dry_run=False)

    assert res == {"planned": 450, "committed": 450}
    assert store.batch_sizes == [MAX_BATCH_OPS, 50]
    assert len(store.teen_bases) == 450


def test_rebuild_meta_summaries_computes_stats_and_abracos_kpis() -> None:
    store = InMemoryBackfillStore(
        articles=[{"id": "a1", "is_active": True, "published_at": "2026-12-01"}],
        bundles=[{"id": "b1", "is_active": True, "published_at": "2026-12-03"}],
        videos=[{"id": "v1", "is_active": True, "published_at": "2026-12-03"}],
        teen_bases=[
            {
                "id": "tb1",
                "normalized_key": "br|sp|campinas|alfa",
                "state_code": "SP",
                "country_code": "BR",
                "hugs_count": 5,
                "is_active": True,
            },
            {
                "id": "tb2",
                "normalized_key": "pt|lisboa|lisboa|luz",
                "state_code": "LISBOA",
                "country_code": "PT",
                "hugs_count": 2,
                "is_active": True,
            },
        ],
    )

    out = rebuild_meta_summaries(store, dry_run=False)
    assert out["stats"]["articles_count"] == 1
    assert out["stats"]["bundles_count"] == 1
    assert out["stats"]["videos_count"] == 1
    assert out["abracos_kpis"]["total_hugs"] == 7
    assert out["abracos_kpis"]["ufs_reached"] == 1
    assert out["abracos_kpis"]["countries_reached"] == 2
    assert "home_summary" in store.meta


def test_cli_main_runs_in_dry_run_without_error() -> None:
    assert main(["--task", "all"]) == 0
