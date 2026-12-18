<!--
================================================================================
LOG DE MANUTENÇÃO DE DOCUMENTAÇÃO
--------------------------------------------------------------------------------
Data       | Autor           | Descrição
--------------------------------------------------------------------------------
2026-12-08 | devops-engineer | Criação da ADR 0004 definindo Segurança Zero-Trust, Session Cookie e RBAC admin/editor.
================================================================================
-->

# ADR 0004: Segurança Zero-Trust no `/admin` (Session Cookie `HttpOnly`, RBAC `admin`/`editor` e Regras Firebase)

| Metadado | Detalhe |
| :--- | :--- |
| **Status** | **Aceita** (2026-12-08) |
| **Decisores** | Arquitetura Lamed v2, SecOps, Backend |
| **Consultados** | Frontend, DevOps |
| **Informados** | Equipe Editorial Lamed |
| **Tags** | `security`, `zero-trust`, `rbac`, `firebase-auth`, `csrf`, `lgpd` |
| **Impacto Sistêmico** | Alto (FastAPI auth/middlewares, `/admin/*`, `firestore.rules`, `storage.rules`) |
| **ADRs Relacionadas** | Extends ADR-0001; Depende de ADR-0002 (Same-Origin `/api/*`) e complementa ADR-0003 |

## Contexto

A plataforma Lamed v2 centraliza gestão de artigos, bundles (incluindo leitura do Google Drive), vídeos, ranking de Abraços e inventário do Storage no painel `/admin`, além de expor endpoints públicos como `POST /api/teen-bases/requests` e renderização de Rich Text editorial. É imperativo cumprir a norma corporativa Zero-Trust (zero tokens de longa duração em `localStorage`, proteção CSRF, menor privilégio) e a LGPD Art. 14.

### Riscos Identificados e Problemas a Resolver:
1. **Exposição de JWT em `localStorage`/XSS**: manter Firebase ID Tokens ou credenciais no storage do navegador amplia o impacto de qualquer falha XSS.
2. **Acesso direto não autorizado ao Firestore/Storage**: permitir leituras/escritas diretas pelo client SDK contorna validações de negócio, sanitização `nh3` e trilha de auditoria (`audit_logs`).
3. **Escalação de privilégios e CSRF**: ausência de separação entre editores editoriais e administradores destrutivos/infraestrutura, ou mutações via cookie sem proteção CSRF.

---

## 1. Fundamentação Jurídica & Fontes Normativas Diretas

| Diploma Legal / Normativo | Artigos / Dispositivos Principais | Aplicação Prática no Sistema |
| :--- | :--- | :--- |
| **LGPD (Lei nº 13.709/2018)** | Art. 14 (crianças e adolescentes) & Art. 46 (segurança) | Zero coleta de PII pessoal em `teen_bases`/`hug_requests`; `audit_logs` registra `actor_uid_hash` sem PII |
| **OWASP Top 10 / ASVS & RFC 9457** | A01 Broken Access Control, A03 Injection, A07 Auth Failures | Session Cookie `HttpOnly`, RBAC `admin`/`editor`, dupla sanitização Rich Text e respostas de erro em `application/problem+json` |

---

## 2. Decisão de Arquitetura

Adotar arquitetura **Zero-Trust Same-Origin** para todo o fluxo administrativo e proteção em profundidade nos dados:
1. **Troca de ID Token por Session Cookie (`__session`)**: o frontend autentica no Firebase Auth client e envia o ID Token para `POST /api/admin/session` (em same-origin via proxy SSR `lamed148.com.br/api/*`), recebendo o Firebase Session Cookie denominado exatamente **`__session`** (`HttpOnly`, `Secure`, `SameSite=Strict` — único cookie preservado pela CDN do Firebase Hosting).
2. **Proteção CSRF em Mutações**: todo `POST`/`PUT`/`PATCH`/`DELETE` autenticado por `__session` exige validação estrita de `Origin`/`Referer` (`https://lamed148.com.br`) combinada com **Double-Submit CSRF Token (`X-CSRF-Token`)**.
3. **RBAC de 2 Papéis via Custom Claims (`verify_session_cookie(..., check_revoked=True)`)**:
   - `require_editor` (`role in {"admin", "editor"}`): criar/editar Artigos, Bundles (`import-drive-folder`), Vídeos (sync incremental + `lesson_key`), Abraços (`+1` e fila) e visualizar Analytics.
   - `require_admin` (`role == "admin"`): exclusão permanente, importação CSV/JSON e `merge` de Abraços, importação histórica das 27 playlists, `/admin/storage` (órfãos/cache/summaries) e `/admin/settings` (papéis + `audit_logs`).
