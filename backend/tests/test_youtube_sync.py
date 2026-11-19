import sys
import os
import unittest
from unittest.mock import MagicMock, patch
from datetime import datetime, timezone

# Add backend root to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from models import Video, VideoBase
from services.youtube_sync import (
    fetch_hug_comments_from_youtube,
    fetch_latest_videos_from_youtube,
    sync_videos,
)


class TestYouTubeSync(unittest.TestCase):
    def test_video_model_supports_is_short(self):
        v = Video(
            id="test1",
            title="Test Video",
            url="https://youtube.com/watch?v=test1",
            provider="youtube",
            is_active=True,
            is_short=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc)
        )
        self.assertTrue(v.is_short)

        v_default = Video(
            id="test2",
            title="Test Video 2",
            url="https://youtube.com/watch?v=test2",
            provider="youtube",
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc)
        )
        self.assertFalse(v_default.is_short)

    @patch("services.youtube_sync.get_youtube_service")
    @patch("services.youtube_sync.db")
    @patch("services.youtube_sync.fetch_latest_videos_from_youtube")
    def test_sync_videos_deactivates_missing_videos(self, mock_fetch, mock_db, mock_get_service):
        mock_service = MagicMock()
        mock_get_service.return_value = mock_service

        # Mock service.videos().list(part="id,status", ...)
        mock_videos_res = MagicMock()
        mock_service.videos.return_value = mock_videos_res
        mock_videos_res.list.return_value.execute.return_value = {
            "items": [{"id": "vid-old"}]  # vid-old exists, vid-deleted is missing
        }

        # YouTube returns 1 video: vid-1
        mock_fetch.return_value = [
            {
                "id": "vid-1",
                "title": "Video 1",
                "description": "Desc 1",
                "url": "https://www.youtube.com/watch?v=vid-1",
                "thumbnail": "https://img.youtube.com/1.jpg",
                "published_at": "2026-08-01T12:00:00Z",
                "is_short": False,
                "duration": 120,
            }
        ]

        # Firestore mock for videos collection
        mock_videos_coll = MagicMock()
        mock_bundles_coll = MagicMock()

        def collection_side_effect(name):
            if name == "videos":
                return mock_videos_coll
            if name == "bundles":
                return mock_bundles_coll
            return MagicMock()

        mock_db.collection.side_effect = collection_side_effect

        # Mock existing document for vid-1
        mock_doc1_ref = MagicMock()
        mock_doc1_snap = MagicMock()
        mock_doc1_snap.exists = True
        mock_doc1_ref.get.return_value = mock_doc1_snap

        # Mock existing active videos in Firestore: vid-1, vid-old and vid-deleted
        doc_active_1 = MagicMock()
        doc_active_1.id = "vid-1"

        doc_active_old = MagicMock()
        doc_active_old.id = "vid-old"
        doc_active_old_ref = MagicMock()
        doc_active_old.reference = doc_active_old_ref

        doc_active_deleted = MagicMock()
        doc_active_deleted.id = "vid-deleted"
        doc_active_deleted_ref = MagicMock()
        doc_active_deleted.reference = doc_active_deleted_ref

        # where("is_active", "==", True) query stream
        mock_active_query = MagicMock()
        mock_active_query.stream.return_value = [
            doc_active_1,
            doc_active_old,
            doc_active_deleted,
        ]

        mock_videos_coll.where.return_value = mock_active_query
        mock_videos_coll.document.side_effect = (
            lambda doc_id: mock_doc1_ref if doc_id == "vid-1" else MagicMock()
        )

        # Bundle check query
        mock_bundle_query = MagicMock()
        mock_bundle_query.limit.return_value = mock_bundle_query
        mock_bundle_query.stream.return_value = [MagicMock()]  # bundle exists
        mock_bundles_coll.where.return_value = mock_bundle_query

        res = sync_videos()

        self.assertEqual(res["status"], "completed")

        # Verify vid-deleted was updated to is_active=False
        doc_active_deleted_ref.update.assert_called_once()
        update_args = doc_active_deleted_ref.update.call_args[0][0]
        self.assertFalse(update_args["is_active"])

        # Verify vid-old was preserved and NOT updated / deactivated
        doc_active_old_ref.update.assert_not_called()

    @patch("services.youtube_sync.get_youtube_service")
    def test_fetch_latest_videos_is_short_detection(self, mock_get_service):
        mock_service = MagicMock()
        mock_get_service.return_value = mock_service

        # Mock channels API
        mock_channels = MagicMock()
        mock_service.channels.return_value = mock_channels
        mock_channels.list.return_value.execute.return_value = {
            "items": [
                {"contentDetails": {"relatedPlaylists": {"uploads": "UU123"}}}
            ]
        }

        # Mock playlistItems API
        mock_playlist_items = MagicMock()
        mock_service.playlistItems.return_value = mock_playlist_items
        mock_playlist_items.list.return_value.execute.return_value = {
            "items": [
                {
                    "snippet": {
                        "resourceId": {"videoId": "short-1"},
                        "title": "Short Video",
                        "description": "A quick short",
                        "thumbnails": {"default": {"url": "http://img/1.jpg"}},
                        "publishedAt": "2026-08-12T10:00:00Z",
                    }
                },
                {
                    "snippet": {
                        "resourceId": {"videoId": "long-1"},
                        "title": "Long Video",
                        "description": "Full study",
                        "thumbnails": {"default": {"url": "http://img/2.jpg"}},
                        "publishedAt": "2026-08-12T09:00:00Z",
                    }
                },
                {
                    "snippet": {
                        "resourceId": {"videoId": "long-with-keyword"},
                        "title": "Long study #shorts",
                        "description": "Full lesson",
                        "thumbnails": {"default": {"url": "http://img/3.jpg"}},
                        "publishedAt": "2026-08-12T08:00:00Z",
                    }
                },
            ]
        }

        # Mock videos API
        mock_videos = MagicMock()
        mock_service.videos.return_value = mock_videos
        mock_videos.list.return_value.execute.return_value = {
            "items": [
                {
                    "id": "short-1",
                    "contentDetails": {"duration": "PT45S"},
                },
                {
                    "id": "long-1",
                    "contentDetails": {"duration": "PT10M"},
                },
                {
                    "id": "long-with-keyword",
                    "contentDetails": {"duration": "PT5M"},
                },
            ]
        }

        res = fetch_latest_videos_from_youtube(limit=10)

        self.assertEqual(len(res), 3)
        self.assertTrue(res[0]["is_short"])
        self.assertEqual(res[0]["duration"], 45)

        self.assertFalse(res[1]["is_short"])
        self.assertEqual(res[1]["duration"], 600)

        self.assertTrue(res[2]["is_short"])
        self.assertEqual(res[2]["duration"], 300)
    @patch("services.youtube_sync.get_youtube_service")
    @patch("services.youtube_sync.db")
    def test_hug_comment_import_uses_real_comment_id_and_fields(
        self, mock_db, mock_get_service
    ):
        mock_service = MagicMock()
        mock_get_service.return_value = mock_service
        mock_service.commentThreads.return_value.list.return_value.execute.return_value = {
            "items": [
                {
                    "id": "thread-123",
                    "snippet": {
                        "videoId": "video-456",
                        "topLevelComment": {
                            "id": "comment-789",
                            "snippet": {
                                "textDisplay": "Um abraço para a Base Alpha",
                                "publishedAt": "2026-11-18T10:00:00Z",
                                "authorDisplayName": "Pessoa",
                            },
                        },
                    },
                }
            ]
        }
        doc_ref = mock_db.collection.return_value.document.return_value

        imported = fetch_hug_comments_from_youtube()

        self.assertEqual(imported, 1)
        mock_db.collection.return_value.document.assert_called_once_with("comment-789")
        data = doc_ref.create.call_args.args[0]
        self.assertEqual(data["youtube_comment_id"], "comment-789")
        self.assertEqual(data["youtube_video_id"], "video-456")
        self.assertEqual(data["author_name"], "Pessoa")
        self.assertEqual(data["status"], "pending")
        self.assertEqual(data["origin"], "youtube")

    @patch("services.youtube_sync.get_youtube_service")
    @patch("services.youtube_sync.db")
    def test_hug_comment_import_skips_legacy_request(
        self, mock_db, mock_get_service
    ):
        mock_service = MagicMock()
        mock_get_service.return_value = mock_service
        mock_service.commentThreads.return_value.list.return_value.execute.return_value = {
            "items": [
                {
                    "snippet": {
                        "topLevelComment": {
                            "id": "comment-legacy",
                            "snippet": {"textDisplay": "abraço"},
                        }
                    }
                }
            ]
        }
        requests = mock_db.collection.return_value
        requests.where.return_value.limit.return_value.stream.return_value = [MagicMock()]

        self.assertEqual(fetch_hug_comments_from_youtube(), 0)
        requests.document.assert_not_called()

    @patch("services.youtube_sync.get_youtube_service")
    @patch("services.youtube_sync.db")
    def test_hug_comment_import_deduplicates_concurrent_create(
        self, mock_db, mock_get_service
    ):
        from google.api_core.exceptions import AlreadyExists

        mock_service = MagicMock()
        mock_get_service.return_value = mock_service
        mock_service.commentThreads.return_value.list.return_value.execute.return_value = {
            "items": [
                {
                    "snippet": {
                        "topLevelComment": {
                            "id": "comment-1",
                            "snippet": {"textDisplay": "abraço"},
                        }
                    }
                }
            ]
        }
        mock_db.collection.return_value.document.return_value.create.side_effect = AlreadyExists(
            "duplicate"
        )

        self.assertEqual(fetch_hug_comments_from_youtube(), 0)

    @patch("services.youtube_sync.get_youtube_service")
    def test_hug_comment_import_propagates_remote_failure(self, mock_get_service):
        mock_get_service.side_effect = RuntimeError("youtube unavailable")

        with self.assertRaisesRegex(RuntimeError, "youtube unavailable"):
            fetch_hug_comments_from_youtube()


if __name__ == "__main__":
    unittest.main()
