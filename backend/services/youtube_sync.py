import logging
import os
import re
from datetime import datetime, timezone
from config import db
from google.cloud.firestore import FieldFilter
from googleapiclient.discovery import build
from models import BundleCreate, VideoData


def parse_iso_duration(duration_str: str) -> int:
    if not duration_str:
        return 0
    try:
        import isodate
        return int(isodate.parse_duration(duration_str).total_seconds())
    except Exception:
        pass
    match = re.match(r"^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$", duration_str)
    if not match:
        return 0
    days = int(match.group(1) or 0)
    hours = int(match.group(2) or 0)
    minutes = int(match.group(3) or 0)
    seconds = int(match.group(4) or 0)
    return days * 86400 + hours * 3600 + minutes * 60 + seconds

# Settings
YOUTUBE_API_KEY = os.getenv("YOUTUBE_API_KEY") or os.getenv("GOOGLE_API_KEY")
CHANNEL_ID = "UC2PYvVmcJBLt9ymvBpnXO9A"  # Lamed Channel
BUNDLES_COLLECTION = "bundles"
VIDEOS_COLLECTION = "videos"

logger = logging.getLogger("uvicorn")


def get_youtube_service():
    if not YOUTUBE_API_KEY:
        raise ValueError("YOUTUBE_API_KEY environment variable is not set")
    return build("youtube", "v3", developerKey=YOUTUBE_API_KEY)


def fetch_latest_videos_from_youtube(limit=50):
    """
    Fetches the latest videos from the channel's 'uploads' playlist.
    This is more reliable than the search API.
    """
    service = get_youtube_service()
    if not service:
        return []

    try:
        # 1. Get the 'uploads' playlist ID for the channel
        channel_response = (
            service.channels().list(part="contentDetails", id=CHANNEL_ID).execute()
        )

        if not channel_response.get("items"):
            logger.error(f"Channel {CHANNEL_ID} not found")
            return []

        uploads_playlist_id = channel_response["items"][0]["contentDetails"][
            "relatedPlaylists"
        ]["uploads"]

        # 2. Get the latest videos from that playlist
        request = service.playlistItems().list(
            part="snippet", playlistId=uploads_playlist_id, maxResults=min(limit, 50)
        )
        response = request.execute()

        items = response.get("items", [])
        if not items:
            return []

        video_ids = [item["snippet"]["resourceId"]["videoId"] for item in items]

        # Fetch video contentDetails for duration in chunks of 50
        details_by_id = {}
        try:
            for i in range(0, len(video_ids), 50):
                chunk_ids = video_ids[i : i + 50]
                videos_detail_response = (
                    service.videos()
                    .list(part="contentDetails,snippet", id=",".join(chunk_ids))
                    .execute()
                )
                for item in videos_detail_response.get("items", []):
                    vid_id = item.get("id")
                    if vid_id:
                        details_by_id[vid_id] = item
        except Exception as e:
            logger.warning(f"Could not fetch video details for duration: {e}")

        videos = []
        for item in items:
            snippet = item["snippet"]
            video_id = snippet["resourceId"]["videoId"]

            title = snippet.get("title", "")
            description = snippet.get("description", "")
            url = f"https://www.youtube.com/watch?v={video_id}"

            detail = details_by_id.get(video_id, {})
            duration_str = detail.get("contentDetails", {}).get("duration", "")
            duration_sec = parse_iso_duration(duration_str)

            title_lower = title.lower()
            desc_lower = description.lower()
            url_lower = url.lower()

            contains_shorts_keyword = (
                "shorts" in title_lower
                or "#shorts" in title_lower
                or "shorts" in desc_lower
                or "#shorts" in desc_lower
                or "shorts" in url_lower
                or "#shorts" in url_lower
                or "#reels" in title_lower
                or "#reels" in desc_lower
                or "#corte" in title_lower
                or "#cortes" in desc_lower
            )

            # Videos with duration <= 90 seconds or containing shorts hashtags are classified as shorts
            is_short = (0 < duration_sec <= 90) or contains_shorts_keyword

            thumbnail_info = snippet.get("thumbnails", {})
            thumb_url = (
                thumbnail_info.get("high")
                or thumbnail_info.get("default")
                or {}
            ).get("url", "")

            videos.append(
                {
                    "id": video_id,
                    "title": title,
                    "description": description,
                    "url": url,
                    "thumbnail": thumb_url,
                    "published_at": snippet.get("publishedAt", ""),
                    "is_short": is_short,
                    "duration": duration_sec,
                }
            )
        return videos

    except Exception as e:
        logger.error(f"Error fetching YouTube videos: {e}")
        raise e


