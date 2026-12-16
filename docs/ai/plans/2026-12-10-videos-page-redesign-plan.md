# Redesign visual da página /videos — Plano de implementação

> **For agentic workers:** Execute task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Nenhum commit sem pedido explícito do usuário.

**Goal:** Trocar o hero vermelho de `/videos` por um cabeçalho editorial com barra sticky, destacar o vídeo mais recente e padronizar os cards de aulas e Shorts no mesmo formato dos cards de artigos e kits, com reels 9:16 uniformes.

**Architecture:** Mudança concentrada em `videos-page.component.ts` e seu spec. O card de vídeo passa a ser um `<article>` próprio com classe `.lmd-video-card` (estilos locais, espelhando `.lmd-article-card` de `article-list.component.ts`), extraído para um `ng-template` reutilizado pelo destaque e pela grade. `lmd-notched-card` deixa de ser usado nesta página. Nenhuma mudança de API, serviço ou backend.

**Tech Stack:** Angular (standalone, control flow `@if`/`@for`, signals), Tailwind com tokens CSS, CSS local no componente (`styles`), Vitest + TestBed com `provideHttpClientTesting`.

## Global Constraints

- Mudança apenas de frontend em `frontend/src/app/features/videos/`. Sem alteração de API, `VideoService`, backend ou Firestore.
- Sem novas dependências e sem novo componente compartilhado.
- Cores, tipografia e espaçamento apenas via tokens (`--brand-accent`, `--text-primary`, `--bg-surface`, `--bg-surface-warm`, `--border-subtle`, `--border-strong`, `--brand-action`, `--text-on-action`, `--text-body`, `--text-muted`). Sem cor arbitrária nem estilo inline.
- Funcionar nos 4 temas: Claro, Escuro, Capycro e Alto Contraste.
- WCAG 2.2 AA, `:focus-visible` explícito, alvos de toque de 44px (botão de seta com `--check: 2.75rem`), `prefers-reduced-motion` respeitado.
- Testes no padrão AAA.
- Sem ADR (nenhuma decisão estrutural nova). Se o padrão de card precisar ser extraído para outra página no futuro, registrar ADR antes.
- Fora de escopo: trimestres vazios, contador "Playlists —", rótulo duplicado do seletor (mantido como está nesta entrega).

---

## Mapa de arquivos

- **Modify:** `frontend/src/app/features/videos/videos-page.component.ts` (template, computeds, estilos do card e do destaque).
- **Modify:** `frontend/src/app/features/videos/videos-page.component.spec.ts` (novos testes e atualização dos seletores de contrato).
- **Read-only (referência):** `frontend/src/app/features/articles/article-list.component.ts` (linhas ~115-203 para o CSS de `.lmd-article-card`; ~529-600 para o markup).

## Contratos que os testes existentes exigem (não quebrar)

- `[data-testid="videos-grid-aulas"]` com `lg:grid-cols-3`.
- `[data-testid="videos-grid-shorts"]` com `lg:grid-cols-4`.
- Cards de vídeo: `.lmd-video-card` com contagem igual ao número de vídeos da página (2 para `LONG_VIDEOS`). Substitui a contagem antiga de `lmd-notched-card`.
- Gatilho do modal: `.lmd-video-card-action` (botão de seta). Substitui `lmd-notched-card .lmd-notch-action`.
- `#tab-shorts`, `#videos-quarter-select`, `lmd-search-bar input[type="search"]`, `lmd-pagination button[data-dir]`.
- `a[href="https://www.youtube.com/@Lamed148/join"]` e texto `@Lamed148` / total de vídeos no DOM.
- `.aspect-\[9\/16\]` nos Shorts e `.aspect-video` nas aulas.
- Atualização explícita: todo teste existente que referencia `lmd-notched-card` ou `.lmd-notch-action` em `videos-page.component.spec.ts` passa a usar `.lmd-video-card` e `.lmd-video-card-action`. Fazer a troca com busca textual no arquivo do spec, e conferir que nenhuma referência sobra.

---

### Task 1: Lógica de destaque e grade derivada

