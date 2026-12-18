---
name: Lamed YouTube sync workflow is disabled
description: GitHub Actions .github/workflows/update-videos.yml is fully commented out — videos manual only
type: project
---

As of 2026-06-18, `.github/workflows/update-videos.yml` is 100% commented out (schedule, workflow_dispatch, all jobs). The Lamed YouTube channel sync to Firestore is NOT automated.

**Why:** Confirmed via Read of the file on 2026-06-18; every line begins with `#`. The script it would call (`scripts/fetch-videos.js`) and the env secret `YOUTUBE_API_KEY` are referenced but not invoked. Content/uploads therefore depend on manual runs of the migration scripts (`backend/scripts/migrate_videos.py` → `migrate_video_structure.py`).

**How to apply:** When review touches `videos` content freshness, automation, or the `videos.json` snapshot, flag the disabled workflow as a known gap. Don't recommend fixes that assume the workflow runs. If the user later asks to re-enable, suggest: uncomment + pin `actions/checkout@v4`, `setup-node@v4`, Node 20, and split the migration into Firestore-direct write instead of the JSON-commit hack.
