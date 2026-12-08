#!/usr/bin/env sh
# generate_dependabot.sh — Gera .github/dependabot.yml gratuito (sem GHAS) para os ecossistemas presentes (§5.D / ZT-04).
set -eu

RT="${AI_GUIDES_RUNTIME:-$(cd "$(dirname "$0")/../.." && pwd)}"
D="$RT/templates/detect_stack.sh"

TMP_FILE="$(mktemp)"
trap 'rm -f "$TMP_FILE"' EXIT

eco() {
  printf '  - package-ecosystem: %s\n    directory: "%s"\n    schedule:\n      interval: weekly\n' "$1" "$2" >> "$TMP_FILE"
}

# Diretório gerido pelo Bun (bun.lock sem lock de npm, Yarn ou pnpm): o ecossistema npm do Dependabot falha nele.
# O bun.lockb binário não é suportado pelo ecossistema bun, então sozinho ele continua npm.
bun_only() {
  [ -f "$1/bun.lock" ] && [ ! -f "$1/package-lock.json" ] && [ ! -f "$1/yarn.lock" ] && [ ! -f "$1/pnpm-lock.yaml" ]
}

eco_stack() {
  (sh "$D" "$2" --list 2>/dev/null || true) | while IFS= read -r raw_d; do
    [ -n "$raw_d" ] || continue
    dir="${raw_d#.}"
    dir="${dir:-/}"
    name=$1
    if [ "$name" = npm ] && bun_only "$raw_d"; then name=bun; fi
    eco "$name" "$dir"
  done
}

eco_stack npm node
eco_stack pip python
eco_stack composer php
eco_stack gomod go
eco_stack cargo rust

(sh "$D" docker --list 2>/dev/null || true) | while IFS= read -r raw_d; do
  [ -n "$raw_d" ] || continue
  dir="${raw_d#.}"
  dir="${dir:-/}"
  if [ -f "$raw_d/Dockerfile" ]; then
    eco docker "$dir"
  fi
done

(sh "$D" java --list 2>/dev/null || true) | while IFS= read -r raw_d; do
  [ -n "$raw_d" ] || continue
  dir="${raw_d#.}"
  dir="${dir:-/}"
  if [ -f "$raw_d/pom.xml" ]; then
    eco maven "$dir"
  fi
  if [ -f "$raw_d/build.gradle" ] || [ -f "$raw_d/build.gradle.kts" ]; then
    eco gradle "$dir"
  fi
done

if [ -d .github/workflows ]; then
  eco github-actions /
fi

if grep -q 'package-ecosystem:' "$TMP_FILE"; then
  mkdir -p .github
  {
    printf 'version: 2\nupdates:\n'
    cat "$TMP_FILE"
  } > .github/dependabot.yml
else
  printf 'Nenhum ecossistema de dependencias suportado detectado.\n' >&2
  exit 1
fi
