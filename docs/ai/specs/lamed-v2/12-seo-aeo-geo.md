# Subspec 12 — SEO Técnico, AEO (Schema.org) e GEO (`llmstxt.org`)

> **Escopo:** Indexação Google/Bing, Google Discover, Previews WhatsApp/Telegram e Motores Generativos (Perplexity, Gemini, Claude Search, ChatGPT Search)  
> **Fundamentação:** Skill `/seo-aeo-geo`, `llmstxt.org` e Google Search Essentials.

---

## 1. SEO Técnico, SSR & Proxy no Domínio Principal

1. **Angular SSR Híbrido (Sem Congelar Conteúdo Semanal):**
   - `RenderMode.Server` com `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600` em `/`, `/siga-nos`, `/sobre`, `/artigos`, `/article/:id`, `/materiais-extras`, `/bundle/:id`, `/videos`, `/guia-de-estudos` e `/abracos`.
   - `RenderMode.Prerender` estritamente em `/apoie`, `/contato`, `/termos-de-uso` e `/politica-de-privacidade`.
   - Normalização de query params de tracking (`?fbclid`, `?igshid`, `?utm_*`, `?gclid`) no `server.ts` para evitar Cache MISS em tráfego social.
2. **Proxy SEO no Domínio `lamed148.com.br` (Zero 404):**
   - O servidor SSR (`server.ts` / `apphosting.yaml`) expõe diretamente em `https://lamed148.com.br/`:
     - `/robots.txt` (servido localmente no SSR)
     - `/sitemap.xml`, `/rss.xml`, `/llms.txt`, `/llms-full.txt` (proxy com cache para o FastAPI)
   - A URL direta do Cloud Run da API responde `Disallow: /` em seu próprio `/robots.txt` para evitar indexação duplicada.
3. **HTTP `404` vs `503` Real no SSR (Sem Soft 404 nem Desindexação por Outage):**
   - O SSR aguarda a resolução dos dados críticos da rota antes de enviar headers (`RESPONSE_INIT`):
     - API retorna `404` → SSR responde **HTTP `404 Not Found`** real.
     - API falha com `5xx`/timeout → SSR responde **HTTP `503 Service Unavailable`** com `Cache-Control: no-store` (nunca `404`, evitando desindexação de páginas válidas durante instabilidade).
4. **Canonicidade Estrita & `robots.txt`:**
   - `<link rel="canonical" href="https://lamed148.com.br/..." />` absoluto HTTPS em todas as páginas públicas; `/bases-adolescentes` faz redirect `301` → `/abracos`.
   - `robots.txt` bloqueia `/admin`, `/admin/*`, `/api/` e libera `GPTBot`, `ChatGPT-User`, `PerplexityBot`, `ClaudeBot`, `Anthropic-AI`, `Google-Extended`.

---

## 2. AEO — Matriz Completa de Dados Estruturados (Schema.org JSON-LD)

*(Nota: `<lmd-breadcrumbs>` desabilita emissão de JSON-LD automaticamente em rotas `/admin/*`.)*

| Rota | Schemas JSON-LD Obrigatórios | Objetivo AEO / E-E-A-T |
| :--- | :--- | :--- |
| **`/` (Home)** | `Organization` (`sameAs` `@Lamed148`) + `WebSite` (`SearchAction`) | Entidade oficial + Sitelinks Search Box |
| **`/artigos`** | `CollectionPage` + `ItemList` + `BreadcrumbList` | Descoberta estruturada do acervo |
| **`/article/:id`** | `Article` (`author`, `datePublished`, `dateModified`, `image`, `keywords`) + `BreadcrumbList` | Rich results, Discover e citação por LLMs |
| **`/materiais-extras`** | `CollectionPage` + `ItemList` + `BreadcrumbList` | Descoberta da biblioteca de kits |
| **`/bundle/:id`** | `LearningResource` + `VideoObject` + `BreadcrumbList` | Indexação de aula + vídeo + materiais |
| **`/videos`** | `CollectionPage` + `ItemList` de `VideoObject` | Descoberta do acervo audiovisual |
| **`/guia-de-estudos`** | `WebPage` + `ItemList` (Trilhas) + `BreadcrumbList` | Indexação das trilhas bíblicas |
| **`/sobre`** | `AboutPage` + `Person` (os 5 integrantes) | **E-E-A-T** verificável |
| **`/apoie`** | `WebPage` + `Organization` | Transparência institucional (55%/45%) |
| **`/contato`** | `ContactPage` + `FAQPage` (4 perguntas) | Snippets diretos AEO |
| **`/abracos`** | `WebPage` + `BreadcrumbList` | Alcance regional das Bases Teen |

---

## 3. GEO (`llmstxt.org`), Open Graph & Core Web Vitals

- `<link rel="describedby" href="/llms.txt" />` no `<head>`; `/llms.txt` e `/llms-full.txt` atualizados com todas as rotas v2.
- **Open Graph / Discover:** `og:image >= 1200px` (`maxresdefault.jpg` com fallback `sddefault.jpg` em vídeos; capa WebP `1200×630` no Storage em artigos/bundles), `max-image-preview:large`.
- **`site.webmanifest`:** `"name": "Lamed — Estudos Bíblicos"`, `"short_name": "Lamed"`.
- **Validação CI:** `geo_checker.py`, validação de JSON-LD, HTTP `200` em `lamed148.com.br/sitemap.xml` + `/llms.txt`, HTTP `404` real em `/article/inexistente` e HTTP `503` + `no-store` quando a API falha.
