# Changelog

Todas as mudanças notáveis deste projeto são documentadas aqui.

O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o versionamento segue [SemVer 2.0.0](https://semver.org/lang/pt-BR/).

## [Unreleased]
### Adicionado
- Skill `video-cortes`: reels e Shorts tirados do vídeo longo, com escolha de trechos, gancho visual nos primeiros segundos, enquadramento, legenda, artes e capa em 9:16. A revisão passa a procurar zoom que estica a imagem.
- Skill `video-publicacao`: legenda conferida em `.srt` e `.sbv`, capa, títulos, descrições, capítulos, tags e lista de envio ao YouTube, com script que aponta falas vazias, sobrepostas ou com tempo invertido.
- Nova vertical **Lamed Exploradores** (`lamed148.com.br/exploradores`) para pré-adolescentes (10–12 anos) e pais/professores/líderes, com identidade cartográfica + Bento, shell declarativo `[data-vertical="exploradores"]` (zero FOUC), 3 temas WCAG/AAA (`light`, `dark`, `high-contrast`), `VerticalSwitcherComponent` bidirecional, trilha do 1º Tri 2027 (13 lições + 8 etapas), ADR `0008`, assets oficiais em `frontend/public/assets/exploradores/` e suíte E2E Playwright (`frontend/e2e/exploradores.spec.ts`).
- Suporte multi-vertical no backend (`vertical: 'adolescentes' | 'exploradores'`, default `'adolescentes'`, erro `422` RFC 9457), backfill idempotente (`backend/scripts/backfill_vertical.py`), particionamento de `SingleFlightCache` e `meta/*`, `slug` de artigos globalmente único, `lesson_key` escopado por `(effective_vertical, effective_lesson_key)`, namespace de Storage no import do Drive, preservação de `vertical` em `sync_youtube`, filtros/badges no `/admin` e URLs canônicas em `sitemap.xml`/`rss.xml`/`llms.txt` (+ `docs/api/openapi.json` atualizado).
- Conformidade **LGPD Art. 14** nas rotas `/exploradores/*`: bloqueio de carregamento do GA4 (`G-6XRD5FCRNY`) em `index.html`, `NavigationStart`/`NavigationEnd` (`urlAfterRedirects`) antes do `history.pushState`, e atualização de `/politica-de-privacidade` (mantendo `SeoService` indexável em `/exploradores`).
- Skills `video-visual` e `video-som`: amostras e animação das artes, zoom, cor, trilha e efeitos dos vídeos, com catálogo de modelos, músicas e efeitos já usados.
- Skills `video-licao`, `video-decupagem` e `video-revisao`: base do fluxo de edição dos vídeos do Lamed e dos Exploradores, com perfil de cada canal, regras do Premiere, duas paradas para aprovação e script que mede volume, pico e canais do áudio.
- Skill `estudio-visual`: guia único que escolhe entre 57 skills de terceiros para vídeo, animação, cena 3D, jogo web e movimento de interface, com origem e licença em `ORIGEM.md`.
- Integração completa do GA4 (`G-6XRD5FCRNY` / `Property ID 495439954`) com `Ga4AnalyticsProvider` no backend, `AnalyticsService` no frontend e eventos de engajamento (`video_play`, `bundle_zip_download`, `hug_request_submit`).
- Configuração de `firebase.json` para deploy de `storage.rules`, tokens de download em `FirebaseStorageClient` e referência a `/llms.txt` no `robots.txt`.

### Corrigido
- Normalização de contratos admin (`getAnalyticsOverview`, `importDriveFolder`, `importTeenBasesBatch`), prevenção de `NaN` na Visão Geral e prioridade de capa do YouTube em Materiais da Semana.
- Paginação e contagem por UF (`uf_base_counts`) em Abraços & Bases Teen, além de contraste em `KpiCardComponent` e correção do caminho do webmanifest.