**Files:**
- Modify: `frontend/src/app/features/videos/videos-page.component.ts` (computeds após `hasActiveFilters`)
- Test: `frontend/src/app/features/videos/videos-page.component.spec.ts`

**Interfaces:**
- Consumes: `videos`, `pageIndex`, `hasActiveFilters`, `activeTab` (signals existentes).
- Produces: `featuredVideo: Signal<VideoItem | null>`, `gridVideos: Signal<readonly VideoItem[]>` (usados pelo template na Task 4).

- [ ] **Step 1: Escrever o teste que falha**

Adicionar ao final do `describe` em `videos-page.component.spec.ts`:

```ts
  it('highlights the most recent aula as featured only on the first unfiltered page', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: 'vidLong2222',
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const featured = el.querySelector('[data-testid="videos-featured"]');
    expect(featured).not.toBeNull();
    expect(featured?.textContent).toContain('Lição 10 — O Tempo de Deus');

    const grid = el.querySelector('[data-testid="videos-grid-aulas"]') as HTMLElement;
    expect(grid.querySelectorAll('.lmd-video-card')).toHaveLength(1);
    expect(grid.textContent).not.toContain('Lição 10 — O Tempo de Deus');

    httpMock.verify();
  });

  it('drops the featured block when a quarter filter is active', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    const quarterTrigger = fixture.nativeElement.querySelector(
      '#videos-quarter-select',
    ) as HTMLButtonElement;
    quarterTrigger.click();
    fixture.detectChanges();
    const q4Opt = Array.from(
      quarterTrigger.closest('lmd-select')!.querySelectorAll('[role="option"]'),
    ).find((o) => o.textContent?.includes('2026-Q4')) as HTMLButtonElement;
    q4Opt.click();
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="videos-featured"]')).toBeNull();
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="videos-grid-aulas"] .lmd-video-card'),
    ).toHaveLength(2);

    httpMock.verify();
  });
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `cd frontend && npx vitest run src/app/features/videos -t "featured"`
Expected: FAIL com `expected null not to be null` (o bloco `videos-featured` ainda não existe).

- [ ] **Step 3: Implementar os computeds**

Inserir logo após `hasActiveFilters` em `videos-page.component.ts`:

```ts
  readonly isFirstUnfilteredAulasPage = computed(
    () => this.activeTab() === 'aulas' && this.pageIndex() === 0 && !this.hasActiveFilters(),
  );

  readonly featuredVideo = computed<VideoItem | null>(() =>
    this.isFirstUnfilteredAulasPage() ? (this.videos()[0] ?? null) : null,
  );

  readonly gridVideos = computed<readonly VideoItem[]>(() =>
    this.featuredVideo() ? this.videos().slice(1) : this.videos(),
  );
```

- [ ] **Step 4: Rodar o teste e confirmar o estado esperado**

Run: `cd frontend && npx vitest run src/app/features/videos -t "featured"`
Expected: o segundo teste passa. O primeiro ainda falha por falta de `videos-featured` no template (resolvido na Task 4).

- [ ] **Step 5: Commit** — somente se o usuário pedir.

---

### Task 2: Cabeçalho editorial no lugar do hero

**Files:**
- Modify: `frontend/src/app/features/videos/videos-page.component.ts` (bloco `<lmd-sculpt-hero>` do template e import de `SculptHeroComponent`)
- Test: `frontend/src/app/features/videos/videos-page.component.spec.ts`

**Interfaces:**
- Consumes: `channelHandle`, `youtubeSubscribeUrl`, `socialLinks`, `totalVideos`, `availableQuarters` (já existentes). `channelId` e `YOUTUBE_CHANNEL_ID` já foram removidos do componente.
- Produces: nada para outras tasks.

- [ ] **Step 1: Escrever o teste que falha**

Adicionar ao `describe`:

```ts
  it('renders an editorial header (h1 + text metrics) without the red sculpt hero or side card', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4', '2026-Q3'],
      total: 48,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const h1 = el.querySelector('h1');
    expect(h1?.textContent).toContain('Vídeos & Shorts');
    expect(el.querySelector('lmd-sculpt-hero')).toBeNull();
    expect(el.querySelector('aside[aria-label="Resumo do acervo audiovisual"]')).toBeNull();
    expect(el.textContent).toContain('48 vídeo(s)');
    expect(el.textContent).toContain('2 trimestre(s)');

    httpMock.verify();
  });
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `cd frontend && npx vitest run src/app/features/videos -t "editorial header"`
Expected: FAIL (`lmd-sculpt-hero` ainda presente).

