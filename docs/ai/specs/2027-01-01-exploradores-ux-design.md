# Spec de Design — Evolução UX Admin & Lamed Exploradores (A + B + C)

- **Data:** `2027-01-01`
- **Status:** Aprovada — v2 blindada após `/plan-criticize` + Goldfish Critic (`1a, 2a, 3a, 4 sim`)
- **Origem:** `/design-review` (Admin `32/50`, Exploradores `33/50`) + `/brainstorming` (opção 2: A + B + C)
- **Escopo:** Frontend Angular (`frontend/src/app/admin/`, `frontend/src/app/features/exploradores/`, `frontend/src/app/features/articles/`, `frontend/src/app/features/bundles/`, `frontend/src/app/shared/ui/vertical-switcher/`). Zero mudanças de schema no Firestore ou novos endpoints obrigatórios.

---

## 1. Objetivos & Restrições Não-Negociáveis

1. **Corrigir bugs P0/P1** encontrados no `/design-review` (contraste `1:1` em `high-contrast` no Admin, ausência de `<lmd-skip-link />` e `ariaCurrentWhenActive` em Exploradores, erro silenciado no Guia, `window.confirm` nativo).
2. **Elevar a experiência dos Exploradores** (10–12 anos + pais, professores e líderes da Escola Sabatina) com linguagem lúdica respeitosa, mapa de trilha conectado e kit imprimível.
3. **Conformidade estrita LGPD Art. 14 (Zero-Tracking):**
   - Nenhum cookie novo, nenhum evento de analytics/GA4/PostHog em `/exploradores/*`.
   - Progresso do **Passaporte Local** salvo exclusivamente em `localStorage` do dispositivo, com botão de limpar progresso.
   - Zero *dark patterns* (sem streak punitivo, sem contagem regressiva de FOMO, sem ranking público).
4. **Acessibilidade & Performance (WCAG 2.2 AA/AAA + APCA):**
   - Todos os controles interativos `>= 44x44px` (`--touch-target-min: 2.75rem`).
   - Contraste `>= 4.5:1` (`>= 7:1` em `high-contrast`, zero opacidade arbitrária sobre texto).
   - Animações compositor-only (`transform`, `opacity`) respeitando `@media (prefers-reduced-motion: reduce)` e `@media (prefers-reduced-transparency: reduce)`.

---

## 2. Pacote A — Quick Wins & Correções de Design System

### A1. Área Admin (`frontend/src/app/admin/`)
1. **Contraste 1:1 (`admin-dashboard.component.ts:92`):** remover `hover:text-[var(--text-on-sculpt)]` do link "Importar Pasta do Drive", mantendo `text-[var(--text-on-action)]` (preto `#000000` sobre `#ffffff` no `high-contrast`, ver `tokens.css:275-287`).
2. **Touch targets `>= 44px`:** padronizar botões/selects abaixo de `44px` em `admin-videos`, `admin-articles`, `admin-bundles` e `admin-shell` para `min-h-[var(--touch-target-min)]` (e `min-w-[44px]` em ícones isolados).
3. **Focus ring consistente:** remover overrides locais `focus-visible:outline-[var(--brand-accent)]` em `admin-bundles`, `admin-articles` e `admin-videos` para herdar `var(--border-focus)` global.
4. **Tipografia & Tokens sólidos:** trocar `text-[11px]` por `text-xs` (`0.75rem`) e remover modificadores de opacidade (`/35`, `/50`, `/60`) sobre variáveis CSS semânticas.
5. **Motion & Glass fallback:**
   - Adicionar `@media (prefers-reduced-transparency: reduce)` em `.lmd-admin-topbar` (`backdrop-filter: none; background-color: var(--bg-surface)`).
   - Adicionar `@media (prefers-reduced-motion: reduce)` em `admin-articles.component.ts`.
   - Trocar sombra hardcoded em `admin-shell.component.ts:137` por `var(--shadow-card)`.
6. **Micro-UX & Limpeza:**
   - Substituir `window.confirm` em `admin-bundles.component.ts:1197` por `lmd-modal` de descarte de alterações não salvas.
   - Reduzir *card inception* na lista de recursos (`divide-y divide-[var(--border-subtle)]`) e suavizar `<details>` do Drive (`border-dashed border-[var(--border-subtle)]`).
   - Remover eyebrow redundante `Atalhos Rápidos da Semana` (`admin-dashboard.component.ts:77-79`) e código morto `quickQuery`/`onQuickSearch()` (`admin-shell.component.ts:463,656-674`).

### A2. Vertical Exploradores (`frontend/src/app/features/exploradores/` & `vertical-switcher`)
1. **Acessibilidade de navegação:**
   - Adicionar `<lmd-skip-link />` em `exploradores-shell.component.ts` antes do `<header>`.
   - Adicionar `ariaCurrentWhenActive="page"` nos links de navegação desktop e mobile.
   - Garantir `min-h-[2.75rem]` no link `mailto:` do rodapé.
