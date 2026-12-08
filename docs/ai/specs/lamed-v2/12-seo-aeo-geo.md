# Subspec 12 — SEO Técnico, AEO (Schema.org) e GEO (`llmstxt.org`)

> **Escopo:** Indexação Google/Bing, Google Discover, Previews WhatsApp/Telegram e Descoberta por Motores Generativos (Perplexity, Gemini, Claude Search, ChatGPT Search)  
> **Fundamentação:** Skill `/seo-aeo-geo`, especificação `llmstxt.org` e Diretrizes Google Search Essentials.

---

## 1. SEO Técnico & SSR (Crawling e Indexing)

1. **Angular SSR Híbrido + Zero Soft 404:**
   - Páginas estáticas prerenderizadas (`/`, `/sobre`, `/apoie`, `/contato`, `/siga-nos`, `/termos-de-uso`, `/politica-de-privacidade`) e SSR com cache CDN (`s-maxage=3600, stale-while-revalidate=86400`) nas rotas dinâmicas (`/article/:id`, `/bundle/:id`, `/abracos`, `/videos`, `/artigos`, `/materiais-extras`).
   - **HTTP 404 Real:** Rotas desconhecidas ou IDs inexistentes/inativos retornam status **HTTP `404 Not Found`** diretamente pelo servidor SSR (eliminando Soft 404s de SPAs).
2. **Canonicidade Estrita & Zero Quebra de Link Equity:**
   - `<link rel="canonical" href="https://lamed148.com.br/..." />` absoluto HTTPS em todas as rotas públicas.
   - Todas as 80 URLs atuais (`/article/:id`, `/bundle/:id` e rotas estáticas) preservadas sem quebra; se slugs amigáveis forem habilitados no futuro, redirect **HTTP `301`** canônico.
3. **`robots.txt` & Snippets:**
   - Bloqueia `/admin`, `/admin/*` e `/api/`.
   - **Nunca** bloqueia CSS, JS, fontes ou imagens.
   - Libera explicitamente agentes de IA: `GPTBot`, `ChatGPT-User`, `PerplexityBot`, `ClaudeBot`, `Anthropic-AI`, `Google-Extended`.
   - Meta tag padrão em páginas indexáveis: `<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">`.
   - `/admin/*` marcado com `noindex, nofollow`.
4. **Links Semânticos:** Toda navegação usa `<a href="...">` real (nunca `div (click)` sem `href`); links externos usam `rel="noopener noreferrer"` (e `ugc`/`nofollow` onde aplicável).

---

## 2. AEO — Matriz Completa de Dados Estruturados (Schema.org JSON-LD)

| Rota | Schemas JSON-LD Obrigatórios | Objetivo AEO / E-E-A-T |
| :--- | :--- | :--- |
| **`/` (Home)** | `Organization` (`sameAs`: YouTube, Instagram, TikTok `@Lamed148`) + `WebSite` (`SearchAction` → `/artigos?q={search_term_string}`) | Identidade de entidade + Sitelinks Search Box |
| **`/article/:id`** | `Article` (`headline`, `author`, `datePublished`, `dateModified`, `image`, `keywords`, `inLanguage: pt-BR`) + `BreadcrumbList` | Rich results, Google Discover e citação exata por LLMs |
| **`/bundle/:id`** | `LearningResource` + `VideoObject` (quando houver `video_id`) + `BreadcrumbList` | Indexação de aula + vídeo + materiais didáticos |
| **`/videos`** | `ItemList` de `VideoObject` | Descoberta estruturada do acervo de aulas e Shorts |
| **`/sobre`** | `AboutPage` + `Person` (os 5 integrantes da equipe editorial) | **E-E-A-T** (autoria verificável e transparência editorial) |
| **`/contato`** | `ContactPage` + `FAQPage` (4 perguntas frequentes) | Respostas diretas em motores AEO / Google Snippets |
| **`/abracos`** | `WebPage` + `BreadcrumbList` | Descoberta regional das Bases Teen alcançadas |

---

## 3. GEO — Otimização para IAs Generativas (`llmstxt.org`)

1. **Descoberta no `<head>`:** `<link rel="describedby" href="/llms.txt" />` em todas as páginas.
2. **`/llms.txt`:** Sumário executivo em citação Markdown (`> `), links prioritários (incluindo `/abracos` e `/guia-de-estudos`), links para `/sitemap.xml`, `/rss.xml`, `/llms-full.txt` e regras de atribuição.
3. **`/llms-full.txt`:** Base de conhecimento estendida com identidade institucional, taxonomia dos 4 pilares editoriais, mapa completo de rotas v2, FAQ de alta densidade factual e diretrizes de citação.
4. **Sitemap XML (`/sitemap.xml`) & Feed RSS 2.0 (`/rss.xml`):**
   - Gerados dinamicamente pelo backend com `<lastmod>` real de cada artigo e bundle ativo.
   - Cache CDN + invalidação imediata ao publicar/atualizar no `/admin`.

---

## 4. Open Graph, Google Discover & Core Web Vitals

- **Open Graph / Twitter Cards (SSR):** `og:title`, `og:description`, `og:image` ($\ge 1200\text{px}$ de largura, WebP/PNG), `og:url`, `og:site_name="Lamed"`, `og:locale="pt_BR"`, `twitter:card="summary_large_image"` — garantindo cards ricos instantâneos ao compartilhar links no WhatsApp e Telegram.
- **`site.webmanifest`:** Corrigido para `"name": "Lamed — Estudos Bíblicos"`, `"short_name": "Lamed"` e ícones reais (`192×192`, `512×512`).
- **Metas Core Web Vitals:** `LCP < 2.0s` (SSR + preconnect Typekit + `<lmd-video-facade>` + SVG nativo no `/apoie`), `CLS < 0.05` (`aspect-ratio` + skeletons exatos), `INP < 150ms`.

---

## 5. Validação Automatizada no CI

- Executar `geo_checker.py` (skill `/seo-aeo-geo`) verificando `llms.txt`, `llms-full.txt`, `robots.txt` e densidade semântica.
- Teste automatizado de integração validando HTTP `200` em `/sitemap.xml`, `/rss.xml`, `/llms.txt`, JSON-LD válido sem erros de sintaxe e **HTTP `404` real** em `/article/id-inexistente`.