- [ ] **Step 3: Substituir o hero pelo cabeçalho editorial**

Remover o bloco `<lmd-sculpt-hero ...>...</lmd-sculpt-hero>` e o import de `SculptHeroComponent` do array `imports`. No lugar, dentro do `div` principal (após `lmd-breadcrumbs`):

```html
      <header class="space-y-4">
        <p class="text-[11px] font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
          Canal oficial · {{ channelHandle }}
        </p>
        <h1 class="font-serif text-4xl font-extrabold tracking-[-0.02em] text-[var(--text-primary)] [text-wrap:balance] sm:text-5xl">
          Vídeos &amp; Shorts
        </h1>
        <p class="max-w-2xl text-base text-[var(--text-body)]">
          Aulas bíblicas completas e pílulas diárias do canal oficial {{ channelHandle }}, organizadas por trimestre e integradas aos kits de slides e PDFs.
        </p>
        <p class="tabular-nums text-sm font-bold text-[var(--text-muted)]">
          {{ totalVideos() }} vídeo(s)
          @if (availableQuarters().length > 0) {
            · {{ availableQuarters().length }} trimestre(s)
          }
        </p>
        <div class="flex flex-wrap items-center gap-3">
          <lmd-pill-button variant="amber" size="md" [href]="youtubeSubscribeUrl" target="_blank">
            Inscrever-se no {{ channelHandle }}
          </lmd-pill-button>
          <lmd-pill-button variant="wine" size="md" [href]="socialLinks.youtubeJoin" target="_blank">
            Clube de Membros
          </lmd-pill-button>
        </div>
      </header>
```

- [ ] **Step 4: Rodar o teste e confirmar que passa**

Run: `cd frontend && npx vitest run src/app/features/videos -t "editorial header"`
Expected: PASS.

- [ ] **Step 5: Commit** — somente se o usuário pedir.

---

### Task 3: Barra sticky com busca e trimestre

**Files:**
- Modify: `frontend/src/app/features/videos/videos-page.component.ts` (envolver busca e trimestre em barra sticky; estilo do host)
- Test: `frontend/src/app/features/videos/videos-page.component.spec.ts`

**Interfaces:**
- Consumes: bloco de busca e seletor de trimestre existentes.
- Produces: nada para outras tasks.

**Decisão registrada (desvio do plano anterior):** `lmd-tabs` NÃO entra na barra sticky. `TabsComponent` renderiza a lista de abas e os painéis juntos, então colocá-lo na barra faria o catálogo inteiro grudar ao rolar. Abas Aulas/Shorts ficam logo abaixo da barra, no fluxo normal.

**Pré-requisito:** o `top` da barra usa a altura real do header global, medida no navegador: `.lmd-navbar-shell` (`app-shell.component.ts`) é `position: sticky; top: 0` com altura medida de 68px no desktop. O valor `4.25rem` (68px) fica em `:host { --videos-sticky-top: 4.25rem; }`. Não usar style inline no template.

- [ ] **Step 1: Escrever o teste que falha**

```ts
  it('keeps the search and quarter filter in a sticky toolbar', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    const toolbar = fixture.nativeElement.querySelector(
      '[data-testid="videos-toolbar"]',
    ) as HTMLElement;
    expect(toolbar).not.toBeNull();
    expect(toolbar.className).toContain('sticky');
    expect(toolbar.querySelector('lmd-search-bar')).not.toBeNull();
    expect(toolbar.querySelector('#videos-quarter-select')).not.toBeNull();
    expect(toolbar.querySelector('lmd-tabs')).toBeNull();

    httpMock.verify();
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `cd frontend && npx vitest run src/app/features/videos -t "sticky toolbar"`
Expected: FAIL (`videos-toolbar` não existe).

- [ ] **Step 3: Envolver busca e trimestre na barra sticky**

Adicionar ao decorator do componente:

```ts
  styles: [
    `
    :host {
      --videos-sticky-top: 4.25rem;
    }
    `,
  ],
