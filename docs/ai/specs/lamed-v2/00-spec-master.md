# Spec Master — Reestruturação Greenfield Lamed v2 (`lamed148.com.br`)

> **Status:** Proposta para Aprovação (Prontidão Arquitetural: 100%)  
> **Data:** 2026-12-08  
> **Estilo de Domínio e Aplicação:** DDD pragmático enxuto (modelo híbrido + Use Cases em todos os módulos + Unit of Work restrito a lotes atômicos/stores transacionais — conforme [ADR 0001](../../../adrs/0001-adopt-ddd-pragmatico.md))

---

## 1. Visão Geral & Objetivos da Reestruturação

Reescrever do zero a plataforma **Lamed** (`lamed148.com.br`) com paridade funcional completa em relação à produção atual, adição do módulo **`teen-bases`** e adoção do **Redesign Orgânico Híbrido** (Bento modular com recortes côncavos + identidade editorial quente em Caecilia), preservando 100% dos dados em produção no Firestore (`lamed-148`) e elevando SEO/GEO/AEO, acessibilidade (WCAG 2.2 AAA + APCA), segurança Zero-Trust e testabilidade ($\ge 80\%$ de cobertura).

### Escopo Fechado
- **Acesso Público (sem login):** Home, Artigos, Materiais Extras (Bundles), Vídeos & Shorts, Guia de Estudos + `teen-bases`, Sobre, Apoie, Contato, Siga-nos, Termos de Uso e Política de Privacidade.
- **Acesso Restrito (`/admin`):** Autenticação obrigatória via Firebase Auth com Custom Claim `role=admin` verificada server-side no FastAPI.

---

## 2. Arquitetura de Alto Nível (System Design)

```mermaid
flowchart LR
    User["Usuário / Crawler / LLM"] --> CDN["Firebase App Hosting / CDN"]
    CDN --> SSR["Angular Standalone + Signals (SSR Híbrido)"]
    SSR -->|"REST JSON + OpenAPI 3.1"| API["FastAPI Backend (Cloud Run southamerica-east1)"]
    API --> FS["Cloud Firestore (lamed-148)"]
    API --> Auth["Firebase Auth (ID Token + Claims)"]
    API --> AppCheck["Firebase App Check (reCAPTCHA Enterprise)"]
    API --> YT["YouTube Data API v3"]
    API --> Drive["Google Drive (Anexos de Bundles)"]
    API --> Bible["API / Dataset Bíblico"]
    API --> GA["GA4 / Search Console API"]
```

### Decisões Estruturais Consolidadas
1. **Frontend:** Angular Standalone com Signals + Tailwind CSS + SSR Híbrido (prerender em páginas estáticas `/`, `/sobre`, `/apoie`, `/contato`, `/siga-nos`, `/termos-de-uso`, `/politica-de-privacidade` e SSR com cache CDN em `/article/:id` e `/bundle/:id` para OG tags, JSON-LD e GEO/AEO).
2. **Backend:** FastAPI em Google Cloud Run (`southamerica-east1`), estruturado em módulos de domínio (`articles`, `bundles`, `videos`, `bible`, `teen_bases`, `contact`, `seo`, `admin_analytics`), cada um com:
   - `router.py` (HTTP + validação Pydantic + erros RFC 9457)
   - `use_cases/` (1 caso de uso por fluxo de negócio)
   - `repositories/` (acesso Firestore; UoW apenas para lotes atômicos multi-documento)
   - `schemas.py` / `domain.py` (Value Objects e regras de negócio puras)
3. **Dados & Migração (Zero Downtime):**
   - Compatibilidade direta com coleções existentes em `lamed-148` (`articles`, `bundles`, `videos`, etc.).
   - Estratégia **Expand & Contract** para novos campos opcionais (`slug`, `reading_time_minutes`, `teen_base_ref`).
   - Preservação de todas as URLs indexadas (`/article/:id` e `/bundle/:id`), com suporte a redirect `301` caso slugs amigáveis sejam habilitados no futuro.
   - Anexos de bundles permanecem no Google Drive (download individual + ZIP via JSZip no client com fallback streaming `/bundles/{id}/download-zip` no backend).
