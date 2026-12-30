"""Mede o áudio de uma prévia e aponta problemas em JSON.

Uso: python3 conferir_audio.py ARQUIVO
Saída: 0 sem problema, 1 com problema, 2 quando não dá para ler o arquivo.
"""

import json
import math
import re
import subprocess
import sys

DIFERENCA_CANAIS_DB = 6
PICO_MAXIMO_DB = -1
VOLUME_LUFS = -14
TOLERANCIA_LUFS = 2


def executar(comando):
    processo = subprocess.run(comando, capture_output=True, text=True, errors="replace")
    if processo.returncode:
        raise RuntimeError(processo.stderr.strip())
    return processo.stdout + processo.stderr


def tem_audio(arquivo):
    comando = ["ffprobe", "-v", "error", "-select_streams", "a:0"]
    comando += ["-show_entries", "stream=index", "-of", "csv=p=0", arquivo]
    return bool(executar(comando).strip())


def medir(arquivo):
    """Devolve volume integrado, pico real e nível RMS de cada canal, em dB."""
    # O astats vem antes: o ebur128 com pico real muda a taxa de amostragem.
    filtro = "astats=measure_perchannel=RMS_level:measure_overall=none,ebur128=peak=true"
    comando = ["ffmpeg", "-hide_banner", "-nostats", "-i", arquivo]
    saida = executar(comando + ["-map", "0:a:0", "-af", filtro, "-f", "null", "-"])
    resumo = saida[saida.rindex("Summary:"):]
    canais = [float(v) for v in re.findall(r"RMS level dB: (\S+)", saida)]
    return {
        "lufs": float(re.search(r"I:\s+(\S+) LUFS", resumo)[1]),
        "pico_db": float(re.search(r"Peak:\s+(\S+) dBFS", resumo)[1]),
        "esquerda_db": canais[0],
        # Áudio mono toca igual dos dois lados.
        "direita_db": canais[1] if len(canais) > 1 else canais[0],
    }


def achar_problemas(medidas):
    problemas = []
    esquerda, direita = medidas["esquerda_db"], medidas["direita_db"]
    if esquerda != direita and abs(esquerda - direita) > DIFERENCA_CANAIS_DB:
        problemas.append("canal_desequilibrado")
    if medidas["pico_db"] > PICO_MAXIMO_DB:
        problemas.append("pico_alto")
    if abs(medidas["lufs"] - VOLUME_LUFS) > TOLERANCIA_LUFS:
        problemas.append("volume_fora")
    return problemas


def conferir(arquivo):
    if not tem_audio(arquivo):
        vazio = dict.fromkeys(("lufs", "pico_db", "esquerda_db", "direita_db"))
        return {**vazio, "problemas": ["sem_audio"]}
    medidas = medir(arquivo)
    problemas = achar_problemas(medidas)
    # JSON não tem infinito: silêncio total vira null.
    limpas = {k: v if math.isfinite(v) else None for k, v in medidas.items()}
    return {**limpas, "problemas": problemas}


def main():
    if len(sys.argv) != 2:
        print("Uso: python3 conferir_audio.py ARQUIVO", file=sys.stderr)
        return 2
    try:
        resultado = conferir(sys.argv[1])
    except (RuntimeError, OSError) as erro:
        print(f"Não consegui medir {sys.argv[1]}: {erro}", file=sys.stderr)
        return 2
    print(json.dumps(resultado, ensure_ascii=False, indent=2))
    return 1 if resultado["problemas"] else 0


if __name__ == "__main__":
    sys.exit(main())
