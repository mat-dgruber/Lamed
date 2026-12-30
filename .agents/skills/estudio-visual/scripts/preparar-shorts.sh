#!/usr/bin/env bash
# Instala o que o Claude Shorts usa: Python em ~/.shorts-skill e o Remotion dentro da skill. Rode uma vez.
# Substitui o setup.sh original, que instala o PyTorch (sem uso na CPU) e um mediapipe novo sem a API de rosto
# que os scripts chamam.
set -euo pipefail
command -v uv >/dev/null || { echo "falta o uv. Mac: brew install uv"; exit 1; }
for c in ffmpeg node jq; do command -v "$c" >/dev/null || { echo "falta $c. Mac: brew install $c"; exit 1; }; done
REMOTION="$(cd "$(dirname "${BASH_SOURCE[0]}")/../biblioteca/claude-shorts/skills/shorts/remotion" && pwd)"
VENV="$HOME/.shorts-skill"

[ -x "$VENV/bin/python" ] || uv venv -q "$VENV" --python 3.11
uv pip install -q --python "$VENV/bin/python" faster-whisper==1.2.1 mediapipe==0.10.21 opencv-python
(cd "$REMOTION" && npm ci --silent --no-audit --no-fund)

# Nuvem do Claude Code: o download do navegador do Remotion é bloqueado; usa o que já vem instalado.
SHELL_DIR="$(ls -d /opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64 2>/dev/null | head -1 || true)"
if [ -n "$SHELL_DIR" ]; then
  DEST="$REMOTION/node_modules/.remotion/chrome-headless-shell"
  mkdir -p "$DEST/linux64"
  ln -sfn "$SHELL_DIR" "$DEST/linux64/chrome-headless-shell-linux64"
  (cd "$REMOTION" && node -p "require('./node_modules/@remotion/renderer/dist/browser/get-chrome-download-url.js').TESTED_VERSION") > "$DEST/VERSION"
fi
echo "Claude Shorts pronto"
