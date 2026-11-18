import unittest
from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient
from main import app
from api.dependencies import get_admin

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

    def test_approve_request_not_found(self):
        mock_req_ref = MagicMock()
        mock_snapshot = MagicMock()
        mock_snapshot.exists = False
        mock_req_ref.get.return_value = mock_snapshot
        self.mock_db.collection.return_value.document.return_value = mock_req_ref

        response = self.client.post("/admin/teen-bases/requests/req999/approve")
        self.assertEqual(response.status_code, 404)

    def test_approve_request_success(self):
        mock_req_ref = MagicMock()
        mock_req_snap = MagicMock()
        mock_req_snap.exists = True
        mock_req_snap.to_dict.return_value = {
            "base_name": "Base Alpha",
            "city": "Sao Paulo",
            "uf": "SP",
            "church": "Igreja 1",
            "status": "pending"
        }
        mock_req_ref.get.return_value = mock_req_snap
        self.mock_db.collection.return_value.document.return_value = mock_req_ref

        mock_transaction = MagicMock()
        self.mock_db.transaction.return_value = mock_transaction

        with patch("routes.admin_teen_bases._approve_transaction", return_value="ok"):
            response = self.client.post("/admin/teen-bases/requests/req1/approve")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["message"], "Approved successfully")

    def test_approve_request_already_approved(self):
        mock_req_ref = MagicMock()
        mock_req_snap = MagicMock()
        mock_req_snap.exists = True
        mock_req_snap.to_dict.return_value = {
            "base_name": "Base Alpha",
            "city": "Sao Paulo",
            "uf": "SP",
            "status": "approved"
        }
        mock_req_ref.get.return_value = mock_req_snap
        self.mock_db.collection.return_value.document.return_value = mock_req_ref

        with patch("routes.admin_teen_bases._approve_transaction", return_value="already_approved"):
            response = self.client.post("/admin/teen-bases/requests/req1/approve")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["message"], "Request already approved")

    def test_list_requests(self):
        mock_doc = MagicMock()
        mock_doc.id = "req_1"
        mock_doc.to_dict.return_value = {"base_name": "Base Alpha", "status": "pending"}
        self.mock_db.collection.return_value.where.return_value.stream.return_value = [mock_doc]

        response = self.client.get("/admin/teen-bases/requests")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]["id"], "req_1")

    def test_reject_request_not_found(self):
        mock_req_ref = MagicMock()
        mock_snapshot = MagicMock()
        mock_snapshot.exists = False
        mock_req_ref.get.return_value = mock_snapshot
        self.mock_db.collection.return_value.document.return_value = mock_req_ref

        response = self.client.post("/admin/teen-bases/requests/req999/reject")
        self.assertEqual(response.status_code, 404)

    def test_reject_request_success(self):
        mock_req_ref = MagicMock()
        mock_snapshot = MagicMock()
        mock_snapshot.exists = True
        mock_req_ref.get.return_value = mock_snapshot
        self.mock_db.collection.return_value.document.return_value = mock_req_ref

        response = self.client.post("/admin/teen-bases/requests/req1/reject")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["message"], "Rejected successfully")

    def test_manual_create_request(self):
        mock_ref = MagicMock()
        mock_ref.id = "req_manual_1"
        self.mock_db.collection.return_value.add.return_value = (None, mock_ref)

        payload = {
            "base_name": "Base Beta",
            "city": "Curitiba",
            "uf": "PR",
            "church": "Igreja Central"
        }
        response = self.client.post("/admin/teen-bases", json=payload)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["id"], "req_manual_1")

    def test_patch_base_negative_hugs(self):
        mock_base_ref = MagicMock()
        mock_snapshot = MagicMock()
        mock_snapshot.exists = True
        mock_base_ref.get.return_value = mock_snapshot
        self.mock_db.collection.return_value.document.return_value = mock_base_ref

        payload = {"hugs_count": -5}
        response = self.client.patch("/admin/teen-bases/base_curitiba_pr", json=payload)
        self.assertEqual(response.status_code, 400)

    def test_patch_base_success(self):
        mock_base_ref = MagicMock()
        mock_snapshot = MagicMock()
        mock_snapshot.exists = True
        mock_base_ref.get.return_value = mock_snapshot
        self.mock_base_ref = mock_base_ref
        self.mock_db.collection.return_value.document.return_value = mock_base_ref

        payload = {"hugs_count": 10, "active": True}
        response = self.client.patch("/admin/teen-bases/base_curitiba_pr", json=payload)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["message"], "Base updated successfully")

    @patch("services.youtube_sync.fetch_hug_comments_from_youtube", return_value=3)
    def test_import_youtube(self, mock_yt):
        response = self.client.post("/admin/teen-bases/import-youtube")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["imported"], 3)
