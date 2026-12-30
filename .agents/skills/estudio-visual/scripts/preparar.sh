#!/usr/bin/env bash
# Prepara o kit das cenas em estilo (biblioteca/claude-animation-skills). Rode uma vez por máquina ou clone.
# Mac: usa o setup original. Nuvem do Claude Code: a rede bloqueia o cdnjs e o download do Chromium, então
# o GSAP vem do npm e o Playwright é o que já está instalado.
set -euo pipefail
KIT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../biblioteca/claude-animation-skills/kit" && pwd)"
export HYPERFRAMES_NO_TELEMETRY=1
[ -d /opt/pw-browsers ] || exec bash "$KIT/setup.sh" "$@"

cd "$KIT"
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install --silent --no-audit --no-fund --no-save --no-package-lock
GLOBAL="$(npm root -g)/playwright"
[ -d "$GLOBAL" ] && rm -rf node_modules/playwright && ln -s "$GLOBAL" node_modules/playwright
if [ ! -s vendor/gsap.min.js ]; then
  TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
  mkdir -p vendor
  npm pack gsap@3.12.5 --silent --pack-destination "$TMP" >/dev/null
  tar xzf "$TMP"/gsap-*.tgz -C "$TMP" && cp "$TMP/package/dist/gsap.min.js" vendor/
fi
echo "kit pronto em $KIT"
