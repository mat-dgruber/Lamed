"""Rodar: python3 -m unittest discover -s .agents/skills/video-revisao/tests -v"""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "conferir_audio.py"


class ConferirAudio(unittest.TestCase):
    def setUp(self):
        temporaria = tempfile.TemporaryDirectory()
        self.addCleanup(temporaria.cleanup)
        self.pasta = Path(temporaria.name)

    def gerar(self, *argumentos):
        arquivo = self.pasta / "entrada.mkv"
        comando = ["ffmpeg", "-v", "error", "-y", *argumentos, str(arquivo)]
        subprocess.run(comando, check=True)
        return arquivo

    def tom(self, esquerda, direita):
        """Tom de 1 kHz com a amplitude (0 a 1) de cada canal."""
        onda = "sin(2*PI*1000*t)"
        fonte = f"aevalsrc={esquerda}*{onda}|{direita}*{onda}:d=4:s=48000"
        return self.gerar("-f", "lavfi", "-i", fonte, "-c:a", "pcm_s16le")

    def conferir(self, arquivo):
        processo = subprocess.run(
            [sys.executable, str(SCRIPT), str(arquivo)], capture_output=True, text=True
        )
        return processo.returncode, json.loads(processo.stdout)

    def test_canais_iguais_passa(self):
        saida, dados = self.conferir(self.tom(0.2, 0.2))
        self.assertEqual((saida, dados["problemas"]), (0, []))
        self.assertAlmostEqual(dados["esquerda_db"], dados["direita_db"], places=1)
        self.assertAlmostEqual(dados["lufs"], -14, delta=2)

    def test_som_so_na_esquerda(self):
        saida, dados = self.conferir(self.tom(0.28, 0))
        self.assertEqual((saida, dados["problemas"]), (1, ["canal_desequilibrado"]))
        self.assertIsNone(dados["direita_db"])

    def test_pico_no_maximo(self):
        saida, dados = self.conferir(self.tom(1, 1))
        self.assertEqual(saida, 1)
        self.assertIn("pico_alto", dados["problemas"])

    def test_volume_baixo(self):
        saida, dados = self.conferir(self.tom(0.02, 0.02))
        self.assertEqual((saida, dados["problemas"]), (1, ["volume_fora"]))

    def test_silencio(self):
        saida, dados = self.conferir(self.tom(0, 0))
        self.assertEqual((saida, dados["problemas"]), (1, ["volume_fora"]))

    def test_mono_toca_dos_dois_lados(self):
        fonte = "aevalsrc=0.28*sin(2*PI*1000*t):d=4:s=48000"
        arquivo = self.gerar("-f", "lavfi", "-i", fonte, "-c:a", "pcm_s16le")
        _, dados = self.conferir(arquivo)
        self.assertEqual(dados["esquerda_db"], dados["direita_db"])
        self.assertNotIn("canal_desequilibrado", dados["problemas"])

    def test_video_sem_audio(self):
        arquivo = self.gerar("-f", "lavfi", "-i", "color=s=64x64:d=1")
        saida, dados = self.conferir(arquivo)
        self.assertEqual((saida, dados["problemas"]), (1, ["sem_audio"]))

    def test_arquivo_inexistente_explica_o_erro(self):
        processo = subprocess.run(
            [sys.executable, str(SCRIPT), str(self.pasta / "nada.wav")],
            capture_output=True,
            text=True,
        )
        self.assertEqual(processo.returncode, 2)
        self.assertIn("nada.wav", processo.stderr)
        self.assertNotIn("Traceback", processo.stderr)


if __name__ == "__main__":
    unittest.main()
