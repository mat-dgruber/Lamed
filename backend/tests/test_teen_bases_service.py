import unittest
from services.teen_bases_service import normalize_key, VALID_UFS
from models import HugRequestCreate, TeenBase

class TestTeenBasesService(unittest.TestCase):
    def test_normalize_key_basic(self):
        key = normalize_key("IBC Jovem", "São Paulo", "SP")
        self.assertEqual(key, "ibc jovem|sao paulo|sp")

    def test_normalize_key_accents_and_spaces(self):
        key = normalize_key("  Geração  Eleita  ", "Ribeirão Prêto ", "sp")
        self.assertEqual(key, "geracao eleita|ribeirao preto|sp")

    def test_valid_ufs_count(self):
        self.assertEqual(len(VALID_UFS), 27)
        self.assertIn("SP", VALID_UFS)

    def test_hug_request_create_validation(self):
        req = HugRequestCreate(
            base_name="IBC Jovem",
            city="São Paulo",
            uf="SP",
            message="Um abraço para nossa base!"
        )
        self.assertEqual(req.uf, "SP")