4. **Bloqueio Total de Escrita Client-Side no Firebase**: `firestore.rules` fecha 100% do acesso via client SDK (`allow read, write: if false;`); `storage.rules` permite leitura pública apenas em `bundles-zips/**`, `covers/**` e `about/**`, com `allow write: if false;` no client SDK.

### Direcionadores da Decisão
- Zero JWT/credencial administrativa persistida em `localStorage`/`sessionStorage`
- Toda escrita e mutação passa obrigatoriamente pelo FastAPI para garantir validação, sanitização e `audit_logs`
- Compatibilidade nativa com o comportamento de cookies do Firebase Hosting/CDN (`__session`)

### Opções Consideradas
- Opção A: `Authorization: Bearer <ID Token>` em toda requisição + acesso direto do frontend ao Firestore (descartada — expõe token no client e contorna auditoria/regras do backend)
- **Opção B: Session Cookie `__session` `HttpOnly` + Double-Submit CSRF + RBAC `admin`/`editor` + Rules fechadas no client (Eleita)**
- Opção C: Proxy de autenticação customizado com JWT próprio no FastAPI (descartada — reinventa revogação e rotação já nativas no `firebase_admin.auth.verify_session_cookie`)

### Matriz de Avaliação de Alternativas (Trade-off Matrix)

| Critério de Avaliação | Opção A: Bearer Client + Firestore | Opção B: Session Cookie + RBAC (Eleita) | Opção C: JWT Próprio |
| :--- | :--- | :--- | :--- |
| **Custo / Esforço** | Baixo | Médio | Alto |
| **Latência / Performance** | Baixa | Baixa (`check_revoked=True` no `/admin`) | Média |
| **Segurança & Privacidade** | Média (token no JS) | Muito Alta (`HttpOnly` + CSRF + Rules fechadas) | Alta |
| **Complexidade Operacional** | Baixa | Baixa (nativo Firebase Admin SDK) | Alta |
| **Curva de Aprendizado** | Rápida | Rápida | Moderada |

```text
[Browser /admin] ──(1. Firebase Auth Login -> ID Token efêmero em memória)
       │
       ├──(2. POST /api/admin/session via lamed148.com.br/api/*)
       ▼
[Proxy SSR Same-Origin] ──► [FastAPI Auth]
                               ├── Emite Cookie: __session (HttpOnly, Secure, SameSite=Strict)
                               └── Emite CSRF Token (Double-Submit: X-CSRF-Token)
       │
       ├──(3. Mutações /api/admin/* com __session + Origin + X-CSRF-Token)
       ▼
[verify_session_cookie(check_revoked=True)]
   ├── require_editor (admin | editor) ──► Artigos, Bundles, Vídeos, Abraços (+1/fila)
   └── require_admin  (admin)          ──► Delete, Import/Merge, 27 Playlists, Storage, Roles
       │
       ▼
[Firebase Admin SDK] ──► Firestore / Storage (Client SDK bloqueado por rules)
```

---

## 3. Matriz de Implementação Técnica (*IN-CODE*)

