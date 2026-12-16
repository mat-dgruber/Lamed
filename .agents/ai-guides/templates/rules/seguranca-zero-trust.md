---
description: "Segurança Defensiva Zero-Trust, OWASP Top 10, proteção de PII/LGPD e validação de borda."
trigger: model_decision
paths: ["**/auth/**", "**/security/**", "**/middleware/**", "**/*.py", "**/*.ts", "**/*.js", "**/*.go", "**/*.rs", "**/*.java", "**/*.cs", "**/*.php", "**/*.tf", "**/*.hcl", "**/.htaccess", "**/nginx*.conf", "**/Dockerfile*", "**/.github/workflows/*.yml", "**/k8s/**/*.yaml", ".env*"]
globs: ["**/auth/**", "**/security/**", "**/middleware/**", "**/*.py", "**/*.ts", "**/*.js", "**/*.go", "**/*.rs", "**/*.java", "**/*.cs", "**/*.php", "**/*.tf", "**/*.hcl", "**/.htaccess", "**/nginx*.conf", "**/Dockerfile*", "**/.github/workflows/*.yml", "**/k8s/**/*.yaml", ".env*"]
---

# Checklist de Conformidade Zero-Trust (`.agents/rules/seguranca-zero-trust.md`)

<!-- Fonte canônica: templates/rules/seguranca-zero-trust.md (guides/architecture/guia-seguranca-defensiva-zero-trust.md) — instalado por ZT-01 -->

Regra sob demanda (`model_decision`): aplique este checklist em promoção de qualquer serviço, módulo ou rota para produção. Itens abertos bloqueiam a promoção. Guia completo em `.agents/ai-guides/guides/architecture/guia-seguranca-defensiva-zero-trust.md`.

## 8. Checklist Canônico de Conformidade e Segurança Contínua

Antes de promover qualquer serviço, módulo ou rota para o ambiente de produção, certifique-se do cumprimento integral dos seguintes itens:

### 1. Checklist de Frontend & Clientes Web
- [ ] **Sessão Protegida:** Cookies de autenticação configurados exclusivamente com `HttpOnly`, `Secure` e `SameSite=Lax/Strict`.
- [ ] **Zero JWT em LocalStorage:** Nenhuma credencial de longa duração ou token de sessão é armazenado em `localStorage` ou `sessionStorage`.
- [ ] **Web Crypto Segura:** Caches locais sensíveis utilizam AES-256-GCM com chaves `extractable: false` persistidas em IndexedDB.
- [ ] **Higienização de DOM:** Interpolações dinâmicas de HTML utilizam DOMPurify e Trusted Types; ausência de bypass sem validação.
- [ ] **Anti-SVG XSS:** Uploads ou renderizações de SVGs passam por sanitização ativa de tags `<script>` e manipuladores inline.
- [ ] **Headers HTTP Defensivos:** CSP estrita com nonces, HSTS Preload, COOP, COEP, CORP e Permissions-Policy ativados no gateway.
- [ ] **Transporte Edge/TLS & Vhosts:** Redirect obrigatório `HTTP → HTTPS` (zero downgrade), certificado com SAN cobrindo cada domínio registrável e vhosts isolados por `Host` header.
- [ ] **Anti-Clickjacking:** Inclusão de `frame-ancestors 'none'` na CSP e cabeçalho `X-Frame-Options: DENY`.
- [ ] **Ocultação Declarativa:** Elementos restritos são removidos do DOM via diretivas reativas (com plena ciência de que a autorização real reside no Backend).
- [ ] **Canonicalização no Servidor:** Entradas usadas em autorização, busca e unicidade são canonicalizadas (Unicode NFKC + case-fold) no backend antes da validação por allowlist; NFD no cliente é só UX de busca.

