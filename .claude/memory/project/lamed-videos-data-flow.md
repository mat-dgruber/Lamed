---
name: Lamed videos data flow
description: How the Lamed videos page gets data — Firestore VideoService + UI adapter VideosService + static YouTube JSON backup
type: project
---

Lamed videos page is fed by TWO sources, with the Firestore one being live and the YouTube JSON being a historical fallback.

**Why:** As of 2026-06-18 review, `frontend/src/app/services/video.service.ts` reads from Firestore collection `videos` (ordered by `published_at desc`). The page uses `VideosService` as an adapter that reshapes `{id, title, description, url, thumbnail_url, published_at, ...}` into a YouTube-API-shaped card (`{id:{videoId}, snippet:{title,publishedAt,thumbnails:{high:{url}}}}`) for the gallery UI. `frontend/src/assets/videos.json` is the legacy YouTube feed snapshot used by `backend/scripts/migrate_videos.py` to backfill the `bundles` collection. `version: split migration`: `migrate_video_structure.py` then extracts `video_data` from bundles into the standalone `videos` collection and links via `video_id`.

**How to apply:** When auditing any video-touching screen, trace data lineage: frontend `VideosService` → `VideoService` (Firestore) → `videos` collection. Don't fixate on `videos.json` — it's migration input, not a runtime source. Guard against the type mismatch: backend Pydantic `Video` makes `created_at`/`updated_at` required but Firestore docs may omit them, causing a 500 on `GET /{id}` until the model is relaxed.
