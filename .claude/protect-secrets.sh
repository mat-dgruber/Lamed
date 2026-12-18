#!/bin/bash
# Fonte canônica: templates/harness/protect-secrets.sh (guia-construcao-harness.md §6.1) — instalado em .claude/ pelo /setup
# Fail-closed: sem jq, com entrada vazia ou com entrada que o jq não consegue parsear, o hook bloqueia.
# Campos de caminho: file_path, filePath, path, notebook_path, glob e pattern do Glob. Campos de comando/conteúdo: command e pattern do Grep.
# Limites conhecidos (denylist, não sandbox; o sandbox ai-jail cobre os casos abaixo):
#   - truques de expansão de shell não são detectados: .e""nv, .e\nv, .[e]nv, .en?, {.env,x}
#   - .env e id_rsa/ed25519/ecdsa/dsa bloqueiam por substring (superconjunto do hook anterior): .envs/, .env2, myid_rsa e
#     também src/.environment e foo.envoy (falso-positivo aceito). Em comando, jq .env e {{.Config.Env}} também bloqueiam.
#   - exceções de código, só no command e no pattern do Grep (nunca em caminhos): process.env e import.meta.env
#     (sozinhos, .UPPER_CASE ou [...]), os.environ e Rails.env. Em comando, process.env.LOCAL também passa.
#   - .env.example|sample|template e id_*.pub só são liberados quando o nome termina ali
#     (cat .env.example*, .env.example/x e id_rsa$IFS.pub bloqueiam).
#   - .key só bloqueia em campo de caminho ou em token de comando com barra (cat ~/certs/server.key); "cat server.key" sem barra passa.
#   - o campo pattern do Grep é regex de conteúdo, então buscar o texto ".env" também bloqueia (falso-positivo aceito)
if ! command -v jq >/dev/null 2>&1; then
  echo "jq não encontrado: o protect-secrets precisa dele para ler a entrada do hook. Instale com: brew install jq (macOS) ou apt-get install jq (Linux)." >&2
  exit 2
fi

input=$(cat)
# Entrada vazia ou só com espaços: nada para inspecionar, então bloqueia (fail-closed).
if [ -z "$(printf '%s' "$input" | tr -d '[:space:]')" ]; then
  echo "Entrada vazia no hook: bloqueando por segurança (fail-closed)." >&2
  exit 2
fi

falha_json() {
  echo "Entrada do hook não é JSON válido: bloqueando por segurança (fail-closed)." >&2
  exit 2
}

# Campos de caminho (inclui o pattern do Glob, que é padrão de arquivo).
caminhos=$(printf '%s' "$input" | jq -r '[.tool_input.file_path, .tool_input.filePath, .tool_input.path, .tool_input.notebook_path, .tool_input.glob, (if .tool_name == "Glob" then .tool_input.pattern else null end)] | map(select(. != null)) | join("\n")' 2>/dev/null) || falha_json
# Campos de comando/conteúdo (command e o pattern do Grep).
comando=$(printf '%s' "$input" | jq -r '[.tool_input.command, (if .tool_name == "Glob" then null else .tool_input.pattern end)] | map(select(. != null)) | join("\n")' 2>/dev/null) || falha_json

# T: fim de token (espaço, aspas, operador/separador de shell, '/', '*', crase) ou fim de linha.
T="[[:space:]\"';|&()<>\`/*]"
# TOKEN: caractere de token de comando; '/' fica dentro do token (cat ~/certs/server.key é um token só).
TOKEN="[^[:space:]\"';|&()<>\`]"
# FIM: fim de nome para as liberações; sem '*', '?', '[', '/', '$' e '{', senão .env.example*, .env.example/x
# ou id_rsa$IFS.pub seriam liberados e expandiriam para o arquivo real.
FIM="[[:space:]\"';|&()<>\`]"

# Exceções de código, só para command/pattern do Grep e sobre o texto original (antes do lowercase).
excecoes_de_codigo() {
  printf '%s\n' "$1" \
    | sed -E 's/(^|[^[:alnum:]_.-])(process|import\.meta)\.env\.[A-Z_][A-Z0-9_]*/\1/g' \
    | sed -E 's#(^|[^[:alnum:]_.-])(process|import\.meta)\.env(\[|'"$T"'|$)#\1\3#g' \
    | sed -E 's/(^|[^[:alnum:]_.-])(os\.environ|Rails\.env)([^[:alnum:]_]|$)/\1\3/g'
}

# Põe em minúsculas (APFS/NTFS são case-insensitive) e libera .env.example|sample|template e id_*.pub só quando o nome termina ali.
normaliza() {
  printf '%s\n' "$1" \
    | tr '[:upper:]' '[:lower:]' \
    | sed -E "s#\.env\.(example|sample|template)(${FIM}|\$)#\\2#g" \
    | sed -E "s#id_(rsa|ed25519|ecdsa|dsa)[[:alnum:]_.-]*\.pub(${FIM}|\$)#\\2#g"
}

bloqueia() { printf '%s\n' "$1" | grep -qiE "$2"; }

# .env por substring, como o hook anterior (.envs/, .env2, prod.env.local, .envrc). envelope passa (sem ponto).
ENV_ARQUIVO='\.env'
# Chaves privadas por substring (os .pub já saíram em normaliza): id_rsa, myid_rsa, id_rsa.old, id_ed25519_github.
CHAVE_PRIVADA='id_(rsa|ed25519|ecdsa|dsa)'
# Certificados (server.pem, x.p12, x.pfx) em qualquer campo.
CERTIFICADO='\.(pem|p12|pfx)'
# .key em campo de caminho (certs/x.key). Em comando, só com barra no mesmo token (cat ~/certs/server.key).
CHAVE_CAMINHO='\.key([^[:alnum:]]|$)'
CHAVE_EM_TOKEN="/${TOKEN}*\.key([^[:alnum:]]|\$)"
# Credenciais de registro de pacotes.
REGISTRO='(^|[^[:alnum:].])\.(npmrc|netrc)([^[:alnum:]]|$)'
# Diretório secrets/ (mysecrets/ continua livre).
DIR_SECRETS='(^|[^[:alnum:]])secrets/'

caminhos=$(normaliza "$caminhos")
comando=$(normaliza "$(excecoes_de_codigo "$comando")")

bloqueado=""
for padrao in "$ENV_ARQUIVO" "$CHAVE_PRIVADA" "$CERTIFICADO" "$REGISTRO" "$DIR_SECRETS"; do
  bloqueia "$caminhos" "$padrao" && bloqueado=1
  bloqueia "$comando" "$padrao" && bloqueado=1
done
bloqueia "$caminhos" "$CHAVE_CAMINHO" && bloqueado=1
bloqueia "$comando" "$CHAVE_EM_TOKEN" && bloqueado=1

if [ -n "$bloqueado" ]; then
  echo "Acesso bloqueado em arquivos confidenciais (.env, secrets, chaves)." >&2
  exit 2  # exit 2 bloqueia só a ferramenta; {"continue": false} encerraria o Claude inteiro
fi

exit 0
