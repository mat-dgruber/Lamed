# System Design: Lamed v2 — Portal de Conteúdo (`lamed148.com.br`)

<!-- Fonte canônica: templates/architecture/system-design.md (guia-system-design-sistemas-distribuidos.md §1, The 4-Step Blueprint) — alinhado a 00-spec-master.md e 09-banco-finops-e-automacao-editorial.md -->

> Documento vivo alinhado à especificação Lamed v2 (`docs/ai/specs/lamed-v2/00-spec-master.md` e `09-banco-finops-e-automacao-editorial.md`) e às ADRs em `docs/adrs/`.

## 1. Escopo e Requisitos

### 1.1. Requisitos Funcionais Essenciais
- **Portal Editorial & Estudos (SSR Híbrido):** Home Bento Hub, Artigos exegéticos (4 pilares), Materiais Extras (Bundles semanais com `zip_url` pré-gerado no Firebase Storage), Guia de Estudos (dataset bíblico estático), Sobre, Apoie (**100% YouTube — sem PIX na v2**), Contato (Formspree), Siga-nos e Legais.
- **Acervo Audiovisual:** Catálogo de **386 vídeos e 27 playlists** (`quarter_key`, abas Longos/Shorts) via `<lmd-video-facade>` lazy com sync incremental e histórico no YouTube Data API v3.
- **Abraços & Ranking Teen (`/abracos`):** Coleção `teen_bases`, KPIs agregados em `meta/abracos_kpis` (~2 KB), mapa SVG de 27 UFs + países, ranking pesquisável e fila `hug_requests` (LGPD Art. 14 sem PII pessoal + Firestore TTL Policy).
- **Painel Administrativo (`/admin`):** Autenticação via Firebase Session Cookie (`__session` `HttpOnly` `SameSite=Strict`) + CSRF (`X-CSRF-Token`) + RBAC (`admin` / `editor`), CRUDs, Pasta Mágica do Google Drive (`import-drive-folder`), GA4/GSC Analytics, gestão de órfãos no Storage e `audit_logs`.
- **SEO / AEO / GEO:** Proxy SSR em `lamed148.com.br` expondo `/sitemap.xml`, `/rss.xml`, `/llms.txt`, `/llms-full.txt` e `/robots.txt`, além de JSON-LD completo por rota.

### 1.2. Fora do Escopo (explicitamente descartado na v2)
- Cobrança via PIX ou checkout próprio (página `/apoie` 100% ecossistema YouTube).
- Autenticação multi-tenant / sistema de contas de leitor público.
- Streaming de vídeo próprio (usa YouTube `youtube-nocookie.com`).
- Streaming de `.zip` em tempo real no Cloud Run (`StreamBundleZip`) ou compactação `JSZip` no navegador.
- Módulo de e-mail/SMTP no backend para `/contato` (envio direto ao Formspree).

### 1.3. Requisitos Não-Funcionais (QARs)
| Atributo | Meta | Como medir |
| :--- | :--- | :--- |
| Disponibilidade | 99,5% mensal (Firebase App Hosting + Cloud Run) | Probes `/livez` e `/readyz` + uptime HTTP |
| Latência / LCP | `p95 < 500 ms` (SSR+CDN) e `LCP < 2.0s` na Home | Lighthouse / Core Web Vitals / logs Cloud Run |
| Consistência | AP no Firestore + atomicidade em lote (`<= 400 ops/batch`) | Testes de integração e recálculo determinístico de `meta/*` |
| Durabilidade | Preservação 100% dos dados `lamed-148` via Expand & Contract | Export Firestore + validação de `firestore.indexes.json` |
| Acessibilidade | WCAG 2.2 AAA (`#2c1e10` em `#f8941b` = `7.11:1`, Dark `#1c130a`) | `axe-core` + Playwright em 5 viewports |

## 2. Estimativas de Ordem de Grandeza (Back-of-the-Envelope)
| Métrica | Estimativa (v2 atual) | Estimativa (5 anos) | Base de cálculo |
| :--- | :--- | :--- | :--- |
| Usuários ativos diários (DAU) | ~150–400 | ~1.500 | ~11.871+ visitas/mês ÷ 30 + crescimento sazonal |
| Acervo inicial migrado | 386 vídeos (27 playlists), 44+ bundles, 28+ artigos | ~1.200 vídeos, ~300 bundles | Dados reais em produção no Firestore `lamed-148` |
| QPS de leitura / escrita | 0,05–0,2 / 0,001 | 0,5 / 0,02 | Workload ~99% leitura / ~1% escrita semanal |
| Storage total | ~2–4 GB (`bundles-zips/` + `covers/` WebP) | ~15 GB | Teto `<= 80 MB`/ZIP sem `.mp4`/`.mov` no pacote |
| Memória Cloud Run API | **`--memory=1Gi`**, `--cpu=1`, `--concurrency=40` | `--memory=1Gi` (escala horizontal `min=0`) | Folga de `/tmp` tmpfs no `import-drive-folder` sem OOM |
| Cache In-Memory & `meta/*` | `meta/home_summary` (~4 KB), `meta/abracos_kpis` (~2 KB), índice `< 500` docs | `< 30 MB` RAM | Single-Flight Lock + TTL com Jitter (±15%) |

