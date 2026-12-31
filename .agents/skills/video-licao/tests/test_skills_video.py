"""Confere a estrutura das skills de vídeo (pastas video-*) e a privacidade delas.

Rodar: python3 -m unittest discover -s .agents/skills/video-licao/tests -v
"""

import re
import unittest
from pathlib import Path

SKILLS = Path(__file__).resolve().parents[2]
RAIZ = SKILLS.parents[1]
PASTAS = sorted(p for p in SKILLS.glob("video-*") if p.is_dir())
BASE = [
    "video-licao/perfis/lamed.md",
    "video-licao/perfis/exploradores.md",
    "video-licao/premiere.md",
    "video-licao/andamento-modelo.md",
    "video-licao/catalogo.md",
    "video-visual/SKILL.md",
    "video-som/SKILL.md",
    "video-publicacao/SKILL.md",
    "video-publicacao/scripts/legenda.py",
    "video-cortes/SKILL.md",
]
TABELAS = {
    "Modelos": ["Nome", "Canal", "Uso", "Editável", "O que muda"],
    "Músicas": ["Nome", "Autor", "Licença", "Uso"],
    "Efeitos": ["Nome", "Origem", "Uso", "Variações"],
}
# O repositório é público: nada de link do Drive, e-mail ou id de mensagem.
PROIBIDO = re.compile(
    r"drive\.google\.com|docs\.google\.com|cmsg_|[\w.+-]+@[\w-]+\.[a-z]{2,}", re.I
)
CAMINHO = re.compile(
    r"`((?:video-|estudio-visual/|docs/|scripts/|perfis/)[^`\s]*\.(?:md|py))`"
)


def frontmatter(texto):
    bloco = re.match(r"---\n(.*?)\n---\n", texto, re.S)
    if not bloco:
        return {}
    linhas = (linha.split(":", 1) for linha in bloco[1].splitlines() if ":" in linha)
    return {chave.strip(): valor.strip() for chave, valor in linhas}


def resolver(caminho, pasta):
    if caminho.startswith("docs/"):
        return RAIZ / caminho
    if caminho.startswith(("scripts/", "perfis/")):
        return pasta / caminho
    return SKILLS / caminho


class SkillsVideo(unittest.TestCase):
    def test_base(self):
        for arquivo in BASE:
            with self.subTest(arquivo=arquivo):
                self.assertTrue((SKILLS / arquivo).is_file())

    def test_frontmatter(self):
        for pasta in PASTAS:
            with self.subTest(skill=pasta.name):
                skill = pasta / "SKILL.md"
                self.assertTrue(skill.is_file(), "falta o SKILL.md")
                dados = frontmatter(skill.read_text(encoding="utf-8"))
                descricao = dados.get("description", "")
                self.assertEqual(dados.get("name"), pasta.name)
                self.assertTrue(0 < len(descricao) <= 1024)
                self.assertNotRegex(descricao, "[<>]")

    def test_tamanho(self):
        for skill in SKILLS.glob("video-*/SKILL.md"):
            with self.subTest(skill=skill.parent.name):
                linhas = skill.read_text(encoding="utf-8").splitlines()
                self.assertLessEqual(len(linhas), 150)

    def test_links(self):
        for pasta in PASTAS:
            for arquivo in pasta.rglob("*.md"):
                for caminho in CAMINHO.findall(arquivo.read_text(encoding="utf-8")):
                    with self.subTest(arquivo=arquivo.name, caminho=caminho):
                        self.assertTrue(resolver(caminho, pasta).is_file())

    def test_catalogo(self):
        texto = (SKILLS / "video-licao/catalogo.md").read_text(encoding="utf-8")
        for titulo, colunas in TABELAS.items():
            with self.subTest(tabela=titulo):
                secao = re.search(rf"^## {titulo}\n(.*?)(?=^## |\Z)", texto, re.S | re.M)
                self.assertIsNotNone(secao, "falta a seção")
                linhas = [
                    [celula.strip() for celula in linha.strip("|").split("|")]
                    for linha in secao[1].splitlines()
                    if linha.startswith("|")
                ]
                self.assertEqual(linhas[0], colunas)
                self.assertGreater(len(linhas), 2, "tabela vazia")
                for linha in linhas[2:]:
                    self.assertEqual(len(linha), len(colunas), linha)
                    self.assertTrue(all(linha), f"célula vazia: {linha}")

    def test_privacidade(self):
        for pasta in PASTAS:
            for arquivo in pasta.rglob("*"):
                if arquivo.suffix not in {".md", ".py"} or "tests" in arquivo.parts:
                    continue
                with self.subTest(arquivo=arquivo.name):
                    self.assertNotRegex(arquivo.read_text(encoding="utf-8"), PROIBIDO)


if __name__ == "__main__":
    unittest.main()
