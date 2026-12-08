# Spec Master — Reestruturação Greenfield Lamed v2 (`lamed148.com.br`)

> **Status:** Revisada pós-auditoria `@goldfish-critic` (v2.0)  
> **Data:** 2026-12-08  
> **Estilo de Domínio e Aplicação:** DDD pragmático enxuto (modelo híbrido + Use Cases nos fluxos com orquestração + Unit of Work restrito a lotes atômicos/stores transacionais — conforme [ADR 0001](../../../adrs/0001-adopt-ddd-pragmatico.md))

---

## 1. Visão Geral & Objetivos da Reestruturação

Reescrever do zero a plataforma **Lamed** (`lamed148.com.br`) com paridade funcional completa em relação à produção atual, adição do módulo **Abraços & Ranking Teen (`teen_bases`)** e adoção do **Redesign Orgânico Híbrido**, preservando 100% dos dados em produção no Firestore (`lamed-148`) e elevando SEO/GEO/AEO, acessibilidade (WCAG 2.2 AAA + APCA), segurança Zero-Trust e testabilidade ($\ge 80\%$ de cobertura).

### Escopo Fechado
- **Acesso Público (sem login):** Home, Artigos, Materiais Extras (Bundles), Vídeos & Shorts, Guia de Estudos, Abraços & Ranking Teen (`/abracos`), Sobre, Apoie (100% YouTube, **sem PIX** na v2), Contato (Formspree), Siga-nos, Termos de Uso e Política de Privacidade.
- **Acesso Restrito (`/admin`):** Autenticação obrigatória via Firebase Auth com **RBAC de 2 papéis** (`admin` e `editor`) via Custom Claims verificados server-side no FastAPI.

---

## 2. Arquitetura de Alto Nível (System Design)

```mermaid
flowchart LR
    User["Usuário / Crawler / LLM"] --> CDN["Firebase App Hosting / CDN"]
    CDN --> SSR["Angular Standalone + Signals (SSR Híbrido + Proxy SEO)"]
    SSR -->|"REST JSON + OpenAPI 3.1"| API["FastAPI Backend (Cloud Run southamerica-east1)"]
    API --> FS["Cloud Firestore (lamed-148)"]
    API --> Storage["Firebase Storage / CDN (ZIPs + WebP)"]
    API --> Auth["Firebase Auth (RBAC: admin / editor)"]
    API --> AppCheck["Firebase App Check (reCAPTCHA Enterprise)"]
    API --> YT["YouTube Data API v3"]
    API --> Drive["Google Drive API (drive.readonly)"]
    API --> GA["GA4 / Search Console API"]
```

### Decisões Estruturais Consolidadas
1. **Frontend (Angular SSR Híbrido):**
   - `RenderMode.Server` com `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600` em todas as páginas dinâmicas (`/`, `/siga-nos`, `/sobre`, `/artigos`, `/article/:id`, `/materiais-extras`, `/bundle/:id`, `/videos`, `/guia-de-estudos`, `/abracos`).
   - `RenderMode.Prerender` estritamente nas páginas 100% estáticas (`/apoie`, `/contato`, `/termos-de-uso`, `/politica-de-privacidade`).
   - Proxy SSR no domínio `lamed148.com.br` (`server.ts` / `apphosting.yaml`) expondo `/api/*` (same-origin para o Cloud Run FastAPI), `/sitemap.xml`, `/rss.xml`, `/llms.txt`, `/llms-full.txt` e `/robots.txt` (sem 404 no domínio principal; a URL direta do Cloud Run da API responde `Disallow: /` no próprio `robots.txt`).
2. **Backend (FastAPI em Cloud Run `southamerica-east1`):**
   - Módulos: `articles`, `bundles`, `videos`, `bible` (dataset estático em domínio público), `teen_bases`, `seo`, `admin` (analytics, drive import, storage, roles, audit). *(Sem módulo `contact`: `/contato` envia direto ao Formspree.)*
   - Cada módulo segue DDD pragmático enxuto (`router.py`, `use_cases/`, `repositories/`, `schemas.py`, `domain.py`), com erros padronizados em **RFC 9457 (`application/problem+json`)**.
   - FinOps: `--min-instances=0`, `--cpu-throttling`, `--memory=1Gi`, `--concurrency=40` (suportando geração segura de `.zip` na rota de import sem OOM).