4. **Contratos & DX de API:**
   - OpenAPI 3.1 fiel gerado pelo FastAPI, servido em `/scalar` (Scalar UI) e versionado em `docs/api/openapi.json` com verificação `openapi-diff` no CI.
   - Respostas de erro padronizadas em **RFC 9457 (`application/problem+json`)**.
5. **Segurança Zero-Trust:**
   - `/admin/*` protegido por verificação server-side de Firebase ID Token + Custom Claim `role == "admin"` (nunca confiar apenas no frontend).
   - Endpoints públicos de escrita (ex.: `POST /teen-bases/requests`) protegidos por Firebase App Check (reCAPTCHA Enterprise) + Honeypot + Rate Limiting; `/contato` via Formspree + Honeypot (sem expor SMTP no backend).
   - Headers de segurança obrigatórios: HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`.
   - Zero segredos em texto puro; credenciais via 1Password (`op://`) em dev e Secret Manager no Cloud Run.
6. **Resiliência Defensiva & Observabilidade:**
   - Integrações externas (YouTube, Google Drive, API Bíblia, GA4) protegidas por timeout explícito (3–8s), retry com backoff exponencial + jitter (apenas erros transitórios) e Circuit Breaker.
   - Probes `/livez` (liveness) e `/readyz` (readiness checando Firestore).
   - Logs estruturados JSON sem PII.

---

## 3. Direção Visual Consolidada (Híbrida Orgânica)

- **Design System:** Tokens 3-Tier, 3 temas obrigatórios (**Claro `#fffaf2`**, **Escuro `#2c1e10`**, **Alto Contraste `#000000`/`#facc15`**), fonte oficial **Caecilia** (`300/400/700/800`), proporção **60-30-10**, contraste **WCAG 2.2 AAA + APCA (`Lc >= 75`)**.
- **Composição Híbrida:**
  - **Home:** Variante C (Bento Modular com 2 tiles de atalho + Hero escuro com preview aninhado + 3 cards com entalhe + bloco de apoio).
  - **Catálogos (`/artigos`, `/materiais-extras`, `/videos`, `/guia-de-estudos`):** Variante A (Hero escultural com recortes côncavos + cards com entalhe circular superior direito).
  - **Sobre (`/sobre`):** Variante B (Hero claro em moldura escura + faixa de manifesto da letra **Lamed ל** + split 50/50 + equipe).

---

## 4. Mapa de Subspecs (Uma por Módulo / Parte do Sistema)