```

Envolver o `div` existente de busca e trimestre dentro de:

```html
        <div
          data-testid="videos-toolbar"
          class="sticky top-[var(--videos-sticky-top,4.25rem)] z-[var(--z-sticky,100)] bg-[var(--bg-canvas)]/95 py-3 backdrop-blur supports-[not(backdrop-filter)]:bg-[var(--bg-canvas)]"
        >
          <!-- grid de busca e trimestre existente, sem alteração interna -->
        </div>
```

`lmd-tabs` permanece fora da barra, logo após ela. Não alterar atributos de busca e trimestre (`id`, `label`, `(valueChange)`).

- [ ] **Step 4: Rodar a suíte da feature**

Run: `cd frontend && npx vitest run src/app/features/videos`
Expected: PASS, incluindo os seletores `#videos-quarter-select`, `#tab-shorts` e `lmd-search-bar input[type="search"]`.

- [ ] **Step 5: Commit** — somente se o usuário pedir.

---

### Task 4: Card de vídeo no padrão de artigos e destaque editorial

**Files:**
- Modify: `frontend/src/app/features/videos/videos-page.component.ts` (extrair card para `ng-template #videoCard`, renderizar destaque e grade, adicionar estilos `.lmd-video-card`)
- Test: `frontend/src/app/features/videos/videos-page.component.spec.ts`

**Interfaces:**
- Consumes: `featuredVideo`, `gridVideos` (Task 1), `gridClasses`, `videoEyebrow`, `formatPublishedDate`, `thumbnailUrl`, `onThumbnailError`, `openVideoModal`, `activeTab`.
- Produces: `.lmd-video-card` e `.lmd-video-card-action` como contrato de teste (usados na Task 5).

**Pré-requisito resolvido:** o `lmd-notched-card` não é mais usado. O card é um markup local, sem editar o componente compartilhado `notched-card.component.ts`.

- [ ] **Step 1: Escrever o teste que falha**

```ts
  it('renders the featured aula as an article card with editorial eyebrow and an arrow action', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const featured = el.querySelector('[data-testid="videos-featured"]') as HTMLElement;
    expect(featured.classList).toContain('lmd-video-card');
    expect(featured.classList).toContain('lmd-featured');
    expect(featured.textContent).toContain('Aula · 2026-Q4');
    expect(featured.querySelector('.lmd-video-card-action')).not.toBeNull();
    expect(el.querySelectorAll('.lmd-video-card')).toHaveLength(2);
    expect(el.querySelectorAll('.lmd-video-card-action')).toHaveLength(2);
    expect(el.querySelector('lmd-notched-card')).toBeNull();

    httpMock.verify();
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `cd frontend && npx vitest run src/app/features/videos -t "article card"`
Expected: FAIL (`.lmd-video-card` ainda não existe; o card atual é `lmd-notched-card`).

- [ ] **Step 3: Extrair o card para `ng-template` e renderizar destaque + grade**

Substituir o `@for` atual que renderiza `<lmd-notched-card>` pelo bloco abaixo. O conteúdo de thumbnail (`thumbnailUrl`, `onThumbnailError`, `aria-label` de reprodução), `playlist_title` e rodapé (data `formatPublishedDate` e badge "Slides & PDFs") é mantido como está hoje, apenas reposicionado.

```html
          @if (featuredVideo(); as featured) {
            <div class="mb-6">
              <ng-container *ngTemplateOutlet="videoCard; context: { $implicit: featured, featured: true, short: false }" />
            </div>
          }
          <div
            [attr.data-testid]="activeTab() === 'shorts' ? 'videos-grid-shorts' : 'videos-grid-aulas'"
            [class]="gridClasses()"
          >
            @for (video of gridVideos(); track video.id) {
              <ng-container
                *ngTemplateOutlet="videoCard; context: { $implicit: video, featured: false, short: activeTab() === 'shorts' }"
              />
            }
          </div>

          <ng-template #videoCard let-video let-featured="featured" let-short="short">
            <article class="lmd-video-card group h-full" [class.lmd-featured]="featured" [attr.data-testid]="featured ? 'videos-featured' : null">
              <button
                type="button"
                class="lmd-video-card-action"
                [attr.aria-label]="'Assistir vídeo: ' + video.title"
                (click)="openVideoModal(video)"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <line x1="7" y1="17" x2="17" y2="7" />
                  <polyline points="7 7 17 7 17 17" />
                </svg>
              </button>

              <div class="lmd-video-card-body space-y-3">
                <div class="pr-14">
                  <p class="text-[11px] font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                    {{ videoEyebrow(video) }}
                  </p>
                  <h3 class="mt-1 font-serif text-lg font-extrabold leading-snug text-[var(--text-primary)]">
                    {{ video.title }}
                  </h3>
                </div>

                <!-- botão de reprodução existente: thumbnail com [class]="short ? 'aspect-[9/16]' : 'aspect-video'" e largura total -->
                <!-- playlist_title existente, sem alteração -->
              </div>

              <!-- rodapé existente: data (formatPublishedDate) e badge "Slides & PDFs", com border-t -->
            </article>
          </ng-template>