3. **Dados & Migração (Zero Downtime — Expand & Contract):**
   - Compatibilidade direta com coleções existentes em `lamed-148` (`articles`, `bundles`, `videos`), mais novas coleções (`teen_bases`, `hug_requests`, `audit_logs`, `meta/*`).
   - Preservação de todas as URLs indexadas (`/article/:id`, `/bundle/:id`); `/bases-adolescentes` redireciona `301` → `/abracos`.
   - Anexos individuais permanecem no Google Drive; **`.zip` é pré-gerado 1 vez** na importação/publicação e salvo no **Firebase Storage (`zip_url`)** — **zero streaming ZIP em tempo real no Cloud Run** e zero `JSZip` no client.
   - `firestore.indexes.json` (13+ índices), `firestore.rules` e `storage.rules` versionados e testados no emulador.
4. **Contratos & DX de API:**
   - OpenAPI 3.1 gerado pelo FastAPI, exportado em `docs/api/openapi.json` ao final de cada onda com `openapi-diff` no CI. `/scalar` e `/openapi.json` ativos apenas em dev/staging (desabilitados ou restritos a `admin` em `ENV=production`).
5. **Segurança Zero-Trust & Matriz Única RBAC:**
   - **Sessão Admin Same-Origin (`ADR 0004`):** Como o frontend chama `/api/*` em same-origin (`lamed148.com.br/api/*`), o FastAPI troca o Firebase ID Token por um **Firebase Session Cookie chamado `__session`** (`HttpOnly`, `Secure`, `SameSite=Strict`, compatível com Firebase Hosting/CDN que preserva apenas `__session`) via `POST /api/admin/session`, validado com `verify_session_cookie(..., check_revoked=True)`.
   - **Proteção CSRF Obrigatória:** Toda mutação (`POST`/`PUT`/`PATCH`/`DELETE`) autenticada por `__session` exige validação estrita de `Origin`/`Referer` (`https://lamed148.com.br`) + Double-Submit CSRF Token (`X-CSRF-Token`).
   - **Matriz Única RBAC:**
     - `editor` (`role in {"admin", "editor"}`): criar/editar Artigos, Bundles (incluindo `import-drive-folder`), Vídeos (sync incremental + `lesson_key`), Abraços (`+1` e fila de pedidos) e ver Analytics.
     - `admin` (`role == "admin"`): exclusão permanente, importação CSV/JSON e `merge` de Abraços, importação histórica das 27 playlists, `/admin/storage` (órfãos + rebuild summaries) e `/admin/settings` (papéis + `audit_logs`).
   - **Regras Firebase:** `firestore.rules` fecha 100% do acesso direto pelo client SDK (`allow read, write: if false`); `storage.rules` libera leitura pública apenas em `bundles-zips/`, `covers/` e `about/`, com escrita restrita ao Admin SDK.
   - **Sanitização & Proteção de Borda:** Rich Text sanitizado duplamente (`nh3` no backend + `DomSanitizer` nativo no SSR + `DOMPurify` sob `isPlatformBrowser` no client; proibição de `bypassSecurityTrustHtml`). `POST /api/teen-bases/requests` protegido por App Check (Replay Protection) + Honeypot + Rate Limit usando `TRUSTED_PROXY_COUNT` configurável em `X-Forwarded-For`.
   - **Headers & CSP Completa:** HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, e CSP com `frame-ancestors 'none'`, `sha256`/nonce para o mini-script inline anti-FOUC no `<head>` e allowlist explícita para: Typekit (`use.typekit.net`, `p.typekit.net`), YouTube (`www.youtube-nocookie.com`, `i.ytimg.com`), Storage/Drive legado (`firebasestorage.googleapis.com`, `lh3.googleusercontent.com`), Firebase Auth/Google Sign-In (`identitytoolkit.googleapis.com`, `securetoken.googleapis.com`, `accounts.google.com`, `apis.google.com`), Anti-Bot (`www.google.com`, `www.gstatic.com`, `challenges.cloudflare.com`), Formspree (`formspree.io`), GA4/GTM (`www.googletagmanager.com`, `www.google-analytics.com`) e VLibras opt-in (`vlibras.gov.br`).
6. **Resiliência & Observabilidade:**
   - Integrações externas (YouTube, Google Drive, GA4) com timeout explícito, retry com backoff + jitter e Circuit Breaker. Probes `/livez` e `/readyz`. Logs estruturados JSON sem PII.

---

## 3. Direção Visual Consolidada (Híbrida Orgânica)

- **Design System Soberano:** `01-design-system-e-shell.md` (Tokens 3-Tier, 3 temas Claro `#fffaf2` / Escuro `#1c130a` / Alto Contraste `#000000`+`#facc15`, fonte **Caecilia** `300/400/700/800`, WCAG 2.2 AAA + APCA).
- **Composição Híbrida:** Variante C na Home, Variante A nos catálogos e Variante B no `/sobre`.