| # | Subspec | Escopo Coberto |
| :---: | :--- | :--- |
| **01** | [01-design-system-e-shell.md](01-design-system-e-shell.md) | Tokens 3-Tier, 3 Temas, Tipografia Caecilia, Componentes Orgânicos (Notched Card, Sculptural Hero), Navbar, Footer, A11y |
| **02** | [02-home.md](02-home.md) | Página Inicial (`/`): Bento Hub, KPI tiles, Hero do Bundle Ativo, Vitrine de Artigos, Bloco Apoie + Equipe |
| **03** | [03-artigos.md](03-artigos.md) | Acervo (`/artigos`) e Leitura (`/article/:id`): Busca, Filtros, Modo Leitura, JSON-LD `Article`, Share WhatsApp/Telegram |
| **04** | [04-materiais-extras-e-bundles.md](04-materiais-extras-e-bundles.md) | Biblioteca (`/materiais-extras`) e Detalhe (`/bundle/:id`): Trimestres, 7 tipos de recursos, Download Individual e `.ZIP` |
| **05** | [05-videos-e-shorts.md](05-videos-e-shorts.md) | Galeria (`/videos`): Abas Longos/Shorts, Player `youtube-nocookie`, Paginação por cursor, Sync YouTube |
| **06** | [06-guia-de-estudos-e-teen-bases.md](06-guia-de-estudos-e-teen-bases.md) | Guia de Estudos (`/guia-de-estudos`): Consulta `/bible/chapter` e `/bible/verse` + Trilhas Bíblicas *(Abraços & Ranking Teen detalhados na Subspec 10)* |
| **07** | [07-institucional.md](07-institucional.md) | `/sobre`, `/apoie` (PIX + Gráfico Transparência + Membros YT), `/contato` (App Check), `/siga-nos`, `/termos-de-uso`, `/politica-de-privacidade` |
| **08** | [08-admin-e-observabilidade.md](08-admin-e-observabilidade.md) | Painel `/admin`: Auth Claims, CRUDs, Sync YouTube, Analytics GA4/GSC, OpenAPI/Scalar, Probes `/livez` & `/readyz`, CI/CD |
| **09** | [09-banco-finops-e-automacao-editorial.md](09-banco-finops-e-automacao-editorial.md) | Otimização Firestore (`meta/home_summary`, índices, cache Single-Flight), FinOps Cloud Run (`zip_url` em Storage/CDN), Pasta Mágica do Drive (Opção A) e Taxonomia Unificada (`lesson_key`, 27 playlists, 4 pilares) |
| **10** | [10-abracos-e-ranking-teen.md](10-abracos-e-ranking-teen.md) | Abraços do Lamed (`/abracos` e `/admin/abracos`): Mapa 27 UFs + Internacionais, Pódio/Ranking LGPD-safe, Importador CSV/JSON, `+1` rápido, Merge anti-duplicata e fila de pedidos |
| **11** | [11-ux-cognitiva-motion-e-interatividade.md](11-ux-cognitiva-motion-e-interatividade.md) | UX Comportamental/Cognitiva (Sistema 1/2, Leis de Hick/Fitts/Miller, Recuperação Guiada, Anti-Dark Patterns), Motion Design (CSS/WAAPI 0 KB, Apple Fluid, `deltaTime`, `prefers-reduced-motion`) e Telemetria GA4 |
| **12** | [12-seo-aeo-geo.md](12-seo-aeo-geo.md) | SEO Técnico (SSR sem Soft 404, canonicidade, redirects 301), AEO (Schema.org JSON-LD por rota + E-E-A-T), GEO (`llms.txt`, `llms-full.txt`, `robots.txt` para IAs), Open Graph/Discover e Core Web Vitals |

---

## 5. Catálogo de ADRs Recomendadas (`docs/adrs/`)

- **ADR 0001 (Aceita):** DDD pragmático enxuto no backend FastAPI.
- **ADR 0002 (Planejada):** Angular SSR Híbrido no Firebase App Hosting/Cloud Run para SEO, OG Tags e GEO/AEO.
- **ADR 0003 (Planejada):** Compatibilidade Firestore `lamed-148` via Expand & Contract + manutenção do Google Drive para anexos de Bundles.
- **ADR 0004 (Planejada):** Segurança Zero-Trust no `/admin` (Firebase Auth Custom Claims + App Check no `/contato`).

---

## 6. Estratégia de Testes & Critérios de Aceite Globais

- **Backend (Pytest):** Pirâmide Unit (domínio/Use Cases com repositórios em memória) + Integration (FastAPI `TestClient` + emulador/fake Firestore) + Contract (validação OpenAPI 3.1). Cobertura $\ge 80\%$.
- **Frontend (Vitest/Jest + Playwright):** Unit de Signals/Services + Testes de Componente (6 estados de controle, 4 estados de tela) + E2E Playwright (fluxos críticos + auditoria `axe-core` WCAG 2.2 AA/AAA nos 3 temas).
- **SEO/GEO Check:** Validação automatizada de `/sitemap.xml`, `/rss.xml`, `/llms.txt`, `/llms-full.txt`, `/robots.txt` e JSON-LD.
