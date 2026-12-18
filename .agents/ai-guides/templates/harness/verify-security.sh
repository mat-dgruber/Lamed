#!/bin/sh
# Fonte canônica: templates/harness/verify-security.sh (guia-construcao-harness.md HN3-16) — instalado em .claude/ pelo /setup
# Estritamente POSIX sh (compatível com dash no Linux, sh/bash no macOS e Git Bash no Windows).
# Fail-closed: sem jq, entrada vazia, JSON inválido, git/python ausentes ou scanner ausente → bloqueia (exit 2).

if ! command -v jq >/dev/null 2>&1; then
  echo "🔴 [BLOQUEIO DE SEGURANÇA] jq não encontrado: o verify-security precisa dele para ler a entrada do hook." >&2
  exit 2
fi

input=$(cat)
if [ -z "$(printf '%s' "$input" | tr -d '[:space:]')" ]; then
  echo "🔴 [BLOQUEIO DE SEGURANÇA] Entrada vazia no hook: bloqueando por segurança (fail-closed)." >&2
  exit 2
fi

COMMAND=$(printf '%s' "$input" | jq -r '.tool_input.command // empty' 2>/dev/null) || {
  echo "🔴 [BLOQUEIO DE SEGURANÇA] Entrada do hook não é JSON válido: bloqueando (fail-closed)." >&2
  exit 2
}

# Suporta flags globais (git -C dir commit, git -c k=v push, /usr/bin/git commit, (git commit), gh -R org/repo pr create)
GIT_PREFIX='(^|[;&|[:space:](\/])git([[:space:]]+(-[Cc][[:space:]]+[^[:space:]]+|--[a-z-]+(=[^[:space:]]+)?|-[a-zA-Z]))*'
GH_PREFIX='(^|[;&|[:space:](\/])gh([[:space:]]+(-[A-Za-z][[:space:]]+[^[:space:]]+|--[a-z-]+(=[^[:space:]]+)?))*'

IS_COMMIT=0
IS_PROMOTE=0
if printf '%s' "$COMMAND" | grep -qE "${GIT_PREFIX}[[:space:]]+commit([[:space:]]|$)"; then
  IS_COMMIT=1
fi
if printf '%s' "$COMMAND" | grep -qE "${GIT_PREFIX}[[:space:]]+(push|merge)([[:space:]]|$)" || \
   printf '%s' "$COMMAND" | grep -qE "${GH_PREFIX}[[:space:]]+pr[[:space:]]+create([[:space:]]|$)"; then
  IS_PROMOTE=1
fi

# Fast-exit (< 15ms) para comandos que não promovem código
if [ "$IS_COMMIT" -eq 0 ] && [ "$IS_PROMOTE" -eq 0 ]; then
  exit 0
fi

if ! command -v git >/dev/null 2>&1; then
  echo "🔴 [BLOQUEIO DE SEGURANÇA] git não encontrado para inspecionar arquivos alterados." >&2
  exit 2
fi

ROOT="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
if ! git -C "$ROOT" rev-parse --git-dir >/dev/null 2>&1; then
  echo "🔴 [BLOQUEIO DE SEGURANÇA] Diretório '$ROOT' não é um repositório Git válido (fail-closed)." >&2
  exit 2
fi

PYTHON_BIN=$(command -v python3 || command -v python || true)
if [ -z "$PYTHON_BIN" ]; then
  echo "🔴 [BLOQUEIO DE SEGURANÇA] python3/python não encontrado para executar security_scan.py." >&2
  exit 2
fi

SCANNER=""
for candidate in \
  "$ROOT/.claude/security_scan.py" \
  "$ROOT/templates/harness/security_scan.py" \
  "$ROOT/.agents/ai-guides/templates/harness/security_scan.py"; do
  if [ -f "$candidate" ]; then
    SCANNER="$candidate"
    break
  fi
done

if [ -z "$SCANNER" ]; then
  echo "🔴 [BLOQUEIO DE SEGURANÇA] security_scan.py não encontrado no projeto. Reinstale o harness via /setup." >&2
  exit 2
fi

resolve_base_commit() {
  _cb=$(git -C "$ROOT" rev-parse --abbrev-ref HEAD 2>/dev/null || true)
  _hs=$(git -C "$ROOT" rev-parse HEAD 2>/dev/null || true)
  _up=$(git -C "$ROOT" rev-parse --abbrev-ref --symbolic-full-name '@{upstream}' 2>/dev/null || true)
  if [ -n "$_up" ]; then
    _bs=$(git -C "$ROOT" merge-base "$_up" HEAD 2>/dev/null || true)
    if [ -n "$_bs" ] && [ "$_bs" != "$_hs" ]; then
      printf '%s' "$_bs"
      return 0
    fi
  fi
  for _ref in origin/dev origin/main dev main; do
    if [ "$_ref" = "$_cb" ]; then
      continue
    fi
    if git -C "$ROOT" rev-parse --verify "$_ref" >/dev/null 2>&1; then
      _bs=$(git -C "$ROOT" merge-base "$_ref" HEAD 2>/dev/null || true)
      if [ -n "$_bs" ] && [ "$_bs" != "$_hs" ]; then
        printf '%s' "$_bs"
        return 0
      fi
    fi
  done
  if git -C "$ROOT" rev-parse --verify HEAD~1 >/dev/null 2>&1; then
    git -C "$ROOT" rev-parse HEAD~1 2>/dev/null || true
    return 0
  fi
  return 1
}

