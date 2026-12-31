"""Confere uma legenda .srt e grava a versão .sbv, os dois formatos para o YouTube.

Uso: python3 legenda.py ENTRADA.srt --sbv SAIDA.sbv
Saída: 0 sem problema, 1 com problema (não grava o .sbv), 2 quando não dá para ler ou gravar.
"""

import argparse
import os
import re
import sys
from pathlib import Path
from typing import NamedTuple

TEMPO = r"(\d+):([0-5]\d):([0-5]\d)[,.](\d{3})"
LINHA_DE_TEMPO = re.compile(rf"\s*{TEMPO}\s*-->\s*{TEMPO}\s*")


class Fala(NamedTuple):
    inicio: int  # milissegundos
    fim: int
    texto: str


def milissegundos(horas, minutos, segundos, milesimos):
    total = (int(horas) * 60 + int(minutos)) * 60 + int(segundos)
    return total * 1000 + int(milesimos)


def ler_srt(texto: str) -> list[Fala]:
    falas = []
    texto = texto.removeprefix("\ufeff").replace("\r\n", "\n").replace("\r", "\n")
    for bloco in re.split(r"\n\s*\n", texto.strip()):
        linhas = bloco.split("\n")
        if linhas[0].strip().isdigit():
            linhas = linhas[1:]
        tempo = LINHA_DE_TEMPO.fullmatch(linhas[0]) if linhas else None
        if tempo:
            inicio, fim = milissegundos(*tempo.groups()[:4]), milissegundos(*tempo.groups()[4:])
            falas.append(Fala(inicio, fim, "\n".join(linhas[1:]).strip()))
        elif bloco:
            raise ValueError(f"trecho sem tempo válido depois da fala {len(falas)}: {bloco[:60]!r}")
    return falas


def formatar(tempo: int) -> str:
    segundos, milesimos = divmod(tempo, 1000)
    minutos, segundos = divmod(segundos, 60)
    horas, minutos = divmod(minutos, 60)
    return f"{horas}:{minutos:02}:{segundos:02}.{milesimos:03}"


def problemas(falas: list[Fala]) -> list[str]:
    """O número da fala é a posição dela no arquivo."""
    if not falas:
        return ["arquivo sem falas"]
    achados = []
    fim_anterior = 0
    for numero, fala in enumerate(falas, 1):
        onde = f"fala {numero} ({formatar(fala.inicio)})"
        if not fala.texto:
            achados.append(f"{onde}: sem texto")
        if fala.fim <= fala.inicio:
            achados.append(f"{onde}: termina antes de começar ou não dura nada")
        if fala.inicio < fim_anterior:
            achados.append(f"{onde}: começa antes de uma fala anterior terminar")
        fim_anterior = max(fim_anterior, fala.fim)
    return achados


def para_sbv(falas: list[Fala]) -> str:
    return "\n".join(
        f"{formatar(fala.inicio)},{formatar(fala.fim)}\n{fala.texto}\n" for fala in falas
    )


def gravar(destino: Path, texto: str) -> None:
    """Troca o arquivo de uma vez, para uma falha no meio não estragar o anterior."""
    parcial = destino.with_name(f"{destino.name}.{os.getpid()}.parcial")
    try:
        parcial.write_bytes(texto.encode("utf-8"))
        parcial.replace(destino)
    finally:
        parcial.unlink(missing_ok=True)


def main() -> int:
    argumentos = argparse.ArgumentParser(description="Confere .srt e grava .sbv")
    argumentos.add_argument("entrada", type=Path)
    argumentos.add_argument("--sbv", type=Path, required=True)
    opcoes = argumentos.parse_args()
    if opcoes.sbv.resolve() == opcoes.entrada.resolve():
        print("A saída precisa ser um arquivo diferente da entrada.", file=sys.stderr)
        return 2
    try:
        falas = ler_srt(opcoes.entrada.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError) as erro:
        print(f"Não deu para ler {opcoes.entrada}: {erro}", file=sys.stderr)
        return 2
    achados = problemas(falas)
    if achados:
        print("\n".join(achados))
        if opcoes.sbv.exists():
            print(f"Não envie {opcoes.sbv}: é de uma versão anterior.")
        return 1
    try:
        gravar(opcoes.sbv, para_sbv(falas))
    except OSError as erro:
        print(f"Não deu para gravar {opcoes.sbv}: {erro}", file=sys.stderr)
        return 2
    print(f"{len(falas)} falas sem problema. Gravado: {opcoes.sbv}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