2. **Tipografia, contraste & toque:**
   - Subtítulo `10–12 anos` de `10px/11px` → `text-xs` (`0.75rem`).
   - Remover opacidades `/90` e `/85` em texto sobre `--bg-sculpt` e `--bg-footer`.
   - Envolver `.exploradores-bento-card:hover` em `@media (hover: hover)`.
   - Ajustar raios concêntricos nos cards internos (`R_inner = max(8px, R_outer - padding)`).
3. **Switch de vertical (`vertical-switcher.component.ts`):**
   - Adicionar `@media (prefers-reduced-transparency: reduce)` para o `backdrop-filter`.
4. **Guia de Estudos (`exploradores-guia.component.ts`) & Filtros `?lesson_key=`:**
   - Implementar suporte a `?lesson_key=` em `ArticleListComponent` e `BundleListComponent` (decisão `2a`).
   - Passar `[queryParams]="{ lesson_key: lesson.lessonKey }"` no link **"Artigos de apoio"** e em **"Kit da Aula"**.
   - Substituir `catchError(() => of({ items: [] }))` por estado explícito de `loading` (skeleton sem CLS), `error` (mensagem + botão **Tentar novamente**) e `empty`.
   - Tornar cards de `apiTrails()` navegáveis (decisão `3a`): `routerLink="/exploradores/artigos"` com `{ pillar: trail.pillar }` (ou `{ book: trail.books[0] }` se não houver `pillar`); manter sem link caso nenhum dos dois exista.
5. **Linguagem & Tokens decorativos:**
   - Renomear **"Bento da Jornada Semanal"** → **"Roteiro da Semana"**.
   - Reduzir eyebrow soup no Hero (manter apenas 1 selo contextual acima do `<h1>`).
   - Ativar `--explorer-amber-decor` (`#f59e0b`) e `--explorer-cyan-decor` (`#0e7490`) apenas em elementos decorativos/selos (nunca como cor de texto sem contraste validado).

---

## 3. Pacote B — Experiência de Expedição Viva (Zero-Tracking)

### B1. "Hoje na Expedição" (`exploradores-today.util.ts`)
- **Data-base canônica (decisão `1a`):** `2027-Q1-L01` inicia no sábado **`2026-12-26`** (cada lição dura 7 dias; `L13` termina em `2027-03-26`).
- **Fuso horário & SSR:** cálculo sempre em **`America/Sao_Paulo`** (via `Intl.DateTimeFormat`) e ativado em `afterNextRender` no browser para eliminar mismatch SSR/cliente entre 21h–23h59 BRT.
- Função pura determinística que recebe `Date` e mapeia:
  - Dia da semana (`Sáb=1, Dom=2, Seg=3, Ter=4, Qua=5, Qui=6, Sex=7`) → etapa destacada em `EXPLORADORES_WEEKLY_STAGES`. `Etapa 08 (Complemento)` nunca recebe o selo `"Hoje"`.
  - Lição ativa do trimestre (`2027-Q1-L01`..`L13`), com fallback seguro para `L01` antes de `2026-12-26` e `L13` após `2027-03-26`.
- Exibido na Home (`ExploradoresHomeComponent`) e no Guia (`ExploradoresGuiaComponent`) com selo visual **"Hoje"** + `aria-label` claro.

### B2. Passaporte Local (`exploradores-passport.service.ts`)
- Serviço Angular `@Injectable({ providedIn: 'root' })` baseado em `signal` + `computed`:
  - Chave: `lamed_exploradores_passport_v1` (escopo do navegador/aparelho, não por perfil infantil).
  - Estrutura JSON minimalista: `{ completedStages: Record<string, number[]> }` (ex.: `{ "2027-Q1-L01": [1, 2, 3] }`).
  - **Resiliência & Hidratação:** carrega `localStorage` somente em `afterNextRender` (com guarda `isPlatformBrowser` + `try/catch` para modo restrito/quota, fallback em memória e validação de tipo ao ler JSON).
  - Métodos: `isCompleted(lessonKey, stageOrder)`, `toggle(lessonKey, stageOrder)`, `completedCount(lessonKey)`, `resetLesson(lessonKey)`.
  - Zero chamadas de rede, zero ID de usuário, zero analytics.
  - Botão discreto **"Limpar marcações"** no Guia (decisão `4`: apaga **apenas a lição atual**, com nota *"salvo apenas neste aparelho"* e feedback via `ToastService`).