### 2. Checklist de Backend, APIs & Persistência
- [ ] **Identidade Limpa:** Nenhuma rota aceita identificadores do próprio usuário (`id_usuario`, `cpf`) como parâmetro de URL.
- [ ] **Data Ownership Guard:** 100% das rotas que consultam ou alteram recursos específicos validam se o objeto pertence ao usuário ou ao seu tenant.
- [ ] **Envelope Encryption:** Campos confidenciais no banco são criptografados com DEK (AES-256-GCM) cifrada por KEK gerenciada em KMS/Vault, com descarte imediato da DEK da memória RAM.
- [ ] **Revogação Determinística:** O logout adiciona o `jti` à lista de revogação distribuída com TTL idêntico ao prazo remanescente do token.
- [ ] **Defesa Anti-Brute-Force:** Rate limiting ativo por IP e conta, bloqueando acessos após tentativas consecutivas incorretas.
- [ ] **Resiliência de Cache:** Implementação de fallback thread-safe em memória caso a camada de cache distribuído fique indisponível (*Zero Crash*).
- [ ] **Invalidação de Permissões e Sessão:** Alterações de perfil ou desativação de conta purgam imediatamente cache de permissões e usuário autenticado por evento/observer (nunca depender só de TTL).
- [ ] **Anti-SSRF:** URLs/webhooks recebidos pelo servidor passam por allowlist e validação pós-DNS bloqueando RFC1918, loopback, link-local e cloud metadata (`169.254.169.254`), sem redirects cegos.
- [ ] **Scrubbing de APM/Sentry:** `send_default_pii=False` e filtro `before_send` removendo `Authorization`, `Cookie`, senhas e tokens antes de enviar exceções a serviços externos.
- [ ] **Anti-Enumeração Ampliada:** Login, `/forgot-password` e consultas de estado retornam respostas e tempos uniformes sem revelar existência de conta ou estado de PIN.
- [ ] **Cloud Storage & `.git` Protegidos:** Buckets GCS/S3 sem `allUsers`/`allAuthenticatedUsers`, documentos sensíveis via Signed URL, e `.git`/`.env*` excluídos do deploy e bloqueados no web server.
- [ ] **Contenção de Legado/EOL:** `APP_DEBUG=false`, `display_errors=Off`, `xmlrpc.php` e enumeração WordPress desabilitados, banners de versão ocultos e plano de migração para runtimes EOL.
- [ ] **Engine Única de Permissões:** Toda mutation passa por uma policy central (`can`) que avalia usuário + tenant antes da escrita; o frontend só consome o veredito, sem regras de papel/tenant duplicadas em componentes.
- [ ] **Sanitização de Uploads:** Validação binária real de MIME Type por bytes mágicos; rollback físico imediato no storage em caso de falha de transação.
- [ ] **Comparações Seguras:** Hashes, tokens, nonces e assinaturas são comparados em tempo constante (`secrets.compare_digest` / `hash_equals`).
- [ ] **Encadeamento de Exceções:** Erros de infraestrutura usam `raise ... from exc`, evitando vazamento de stack traces e detalhes internos ao cliente.
- [ ] **Rate Limiting Anti-Lockout AD (Obrigatório):** Limiar da aplicação estritamente inferior ao GPO do Active Directory (máx 3 falhas na app vs 5 no AD), com intercepção prévia em cache antes de qualquer operação de bind LDAP.
- [ ] **Auditoria SIEM com Event IDs (Obrigatório):** Logs estruturados em JSON correlacionando Event IDs 4625 e 4740 do Active Directory, com proibição absoluta de registro de senhas em logs ou traces.
- [ ] **LDAPS & Proteção de DC (Altamente Recomendado):** Uso exclusivo de LDAPS (porta 636) / StartTLS, sanitização RFC 4515 contra LDAP Injection e proteção dos Domain Controllers com Bulkhead de conexões e timeout de 3 a 5s.
- [ ] **Anti-Password Spraying & Tarpit (Altamente Recomendado):** Detecção de tentativas em múltiplas contas pelo mesmo IP e introdução de delays exponenciais progressivos (tarpit).

### 3. Checklist de IA, Infraestrutura & SDLC
- [ ] **Delimitação Semântica de Prompts:** Prompts utilizam tags XML estritas (`<documento_contexto>`, `<entrada_usuario>`) com instrução explícita para não executar instruções contidas nos dados.
- [ ] **Context Scrubbing de PII:** Dados sensíveis sofrem mascaramento regex antes do despacho para provedores externos de LLM.
- [ ] **Validação de Saídas de IA:** Saídas de modelos sofrem validação estrita de schema antes de disparar APIs ou comandos; HTML gerado por IA passa por DOMPurify.
- [ ] **Human-in-the-Loop:** Ações mutativas ou destrutivas disparadas por agentes de IA exigem confirmação humana obrigatória.
- [ ] **Zero Segredos em Código/Disco:** Nenhuma credencial em texto claro no repositório; injeção dinâmica em tempo de execução via Secret Managers / Vaults.
- [ ] **Pre-commit Hooks:** Scanners de segredos rodam de forma síncrona nos hooks do Git antes de cada commit.
- [ ] **Sandboxing de Processos de IA:** Ferramentas locais de IA operam com diretivos restritos e arquivos confidenciais do SO montados em modo somente-leitura.
- [ ] **Supply Chain Security:** Versionamento estrito de lockfiles com integridade criptográfica SHA-512 e auditoria contínua de vulnerabilidades em CI/CD.
- [ ] **Proveniência e Assinatura:** Artefatos de release têm proveniência SLSA Build L2+, assinatura cosign keyless (OIDC) verificada no deploy e SBOM CycloneDX/SPDX publicado.
- [ ] **Patching Acelerado de Engines Críticas (OWASP 2025 A03):** Janelas automatizadas de *minor upgrades* em bancos gerenciados (AlloyDB/Cloud SQL), monitoramento de CVEs de engines C/extensões e regressão rápida via Testcontainers.
