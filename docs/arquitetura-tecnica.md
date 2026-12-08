# Arquitetura Técnica — Plataforma `lamed148.com.br`

> Informações obtidas por meio de inspeção dos headers HTTP, arquivos públicos (`robots.txt`, `sitemap.xml`, `rss.xml`, `llms.txt`, `llms-full.txt`, `site.webmanifest`) e análise estática dos bundles JavaScript compilados da aplicação.

---

## 1. Visão Geral da Stack

| Camada | Tecnologia / Serviço | Evidência Observada |
| :--- | :--- | :--- |
| **Frontend** | **Angular** (SPA com *lazy loading* de rotas e `data-beasties-container` para CSS crítico) | `index.html`, `main-JIE7E3XO.js` e 22 chunks JS |
| **Estilização** | **Tailwind CSS** + Design Tokens CSS customizados + **Adobe Typekit** (fonte `caecilia`) | CSS inline em `index.html` e `use.typekit.net/wub6ikz.css` |
| **Hospedagem Web** | **Firebase Hosting** (CDN Fastly/Google GRU, HTTP/2 & HTTP/3) | Headers `x-served-by: cache-gru-...`, `vary: x-fh-requested-host` |
| **Backend / API** | **Google Cloud Run** (`southamerica-east1`) | `https://lamed-backend-957958728332.southamerica-east1.run.app` |
| **Banco de Dados & Storage** | **Cloud Firestore** (`@firebase/firestore`) + **Firebase Storage** | Config Firebase `projectId: "lamed-148"` |
| **Segurança** | **Firebase App Check** + **Google reCAPTCHA Enterprise** + Security Headers | `content-firebaseappcheck.googleapis.com/v1`, HSTS, `X-Frame-Options: SAMEORIGIN` |
| **Analytics & Visualização** | **Google Tag Manager / GA4** + **Chart.js** | `googletagmanager.com/gtag/js`, `/admin/analytics/*` |
| **Manipulação de Arquivos** | **JSZip** (compactação/leitura no cliente) + fallback no backend | `stuk.github.io/jszip`, `/bundles/{id}/download-zip` |

---

## 2. Design System e Acessibilidade

O `index.html` injeta CSS crítico com suporte explícito a três modos visuais e acessibilidade:
- **Tema Claro (`:root`):** Canvas quente `#fffaf2` (creme/papel) com paleta principal em âmbar/laranja (`#f8941b`) e destaque em vermelho vinho (`#940312`), além de tokens de superfície (`#f8fafc`, `#ffffff`) e z-index escalonados (`--z-base: 0` até `--z-toast: 1000`).
- **Tema Escuro (`prefers-color-scheme: dark` / `.theme-dark`):** Superfícies em marrom profundo (`#2c1e10`, `#41301f`) e slate escuro (`#0f172a`, `#1e293b`), texto `#e8d9c7` / `#fffaf2`.
- **Alto Contraste (`prefers-contrast: more` / `.theme-high-contrast`):** Fundo `#000000`, texto `#ffffff` e destaques em amarelo `#facc15`, além de suporte a `forced-colors: active` e `prefers-reduced-motion: reduce`.

---

## 3. Endpoints da API Backend Identificados

Base URL: `https://lamed-backend-957958728332.southamerica-east1.run.app`

### Endpoints Públicos (Leitura)
- `GET /articles/` e `GET /articles/{id}` — Listagem e leitura de artigos teológicos.
- `GET /bundles/`, `GET /bundles/latest`, `GET /bundles/{id}` — Pacotes semanais de materiais extras.
- `GET /bundles/{id}/download-zip` — Geração/download em ZIP dos anexos de um bundle (fallback de backend quando o cliente não compacta via JSZip).
- `GET /videos/` e `GET /videos/{id}` — Catálogo de vídeos e Shorts (`limit`, `only_active`, `is_short`, `start_after_id`).
- `GET /bible/chapter` e `GET /bible/verse` — Consulta de capítulos e versículos bíblicos (usado no módulo de estudo/guia).

### Endpoints Administrativos (Protegidos por Bearer Token Firebase Auth)
Um interceptor HTTP (`Hi`) anexa `Authorization: Bearer <token>` em requisições destinadas à `apiUrl`:
- `POST /admin/sync-youtube` — Sincronização de vídeos do canal `@Lamed148` para o banco.
- `GET /admin/analytics/overview`
- `GET /admin/analytics/realtime`
- `GET /admin/analytics/status`
- `GET /admin/analytics/top-content`
- `GET /admin/analytics/traffic-sources`

---

## 4. Estratégia de SEO, AEO e GEO (Descoberta por IAs)

A plataforma implementa práticas modernas de otimização tanto para buscadores tradicionais quanto para motores generativos (**GEO / AEO**):
1. **`robots.txt`:** Bloqueia `/admin` e `/api/`, mas libera explicitamente crawlers de IA (`GPTBot`, `ChatGPT-User`, `PerplexityBot`, `ClaudeBot`, `Anthropic-AI`, `Google-Extended`).
2. **`llms.txt` e `llms-full.txt` (`<link rel="describedby" href="/llms.txt">`):** Documentação estruturada seguindo o padrão `llmstxt.org`, contendo identidade institucional, mapa de rotas, taxonomia teológica, FAQ em formato AEO e regras de citação/atribuição para LLMs.
3. **`sitemap.xml` Dinâmico:** Lista as 8 rotas estáticas principais, 28 URLs `/article/{id}` e 44 URLs `/bundle/{id}` (total de **80 URLs indexáveis**).
4. **`rss.xml` (RSS 2.0):** Feed atualizado com os artigos publicados.
5. **Dados Estruturados (JSON-LD):** Marcação `Article` para artigos, `VideoObject` para vídeos/bundles, além de `#organization` e `#website`.

---

## 5. Observações de Engenharia

- O arquivo `favicon/site.webmanifest` ainda mantém valores genéricos de template (`"name": "MyWebSite"`, `"short_name": "MySite"` e ícones apontando para `/frontend/public/...`), contrastando com o alto nível de refinamento de SEO/GEO do restante da aplicação.
- O chunk `chunk-BZZ6PLIS.js` contém referências antigas a `instagram.com/lamed.oficial` e `youtube.com/@LamedOficial`, indicando evolução da identidade digital até a consolidação do handle `@Lamed148`.