### 3.1 Camada de Backend / API Gateway
- **Sessão & Revogação**: `POST /api/admin/session` cria o Session Cookie `__session`; `DELETE /api/admin/session` revoga os refresh tokens e limpa o cookie.
- **Sanitização & Borda**: Rich Text sanitizado com `nh3` antes da persistência; uploads validam magic bytes e limite de tamanho (conversão/resize WebP feita no client via Canvas para evitar Decompression Bomb); `POST /api/teen-bases/requests` protegido por App Check (Replay Protection `consume=True`) + Honeypot + Rate Limit com `TRUSTED_PROXY_COUNT` configurável em `X-Forwarded-For`.
- **Headers & OpenAPI**: HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` e CSP estrita (`frame-ancestors 'none'`). `/scalar` e `/openapi.json` desabilitados ou restritos a `require_admin` em `ENV=production`.
- **Auditoria**: toda mutação administrativa grava em `audit_logs` (`actor_uid_hash`, `actor_role`, `action`, `resource_type`, `resource_id`, `timestamp`) sem PII.

### 3.2 Camada de Frontend / Client
- **`/admin/login`**: login via Firebase Auth (Google Sign-In ou E-mail/Senha) sem auto-cadastro público, mensagens neutras anti-enumeração e compatível com WCAG 3.3.8 (permite colar senha e gerenciadores).
- **Zero `bypassSecurityTrustHtml`**: Rich Text renderizado com `DomSanitizer` nativo no SSR + `DOMPurify` sob `isPlatformBrowser` no client.
- **Interceptor CSRF & Same-Origin**: envia `withCredentials: true` para `/api/*` e anexa `X-CSRF-Token` em mutações.

### 3.3 Camada de Persistência e Regras Firebase
*(Nota: controle de acesso na borda Firebase via `firestore.rules` e `storage.rules`).*
- **`firestore.rules`**: `allow read, write: if false;` global no client SDK.
- **`storage.rules`**: `allow read: if true;` exclusivamente em `bundles-zips/{allPaths=**}`, `covers/{allPaths=**}` e `about/{allPaths=**}`; `allow write: if false;` em todo o bucket para client SDK (escrita exclusiva via Admin SDK no FastAPI).

---

## 4. Matriz de Governança & Ações Institucionais (*OFF-CODE*)

| Ref | Ação Institucional Mandatória | Área Responsável | Base Legal / Normativa | Entregável / Evidência |
| :--- | :--- | :--- | :--- | :--- |
| **OFF-01** | Atribuir o primeiro papel `admin` exclusivamente via script CLI local autenticado (ADC/1Password) | DevOps / Tech Lead | Zero-Trust Bootstrap | Custom Claim `role=admin` auditada no Firebase Auth |
| **OFF-02** | Configurar Secret Manager / 1Password CLI (`op://`) sem segredos em texto claro e manter Gitleaks ativo no CI | DevOps / SecOps | Zero-Trust Supply Chain | `.github/workflows/ci.yml` (`security` job) |

---

## 5. Prazos Legais de Guarda e Políticas de Retenção

| Categoria Documental / Dado | Prazo de Guarda | Fundamento Legal | Política no Storage / Banco |
| :--- | :--- | :--- | :--- |
| **`audit_logs` administrativos** | 5 anos (sem PII direta) | Rastreabilidade / Segurança | Registro apenas de `actor_uid_hash` e `actor_role` no Firestore |

---

## 6. Matriz de Conformidade e Mitigação de Riscos

| Risco Mapeado no Contexto | Impacto Potencial | Mitigação Arquitetural e Técnica Adotada |
| :--- | :--- | :--- |
| Roubo de sessão ou XSS em `/admin` | Alto | Cookie `__session` `HttpOnly` + `Secure` + `SameSite=Strict` + CSP estrita + `nh3`/`DOMPurify` |
| CSRF em rotas administrativas cookie-based | Alto | Validação de `Origin`/`Referer` + Double-Submit CSRF Token (`X-CSRF-Token`) |
| Abuso de endpoint público `/api/teen-bases/requests` | Médio | App Check (`consume=True`) + Honeypot + Rate Limit com `TRUSTED_PROXY_COUNT` |
| Bypass de regras via Firebase Client SDK | Alto | `firestore.rules` 100% fechado (`false`) e `storage.rules` `write: if false` |

---

## 7. Consequências e Resultados

### Positivas
- **Conformidade Zero-Trust**: elimina credenciais duráveis no navegador e concentra toda autorização no backend FastAPI com revogação imediata (`check_revoked=True`).
- **Superfície mínima no Firebase**: clientes jamais escrevem diretamente no Firestore ou Storage.

### Mitigações e Desafios Gerenciados
- **Restrição do cookie `__session` no Firebase Hosting**: o nome exato `__session` foi adotado explicitamente para evitar remoção pela CDN do App Hosting/Hosting.
- **Revogação imediata**: `check_revoked=True` exige verificação com Firebase Auth apenas nas rotas `/admin/*`, sem impactar a latência das rotas públicas cacheadas em CDN.

### Confirmação
- Testes de integração validando `401` sem cookie/com cookie revogado, `403` para `editor` em rotas `admin`, bloqueio CSRF sem `X-CSRF-Token` / `Origin` inválido, testes em emulador de `firestore.rules`/`storage.rules` e job `security` (Gitleaks) no CI.
