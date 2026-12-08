<!--
================================================================================
LOG DE MANUTENÇÃO DE DOCUMENTAÇÃO
--------------------------------------------------------------------------------
Data       | Autor           | Descrição
--------------------------------------------------------------------------------
2026-12-08 | devops-engineer | Criação da ADR 0002 definindo Angular SSR Híbrido e Proxy SEO no domínio principal.
================================================================================
-->

# ADR 0002: Angular SSR Híbrido e Proxy SEO no Domínio Principal (`lamed148.com.br`)

| Metadado | Detalhe |
| :--- | :--- |
| **Status** | **Aceita** (2026-12-08) |
| **Decisores** | Arquitetura Lamed v2, Tech Lead |
| **Consultados** | SEO/GEO, Frontend, DevOps |
| **Informados** | Equipe Editorial Lamed |
| **Tags** | `frontend`, `angular-ssr`, `seo`, `geo`, `finops`, `app-hosting` |
| **Impacto Sistêmico** | Alto (`frontend/src/server.ts`, `apphosting.yaml`, rotas Angular, proxy SEO) |
| **ADRs Relacionadas** | Extends ADR-0001; Complementa ADR-0003 e ADR-0004 |

## Contexto

A plataforma Lamed (`lamed148.com.br`) publica semanalmente bundles de estudo, artigos exegéticos, vídeos/Shorts e atualizações do ranking de Abraços (`teen_bases`), além de depender fortemente de tráfego orgânico (Google/Bing/Discover), compartilhamento social (WhatsApp/Instagram/TikTok) e descoberta por motores generativos (GEO via `llms.txt` e AEO via JSON-LD).

### Riscos Identificados e Problemas a Resolver:
1. **SPA pura ou Prerender total**: SPA client-only prejudica previews sociais e indexação; por outro lado, `Prerender` global congelaria conteúdo semanal e quebraria rotas dinâmicas sem rebuild completo.
2. **Soft 404 e desindexação em outages**: retornar HTTP `200` com tela de "não encontrado" (Soft 404) ou retornar `404` quando a API está momentaneamente indisponível (`5xx`/timeout) provoca desindexação de URLs válidas no Google.
3. **Fragmentação de domínio e Cache MISS social**: expor `/sitemap.xml`, `/rss.xml`, `/llms.txt` apenas no domínio do Cloud Run gera indexação duplicada; query params de tracking (`?fbclid`, `?igshid`, `?utm_*`, `?gclid`) quebram o cache da CDN em 100% do tráfego social.

---

## 1. Fundamentação Jurídica & Fontes Normativas Diretas

| Diploma Legal / Normativo | Artigos / Dispositivos Principais | Aplicação Prática no Sistema |
| :--- | :--- | :--- |
| **Google Search Essentials & Schema.org** | HTTP Status semântico (`404` vs `503`), `canonical` absoluto, JSON-LD | SSR aguarda dados críticos antes dos headers (`RESPONSE_INIT`) e emite JSON-LD por rota |
| **llmstxt.org (GEO)** | `/llms.txt` e `/llms-full.txt` na raiz canônica | Proxy SSR em `lamed148.com.br` serve os arquivos com cache sem 404 |
| **WCAG 2.2 AAA + APCA** | Anti-FOUC na primeira renderização e CSP estrita | Mini-script inline síncrono no `<head>` protegido por nonce/`sha256` aplica `data-theme` antes do primeiro paint |

---

## 2. Decisão de Arquitetura

Adotar **Angular Standalone + Signals com SSR Híbrido** no Firebase App Hosting (`server.ts` / `apphosting.yaml`), combinando `RenderMode.Server` (com cache CDN realista) nas rotas dinâmicas, `RenderMode.Prerender` apenas nas rotas 100% estáticas e um **Proxy Same-Origin + SEO** no domínio `lamed148.com.br`.

### Direcionadores da Decisão
- Frescor semanal do conteúdo em até 5 minutos sem exigir rebuild/redeploy manual
- Zero 404 em endpoints de descoberta (`/sitemap.xml`, `/rss.xml`, `/llms.txt`, `/llms-full.txt`, `/robots.txt`) no domínio principal
- Comunicação frontend → backend em same-origin (`/api/*`), viabilizando Session Cookie `HttpOnly` `SameSite=Strict` (ADR-0004)

### Opções Consideradas
- Opção A: Angular SPA pura (Client-Side Rendering) em Firebase Hosting estático (descartada — prejudica SEO/AEO/OG dinâmico)
- **Opção B: Angular SSR Híbrido (`Server` + `Prerender`) + Proxy Same-Origin/SEO em `lamed148.com.br` (Eleita)**
- Opção C: SSG / Prerender 100% com webhook de rebuild por publicação (descartada — acopla publicação editorial a tempo de build)

### Matriz de Avaliação de Alternativas (Trade-off Matrix)

| Critério de Avaliação | Opção A: SPA Pura | Opção B: SSR Híbrido (Eleita) | Opção C: SSG Total |
| :--- | :--- | :--- | :--- |
| **Custo / Esforço** | Baixo | Médio | Médio |
| **Latência / Performance** | Média (LCP lento) | Baixa (SSR + CDN `s-maxage=300`) | Muito Baixa |
| **Segurança & Privacidade** | Média (cross-origin) | Alta (proxy same-origin `/api/*`) | Média |
| **Complexidade Operacional** | Baixa | Média (2º Cloud Run SSR) | Alta (rebuild pipeline) |
| **Curva de Aprendizado** | Rápida | Moderada | Moderada |