### B3. Mapa da Trilha Conectado (`exploradores-home.component.ts` & `exploradores-guia.component.ts`)
- Substitui a grade plana por um **Roteiro da Semana** com linha/trilha SVG/CSS conectando as 8 etapas (`--explorer-amber-decor` e `--explorer-cyan-decor`), mostrando:
  - Número da etapa (`Etapa 01`..`08`), dia (`Sáb`..`Sex` / `Complemento`), título, descrição curta.
  - Estado da etapa: **Concluída** (checkmark local), **Hoje** (destaque) ou **Pendente**.
  - Cada item usa `<button type="button" [attr.aria-pressed]="...">` com alvo clicável `>= 44px` para marcar/desmarcar no Passaporte Local.

### B4. Cartão "Versículo para Guardar" & Missão da Semana
- Card interativo na Home (acessível por teclado com `button` + `aria-expanded` / `aria-controls`):
  - Frente e verso alternados com `@if` (nunca deixa a face oculta acessível no tab order / leitor de tela).
  - Transição `transform`/`opacity` suave; em `prefers-reduced-motion: reduce`, troca instantânea sem flip.

---

## 4. Pacote C — Kit "Pronto para Sábado" (Pais e Professores)

### C1. Dados de Apoio (`exploradores-quarter.data.ts`)
- Estender `ExploradoresQuarterLesson` com campos **opcionais** (retrocompatível):
  - `memoryVerse?: string`
  - `prepMinutes?: number` (default `15`)
  - `familyQuestions?: readonly string[]` (3 perguntas curtas para conversa em família ou classe)
  - `weeklyMission?: string` (desafio prático da etapa 6)
- Preencher dados editoriais iniciais para `2027-Q1-L01`; nas demais (`L02..L13`), exibir fallback editorial honesto (*"Versículo e perguntas desta lição serão publicados em breve — abra o guia e os materiais extras para preparar o sábado."*).

### C2. Bloco "Pronto para Sábado" + Impressão (`@media print`)
- Evolui o bloco para pais/professores na Home e cria seção compacta na lição selecionada/ativa no Guia:
  - Resumo da lição, tempo estimado de preparo (`tabular-nums`), 3 perguntas para conversa, link direto para **Kit da Aula / Materiais Extras** (com `lesson_key`).
  - Botão **"Imprimir guia da semana"** (`window.print()`).
  - Estilos `@media print` (decisão `4`): **imprime apenas a lição selecionada/ativa** (oculta as outras 12), sobrescreve `--bg-canvas`, `--bg-surface`, `--text-primary`, `--text-body`, `--text-muted` para fundo branco / texto preto (seguro em `dark` e `high-contrast`), esconde header, switcher, footer, botões, `lmd-drawer`, `lmd-breadcrumbs` e `lmd-video-facade`.

---

## 5. Estratégia de Testes & Critérios de Aceite

- **Unitários (Vitest, padrão AAA):**
  - `exploradores-today.util.spec.ts`: todos os dias da semana (`Sáb`..`Sex`), início/meio/fim do trimestre e fallback fora do intervalo.
  - `exploradores-passport.service.spec.ts`: `toggle`, `completedCount`, `resetLesson`, SSR sem `localStorage`, JSON corrompido e erro de quota.
  - `exploradores-shell.component.spec.ts`: presença de `<lmd-skip-link />`, `ariaCurrentWhenActive="page"`, `min-h-[2.75rem]` no `mailto:`.
  - `exploradores-guia.component.spec.ts`: `lesson_key` em "Artigos de apoio", estado de erro + retry de `apiTrails`.
  - `exploradores-home.component.spec.ts`: "Roteiro da Semana", card "Versículo para Guardar" acessível por teclado, Kit "Pronto para Sábado".
  - `admin-dashboard.component.spec.ts` / `admin-bundles.component.spec.ts`: hover `high-contrast` seguro, `lmd-modal` de descarte em vez de `window.confirm`.
- **Acessibilidade / Qualidade:**
  - `npm run lint` (`eslint` + `depcruise`) e `npm run typecheck` verdes.
  - `tokens-contrast.spec.ts` verde (nenhuma regressão WCAG/APCA nos 3 temas).
  - Zero chamadas de rede/analytics novas em `/exploradores/*`.

---

## 6. Riscos, Mitigações & Rollback

| Risco | Mitigação |
| :--- | :--- |
| `localStorage` indisponível (aba anônima restrita / SSR) | Guarda `isPlatformBrowser` + `try/catch` com fallback em memória. |
| Impressão A4 quebrar layout ou vazar elementos de navegação | Regras `@media print` escopadas com `display: none` em Chrome/Firefox/Safari. |
| Regressão visual em `high-contrast` | Rodar `tokens-contrast.spec.ts` + evitar opacidades sobre variáveis CSS. |
| Escopo grande em um único PR | Dividir implementação em 3 commits/PRs independentes: **PR 1 (Pacote A)** → **PR 2 (Pacote B)** → **PR 3 (Pacote C)**. |

- **Rollback:** cada pacote é puramente aditivo em frontend (zero migração de banco). Reverter qualquer PR via `git revert` restaura o comportamento anterior imediatamente.
