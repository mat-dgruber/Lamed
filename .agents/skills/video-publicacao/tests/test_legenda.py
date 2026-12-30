"""Rodar: python3 -m unittest discover -s .agents/skills/video-publicacao/tests -v"""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "legenda.py"
sys.path.insert(0, str(SCRIPT.parent))

import legenda

BOA = """1
00:00:01,000 --> 00:00:02,500
Olá, exploradores!

2
00:00:02,500 --> 00:00:04,000
Partiu aventura
com a gente?
"""


def bloco(numero, inicio, fim, texto="fala"):
    return f"{numero}\n00:00:{inicio},000 --> 00:00:{fim},000\n{texto}\n\n"


class Legenda(unittest.TestCase):
    def test_converte_para_sbv(self):
        falas = legenda.ler_srt(BOA)
        self.assertEqual(legenda.problemas(falas), [])
        self.assertEqual(
            legenda.para_sbv(falas),
            "0:00:01.000,0:00:02.500\nOlá, exploradores!\n\n"
            "0:00:02.500,0:00:04.000\nPartiu aventura\ncom a gente?\n",
        )

    def test_passa_de_uma_hora(self):
        falas = legenda.ler_srt("1\n01:02:03,004 --> 01:02:05,000\nfala\n")
        self.assertTrue(legenda.para_sbv(falas).startswith("1:02:03.004,1:02:05.000"))

    def test_falas_sobrepostas(self):
        falas = legenda.ler_srt(bloco(1, "01", "03") + bloco(2, "02", "04"))
        self.assertEqual(len(legenda.problemas(falas)), 1)
        self.assertIn("fala 2", legenda.problemas(falas)[0])

    def test_sobreposicao_com_fala_longa_anterior(self):
        texto = bloco(1, "01", "09") + bloco(2, "02", "03") + bloco(3, "05", "06")
        apontadas = " ".join(legenda.problemas(legenda.ler_srt(texto)))
        self.assertIn("fala 2", apontadas)
        self.assertIn("fala 3", apontadas)

    def test_fim_antes_do_inicio(self):
        falas = legenda.ler_srt(bloco(1, "01", "02") + bloco(2, "05", "04"))
        self.assertIn("fala 2", legenda.problemas(falas)[0])

    def test_fala_vazia(self):
        falas = legenda.ler_srt(bloco(1, "01", "02", "") + bloco(2, "03", "04"))
        self.assertEqual(len(legenda.problemas(falas)), 1)
        self.assertIn("fala 1", legenda.problemas(falas)[0])

    def test_arquivo_sem_falas(self):
        self.assertTrue(legenda.problemas(legenda.ler_srt("")))

    def test_trecho_sem_tempo(self):
        with self.assertRaisesRegex(ValueError, "texto solto"):
            legenda.ler_srt(BOA + "\ntexto solto\n")


class LinhaDeComando(unittest.TestCase):
    def setUp(self):
        temporaria = tempfile.TemporaryDirectory()
        self.addCleanup(temporaria.cleanup)
        self.entrada = Path(temporaria.name) / "legenda da lição.srt"
        self.saida = Path(temporaria.name) / "legenda.sbv"

    def rodar(self, conteudo):
        self.entrada.write_bytes(conteudo)
        comando = [sys.executable, SCRIPT, self.entrada, "--sbv", self.saida]
        return subprocess.run(comando, capture_output=True, text=True, check=False)

    def test_aceita_bom_e_crlf(self):
        conteudo = b"\xef\xbb\xbf" + BOA.replace("\n", "\r\n").encode()
        self.assertEqual(self.rodar(conteudo).returncode, 0)
        esperado = legenda.para_sbv(legenda.ler_srt(BOA)).encode()
        self.assertEqual(self.saida.read_bytes(), esperado)
        self.assertEqual(sorted(self.saida.parent.iterdir()), [self.saida, self.entrada])

    def test_com_problema_sai_com_1_e_nao_grava(self):
        processo = self.rodar((bloco(1, "01", "03") + bloco(2, "02", "04")).encode())
        self.assertEqual(processo.returncode, 1)
        self.assertIn("fala 2", processo.stdout)
        self.assertFalse(self.saida.exists())

    def test_com_problema_avisa_que_o_sbv_existente_e_antigo(self):
        self.saida.write_text("antigo")
        processo = self.rodar((bloco(1, "01", "03") + bloco(2, "02", "04")).encode())
        self.assertIn("versão anterior", processo.stdout)
        self.assertEqual(self.saida.read_text(), "antigo")

    def test_nao_grava_sobre_a_entrada(self):
        self.saida = self.entrada
        processo = self.rodar(BOA.encode())
        self.assertEqual(processo.returncode, 2)
        self.assertEqual(self.entrada.read_text(encoding="utf-8"), BOA)

    def test_saida_impossivel_explica_o_erro(self):
        self.saida = self.saida.parent / "nao existe" / "legenda.sbv"
        processo = self.rodar(BOA.encode())
        self.assertEqual(processo.returncode, 2)
        self.assertTrue(processo.stderr)
        self.assertNotIn("Traceback", processo.stderr)

    def test_arquivo_ilegivel_explica_o_erro(self):
        for conteudo in (b"\xff\xfe\x00", b"isto nao e legenda"):
            with self.subTest(conteudo=conteudo):
                processo = self.rodar(conteudo)
                self.assertEqual(processo.returncode, 2)
                self.assertTrue(processo.stderr)
                self.assertNotIn("Traceback", processo.stderr)


if __name__ == "__main__":
    unittest.main()