```

Estilos locais no `styles` do componente. O bloco de `.lmd-video-card` espelha `.lmd-article-card` de `article-list.component.ts` (linhas 115-203), renomeado; o `--check` continua em `2.75rem` para manter o alvo de toque de 44px:

```css
    .lmd-video-card {
      --check: 2.75rem;
      --gap: 0.45rem;
      --r: calc(var(--check) / 2 + var(--gap));
      --c: calc(var(--r) * 1.41421356);

      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border-radius: 1rem;
      border: 1px solid var(--border-subtle);
      background-color: var(--bg-surface);
      padding: 1.25rem;
      transition:
        border-color 180ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .lmd-video-card-action {
      position: absolute;
      top: 0.75rem;
      right: 0.75rem;
      z-index: 2;
      display: grid;
      place-items: center;
      width: 2.5rem;
      height: 2.5rem;
      border-radius: 9999px;
      border: 1px solid var(--border-subtle);
      background-color: var(--bg-surface-warm);
      color: var(--brand-accent);
      transition:
        background-color 180ms cubic-bezier(0.22, 1, 0.36, 1),
        border-color 180ms cubic-bezier(0.22, 1, 0.36, 1),
        color 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    @supports (border-shape: polygon(0 0, 100% 0, 100% 100%)) {
      .lmd-video-card {
        border-radius: 1rem;
        border: 1.5px solid var(--border-strong);
        border-shape: polygon(
          round var(--r),
          0 0,
          calc(100% - var(--c)) 0,
          calc(100% - var(--c) * 2) var(--c),
          calc(100% - var(--c)) calc(var(--c) * 2),
          100% var(--c),
          100% 100%,
          0 100%
        );
      }

      .lmd-video-card-action {
        top: 0;
        right: 0;
        width: var(--check);
        height: var(--check);
        transform: translate(calc(50% - var(--c)), calc(var(--c) - 50%));
        background-color: var(--brand-action);
        border-color: var(--brand-action);
        color: var(--text-on-action);
      }
    }

    @media (hover: hover) {
      .lmd-video-card:hover {
        border-color: var(--brand-action);
        transform: translateY(-2px);
      }

      .lmd-video-card:hover .lmd-video-card-action {
        background-color: var(--brand-action);
        border-color: var(--brand-action);
        color: var(--text-on-action);
      }
    }

    .lmd-video-card-action:focus-visible {
      outline: 2px solid var(--brand-accent);
      outline-offset: 2px;
    }

    .lmd-featured .lmd-video-card-body {
      display: grid;
      gap: 1.5rem;
      align-items: center;
    }

    @media (min-width: 768px) {
      .lmd-featured .lmd-video-card-body {
        grid-template-columns: 1fr 1fr;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-video-card,
      .lmd-video-card-action {
        transition-duration: 0.01ms;
      }

      .lmd-video-card:hover {
        transform: none;
      }
    }
```

Observação de layout: no destaque, o corpo vira duas colunas a partir de `md` (texto à esquerda, capa à direita) e continua em uma coluna no mobile.

- [ ] **Step 4: Atualizar os testes existentes que contam `lmd-notched-card`**

Buscar no spec todas as ocorrências de `lmd-notched-card` e `.lmd-notch-action`. Trocar por `.lmd-video-card` e `.lmd-video-card-action`. Isso inclui o teste "loads Aulas Completas" (contagem total 2 e `videos-grid-aulas` com `lg:grid-cols-3`). Confirmar que nenhuma ocorrência sobra com a busca textual.

- [ ] **Step 5: Rodar a suíte completa da feature**

Run: `cd frontend && npx vitest run src/app/features/videos`
Expected: PASS em todos os testes, incluindo o gatilho do modal, que agora usa `.lmd-video-card-action`.

- [ ] **Step 6: Commit** — somente se o usuário pedir.

---

### Task 5: Grade de Shorts com reels 9:16 uniformes

**Files:**
- Modify: `frontend/src/app/features/videos/videos-page.component.ts` (thumbnail dos Shorts sem `max-w`, eyebrow)
- Test: `frontend/src/app/features/videos/videos-page.component.spec.ts`

**Interfaces:**
- Consumes: contexto `short` do `ng-template` da Task 4, `gridClasses`, `videoEyebrow`.
- Produces: nada.

- [ ] **Step 1: Escrever o teste que falha**

```ts
  it('shows Shorts in a 2-col sm grid with the "Short" eyebrow and uniform 9:16 cards', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#tab-shorts') as HTMLButtonElement).click();
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: SHORT_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 1,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const grid = el.querySelector('[data-testid="videos-grid-shorts"]') as HTMLElement;
    expect(grid.className).toContain('sm:grid-cols-2');
    expect(grid.className).toContain('lg:grid-cols-4');
    expect(grid.textContent).toContain('Short · 2026-Q4');
    expect(el.querySelector('[data-testid="videos-featured"]')).toBeNull();

    const thumb = grid.querySelector('.aspect-\\[9\\/16\\]') as HTMLElement;
    expect(thumb).not.toBeNull();
    expect(thumb.className).not.toContain('max-w-');

    httpMock.verify();
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `cd frontend && npx vitest run src/app/features/videos -t "uniform 9:16"`
Expected: FAIL (a thumbnail atual ainda tem `max-w-[14rem]`).

- [ ] **Step 3: Ajustar a thumbnail dos Shorts**

No `ng-template` da Task 4, remover `max-w-[14rem] mx-auto` da thumbnail dos Shorts, deixando `w-full` com `[class]="short ? 'aspect-[9/16]' : 'aspect-video'"`. `gridClasses` de Shorts continua `grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4`, sem alteração. O eyebrow `videoEyebrow` já produz `Short · {quarter}` para a aba Shorts.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `cd frontend && npx vitest run src/app/features/videos`
Expected: PASS.

- [ ] **Step 5: Commit** — somente se o usuário pedir.

---

### Task 6: Gates e verificação visual

**Files:** nenhum arquivo novo.

- [ ] **Step 1: Checar alvos do Makefile**

Run: `make help` (na raiz do repositório). Usar o alvo de lint e teste do frontend se existir. Se não existir, usar os comandos abaixo.

- [ ] **Step 2: Type-check do template**

Run: `cd frontend && npx ngc -p tsconfig.app.json --noEmit; echo "ngc exit $?"`
Expected: `ngc exit 0`.

- [ ] **Step 3: Lint dos arquivos alterados**

Run: `cd frontend && npx eslint src/app/features/videos; echo "eslint exit $?"`
Expected: `eslint exit 0`.

- [ ] **Step 4: Suíte da feature e de componentes compartilhados**

Run: `cd frontend && npx vitest run src/app/features/videos src/app/shared/ui`
Expected: todos PASS, sem regressão em `shared/ui`.

- [ ] **Step 5: Verificação visual nos 4 temas**

Subir o app em `http://localhost:4200/videos`. Capturar desktop (1440px) e mobile (390px) nos 4 temas (Claro, Escuro, Capycro, Alto Contraste). Usar `chromium.launch({ channel: 'chrome' })` (Chromium do Playwright não está instalado). Conferir:
- cards de aula e de Shorts com o mesmo recorte de canto e botão de seta dos cards de artigos;
- reels com a mesma largura de coluna e mesma altura;
- barra sticky não cobre o header global nem o foco de teclado;
- destaque editorial legível e com contraste AA;
- foco visível em busca, select, abas, paginação e botões de seta;
- `prefers-reduced-motion` desliga o hover com movimento.

Registrar capturas no relatório final.

- [ ] **Step 6: Relatório de verificação**

Enviar ao verificador independente (`verification` agent) com: a spec revisada, a lista de arquivos alterados, a abordagem e este plano. Só declarar concluído com veredito PASS. Qualquer mudança visual posterior à verificação em andamento invalida o veredito anterior.

---

## Alternativas consideradas

| Opção | Descrição | Decisão |
|---|---|---|
| A · Hero compacto | Faixa vermelha curta com CTAs e filtros abaixo | Descartada: mantém o peso visual do hero vermelho. |
| B · Resumo lateral | Hero em duas colunas com faixa de métricas | Descartada: não alinha com artigos e kits. |
| C · Editorial + sticky | Título em texto, barra de busca e trimestre fixa ao rolar | **Escolhida:** mesma linguagem de `article-list` e `bundle-list`. |
| D · `lmd-notched-card` mantido | Reaproveitar o componente compartilhado e ajustar tamanho | Descartada por decisão do usuário: não fica igual aos cards de artigos (sem recorte, sem título serif). |
| E · Markup de artigos | Card local `.lmd-video-card` espelhando `.lmd-article-card` | **Escolhida por decisão do usuário.** Custo: CSS duplicado entre páginas (ver riscos). |

Para reels: proporção 9:16 uniforme em largura total de coluna foi escolhida por decisão do usuário, em vez de 16:9 como as aulas.

## Estados de interface

Cobertos pelo `lmd-state-view` já existente, sem novos estados:
- **Loading:** `lmd-state-view` com estado de carregamento (sem skeleton novo nesta entrega).
- **Vazio:** mensagem atual com botão "Limpar filtros" quando há filtro ativo.
- **Erro:** `role="alert"` com ação de nova tentativa (contrato coberto pelos testes existentes).
- **Paginação:** o destaque só aparece na página 1 sem filtro; nas demais, a grade volta ao modo compacto.

## Rollback

- Mudança concentrada em `videos-page.component.ts` e seu spec. Reverter com `git revert` dos commits de implementação, na ordem inversa.
- Sem migração de dados, sem mudança de contrato HTTP e sem impacto em outras rotas. `notched-card.component.ts` não é alterado, então outras páginas que o usam não são afetadas.
- Commits atômicos por task (lógica, cabeçalho, barra sticky, card, Shorts), para reverter parcialmente.
- Verificação pós-rollback: smoke de `/videos` nos modos Aulas e Shorts e nos 4 temas.

## Riscos conhecidos deste plano

- **CSS duplicado:** o bloco `.lmd-video-card` repete o de `.lmd-article-card`. Qualquer ajuste futuro de um precisa ser replicado no outro, ou extraído com ADR.
- **Dois botões de reprodução por card:** a seta do canto e a thumbnail abrem o mesmo modal. Ambos têm `aria-label` próprio; avaliar na verificação se o leitor de tela anuncia duplicado.
- **Altura do header global:** `--videos-sticky-top: 4.25rem` vem da medição de 68px. Se o header mudar, o valor precisa acompanhar.
- **Desvio de abas:** `lmd-tabs` fica fora da barra sticky (ver Task 3).
- **Rótulo duplicado do seletor e dados de trimestre:** mantidos por estarem fora de escopo.
- **Seletores de teste:** a troca de `lmd-notched-card` para `.lmd-video-card` altera os contratos dos testes existentes; a atualização está explícita na Task 4, Step 4.