def sync_videos():
    """
    Orchestrates the sync process.
    """
    logger.info("Starting YouTube Sync...")
    try:
        videos = fetch_latest_videos_from_youtube(limit=50)
    except Exception as e:
        logger.error(f"Sync failed during fetch: {e}")
        return {
            "status": "error",
            "message": f"Failed to fetch videos from YouTube: {str(e)}",
        }

    synced_count = 0
    errors = 0

    video_ids = [vid["id"] for vid in videos]

    # Batch read existing videos in 1 single call to eliminate N+1 queries
    video_refs = [
        db.collection(VIDEOS_COLLECTION).document(vid_id)
        for vid_id in video_ids
    ]
    existing_videos_map = {}
    if hasattr(db, "get_all") and callable(getattr(db, "get_all")):
        try:
            snapshots = list(db.get_all(video_refs))
            for snap in snapshots:
                if getattr(snap, "exists", False):
                    snap_id = getattr(snap, "id", None)
                    if snap_id:
                        existing_videos_map[snap_id] = snap
        except Exception as e:
            logger.warning(f"Batch db.get_all() lookup failed, will fallback to individual gets: {e}")

    # Batch check which video_ids already have bundles created (chunks of up to 30 for Firestore 'in' filter)
    existing_bundle_video_ids = set()
    for i in range(0, len(video_ids), 30):
        chunk = video_ids[i:i + 30]
        if not chunk:
            continue
        try:
            b_query = db.collection(BUNDLES_COLLECTION).where(
                filter=FieldFilter("video_id", "in", chunk)
            )
            for b_doc in b_query.stream():
                b_data = b_doc.to_dict()
                if b_data and b_data.get("video_id"):
                    existing_bundle_video_ids.add(b_data["video_id"])
        except Exception as e:
            logger.warning(f"Batch bundle query failed for chunk, will check individually: {e}")

    for vid in videos:
        try:
            video_id = vid["id"]
            video_ref = db.collection(VIDEOS_COLLECTION).document(video_id)

            # 1. Save to VIDEOS Collection (Upsert)
            if video_id in existing_videos_map:
                v_doc = existing_videos_map[video_id]
                doc_exists = True
            elif existing_videos_map:
                v_doc = None
                doc_exists = False
            else:
                # Fallback if batch lookup was empty/unsupported
                v_doc = video_ref.get()
                doc_exists = getattr(v_doc, "exists", False)

            now = datetime.now(timezone.utc)
            video_data = {
                "title": vid["title"],
                "description": vid["description"],
                "url": vid["url"],
                "provider": "youtube",
                "thumbnail_url": vid["thumbnail"],
                "published_at": (
                    datetime.strptime(
                        vid["published_at"].replace("Z", "+00:00"),
                        "%Y-%m-%dT%H:%M:%S%z",
                    )
                    if "Z" in vid["published_at"]
                    else now
                ),
                "is_active": True,
                "is_short": vid.get("is_short", False),
                "author": "Lamed",
                "updated_at": now,
            }

            if not doc_exists:
                video_data["created_at"] = now
                video_ref.set(video_data)
                logger.info(f"Created video: {vid['title']}")
            else:
                video_ref.update(video_data)
                logger.info(f"Updated video info: {vid['title']}")

            # 2. Check and Create Bundle (Draft)
            has_bundle = video_id in existing_bundle_video_ids
            if not has_bundle and not existing_bundle_video_ids:
                bundle_query = (
                    db.collection(BUNDLES_COLLECTION)
                    .where(filter=FieldFilter("video_id", "==", video_id))
                    .limit(1)
                )
                has_bundle = len(list(bundle_query.stream())) > 0

            if not has_bundle:
                pub_date = video_data["published_at"]

                new_bundle = {
                    "title": vid["title"],
                    "description": vid["description"][:200] + "...",
                    "week_number": 0,
                    "author": "Lamed",
                    "published_at": pub_date,
                    "video_id": video_id,
                    "thumbnail_url": vid["thumbnail"],
                    "is_active": False,  # Draft
                    "created_at": pub_date,  # Use video publish date for sorting
                    "updated_at": now,
                    "resources": [
                        {"title": "PDF Geral da Lição", "type": "pdf", "url": ""},
                        {"title": "Apresentação PowerPoint / Slides", "type": "slides", "url": ""},
                        {"title": "Infográfico Principal", "type": "infografico", "url": ""},
                        {"title": "Infográfico Secundário", "type": "infografico", "url": ""},
                        {"title": "Vídeo Extra Complementar", "type": "video", "url": ""},
                        {"title": "Podcast / Áudio de Estudo", "type": "audio", "url": ""}
                    ],
                    "related_video_urls": []
                }

                db.collection(BUNDLES_COLLECTION).add(new_bundle)
                existing_bundle_video_ids.add(video_id)
                logger.info(f"Created draft bundle for video: {vid['title']}")
                synced_count += 1
            else:
                logger.debug(f"Bundle already exists for video {video_id}")

        except Exception as e:
            logger.error(f"Failed to process video {vid['id']}: {e}")
            errors += 1

    # Soft-delete auto-deactivation: query active YouTube videos in Firestore
    # and deactivate any video missing from the fetched list only if confirmed deleted/missing on YouTube
    fetched_ids = {v["id"] for v in videos}
    try:
        active_videos_query = db.collection(VIDEOS_COLLECTION).where(
            filter=FieldFilter("is_active", "==", True)
        )
        active_docs = list(active_videos_query.stream())
        candidate_missing_docs = [
            doc for doc in active_docs if doc.id not in fetched_ids
        ]
        if candidate_missing_docs:
            try:
                service = get_youtube_service()
                if service:
                    still_existing_ids = set()
                    missing_ids = [doc.id for doc in candidate_missing_docs]
                    for i in range(0, len(missing_ids), 50):
                        chunk_ids = missing_ids[i : i + 50]
                        response = (
                            service.videos()
                            .list(part="id,status", id=",".join(chunk_ids))
                            .execute()
                        )
                        for item in response.get("items", []):
                            if item.get("id"):
                                still_existing_ids.add(item["id"])

                    now = datetime.now(timezone.utc)
                    for doc in candidate_missing_docs:
                        if doc.id not in still_existing_ids:
                            doc.reference.update(
                                {"is_active": False, "updated_at": now}
                            )
                            logger.info(
                                f"Deactivated video {doc.id} as it was removed from YouTube"
                            )
            except Exception as service_err:
                logger.error(
                    f"Failed to verify video status with YouTube API: {service_err}"
                )
    except Exception as e:
        logger.error(f"Failed to auto-deactivate missing videos: {e}")

    return {"status": "completed", "imported": synced_count, "errors": errors}


