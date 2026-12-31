# Relatório Consolidado `/review max` — Lamed Exploradores

- **Data:** 2026-12-28
- **Metodologia:** 4 revisores cegos *Goldfish Zero-History* (Read-Only) em paralelo nos 8 eixos normativos.
- **Resumo Executivo:**

| Domínio | 🔴 Bloqueadores | 🟡 Importantes | 🟢 Sugestões/Nits | Veredito Inicial |
| :--- | :---: | :---: | :---: | :---: |
| **Backend & Dados** | 2 | 6 | 6 | FAIL |
| **Segurança & LGPD Art. 14** | 4 | 11 | 5 | FAIL |
| **UI/UX, WCAG 2.2 & Motion** | 6 | 7 | 6 | FAIL |
| **Frontend State, SSR & Drift** | 5 | 6 | 8 | FAIL |

*(Alguns achados como `{"vertical": null}` aparecem em mais de uma lente; todos os bloqueadores reais estão sendo corrigidos em 3 frentes paralelas.)*

## Principais Bloqueadores Corrigidos
1. **Backend:** rejeição `422` de `{"vertical": null}` nos updates/patches (evita bypass de unicidade e downgrade para `adolescentes`); correção de `total_videos` no `_build_stats_fallback` (não duplicar Shorts); remoção de `_VerticalHomeRepositoryProxy`/`_VerticalCacheProxy`; `db.batch()` atômico em `_recalc_all_meta_sync`; `normalize_vertical` em `seo/repository.py`; exclusão de `/exploradores` no `_GA4_PUBLIC_ONLY_FILTER`; alinhamento RBAC de `GET /admin/hug-requests` para `require_admin`.
2. **Segurança & LGPD:** normalização de paths (`//exploradores`, `%2F`, uppercase); bloqueio de GA4 em `/exploradores` e `/admin` (com `popstate` + `NavigationCancel`/`NavigationError`); uso de `pageLocationOrPath` sanitizado em `trackPageView`.
3. **Frontend SSR & State:** `new Headers(this.responseInit.headers)` em `301`/`503` (evita apagar `Content-Type`/`Content-Language`); cancelamento de `companionSub`/`bundleLoadSub` (race conditions); limpeza de `videos()` em `onTabChange`/`handleLoadError`; deep-link `lesson_key` em `VideosPageComponent` e `ExploradoresGuiaComponent`; `driveVertical` sincronizado em `openEditForm`; contraste dark do badge `exploradores` no `/admin`; `isInternalUrl` bloqueando `//`.
4. **UI/UX & A11y:** `<main>` único + skip link funcional em `/exploradores/*`; anel de foco visível no `VerticalSwitcherComponent` (`surface="light"` + `forced-colors`); propagação de `data-vertical` nos portais `lmd-drawer` e `lmd-modal`; `--text-on-wine` em Exploradores dark/HC e `forced-colors` em `tokens.css`; responsividade de header em `1024px`/`320px`; contraste dos gráficos e share URL em `/exploradores/apoie`; link para `/politica-de-privacidade` no footer de Exploradores.