---

## 4. Mapa de Subspecs

| # | Subspec | Escopo Coberto |
| :---: | :--- | :--- |
| **01** | [01-design-system-e-shell.md](01-design-system-e-shell.md) | Tokens 3-Tier, 3 Temas, Anti-FOUC SSR, Acessibilidade WCAG 2.2 AAA, Responsividade 5 viewports e 18 Componentes Reutilizáveis |
| **02** | [02-home.md](02-home.md) | Página Inicial (`/` — SSR+CDN): Bento Hub, KPI tiles, Hero do Bundle Ativo, 3 Artigos, Vídeos, Bloco Apoie (sem PIX) + Equipe |
| **03** | [03-artigos.md](03-artigos.md) | Acervo (`/artigos`) e Leitura (`/article/:id`): 4 Pilares, Busca em cache, Modo Leitura, Gaveta Bíblica, `nh3`/`DOMPurify` |
| **04** | [04-materiais-extras-e-bundles.md](04-materiais-extras-e-bundles.md) | Biblioteca (`/materiais-extras`) e Detalhe (`/bundle/:id`): Trimestres, `zip_url` Storage/CDN, Áudio, Lightbox WebP, Gaveta Bíblica |
| **05** | [05-videos-e-shorts.md](05-videos-e-shorts.md) | Galeria (`/videos`): Abas Longos/Shorts, 27 Playlists trimestrais, `<lmd-video-facade>`, `maxresdefault.jpg`, Cross-link |
| **06** | [06-guia-de-estudos-e-teen-bases.md](06-guia-de-estudos-e-teen-bases.md) | Guia de Estudos (`/guia-de-estudos`): Dataset Bíblico estático (domínio público) + Trilhas de Estudo; redirect `301` `/bases-adolescentes` → `/abracos` |
| **07** | [07-institucional.md](07-institucional.md) | `/sobre` (5 blocos), `/apoie` (100% YouTube + 55/45 SVG nativo + sem PIX), `/contato` (Formspree + FAQ), `/siga-nos` (Link-in-Bio SSR), Legais |
| **08** | [08-admin-e-observabilidade.md](08-admin-e-observabilidade.md) | Painel `/admin`: Session Cookie RBAC (`admin`/`editor`), CRUDs, Drive Import, Analytics, Storage/Órfãos, `audit_logs`, `/livez` & `/readyz` |
| **09** | [09-banco-finops-e-automacao-editorial.md](09-banco-finops-e-automacao-editorial.md) | Otimização Firestore (`meta/*`, 13+ índices, chunking `<= 400`), FinOps Cloud Run (`1Gi`), Pasta Mágica Drive (`<= 80MB`, sem vídeo no ZIP), Taxonomia |
| **10** | [10-abracos-e-ranking-teen.md](10-abracos-e-ranking-teen.md) | Abraços (`/abracos` e `/admin/abracos`): `teen_bases` (`is_active`), `meta/abracos_kpis` (< 1MB), LGPD Art. 14 + TTL Policy, Mapa 27 UFs + Mundo, Import/Merge |
| **11** | [11-ux-cognitiva-motion-e-interatividade.md](11-ux-cognitiva-motion-e-interatividade.md) | UX Comportamental (Sistema 1/2, Hick/Fitts/Miller, Recuperação Guiada, Anti-Dark Patterns), Motion CSS/WAAPI 0 KB e Telemetria GA4 |
| **12** | [12-seo-aeo-geo.md](12-seo-aeo-geo.md) | SEO Técnico (SSR 404/503 real, proxy SEO no domínio principal, canonicidade), AEO (JSON-LD completo), GEO (`llms.txt`) e Core Web Vitals |

---

## 5. Catálogo de ADRs (`docs/adrs/`)

- **ADR 0001 (Aceita):** DDD pragmático enxuto no backend FastAPI (+ prevalências Lamed: Caecilia, RFC 9457).
- **ADR 0002 (Onda 0):** Angular SSR Híbrido + Proxy SEO no domínio `lamed148.com.br`.
- **ADR 0003 (Onda 0):** Firestore Expand & Contract + `zip_url` / WebP no Firebase Storage.
- **ADR 0004 (Onda 0):** Segurança Zero-Trust no `/admin` (Firebase Session Cookie `HttpOnly` + RBAC `admin`/`editor` + `firestore.rules`/`storage.rules`).
