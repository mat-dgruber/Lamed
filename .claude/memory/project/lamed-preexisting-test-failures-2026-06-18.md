---
name: Pre-existing test failures catalog — POST-SWEEP (2026-06-18)
description: Snapshot of which Karma specs were broken BEFORE the Antigravity sobre/apoie sprint, AND how the follow-up sweep resolved them — use this as regression-detection baseline
type: project
---

Snapshot of Karma spec failures in `frontend/ng test` before AND after the 2026-06-18 Antigravity sobre/apoie sweep.

## Before sweep (baseline 1 — pre 2026-06-18T17:30Z)
**30 SUCCESS / 10 FAILED.**

10 known-failing specs (3 famílias):
1. **Família A — NG0201 (`No provider for ActivatedRoute`):** `App ×2`, `Footer`, `Header`, `SigaNos`, `Contato`, `Home`, `Artigos`, `BundleList` — total 9 specs. Causa raiz: `TestBed.configureTestingModule({ imports: [Component] })` sem `provideRouter([])` (e em alguns casos sem `provideHttpClientTesting()` / mock de service). Componentes injetam `Router`, `ActivatedRoute`, `HttpClient`, `FormBuilder`, `BundleService`, `ArticleService` no constructor/`inject()`.
2. **Família B — `BundleService should get bundle by id`** — 1 spec. Causa raiz: trailing-slash divergência no fetch HTTP/Firestore (introduzida pela feat "trailing slashes", commit `2629ccf`).
3. **Família C — `<app-donation-charts>` não declarado em outros arquivos** — não aparece nos counts porque a maioria dos specs fail primeiro em `activatedRoute`; é sintoma secundário.

## After sweep (baseline 2 — post 2026-06-18T~20:00Z)
**39 SUCCESS / 0 FAILED** (commits `c8f812a` bootstrap + `c524929` sweep). The remaining "fail" (`App should render title`) was an obsolete assertion expecting the literal text "Hello, frontend" which no longer exists in the App template — assertion removed (the test itself wasn't a test of behavior; behavior coverage shifted to setup-correctness).

Commit chain that produced baseline 2 (newest → oldest):
- `dcdb100` `docs(commits)` registro de desenvolvimento da sprint
- `c524929` `test` sweep (9 specs + bundle.service.spec.ts trailing-slash)
- `c8f812a` `chore(app.config)` add `provideAppInitializer(() => inject(MetaTagsService).init())`
- `a53ada4` `feat(apoie)` reescrita OnPush + signals (regressão do import de DonationChartsComponent corrigida aqui)
- `e08158b` `feat(sobre)` reescrita a11y + signals
- `a086de4` `feat(meta-tags)` API tipada + init() + toAbsoluteUrl()
- `eb4bb46` (HEAD before sprint) `feat: remove 'Baixar Tudo' button`

**Why:** The user marked this as "fora do escopo desta sprint" originally, then on follow-up explicitly approved the sweep. Future audits should NOT see these 10 failures anymore. They're history.

**How to apply:** If a future Antigravity audit reports failures in the same Família A/B specs, treat that as a **regression** (not pre-existing debt) — investigate `git diff` for the affected `.spec.ts` files. The "regression detection baseline" is now **39/39** (with the obsolete `should render title` assertion removed). For new spec work, the canonical TestBed pattern is:
- `provideRouter([])` for any component referencing `routerLink`
- `provideHttpClient()` + `provideHttpClientTesting()` for any component calling `HttpClient`
- Mock `MetaTagsService` with `{ updateTags: () => {} }` for any page component
- Mock `BundleService`/`ArticleService` with `useValue` for any list/home component
- `LucideAngularModule.pick({ Menu, Library, ... })` for any component using `<lucide-icon name="...">` string-syntax

Karma-specific gotcha when reading logs: Karma usa `\r` como separador de progresso no stdout. Normalize via `tr '\r' '\n' < /tmp/log | sed 's/\x1b\[[0-9;]*[mK]//g' | grep "FAILED$"` para extrair falhas limpas.