```text
[Usuário / Crawler / LLM]
        │ HTTPS (lamed148.com.br)
        ▼
[Firebase App Hosting / CDN]
        │ (Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600)
        ▼
[Angular SSR Server (server.ts)]
   ├── Rotas Dinâmicas (RenderMode.Server) ──► Proxy /api/* ──► [FastAPI Cloud Run]
   ├── Rotas Estáticas (RenderMode.Prerender)                     (robots.txt: Disallow: /)
   ├── SEO Proxy (/sitemap.xml, /rss.xml, /llms.txt, /llms-full.txt)
   └── /robots.txt local + Normalização (?fbclid, ?igshid, ?utm_*, ?gclid)
```

---

## 3. Matriz de Implementação Técnica (*IN-CODE*)

### 3.1 Camada de Backend / API Gateway
- **Roteamento SEO & Segurança**: FastAPI expõe `/sitemap.xml`, `/rss.xml`, `/llms.txt` e `/llms-full.txt` consumidos via proxy pelo SSR. A URL direta do Cloud Run (`*.run.app`) serve `robots.txt` com `User-agent: * / Disallow: /` para evitar indexação duplicada.
- **Health Probes**: `/livez` e `/readyz` sustentam o roteamento saudável atrás do proxy SSR.

### 3.2 Camada de Frontend / Client
- **`RenderMode.Server`**: aplicado em `/`, `/siga-nos`, `/sobre`, `/artigos`, `/article/:id`, `/materiais-extras`, `/bundle/:id`, `/videos`, `/guia-de-estudos` e `/abracos`, com header `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600`.
- **`RenderMode.Prerender`**: restrito a `/apoie`, `/contato`, `/termos-de-uso` e `/politica-de-privacidade` (widgets dinâmicos como `<lmd-kpi-abracos>` hidratam apenas no client via `afterNextRender`).
- **Status HTTP Real & Redirects**: `server.ts` retorna HTTP `404` real quando a API responde `404`, HTTP `503` com `Cache-Control: no-store` quando a API falha (`5xx`/timeout), e redirect `301` de `/bases-adolescentes` para `/abracos`.
- **Normalização de URLs**: `server.ts` remove `?fbclid`, `?igshid`, `?utm_*` e `?gclid` da chave de cache/roteamento SSR.
- **Rotas `/admin/*`**: `RenderMode.Client` (ou `noindex, nofollow` sem cache CDN) bloqueadas em `robots.txt`.

### 3.3 Camada de Persistência e Banco de Dados (ANSI SQL)
N/A — o servidor SSR é stateless e não acessa banco diretamente; toda leitura passa pela API FastAPI e persistência em Firestore/Storage (ver ADR-0003).

---

## 4. Matriz de Governança & Ações Institucionais (*OFF-CODE*)

| Ref | Ação Institucional Mandatória | Área Responsável | Base Legal / Normativa | Entregável / Evidência |
| :--- | :--- | :--- | :--- | :--- |
| **OFF-01** | Configurar domínio customizado `lamed148.com.br` e alertas de billing no plano Blaze do Firebase App Hosting | DevOps / Infra | FinOps GCP | Console Firebase App Hosting + Budget Alert |

---

## 5. Prazos Legais de Guarda e Políticas de Retenção

N/A — camada de renderização stateless; logs de acesso HTTP seguem retenção padrão do Cloud Logging.

---

## 6. Matriz de Conformidade e Mitigação de Riscos

| Risco Mapeado no Contexto | Impacto Potencial | Mitigação Arquitetural e Técnica Adotada |
| :--- | :--- | :--- |
| Cache MISS em tráfego de redes sociais | Alto | Strip/normalização de `?fbclid`, `?igshid`, `?utm_*`, `?gclid` no `server.ts` antes da resolução |
| Desindexação por erro transitório do backend | Alto | `RESPONSE_INIT` retorna `503` + `Cache-Control: no-store` em falhas `5xx`/timeout (nunca `404`) |
| FOUC de tema claro/escuro no SSR | Médio | Mini-script inline síncrono no `<head>` protegido por nonce/`sha256` na CSP |

---

## 7. Consequências e Resultados

### Positivas
- **SEO/AEO/GEO completo**: HTML renderizado no servidor com `<link rel="canonical">`, Open Graph `>= 1200px`, JSON-LD e endpoints `sitemap.xml`/`llms.txt` na raiz oficial.
- **Same-Origin Nativo**: elimina CORS complexo e habilita cookies `HttpOnly` `SameSite=Strict` para `/admin`.

### Mitigações e Desafios Gerenciados
- **Latência de propagação de até 5 minutos**: aceita em troca de absorver picos via `s-maxage=300` e `stale-while-revalidate=3600`, sem falsa promessa de purge instantâneo.
- **Custo do 2º Cloud Run (App Hosting)**: mitigado descarregando rotas 100% estáticas para `RenderMode.Prerender`.

### Confirmação
- Testes E2E e checagem automatizada validando HTTP `200` em `/sitemap.xml` e `/llms.txt`, HTTP `404` em `/article/inexistente`, HTTP `503` + `no-store` com API indisponível e redirect `301` de `/bases-adolescentes`.
