import unittest
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from api.dependencies import get_admin
from main import app
from routes.admin_teen_bases import _approve_transaction, _reject_transaction


class TestAdminTeenBasesApi(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def setUp(self):
        self.mock_db = MagicMock()
        self.patcher_db = patch("routes.admin_teen_bases.db", self.mock_db)
        self.patcher_db.start()
        app.dependency_overrides[get_admin] = lambda: {"uid": "admin123"}

    def tearDown(self):
        self.patcher_db.stop()
        app.dependency_overrides.clear()

    def test_approve_transaction_increments_once_and_is_idempotent(self):
        transaction = MagicMock()
        req_ref = MagicMock()
        bases_collection = MagicMock()
        base_ref = bases_collection.document.return_value

        pending = MagicMock(exists=True)
        pending.to_dict.return_value = {
            "base_name": "Base Alpha",
            "city": "São Paulo",
            "uf": "SP",
            "church": "Igreja 1",
            "status": "pending",
        }
        approved = MagicMock(exists=True)
        approved.to_dict.return_value = {"status": "approved"}
        req_ref.get.side_effect = [pending, approved]
        base_snapshot = MagicMock(exists=True)
        base_snapshot.to_dict.return_value = {"hugs_count": 4}
        base_ref.get.return_value = base_snapshot

        first = _approve_transaction.to_wrap(
            transaction, req_ref, bases_collection, "admin123"
        )
        second = _approve_transaction.to_wrap(
            transaction, req_ref, bases_collection, "admin123"
        )

        self.assertEqual(first, "ok")
        self.assertEqual(second, "not_pending")
        bases_collection.document.assert_called_once_with("base alpha|sao paulo|sp")
        self.assertEqual(transaction.update.call_count, 2)
        self.assertEqual(transaction.update.call_args_list[0].args[1]["hugs_count"], 5)

    def test_approve_transaction_not_found_does_not_write(self):
        transaction = MagicMock()
        req_ref = MagicMock()
        req_ref.get.return_value = MagicMock(exists=False)

        result = _approve_transaction.to_wrap(
            transaction, req_ref, MagicMock(), "admin123"
        )

        self.assertEqual(result, "not_found")
        transaction.update.assert_not_called()
        transaction.set.assert_not_called()

    def test_approve_endpoint_maps_not_found_and_non_pending(self):
        with patch(
            "routes.admin_teen_bases._approve_transaction",
            side_effect=["not_found", "not_pending"],
        ):
            missing = self.client.post(
                "/admin/teen-bases/requests/missing/approve"
            )
            resolved = self.client.post(
                "/admin/teen-bases/requests/resolved/approve"
            )

        self.assertEqual(missing.status_code, 404)
        self.assertEqual(resolved.status_code, 409)

    def test_reject_transaction_only_transitions_pending(self):
        transaction = MagicMock()
        req_ref = MagicMock()
        pending = MagicMock(exists=True)
        pending.to_dict.return_value = {"status": "pending"}
        req_ref.get.return_value = pending

        result = _reject_transaction.to_wrap(transaction, req_ref, "admin123")

        self.assertEqual(result, "ok")
        update = transaction.update.call_args.args[1]
        self.assertEqual(update["status"], "rejected")
        self.assertEqual(update["resolved_by"], "admin123")

        transaction.reset_mock()
        approved = MagicMock(exists=True)
        approved.to_dict.return_value = {"status": "approved"}
        req_ref.get.return_value = approved
        self.assertEqual(
            _reject_transaction.to_wrap(transaction, req_ref, "admin123"),
            "not_pending",
        )
        transaction.update.assert_not_called()

    def test_list_requests_uses_status_contract(self):
        mock_doc = MagicMock()
        mock_doc.id = "req_1"
        mock_doc.to_dict.return_value = {"base_name": "Base Alpha", "status": "rejected"}
        query = self.mock_db.collection.return_value.where.return_value
        query.stream.return_value = [mock_doc]

        response = self.client.get("/admin/teen-bases/requests?status=rejected")

        self.assertEqual(response.status_code, 200)
        field_filter = self.mock_db.collection.return_value.where.call_args.kwargs["filter"]
        self.assertEqual(field_filter.field_path, "status")
        self.assertEqual(field_filter.value, "rejected")

    def test_import_youtube_failure_is_http_error(self):
        with patch(
            "services.youtube_sync.fetch_hug_comments_from_youtube",
            side_effect=RuntimeError("youtube unavailable"),
        ):
            response = self.client.post("/admin/teen-bases/import-youtube")

        self.assertEqual(response.status_code, 502)

    def test_manual_and_patch_endpoints(self):
        mock_ref = MagicMock(id="req_manual_1")
        self.mock_db.collection.return_value.add.return_value = (None, mock_ref)
        created = self.client.post(
            "/admin/teen-bases",
            json={
                "base_name": "Base Beta",
                "city": "Curitiba",
                "uf": "PR",
                "church": "Igreja Central",
            },
        )
        self.assertEqual(created.status_code, 201)

        base_ref = self.mock_db.collection.return_value.document.return_value
        base_ref.get.return_value = MagicMock(exists=True)
        invalid = self.client.patch(
            "/admin/teen-bases/base_curitiba_pr", json={"hugs_count": -5}
        )
        self.assertEqual(invalid.status_code, 400)


if __name__ == "__main__":
    unittest.main()