## 3. Arquitetura de Alto Nível (High-Level Design)
```mermaid
flowchart LR
    User["Usuário / Crawler / LLM"] --> CDN["Firebase App Hosting / CDN (s-maxage=300)"]
    CDN --> SSR["Angular Standalone + Signals (SSR Híbrido + Proxy SEO)"]
    SSR -->|"Same-Origin /api/* + __session"| API["FastAPI Cloud Run (southamerica-east1 · 1Gi)"]
    API --> FS["Cloud Firestore (lamed-148 · 17 índices)"]
    API --> Storage["Firebase Storage / CDN (bundles-zips, covers, about)"]
    API --> Auth["Firebase Auth (RBAC: admin / editor)"]
    API --> AppCheck["Firebase App Check (reCAPTCHA Enterprise)"]
    API --> External["YouTube Data API v3 · Google Drive (drive.readonly) · GA4/GSC"]
```

## 4. Deep Dive e Gargalos
### 4.1. Consistência de Dados (CAP / PACELC)
- Cloud Firestore opera como store de documentos (AP em leituras distribuídas com consistência eventual nas réplicas e consistência forte em transações/batches).
- Operações em lote (import de 386 vídeos, import CSV de Abraços e `merge`) usam chunking obrigatório de `<= 400 ops/batch` (abaixo do teto de 500 ops) e recálculo determinístico de `meta/stats` e `meta/abracos_kpis` para eliminar drift.

### 4.2. Camada de Borda e Roteamento
- Domínio canônico `https://lamed148.com.br` com TLS gerenciado pelo Firebase App Hosting / CDN.
- `server.ts` normaliza query params de tracking (`?fbclid`, `?igshid`, `?utm_*`, `?gclid`) antes de resolver cache, evitando Cache MISS em tráfego de Instagram/TikTok/WhatsApp.
- `server.ts` retorna HTTP `404` real ou `503` (`Cache-Control: no-store`) conforme resposta da API, evitando Soft 404.

### 4.3. Persistência e Índices
- Evolução Zero-Downtime via **Expand & Contract** sobre `lamed-148`, com List-Detail Split (`.select([...])`) em todas as listagens e 17 índices compostos versionados em `firestore.indexes.json`.
- `.zip` pré-gerado 1× no import (`bundles-zips/{lesson_key}.zip`) e imagens em WebP (`covers/`) eliminam streaming pesado no Cloud Run.
- `hug_requests` utiliza Firestore TTL Policy (`expire_at`: `+90d` na criação, `+30d` após resolução).

### 4.4. Caching
- **CDN SSR:** `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600` nas rotas dinâmicas; `RenderMode.Prerender` nas 4 rotas estáticas (`/apoie`, `/contato`, `/termos-de-uso`, `/politica-de-privacidade`).
- **Backend FastAPI:** Cache in-memory com Single-Flight Lock + TTL Jitter (±15%) para `meta/home_summary`, índice de busca de artigos (`< 500` docs), `sitemap.xml` e `rss.xml`, invalidado nas mutações do `/admin`.

### 4.5. Integrações Externas e Resiliência
- Sem broker de mensageria separado na v2; sincronizações (YouTube Data API v3, Google Drive `drive.readonly`, GA4) são disparadas sob demanda no `/admin` com `httpx` assíncrono, timeout explícito (`60s` no import Drive), retry com backoff + jitter e Circuit Breaker.

### 4.6. Observabilidade
- Probes Cloud Run: `GET /livez` (`200 OK`) e `GET /readyz` (leitura leve Firestore com timeout `2s`).
- Logs estruturados JSON sem PII (`request_id`, `status_code`, `duration_ms`), erros padronizados em RFC 9457 (`application/problem+json`) e trilha de auditoria administrativa em `audit_logs` (`actor_uid_hash`).

## 5. Decisões Registradas
| ADR | Decisão |
| :--- | :--- |
| [docs/adrs/0001-adopt-ddd-pragmatico.md](../adrs/0001-adopt-ddd-pragmatico.md) | DDD pragmático enxuto no backend FastAPI (+ prevalências Lamed: Caecilia e RFC 9457). |
| [docs/adrs/0002-angular-ssr-hibrido.md](../adrs/0002-angular-ssr-hibrido.md) | Angular SSR Híbrido (`Server` + `Prerender`) e Proxy Same-Origin/SEO em `lamed148.com.br`. |
| [docs/adrs/0003-firestore-expand-contract-e-storage-zips.md](../adrs/0003-firestore-expand-contract-e-storage-zips.md) | Firestore Expand & Contract, `meta/*` leves, ZIPs pré-gerados no Storage e FinOps Cloud Run (`1Gi`). |
| [docs/adrs/0004-seguranca-zero-trust-rbac-admin.md](../adrs/0004-seguranca-zero-trust-rbac-admin.md) | Segurança Zero-Trust no `/admin` (`__session` `HttpOnly`, CSRF, RBAC `admin`/`editor` e rules fechadas). |
