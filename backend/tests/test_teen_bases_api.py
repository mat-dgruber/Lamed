import unittest
from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from main import app
from routes.teen_bases import _create_request_with_quota


class TestTeenBasesApi(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def setUp(self):
        self.mock_db = MagicMock()
        self.patcher = patch("routes.teen_bases.db", self.mock_db)
        self.patcher.start()

    def tearDown(self):
        self.patcher.stop()

    def test_get_summary_empty(self):
        self.mock_db.collection.return_value.where.return_value.stream.return_value = []

        response = self.client.get("/teen-bases/summary")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers.get("cache-control"), "public, max-age=300")
        data = response.json()
        self.assertEqual(data["total_bases"], 0)
        self.assertEqual(data["total_hugs"], 0)
        self.assertEqual(len(data["uf_counts"]), 27)

    def test_get_summary_returns_all_bases_and_top_10(self):
        docs = []
        for i in range(12):
            doc = MagicMock()
            doc.id = f"b{i}"
            doc.to_dict.return_value = {"name": f"B{i}", "city": "X", "uf": "SP", "hugs_count": i, "active": True}
            docs.append(doc)
        self.mock_db.collection.return_value.where.return_value.stream.return_value = docs

        data = self.client.get("/teen-bases/summary").json()

        self.assertEqual(len(data["top_bases"]), 10)
        self.assertEqual(len(data["bases"]), 12)

    def test_public_request_openapi_documents_rate_limit_responses(self):
        operation = app.openapi()["paths"]["/teen-bases/requests"]["post"]

        self.assertIn("429", operation["responses"])
        self.assertIn("500", operation["responses"])
        self.assertIn("Retry-After", operation["responses"]["429"]["headers"])

    def test_post_request_honeypot(self):
        response = self.client.post(
            "/teen-bases/requests",
            json={
                "base_name": "IBC Jovem",
                "city": "São Paulo",
                "uf": "SP",
                "honeypot": "bot_filled_this",
            },
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["message"], "Request received")
        self.mock_db.collection.assert_not_called()

    def test_request_transaction_allows_fifth_and_rejects_sixth(self):
        now = datetime(2026, 11, 19, tzinfo=UTC)
        transaction = MagicMock()
        quota_ref = MagicMock()
        request_ref = MagicMock()
        snapshot = MagicMock(exists=True)
        snapshot.to_dict.return_value = {
            "window_started_at": now - timedelta(minutes=5),
            "count": 4,
        }
        quota_ref.get.return_value = snapshot

        allowed, window_started_at = _create_request_with_quota.to_wrap(
            transaction, quota_ref, request_ref, {"status": "pending"}, now
        )
        self.assertTrue(allowed)
        self.assertEqual(window_started_at, now - timedelta(minutes=5))
        self.assertEqual(transaction.set.call_args.args[1]["count"], 5)
        transaction.create.assert_called_once_with(request_ref, {"status": "pending"})

        transaction.reset_mock()
        snapshot.to_dict.return_value["count"] = 5
        allowed, window_started_at = _create_request_with_quota.to_wrap(
            transaction, quota_ref, request_ref, {"status": "pending"}, now
        )
        self.assertFalse(allowed)
        self.assertEqual(window_started_at, now - timedelta(minutes=5))
        transaction.set.assert_not_called()
        transaction.create.assert_not_called()

    def test_request_transaction_resets_expired_window(self):
        now = datetime(2026, 11, 19, tzinfo=UTC)
        transaction = MagicMock()
        quota_ref = MagicMock()
        request_ref = MagicMock()
        snapshot = MagicMock(exists=True)
        snapshot.to_dict.return_value = {
            "window_started_at": now - timedelta(hours=1),
            "count": 5,
        }
        quota_ref.get.return_value = snapshot

        allowed, window_started_at = _create_request_with_quota.to_wrap(
            transaction, quota_ref, request_ref, {"status": "pending"}, now
        )

        self.assertTrue(allowed)
        self.assertEqual(window_started_at, now)
        self.assertEqual(transaction.set.call_args.args[1]["count"], 1)
        transaction.create.assert_called_once_with(request_ref, {"status": "pending"})

    def test_post_request_rate_limit_returns_remaining_retry_after(self):
        now = datetime.now(UTC)
        window_started_at = now - timedelta(minutes=59, seconds=30)
        with patch(
            "routes.teen_bases._create_request_with_quota",
            return_value=(False, window_started_at),
        ), patch("routes.teen_bases.datetime") as mock_datetime:
            mock_datetime.now.return_value = now
            response = self.client.post(
                "/teen-bases/requests",
                json={"base_name": "Base", "city": "Cidade", "uf": "SP"},
            )

        self.assertEqual(response.status_code, 429)
        self.assertEqual(response.headers["Retry-After"], "30")

    def test_post_request_valid_uses_connection_ip_and_transaction(self):
        request_ref = MagicMock(id="req_123")
        transaction = MagicMock()
        self.mock_db.collection.return_value.document.return_value = request_ref
        self.mock_db.transaction.return_value = transaction
        with patch(
            "routes.teen_bases._create_request_with_quota",
            return_value=(True, datetime.now(UTC)),
        ) as create_with_quota:
            response = self.client.post(
                "/teen-bases/requests",
                headers={"X-Forwarded-For": "203.0.113.99"},
                json={
                    "base_name": "Base Teen SP",
                    "city": "São Paulo",
                    "uf": "SP",
                    "author_name": "João",
                    "message": "Mande um abraço",
                },
            )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(
            response.json(),
            {"id": "req_123", "message": "Request created successfully"},
        )
        quota_id = self.mock_db.collection.return_value.document.call_args_list[0].args[0]
        self.assertRegex(quota_id, r"^[0-9a-f]{64}$")
        create_with_quota.assert_called_once()
        self.assertIs(create_with_quota.call_args.args[0], transaction)
        self.mock_db.collection.assert_any_call("hug_requests")

    def test_post_request_forwarded_header_does_not_change_quota_identity(self):
        observed_quota_ids = []
        request_ref = MagicMock(id="req_123")
        self.mock_db.collection.return_value.document.return_value = request_ref

        def capture_quota(_transaction, quota_ref, _request_ref, _doc_data, _now):
            observed_quota_ids.append(quota_ref.id)
            return True, datetime.now(UTC)

        for forwarded_for in ("203.0.113.99", "198.51.100.42"):
            with patch(
                "routes.teen_bases._create_request_with_quota",
                side_effect=capture_quota,
            ):
                response = self.client.post(
                    "/teen-bases/requests",
                    headers={"X-Forwarded-For": forwarded_for},
                    json={"base_name": "Base", "city": "Cidade", "uf": "SP"},
                )
                self.assertEqual(response.status_code, 201)

        self.assertEqual(len(observed_quota_ids), 2)
        self.assertEqual(observed_quota_ids[0], observed_quota_ids[1])

        request_ref = MagicMock(id="req_123")
        self.mock_db.collection.return_value.document.return_value = request_ref
        with patch(
            "routes.teen_bases._create_request_with_quota",
            side_effect=RuntimeError("transaction failed"),
        ):
            response = self.client.post(
                "/teen-bases/requests",
                json={"base_name": "Base", "city": "Cidade", "uf": "SP"},
            )

        self.assertEqual(response.status_code, 500)
        self.mock_db.collection.return_value.add.assert_not_called()

    def test_cloud_run_uses_last_forwarded_for_entry(self):
        from routes.teen_bases import _client_ip

        request = MagicMock()
        request.headers = {"x-forwarded-for": "6.6.6.6, 203.0.113.7"}
        request.client.host = "10.0.0.1"
        with patch.dict("os.environ", {"K_SERVICE": "lamed"}):
            self.assertEqual(_client_ip(request), "203.0.113.7")
        with patch.dict("os.environ", {}, clear=True):
            self.assertEqual(_client_ip(request), "10.0.0.1")