NL='
'
TARGET_NL=""
add_target_file() {
  _f="$1"
  [ -z "$_f" ] && return 0
  case "$_f" in
    docs/*|*.md) return 0 ;;
  esac
  [ -f "$ROOT/$_f" ] || return 0
  _norm="./$_f"
  case "${NL}${TARGET_NL}${NL}" in
    *"${NL}${_norm}${NL}"*) return 0 ;;
  esac
  if [ -z "$TARGET_NL" ]; then
    TARGET_NL="$_norm"
  else
    TARGET_NL="${TARGET_NL}${NL}${_norm}"
  fi
}

# Usa -c core.quotepath=false para preservar UTF-8/acentos sem escape octal mantendo compatibilidade dash/sh -n
if [ "$IS_COMMIT" -eq 1 ]; then
  DIFF_LIST=$(git -c core.quotepath=false -C "$ROOT" diff --cached --name-only --diff-filter=ACMR 2>/dev/null || true)
  while IFS= read -r f; do
    add_target_file "$f"
  done <<EOF
$DIFF_LIST
EOF

  # Impede bypass via git add && git commit, git commit -a / --all ou argumentos posicionais de arquivo
  if printf '%s' "$COMMAND" | grep -qE "${GIT_PREFIX}[[:space:]]+add([[:space:]]|$)" || \
     printf '%s' "$COMMAND" | grep -qE 'commit.*[[:space:]](-[a-zA-Z]*a[a-zA-Z]*|--all)([[:space:]]|$)' || \
     printf '%s' "$COMMAND" | grep -qE 'commit[[:space:]].*([[:space:]]--[[:space:]]|\.[a-zA-Z0-9]+)'; then
    UNSTAGED_LIST=$(git -c core.quotepath=false -C "$ROOT" diff --name-only --diff-filter=ACMR 2>/dev/null || true)
    while IFS= read -r f; do
      add_target_file "$f"
    done <<EOF
$UNSTAGED_LIST
EOF
    UNTRACKED_LIST=$(git -c core.quotepath=false -C "$ROOT" ls-files --others --exclude-standard 2>/dev/null || true)
    while IFS= read -r f; do
      add_target_file "$f"
    done <<EOF
$UNTRACKED_LIST
EOF
  fi
fi

if [ "$IS_PROMOTE" -eq 1 ]; then
  BASE_COMMIT=$(resolve_base_commit || true)
  if [ -n "$BASE_COMMIT" ]; then
    BRANCH_LIST=$(git -c core.quotepath=false -C "$ROOT" diff --name-only --diff-filter=ACMR "$BASE_COMMIT...HEAD" 2>/dev/null || true)
    while IFS= read -r f; do
      add_target_file "$f"
    done <<EOF
$BRANCH_LIST
EOF
  else
    CACHED_LIST=$(git -c core.quotepath=false -C "$ROOT" diff --cached --name-only --diff-filter=ACMR 2>/dev/null || true)
    while IFS= read -r f; do
      add_target_file "$f"
    done <<EOF
$CACHED_LIST
EOF
  fi
  WT_LIST=$(git -c core.quotepath=false -C "$ROOT" diff --name-only --diff-filter=ACMR 2>/dev/null || true)
  while IFS= read -r f; do
    add_target_file "$f"
  done <<EOF
$WT_LIST
EOF
fi

if [ -z "$TARGET_NL" ]; then
  exit 0
fi

OLD_IFS="$IFS"
IFS="$NL"
set -f
# shellcheck disable=SC2086
set -- $TARGET_NL
set +f
IFS="$OLD_IFS"

SCAN_OUT=$("$PYTHON_BIN" "$SCANNER" "$ROOT" --fail-on high --output compact --paths "$@" 2>&1)
SCAN_RC=$?

if [ "$SCAN_RC" -ne 0 ]; then
  echo "🔴 [BLOQUEIO DE SEGURANÇA] Vulnerabilidades HIGH/CRITICAL detectadas nos arquivos alterados:" >&2
  printf '%s\n' "$SCAN_OUT" >&2
  echo "Corrija os apontamentos ou justifique falso positivo explícito com '# nosec' ou '// nosec' na linha." >&2
  exit 2
fi

exit 0