def fetch_hug_comments_from_youtube() -> int:
    """
    Imports comments mentioning 'abraço' or 'base' from the channel's YouTube videos
    into hug_requests collection with origin='youtube', status='pending'.
    Deduplicates by youtube_comment_id.
    """
    if not YOUTUBE_API_KEY:
        logger.warning("YOUTUBE_API_KEY is not set; skipping YouTube comment import")
        return 0

    try:
        service = get_youtube_service()
        if not service:
            return 0

        response = (
            service.commentThreads()
            .list(
                part="snippet",
                allThreadsRelatedToChannelId=CHANNEL_ID,
                maxResults=100,
                textFormat="plainText",
            )
            .execute()
        )

        imported_count = 0
        items = response.get("items", [])
        for item in items:
            comment_id = item.get("id")
            top_level = (
                item.get("snippet", {})
                .get("topLevelComment", {})
                .get("snippet", {})
            )
            text = top_level.get("textDisplay", "")
            pub_at = top_level.get("publishedAt", "")
            author = top_level.get("authorDisplayName", "")

            text_lower = text.lower()
            if (
                "abraço" in text_lower
                or "abracos" in text_lower
                or "abraco" in text_lower
                or "base" in text_lower
            ):
                existing = list(
                    db.collection("hug_requests")
                    .where(filter=FieldFilter("youtube_comment_id", "==", comment_id))
                    .limit(1)
                    .stream()
                )
                if existing:
                    continue

                now = datetime.now(timezone.utc)
                db.collection("hug_requests").add(
                    {
                        "base_name": text[:100],
                        "city": "",
                        "uf": "",
                        "origin": "youtube",
                        "status": "pending",
                        "youtube_comment_id": comment_id,
                        "comment_text": text,
                        "author_display_name": author,
                        "created_at": pub_at or now,
                    }
                )
                imported_count += 1
        return imported_count
    except Exception as e:
        logger.error(f"Error importing YouTube comments: {e}")
        return 0

