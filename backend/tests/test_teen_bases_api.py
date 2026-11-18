import unittest
from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient
from main import app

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
        # Arrange
        mock_stream = MagicMock()
        mock_stream.return_value = []
        self.mock_db.collection.return_value.where.return_value.stream = mock_stream

        # Act
        response = self.client.get("/teen-bases/summary")

        # Assert
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers.get("cache-control"), "public, max-age=300")
        data = response.json()
        self.assertEqual(data["total_bases"], 0)
        self.assertEqual(data["total_hugs"], 0)
        self.assertEqual(len(data["uf_counts"]), 27)

    def test_post_request_honeypot(self):
        # Arrange
        payload = {
            "base_name": "IBC Jovem",
            "city": "São Paulo",
            "uf": "SP",
            "honeypot": "bot_filled_this"
        }

        # Act
        response = self.client.post("/teen-bases/requests", json=payload)

        # Assert
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["message"], "Request received")
        self.mock_db.collection.assert_not_called()

    def test_post_request_valid(self):
        # Arrange
        payload = {
            "base_name": "Base Teen SP",
            "city": "São Paulo",
            "uf": "SP",
            "author_name": "João",
            "message": "Mande um abraço"
        }
        mock_ref = MagicMock()
        mock_ref.id = "req_123"
        self.mock_db.collection.return_value.add.return_value = (None, mock_ref)

        # Act
        response = self.client.post("/teen-bases/requests", json=payload)

        # Assert
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json(), {"id": "req_123", "message": "Request created successfully"})
        self.mock_db.collection.assert_called_with("hug_requests")
