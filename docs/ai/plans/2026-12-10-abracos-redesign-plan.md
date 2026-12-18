# Redesign da Tela de Abraços — Plano de Implementação (Frontend)

> **Para agentes:** sub-skill obrigatória: `superpowers:subagent-driven-development` (recomendada) ou `superpowers:executing-plans`. Passos usam checkbox (`- [ ]`). Spec de origem: `docs/ai/specs/2026-12-10-abracos-redesign-design.md` (v3 aprovada em 2026-12-10).

**Goal:** Reorganizar `/abracos` para equilibrar conversão (pedido de abraço no `lmd-drawer`) e exploração (mapa + ranking lado a lado), corrigir o contraste do CTA secundário do hero e validar acessibilidade nos temas existentes.

**Architecture:** Só frontend Angular 19 (standalone, OnPush, signals, template inline). O formulário continua com estado em `AbracosPageComponent` e passa a ser projetado dentro do `lmd-drawer` já existente (sem primitivo novo). Nova variante `inverse` no `PillButton` e tokens `--map-tier-*` em `tokens.css`. Layout em grid `lg:` com container query no ranking (fallback = cards).

**Tech Stack:** Angular 19.2, Reactive Forms, RxJS, Tailwind, Vitest 3 + jsdom, Playwright + `@axe-core/playwright`.

## Objetivo

A tela de Abraços tem o formulário no fim da página, um CTA secundário do hero com contraste insuficiente, mapa pequeno e um card internacional que fica vazio. Este plano entrega a spec aprovada: formulário em drawer acionado por CTAs, mapa e ranking lado a lado, chips de países, estados completos e acessibilidade WCAG 2.2 nos temas existentes. Motivação completa na seção 1 da spec.

**Contrato de erro (RFC 9457):** não aplicável. Nenhuma rota nova ou alterada; o frontend só consome os erros 401/422/429 já existentes. Padronização de erro HTTP está na spec de backend.

## Global Constraints

Copiadas da spec (seções 5, 6, 10, 11, 13). Valem para todas as tasks.

- **Escopo:** frontend apenas. Sem mudança de backend, rotas, DTOs ou contrato de API. Endpoint de pedido existente (`POST /api/teen-bases/requests`), sem retry em `POST`.
- **Sem dependências novas.** Transições só em `transform` e `opacity`. Sem `requestAnimationFrame`.
- **Cores só por tokens** (`var(--...)`), sem hex solto em componentes. `z-index` só por `--z-*`.
- **Contraste:** texto >= 4.5:1; controles e foco >= 3:1. APCA (Lc 75/60) é verificação manual (não automatizada).
- **A11y:** teclado completo; `:focus-visible` explícito; alvos >= 44px (`--touch-target-min`); `aria-live="polite"` na contagem e no resultado do envio; `prefers-reduced-motion` desativa transições; `scroll-padding`/`scroll-margin` para WCAG 2.4.11; sem gesto de arrasto (2.5.7).
- **Drawer:** `lmd-drawer` não é alterado. `closeOnBackdrop` fica `false` enquanto `submitting`.
- **Contagem do ranking:** usa `items.length`; `total` só depois da spec de backend (`2026-12-10-abracos-backend-design.md`, seção 4.3).
- **Temas:** existem 3 no código (`light`, `dark`, `high-contrast`). **Capycro não existe** no repo (ver Riscos); não inventar o tema.
- **Pontos em aberto não resolvidos aqui:** mapa no mobile usa o select de UF como alternativa mínima; ADR segue como decisão explícita (spec 14.5: nenhum ADR necessário).
- **Commits:** "Commit (somente quando o usuário autorizar)". Conventional Commits em pt-BR. `git add` com arquivos nomeados (nunca `.`/`-A`). Árvore já está suja (ver Riscos): em arquivos já modificados use `git add -p`.
- **Comandos reais** (rodar em `frontend/`): específico `npx vitest run src/app/features/abracos`; suíte `npm run test`; cobertura `npm run test:ci`; lint `npm run lint`; tipos `npm run typecheck`; build `npm run build`; e2e `npm run e2e`.

## Mapa spec -> tasks

| Requisito da spec | Task |
|---|---|
| 3.1 Hero, CTA primário abre drawer, CTA secundário legível | T1, T2, T3 |
| 3.2 KPIs, estado zero com frase de incentivo | T15 |
| 3.3 Mapa + ranking lado a lado >= 1024px, empilhado abaixo | T11, T13 |
| 3.4 Drawer, mesmos campos, honeypot, estado na página | T4, T5 |
| 4 Drawer: foco preso/Esc/retorno, `closeOnBackdrop`, foco no 1º inválido, estados idle/submitting/success/error | T3, T4, T5 |
| 4 Chips de países (`aria-pressed`, vazio com CTA) | T10 |
| 4 Mapa: UF focável, `aria-label`, tooltip, tiers com rótulo/padrão | T7, T8, T9 |
| 4 Ranking: loading/erro/vazio (com e sem filtros)/sucesso, contagem `aria-live` com `items.length` | T13, T14, T15 |
| 5 Contraste, só tokens, temas | T2, T7, T17, T18 |
| 6 A11y (teclado, `:focus-visible`, 44px, select de UF alternativo) | T8, T10, T13, T17 |
| 8 Testes (drawer, chips, estados, mapa), baseline antes/depois, lint/build | T0, T3-T5, T8, T10, T14, T15, T19 |
| 10 Restrições (sem libs, transform/opacity) | T8, T17 |
| 11 Resiliência (double-submit, honeypot, erro mantém dados, bordas 0/1/2 bases) | T5, T14, T15 |
| 13 Motion/WCAG 2.2 (reduced motion, 2.4.11, 2.5.7) | T8, T13, T17, T18 |
| 15 Critérios de aceite | T19 (checklist final) |

## Task 0: Baseline da suíte (antes de qualquer mudança)

**Files:** nenhum arquivo de código (só registrar o resultado no relatório da sessão em `docs/ai/sessions/`, se o usuário pedir).

- [ ] **Step 1: Registrar o estado da árvore** (trabalho prévio não commitado em arquivos que este plano vai tocar)

```bash
git status --short
git diff --stat -- frontend/src/app/features/abracos frontend/src/styles/tokens.css frontend/src/styles.css frontend/src/app/shared/ui
```
Anotar quais destes já estão sujos: `abracos-page.component.ts`, `brazil-map.component.ts`, `tokens.css`, `styles.css`, `shared/ui/*`. Commits desta feature usam `git add -p` nesses arquivos.

- [ ] **Step 2: Rodar a suíte e anotar o placar**

```bash
cd frontend && npm run test 2>&1 | tail -25
cd frontend && npm run lint 2>&1 | tail -15
cd frontend && npm run typecheck 2>&1 | tail -15
```
Esperado: registrar "N passed / M failed" e erros de lint/tipos atuais. Qualquer falha aqui é baseline (não regressão); falhas novas depois são regressão.

- [ ] **Step 3: Rodar só a área da feature**

```bash
cd frontend && npx vitest run src/app/features/abracos src/app/shared/ui/pill-button src/app/shared/ui/drawer
```
Esperado: verde (specs existentes: `abracos-page`, `brazil-map`, `pill-button`, `drawer`).

- [ ] **Step 4: Confirmar que nenhum outro código referencia o que vamos remover**

```bash
grep -rn "pedir-abraco\|scrollToRequestForm" frontend/src frontend/e2e
```
Esperado hoje: só `abracos-page.component.ts` (linhas ~164, 506-515, 1023-1029). Se aparecer outro arquivo, tratá-lo na T4.

---

# FATIA 1 — Hero e CTA (contraste + drawer)

## Task 1: Variante `inverse` no `PillButton`

**Causa do bug:** o CTA secundário usa `variant="ghost"` (`color: var(--text-primary)`, `pill-button.component.ts:64-68`) sobre `--bg-sculpt` (vinho) -> texto escuro sobre fundo escuro. Em vez de passar classe por fora, criamos uma variante própria para fundo "sculpt".

**Files:**
- Modify: `frontend/src/app/shared/ui/pill-button/pill-button.component.ts` (tipo na linha 5; CSS nas linhas 64-93)
- Modify (test): `frontend/src/app/shared/ui/pill-button/pill-button.component.spec.ts`

**Interfaces:** `export type PillButtonVariant = 'amber' | 'wine' | 'dark' | 'ghost' | 'inverse';` — input `variant` já existe (`readonly variant = input<PillButtonVariant>('amber')`).

- [ ] **Step 1: Teste que falha** — acrescentar antes do último `});` de `pill-button.component.spec.ts`:

```ts
  it('supports the inverse variant for dark (sculpt) backgrounds', async () => {
    await TestBed.configureTestingModule({
      imports: [PillButtonComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(PillButtonComponent);
    fixture.componentRef.setInput('variant', 'inverse');
    fixture.detectChanges();

    const btn = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(btn.getAttribute('data-variant')).toBe('inverse');
  });
```
Rodar: `cd frontend && npx vitest run src/app/shared/ui/pill-button` — hoje passa por acaso (o atributo reflete qualquer string em runtime), mas `npm run typecheck` falha em `setInput`? Não: `setInput` não checa tipo. Por isso o passo 2 também valida pelo tipo no template da T3 (`npm run typecheck` quebra se `inverse` não existir no union).

- [ ] **Step 2: Implementar** — em `pill-button.component.ts`:

```ts
export type PillButtonVariant = 'amber' | 'wine' | 'dark' | 'ghost' | 'inverse';
```
Depois do bloco `ghost` (linha ~68) adicionar:

```css
    .lmd-pill-btn[data-variant='inverse'] {
      background-color: transparent;
      color: var(--text-on-sculpt);
      border-color: var(--text-on-sculpt);
    }
```
Dentro de `@media (hover: hover)`, depois do bloco `ghost:hover` adicionar:

```css
      .lmd-pill-btn[data-variant='inverse']:hover:not(:disabled):not([aria-disabled='true']) {
        background-color: var(--text-on-sculpt);
        color: var(--bg-sculpt);
        transform: translateY(-1px);
      }
```

- [ ] **Step 3: Verificar**

```bash
cd frontend && npx vitest run src/app/shared/ui/pill-button && npm run typecheck
```
Esperado: PASS.

- [ ] **Step 4: Commit (somente quando o usuário autorizar)**

```bash
git add -p frontend/src/app/shared/ui/pill-button/pill-button.component.ts
git add frontend/src/app/shared/ui/pill-button/pill-button.component.spec.ts
git commit -m "feat(shared-ui): adicionar variante inverse ao lmd-pill-button"
```

## Task 2: Teste automático de contraste dos tokens (pares do hero)

Valida os 3 temas reais lendo `tokens.css` (sem navegador). Cobre APCA? **Não**: APCA fica como verificação manual (T18).

**Files:**
- Create: `frontend/src/styles/tokens-contrast.spec.ts` (coberto pelo `include: src/**/*.spec.ts` do `vitest.config.ts`)
- Modify: `frontend/src/app/shared/ui/pill-button/pill-button.component.ts` (hover do `amber`, linha ~83)

**Interfaces (internas ao spec):** `themeTokens(theme)`, `resolve(name, tokens)`, `contrast(fgHex, bgHex)`, `type ContrastPair = readonly [fg: string, bg: string, min: number, label: string]`. A T7 acrescenta `MAP_PAIRS` ao mesmo arquivo.

- [ ] **Step 1: Criar o spec** (vai falhar em `high-contrast` no par do hover — achado real):

```ts
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

type Theme = 'light' | 'dark' | 'high-contrast';
type ContrastPair = readonly [fg: string, bg: string, min: number, label: string];

const THEMES: readonly Theme[] = ['light', 'dark', 'high-contrast'];
const css = readFileSync(fileURLToPath(new URL('./tokens.css', import.meta.url)), 'utf8');

/** Remove blocos @media (forced-colors, prefers-*) para não sobrescrever `:root`. */
function stripMediaBlocks(source: string): string {
  let out = '';
  let i = 0;
  while (i < source.length) {
    const at = source.indexOf('@media', i);
    if (at === -1) {
      out += source.slice(i);
      break;
    }
    out += source.slice(i, at);
    let depth = 0;
    let j = source.indexOf('{', at);
    for (; j < source.length; j++) {
      if (source[j] === '{') depth++;
      else if (source[j] === '}' && --depth === 0) break;
    }
    i = j + 1;
  }
  return out;
}

function declarations(source: string, selector: string): Map<string, string> {
  const map = new Map<string, string>();
  const clean = stripMediaBlocks(source).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const block of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (block[1]!.trim() !== selector) continue;
    for (const d of block[2]!.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      map.set(d[1]!, d[2]!.trim());
    }
  }
  return map;
}

function themeTokens(theme: Theme): Map<string, string> {
  return new Map([
    ...declarations(css, ':root'),
    ...declarations(css, `:root[data-theme='${theme}']`),
  ]);
}

function resolve(name: string, tokens: Map<string, string>, depth = 0): string {
  const raw = tokens.get(name);
  if (raw === undefined) throw new Error(`Token ${name} não definido`);
  const ref = /^var\((--[\w-]+)(?:\s*,[^)]*)?\)$/.exec(raw);
  if (!ref) return raw;
  if (depth > 8) throw new Error(`Referência circular em ${name}`);
  return resolve(ref[1]!, tokens, depth + 1);
}

function luminance(hex: string): number {
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error(`Cor não-hex: ${hex}`);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const s = parseInt(h.slice(i, i + 2), 16) / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const HERO_PAIRS: readonly ContrastPair[] = [
  ['--text-on-sculpt', '--bg-sculpt', 4.5, 'texto do hero e CTA inverse'],
  ['--text-on-action', '--brand-action', 4.5, 'CTA primário em repouso'],
  ['--text-on-sculpt', '--brand-action-hover', 4.5, 'CTA primário no hover (atual)'],
  ['--brand-accent', '--bg-surface', 4.5, 'eyebrows e valores em destaque'],
  ['--status-danger', '--bg-surface', 4.5, 'mensagens de erro do formulário'],
  ['--border-focus', '--bg-surface', 3, 'anel de foco'],
];

const ALL_PAIRS: readonly ContrastPair[] = [...HERO_PAIRS];

describe('contraste dos tokens usados na tela de Abraços', () => {
  for (const theme of THEMES) {
    const tokens = themeTokens(theme);
    for (const [fg, bg, min, label] of ALL_PAIRS) {
      it(`${theme}: ${label} (${fg} sobre ${bg}) >= ${min}:1`, () => {
        expect(contrast(resolve(fg, tokens), resolve(bg, tokens))).toBeGreaterThanOrEqual(min);
      });
    }
  }
});
```

- [ ] **Step 2: Rodar e ver o vermelho esperado**

```bash
cd frontend && npx vitest run src/styles/tokens-contrast.spec.ts
```
Esperado: FAIL só em `high-contrast: CTA primário no hover (atual)` — `--text-on-sculpt` (branco) sobre `--brand-action-hover` (branco) = 1:1. Se **outro** par falhar (token global), PARE e reporte ao usuário: tokens são compartilhados, não alterar sem decisão. Se um token não resolver (erro "não definido"/"Cor não-hex"), ajustar o parser (palavra-chave: tokens `--lamed-*` ficam no primeiro bloco `:root` de `tokens.css`).

- [ ] **Step 3: Corrigir o hover do CTA primário** — em `pill-button.component.ts` (bloco `amber:hover`, linhas ~81-85) trocar `color: var(--text-on-sculpt);` por `color: var(--text-on-action);`. Nos temas claro e escuro os dois tokens valem `--lamed-parchment-50` (sem mudança visual); no alto contraste vira preto sobre branco.

- [ ] **Step 4: Atualizar o par do teste** — em `HERO_PAIRS` trocar a linha do hover por:

```ts
  ['--text-on-action', '--brand-action-hover', 4.5, 'CTA primário no hover'],
```

- [ ] **Step 5: Verificar**

```bash
cd frontend && npx vitest run src/styles/tokens-contrast.spec.ts src/app/shared/ui/pill-button
```
Esperado: PASS.

- [ ] **Step 6: Commit (somente quando o usuário autorizar)**

```bash
git add frontend/src/styles/tokens-contrast.spec.ts
git add -p frontend/src/app/shared/ui/pill-button/pill-button.component.ts
git commit -m "test(tokens): validar contraste dos pares do hero e corrigir hover do CTA no alto contraste"
```

## Task 3: Hero com CTAs corrigidos e drawer "Pedir um Abraço" (estado + casca)

O estado do formulário já vive em `AbracosPageComponent` (`hugForm`, `submitting`, `requestSuccessId`, `requestError`, ...) e não muda de lugar. Esta task move o markup do formulário para dentro do `lmd-drawer` e remove a seção `#pedir-abraco`.

**Files:**
- Modify: `frontend/src/app/features/abracos/abracos-page.component.ts` (imports 32-45 e 77-88; hero 163-171; seção `#pedir-abraco` 505-750; métodos 1023-1030)
- Modify (test): `frontend/src/app/features/abracos/abracos-page.component.spec.ts`

**Interfaces (novas, na classe):**

```ts
readonly requestDrawerOpen = signal(false);
openRequestDrawer(): void;      // abre o drawer; limpa success/error se não estiver enviando
closeRequestDrawer(): void;     // fecha o drawer
startNewRequest(): void;        // sai do estado success e volta ao formulário
```
Remover `scrollToRequestForm()`. `DrawerComponent` vem de `'../../shared/ui'` (já exportado em `shared/ui/index.ts:13`).

- [ ] **Step 1: Testes que falham** — no spec da página, logo após `setup` (linha ~81), adicionar helpers:

```ts
  const flushInitial = (
    httpMock: HttpTestingController,
    bases: TeenBaseItem[] = MOCK_BASES,
    kpis: TeenBasesKpis = MOCK_KPIS,
  ) => {
    httpMock.expectOne('/api/teen-bases/kpis').flush(kpis);
    httpMock.expectOne((r) => r.url === '/api/teen-bases/ranking').flush(bases);
  };

  const openDrawer = (fixture: ComponentFixture<AbracosPageComponent>): HTMLButtonElement => {
    const cta = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="hero-request-cta"] button',
    )!;
    cta.focus();
    cta.click();
    fixture.detectChanges();
    return cta;
  };

  const drawerPanel = () => document.body.querySelector<HTMLElement>('[data-lmd-drawer-panel]');
```
e importar `ComponentFixture` de `@angular/core/testing` (linha 4: `import { type ComponentFixture, TestBed } from '@angular/core/testing';`). Novos casos dentro do `describe`:

```ts
  it('hero: CTA primário abre o drawer; Esc fecha e devolve o foco ao CTA', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();

    expect(drawerPanel()).toBeNull();
    const cta = openDrawer(fixture);

    const panel = drawerPanel();
    expect(panel).not.toBeNull();
    expect(panel!.textContent).toContain('Pedir um Abraço');
    expect(panel!.textContent).toContain('LGPD');
    expect(panel!.querySelector('form[data-testid="hug-request-form"]')).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(drawerPanel()).toBeNull();
    expect(document.activeElement).toBe(cta);
    httpMock.verify();
  });

  it('hero: CTA secundário usa a variante inverse (legível sobre o fundo sculpt)', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();

    const guide = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="hero-guide-cta"] [data-variant]',
    );
    expect(guide?.getAttribute('data-variant')).toBe('inverse');
    httpMock.verify();
  });
```
Rodar `cd frontend && npx vitest run src/app/features/abracos/abracos-page.component.spec.ts` -> os 2 novos FALHAM (sem `data-testid` e sem drawer).

- [ ] **Step 2: Imports e estado** — em `abracos-page.component.ts`: adicionar `DrawerComponent,` à lista importada de `'../../shared/ui'` (ordem alfabética, depois de `BreadcrumbsComponent`) e ao array `imports` do `@Component`. Na classe, junto dos signals de envio (linha ~785):

```ts
  readonly requestDrawerOpen = signal(false);
```
Substituir `scrollToRequestForm()` (linhas 1023-1030) por:

```ts
  openRequestDrawer(): void {
    if (!this.submitting()) {
      this.requestSuccessId.set(null);
      this.requestError.set(null);
    }
    this.requestDrawerOpen.set(true);
  }

  closeRequestDrawer(): void {
    this.requestDrawerOpen.set(false);
  }

  startNewRequest(): void {
    this.requestSuccessId.set(null);
    this.requestError.set(null);
  }
```

- [ ] **Step 3: Hero** — substituir o bloco `sculpt-actions` (linhas 163-171) por:

```html
        <div sculpt-actions class="flex flex-wrap items-center gap-3">
          <lmd-pill-button
            data-testid="hero-request-cta"
            variant="amber"
            size="md"
            (clicked)="openRequestDrawer()"
          >
            Pedir um Abraço
          </lmd-pill-button>

          <lmd-pill-button
            data-testid="hero-guide-cta"
            variant="inverse"
            size="md"
            routerLink="/guia-de-estudos"
          >
            Guia de Estudos
          </lmd-pill-button>
        </div>
```

- [ ] **Step 4: Mover o formulário para o drawer** — apagar a `<section id="pedir-abraco">…</section>` inteira (linhas 505-750) e, antes do `</div>` final do template (linha ~751), inserir a casca abaixo. Os 5 blocos de campos (base, igreja, cidade, país, UF, mensagem) e o honeypot são **movidos verbatim** das linhas 564-731 originais; só mudam os wrappers de grid (indicados em "Ajustes de layout").

```html
      <lmd-drawer
        [(open)]="requestDrawerOpen"
        title="Pedir um Abraço"
        [closeOnBackdrop]="!submitting()"
      >
        <div class="space-y-4" data-testid="hug-drawer-body">
          <div
            role="note"
            class="rounded-2xl border border-[var(--brand-accent)] bg-[var(--bg-surface-warm)] p-4 text-sm text-[var(--text-primary)]"
          >
            <strong class="font-extrabold">Privacidade &amp; LGPD (Art. 14):</strong>
            Informe apenas os dados da Base/Igreja — não inclua nome pessoal, telefone, WhatsApp ou e-mail na mensagem.
          </div>

          @if (requestSuccessId()) {
            <div
              role="status"
              tabindex="-1"
              id="hug-request-success"
              data-testid="hug-request-success"
              class="space-y-3 rounded-2xl border border-[var(--status-success)] bg-[var(--bg-surface-warm)] p-4 text-sm text-[var(--text-primary)]"
            >
              <p class="font-extrabold">Pedido registrado na fila de gravação!</p>
              <p>
                Protocolo institucional:
                <span class="tabular-nums font-mono font-bold">{{ requestSuccessId() }}</span>.
                Nenhum dado pessoal foi armazenado.
              </p>
              <div class="flex flex-wrap gap-3">
                <lmd-pill-button data-testid="hug-new-request" variant="wine" size="md" (clicked)="startNewRequest()">
                  Enviar outro pedido
                </lmd-pill-button>
                <lmd-pill-button variant="ghost" size="md" (clicked)="closeRequestDrawer()">
                  Fechar
                </lmd-pill-button>
              </div>
            </div>
          } @else {
            @if (requestError()) {
              <div
                role="alert"
                data-testid="hug-request-error"
                class="rounded-2xl border border-[var(--status-danger)] bg-[var(--bg-surface)] p-4 text-sm text-[var(--text-primary)]"
              >
                <p class="font-extrabold">Não foi possível enviar o pedido</p>
                <p class="mt-1 text-[var(--text-body)]">{{ requestError() }}</p>
              </div>
            }

            <form
              data-testid="hug-request-form"
              [formGroup]="hugForm"
              [attr.aria-busy]="submitting() ? 'true' : null"
              (ngSubmit)="onSubmitRequest()"
              novalidate
              class="space-y-4"
            >
              <!-- honeypot (movido verbatim, linhas 564-573 originais) -->
              <!-- campos: base_name, church_or_district, city (movidos verbatim) -->
              <!-- country_code + state_code lado a lado (ver ajustes) -->
              <!-- message (movido verbatim, linhas 701-731 originais) -->

              <div class="flex flex-col gap-3 pt-2">
                <p class="text-xs text-[var(--text-muted)]">Campos marcados com * são obrigatórios.</p>
                <lmd-pill-button
                  type="submit"
                  variant="amber"
                  size="lg"
                  [fullWidth]="true"
                  [loading]="submitting()"
                  ariaLabel="Enviar pedido de abraço para a fila"
                >
                  Enviar Pedido de Abraço
                </lmd-pill-button>
              </div>
            </form>
          }
        </div>
      </lmd-drawer>
```

> Os quatro comentários `<!-- … -->` dentro do `<form>` marcam **onde colar** os blocos movidos; não podem sobrar no arquivo final (Step 6 verifica).

**Ajustes de layout** (o painel mede `min(28rem, 92vw)`, não cabe grid de 3 colunas):
- Linha 575 `<div class="grid gap-4 sm:grid-cols-2">` (base + igreja) -> `<div class="space-y-4">`.
- Linha 615 `<div class="grid gap-4 sm:grid-cols-3">` (cidade, país, UF) -> `<div class="space-y-4">` envolvendo a cidade; país e UF ficam num `<div class="grid grid-cols-2 gap-3">`.
- Remover do bloco de ação os antigos `flex-wrap justify-between` (já substituído pela casca).
- Manter `id`s (`hug-base-name`, `hug-church`, `hug-city`, `hug-country-code`, `hug-state-code`, `hug-message`, `hug-hp`) e as classes `.abracos-hp` / `.lmd-field-shake` (o CSS do componente continua valendo porque o conteúdo projetado leva o atributo `_ngcontent` da página).

- [ ] **Step 5: Verificar o caso novo**

```bash
cd frontend && npx vitest run src/app/features/abracos/abracos-page.component.spec.ts -t "hero:"
```
Esperado: os 2 casos novos PASSAM. Os casos antigos de formulário/UF ainda quebram (query em `fixture.nativeElement`) — resolvidos na T4.

- [ ] **Step 6: Conferir que não sobrou marcador nem referência antiga**

```bash
grep -n "<!-- honeypot\|<!-- campos\|<!-- country_code\|<!-- message\|pedir-abraco\|scrollToRequestForm" frontend/src/app/features/abracos/abracos-page.component.ts
cd frontend && npm run typecheck
```
Esperado: grep sem saída; typecheck limpo (valida `variant="inverse"` e `[(open)]` com signal).

- [ ] **Step 7: Commit (somente quando o usuário autorizar)** — arquivo já sujo antes do plano: usar `-p` e escolher só os hunks desta task.

```bash
git add -p frontend/src/app/features/abracos/abracos-page.component.ts
git add -p frontend/src/app/features/abracos/abracos-page.component.spec.ts
git commit -m "feat(abracos): mover pedido de abraço para o drawer e corrigir CTA secundário do hero"
```

## Task 4: Adaptar os specs existentes ao formulário no drawer

O painel do drawer é anexado ao `document.body` e só existe aberto. Os 2 casos de formulário do spec da página consultam `fixture.nativeElement` e quebram. Mesmos `data-testid`/`id`s, nova raiz de consulta.

**Files:**
- Modify (test): `frontend/src/app/features/abracos/abracos-page.component.spec.ts` (casos nas linhas ~168-222 e ~224-287)

- [ ] **Step 1: Ver o vermelho**

```bash
cd frontend && npx vitest run src/app/features/abracos/abracos-page.component.spec.ts
```
Esperado: FAIL em "guides recovery…" e "supports search query, international request…" (form/`#hug-base-name` não achados em `el`).

- [ ] **Step 2: Caso "guides recovery on invalid form submit…"** — trocar o trecho das linhas 171-190 e 204-221 pelas consultas abaixo (o restante do caso fica igual):

```ts
    flushInitial(httpMock);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('LGPD');

    openDrawer(fixture);
    const body = document.body;
    expect(body.querySelector('input[name="requester_name"]')).toBeNull();
    expect(body.querySelector('input[type="email"]')).toBeNull();
    expect(body.querySelector('input[type="tel"]')).toBeNull();

    const form = body.querySelector<HTMLFormElement>('form[data-testid="hug-request-form"]');
    expect(form).not.toBeNull();
    form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    const baseInput = body.querySelector<HTMLInputElement>('#hug-base-name');
    expect(baseInput?.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(baseInput);
    expect(toast.toasts().length).toBeGreaterThanOrEqual(1);
    expect(toast.toasts()[0]?.message).toContain('Nome da Base');
```
e no final do caso:

```ts
    expect(body.querySelector('[data-testid="hug-request-success"]')?.textContent).toContain('hr-99');
```
(o `expect(document.activeElement).toBe(baseInput)` cobre "foco no primeiro campo inválido").

- [ ] **Step 3: Caso "supports search query, international request…"** — depois de `fixture.detectChanges()` que segue o `onSearchChange`/flush da busca, abrir o drawer antes de preencher e consultar no `body`:

```ts
    openDrawer(fixture);
    fixture.componentInstance.hugForm.setValue({ /* igual ao atual */ });
    fixture.detectChanges();

    const form = document.body.querySelector<HTMLFormElement>('form[data-testid="hug-request-form"]');
```
e a asserção final:

```ts
    expect(document.body.querySelector('[data-testid="hug-request-error"]')?.textContent).toContain(
      'Aguarde alguns segundos',
    );
```
Nota: nesse caso o CTA existe só depois do primeiro `flush` com sucesso do ranking (o erro 503 inicial não remove o hero), então `openDrawer` pode ser chamado em qualquer ponto após o `setup`.

- [ ] **Step 4: Verificar**

```bash
cd frontend && npx vitest run src/app/features/abracos
```
Esperado: PASS em tudo (inclui os 2 casos da T3).

- [ ] **Step 5: Commit (somente quando o usuário autorizar)**

```bash
git add -p frontend/src/app/features/abracos/abracos-page.component.spec.ts
git commit -m "test(abracos): adaptar specs do formulário ao drawer"
```

## Task 5: Estados do envio no drawer (double-submit, backdrop, foco, toast com protocolo)

Spec 4 e 11: `idle` / `submitting` (botão desabilitado, `aria-busy`) / `success` (protocolo no drawer) / `error` (inline + toast, dados mantidos); `closeOnBackdrop` falso enquanto envia; foco no 1º campo inválido (já coberto na T4).

**Files:**
- Modify: `frontend/src/app/features/abracos/abracos-page.component.ts` (`onSubmitRequest`, linhas ~1032-1090; imports `Injector`, `afterNextRender`)
- Modify (test): `frontend/src/app/features/abracos/abracos-page.component.spec.ts`

**Interfaces:** `onSubmitRequest(): void` ganha guarda `if (this.submitting()) return;`. Toast de sucesso passa a incluir o protocolo (cobre o caso do usuário fechar o drawer com Esc durante o envio — o Esc do `lmd-drawer` não é bloqueável, só o backdrop).

- [ ] **Step 1: Testes que falham** — acrescentar ao spec da página:

```ts
  const VALID_REQUEST = {
    base_name: 'Base Lamed',
    church_or_district: '',
    city: 'Curitiba',
    country_code: 'BR',
    state_code: 'PR',
    message: 'Abraço especial para nossa base!',
    honeypot: '',
  };

  it('ignora segundo envio enquanto submitting e mantém o drawer aberto ao clicar no backdrop', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();
    openDrawer(fixture);

    fixture.componentInstance.hugForm.setValue(VALID_REQUEST);
    fixture.componentInstance.onSubmitRequest();
    fixture.componentInstance.onSubmitRequest();
    fixture.detectChanges();

    const post = httpMock.expectOne('/api/teen-bases/requests'); // falha se houver 2 POSTs
    expect(document.body.querySelector('form')?.getAttribute('aria-busy')).toBe('true');

    document.body.querySelector<HTMLElement>('.lmd-drawer-backdrop')!.click();
    fixture.detectChanges();
    expect(drawerPanel()).not.toBeNull();

    post.flush({ id: 'hr-1', status: 'pending' });
    fixture.detectChanges();
    expect(fixture.componentInstance.submitting()).toBe(false);

    document.body.querySelector<HTMLElement>('.lmd-drawer-backdrop')!.click();
    fixture.detectChanges();
    expect(drawerPanel()).toBeNull();
    httpMock.verify();
  });

  it('sucesso: mostra protocolo no drawer, foca o painel de sucesso e permite novo pedido', async () => {
    const { fixture, httpMock, toast } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();
    openDrawer(fixture);

    fixture.componentInstance.hugForm.setValue(VALID_REQUEST);
    fixture.componentInstance.onSubmitRequest();
    httpMock.expectOne('/api/teen-bases/requests').flush({ id: 'hr-7', status: 'pending' });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const success = document.body.querySelector<HTMLElement>('[data-testid="hug-request-success"]');
    expect(success?.textContent).toContain('hr-7');
    expect(document.activeElement).toBe(success);
    expect(toast.toasts().some((t) => t.message.includes('hr-7'))).toBe(true);

    document.body.querySelector<HTMLButtonElement>('[data-testid="hug-new-request"] button')!.click();
    fixture.detectChanges();
    expect(document.body.querySelector('form[data-testid="hug-request-form"]')).not.toBeNull();
    expect(document.body.querySelector('[data-testid="hug-request-success"]')).toBeNull();
    httpMock.verify();
  });

  it('erro 5xx: mantém os dados digitados e mostra mensagem inline', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();
    openDrawer(fixture);

    fixture.componentInstance.hugForm.setValue(VALID_REQUEST);
    fixture.componentInstance.onSubmitRequest();
    httpMock
      .expectOne('/api/teen-bases/requests')
      .flush('boom', { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(document.body.querySelector('[data-testid="hug-request-error"]')).not.toBeNull();
    expect(fixture.componentInstance.hugForm.getRawValue().base_name).toBe('Base Lamed');
    httpMock.verify();
  });
```
Rodar `npx vitest run src/app/features/abracos/abracos-page.component.spec.ts -t "segundo envio|sucesso:|erro 5xx"` -> esperado: o de double-submit e o de sucesso FALHAM (hoje há 2 POSTs; sem foco; toast sem protocolo); o de 5xx já passa (regressão-guarda).

- [ ] **Step 2: Implementar** — em `abracos-page.component.ts`:

1. Imports do `@angular/core`: adicionar `afterNextRender` e `Injector`; na classe `private readonly injector = inject(Injector);`.
2. Primeira linha de `onSubmitRequest()`:

```ts
    if (this.submitting()) {
      return;
    }
```
3. No `subscribe` do sucesso (linhas ~1070-1089), trocar o toast e focar o painel de sucesso depois de renderizar:

```ts
        this.requestSuccessId.set(res.id);
        // ... reset do form e signals (inalterado)
        this.toastService.success(`Pedido enviado para a fila do @Lamed148! Protocolo ${res.id}.`);
        afterNextRender(
          () => this.document.getElementById('hug-request-success')?.focus(),
          { injector: this.injector },
        );
```

- [ ] **Step 3: Verificar**

```bash
cd frontend && npx vitest run src/app/features/abracos && npm run typecheck
```
Esperado: PASS. Se o foco do caso "sucesso" falhar por timing do `afterNextRender` em jsdom, manter o `await fixture.whenStable()` e, só então, trocar por `queueMicrotask(() => …focus())` dentro de `afterNextRender` (não remover a asserção de foco).

- [ ] **Step 4: Commit (somente quando o usuário autorizar)**

```bash
git add -p frontend/src/app/features/abracos/abracos-page.component.ts
git add -p frontend/src/app/features/abracos/abracos-page.component.spec.ts
git commit -m "feat(abracos): estados do envio no drawer (double-submit, foco e protocolo)"
```

## Task 6: Fechamento da Fatia 1 (ponto de reversão)

**Files:** nenhum.

- [ ] **Step 1: Suíte da fatia + lint + tipos**

```bash
cd frontend && npx vitest run src/app/features/abracos src/app/shared/ui src/styles && npm run lint && npm run typecheck
```
Esperado: verde. Comparar com o baseline da T0 (nenhuma falha nova).

- [ ] **Step 2: Conferir critérios de aceite da fatia** — CTA do hero abre o drawer; Esc fecha e o foco volta ao CTA (T3); botão secundário com contraste >= 4.5:1 nos 3 temas (T2); `closeOnBackdrop` falso durante envio (T5).

- [ ] **Step 3: Reverter a fatia, se necessário** — `git revert` dos commits T1-T5 (todos só de frontend, sem migração). Depende do usuário ter autorizado os commits.

---

# FATIA 2 — Mapa, chips e layout lado a lado

## Task 7: Tokens `--map-tier-*` (3 temas) + pares de contraste do mapa

O mapa usa hex fixos em `brazil-map.component.ts:17-47` (viola "só tokens"). Os valores abaixo são **os mesmos de hoje**, exceto o texto do rótulo, que passa a ser por tier: no tema escuro o tier 2 (âmbar) usava rótulo creme (contraste ~2:1).

**Files:**
- Modify: `frontend/src/styles/tokens.css` (blocos `:root`, `[data-theme='dark']`, `[data-theme='high-contrast']` e os dois `@media` de fallback)
- Modify (test): `frontend/src/styles/tokens-contrast.spec.ts`

**Interfaces (tokens):** `--map-tier-0..4` (fundo da UF) e `--map-tier-0-text..4-text` (rótulo). O traço das UFs passa a usar `--brand-accent` (já testado), sem token novo.

- [ ] **Step 1: Teste que falha** — em `tokens-contrast.spec.ts`, antes de `ALL_PAIRS`:

```ts
const MAP_PAIRS: readonly ContrastPair[] = [0, 1, 2, 3, 4].map(
  (n) => [`--map-tier-${n}-text`, `--map-tier-${n}`, 4.5, `rótulo da UF no tier ${n}`] as const,
);
```
e `const ALL_PAIRS: readonly ContrastPair[] = [...HERO_PAIRS, ...MAP_PAIRS];`. Rodar `npx vitest run src/styles/tokens-contrast.spec.ts` -> FAIL ("Token --map-tier-0-text não definido").

- [ ] **Step 2: Tema claro (`:root`)** — `Edit` em `tokens.css`: após `--status-info: var(--lamed-info-600);` (linha ~72) inserir:

```css

  /* Mapa dos Abraços: tiers de intensidade (fundo da UF + texto do rótulo) */
  --map-tier-0: #fff3e0;
  --map-tier-0-text: #2c1e10;
  --map-tier-1: #fed7aa;
  --map-tier-1-text: #2c1e10;
  --map-tier-2: #f8941b;
  --map-tier-2-text: #2c1e10;
  --map-tier-3: #a12e05;
  --map-tier-3-text: #fffaf2;
  --map-tier-4: #940312;
  --map-tier-4-text: #fffaf2;
```

- [ ] **Step 3: Tema escuro** — `Edit` com contexto único `--status-info: var(--lamed-info-300);\n\n  --glass-bg: rgba(28, 19, 10, 0.86);` e acrescentar o bloco antes de `--glass-bg`:

```css
  --map-tier-0: #41301f;
  --map-tier-0-text: #fffaf2;
  --map-tier-1: #6b4c2a;
  --map-tier-1-text: #fffaf2;
  --map-tier-2: #f8941b;
  --map-tier-2-text: #2c1e10;
  --map-tier-3: #c2410c;
  --map-tier-3-text: #fffaf2;
  --map-tier-4: #940312;
  --map-tier-4-text: #fffaf2;

```

- [ ] **Step 4: Alto contraste** — `Edit` com contexto único `--status-info: var(--lamed-info-300);\n\n  --glass-bg: var(--lamed-black);` e inserir antes de `--glass-bg`:

```css
  --map-tier-0: #111111;
  --map-tier-0-text: #ffffff;
  --map-tier-1: #41301f;
  --map-tier-1-text: #ffffff;
  --map-tier-2: #a12e05;
  --map-tier-2-text: #ffffff;
  --map-tier-3: #f8941b;
  --map-tier-3-text: #000000;
  --map-tier-4: #facc15;
  --map-tier-4-text: #000000;

```

- [ ] **Step 5: Fallbacks por preferência do sistema** (sem `data-theme`): no bloco `@media (prefers-color-scheme: dark) { :root:not([data-theme]) {…} }`, após `    --brand-accent: var(--lamed-wine-soft);` (4 espaços) colar os 10 tokens do **Step 3**; no bloco `@media (prefers-contrast: more)`, após `    --border-focus: var(--lamed-white);` (4 espaços) colar os 10 tokens do **Step 4** (ambos com indentação de 4 espaços). O teste não cobre esses dois blocos (são `@media`); conferir manualmente que os valores são idênticos ao tema correspondente.

- [ ] **Step 6: Verificar**

```bash
cd frontend && npx vitest run src/styles/tokens-contrast.spec.ts
```
Esperado: PASS (15 casos novos). Se `--text-primary`-like tokens globais falharem em outro par, regra da T2: parar e reportar.

- [ ] **Step 7: Commit (somente quando o usuário autorizar)**

```bash
git add -p frontend/src/styles/tokens.css
git add -p frontend/src/styles/tokens-contrast.spec.ts
git commit -m "feat(tokens): adicionar tokens de tier do mapa de abraços nos 3 temas"
```

## Task 8: Mapa — tokens, tier não cromático, rótulo acessível e motion

Spec 4/5/13: UF focável com `aria-label` por tier, tier distinguível sem depender de cor, transições só em `transform`/`opacity`, `prefers-reduced-motion` desativa. Hoje: `transition` em `fill` e `stroke-width` (`brazil-map.component.ts:54-57`) e `transition-duration: 0.01ms` (linha 123).

**Files:**
- Modify: `frontend/src/app/features/abracos/brazil-map.component.ts` (CSS 14-129; template 168-198 e 205-217; `legendStops` 245-251; `stateAriaLabel` 291-297)
- Modify (test): `frontend/src/app/features/abracos/brazil-map.component.spec.ts`

**Interfaces:**

```ts
const TIER_ARIA_SUFFIX: Readonly<Record<HeatTier, string>> = {
  0: '',
  1: ', intensidade baixa',
  2: ', intensidade média',
  3: ', intensidade alta',
  4: ', intensidade destaque',
};
```
Cue não cromático: tier 0 = traço **tracejado**; tier 4 = traço **grosso** (também na legenda). `data-light` é removido; o rótulo usa `--map-tier-N-text` via `data-tier`.

- [ ] **Step 1: Testes que falham** — acrescentar ao spec do mapa:

```ts
  it('inclui a intensidade no aria-label só quando há abraços e marca a legenda sem depender de cor', async () => {
    const fixture = await setup({ ufCounts: { SP: 24, RJ: 12 }, ufBaseCounts: { SP: 5, RJ: 2 } });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-uf="SP"]')?.getAttribute('aria-label')).toContain(
      'intensidade destaque',
    );
    expect(el.querySelector('[data-uf="AC"]')?.getAttribute('aria-label')).not.toContain(
      'intensidade',
    );

    const swatches = el.querySelectorAll('[data-testid="map-legend-swatch"]');
    expect(swatches).toHaveLength(5);
    expect(swatches[0]?.classList.contains('border-dashed')).toBe(true);
    expect(swatches[4]?.classList.contains('border-4')).toBe(true);
  });

  it('seleciona a UF com a tecla Espaço e mostra o inspetor ao focar', async () => {
    const fixture = await setup({ ufCounts: { SP: 10 }, ufBaseCounts: { SP: 2 } });
    const emitted: Array<string | null> = [];
    fixture.componentInstance.ufSelect.subscribe((v) => emitted.push(v));

    const sp = (fixture.nativeElement as HTMLElement).querySelector<SVGElement>('[data-uf="SP"]')!;
    sp.dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="brazil-map-status"]')
        ?.textContent,
    ).toContain('São Paulo (SP)');

    sp.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(emitted).toEqual(['SP']);
  });
```
Rodar `npx vitest run src/app/features/abracos/brazil-map.component.spec.ts` -> o primeiro FALHA (sem sufixo/`data-testid`); o segundo é guarda de regressão.

- [ ] **Step 2: CSS do componente** — substituir **todo** o bloco `styles` (linhas 14-129) por:

```css
    :host {
      display: block;
    }

    .lmd-uf-path {
      stroke: var(--brand-accent);
      stroke-width: 1;
      stroke-linejoin: round;
      cursor: pointer;
      transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
      transform-box: fill-box;
      transform-origin: center;
    }

    .lmd-uf-path[data-tier='0'] {
      fill: var(--map-tier-0);
      stroke-dasharray: 3 2;
    }
    .lmd-uf-path[data-tier='1'] {
      fill: var(--map-tier-1);
    }
    .lmd-uf-path[data-tier='2'] {
      fill: var(--map-tier-2);
    }
    .lmd-uf-path[data-tier='3'] {
      fill: var(--map-tier-3);
    }
    .lmd-uf-path[data-tier='4'] {
      fill: var(--map-tier-4);
      stroke-width: 2.5;
    }

    @media (hover: hover) {
      .lmd-uf-path:hover {
        transform: scale(1.03);
      }
    }

    .lmd-uf-path:focus-visible {
      outline: 3px solid var(--border-focus);
      outline-offset: 2px;
    }

    .lmd-uf-path[aria-pressed='true'] {
      stroke: var(--text-primary);
      stroke-width: 3.5;
      stroke-dasharray: none;
      transform: scale(1.035);
    }

    .lmd-uf-label {
      pointer-events: none;
      font-size: 11px;
      font-weight: 800;
      text-anchor: middle;
      dominant-baseline: central;
      font-variant-numeric: tabular-nums;
    }
    .lmd-uf-label[data-tier='0'] {
      fill: var(--map-tier-0-text);
    }
    .lmd-uf-label[data-tier='1'] {
      fill: var(--map-tier-1-text);
    }
    .lmd-uf-label[data-tier='2'] {
      fill: var(--map-tier-2-text);
    }
    .lmd-uf-label[data-tier='3'] {
      fill: var(--map-tier-3-text);
    }
    .lmd-uf-label[data-tier='4'] {
      fill: var(--map-tier-4-text);
    }

    @media (forced-colors: active) {
      .lmd-uf-path {
        forced-color-adjust: none;
        stroke: ButtonText;
      }
      .lmd-uf-path[aria-pressed='true'] {
        stroke: Highlight;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-uf-path {
        transition: none;
      }
      .lmd-uf-path:hover,
      .lmd-uf-path[aria-pressed='true'] {
        transform: none;
      }
    }
```
Nota: o outline de foco em `<path>` SVG já existia (linha 85-89); o `stroke-width: 3` do foco foi removido para não animar/alterar geometria.

- [ ] **Step 3: Template** — (a) no `<text class="lmd-uf-label">` (linhas 189-197) trocar `[attr.data-light]="heatTier(state.code) >= 3 ? 'true' : 'false'"` por `[attr.data-tier]="heatTier(state.code)"`; (b) no swatch da legenda (linhas 209-213) trocar por:

```html
              <span
                aria-hidden="true"
                data-testid="map-legend-swatch"
                class="inline-block h-4 w-4 rounded-sm border border-[var(--brand-accent)]"
                [class.border-dashed]="stop.tier === 0"
                [class.border-4]="stop.tier === 4"
                [style.backgroundColor]="stop.colorVar"
              ></span>
```

- [ ] **Step 4: Classe** — `legendStops` (linhas 245-251) sem hex de fallback:

```ts
  readonly legendStops = [
    { tier: 0, label: '0', colorVar: 'var(--map-tier-0)' },
    { tier: 1, label: 'Baixo', colorVar: 'var(--map-tier-1)' },
    { tier: 2, label: 'Médio', colorVar: 'var(--map-tier-2)' },
    { tier: 3, label: 'Alto', colorVar: 'var(--map-tier-3)' },
    { tier: 4, label: 'Destaque', colorVar: 'var(--map-tier-4)' },
  ] as const;
```
e `stateAriaLabel` termina com `return \`${state.name} (${state.code}): ${bases} ${baseLabel}, ${hugs} ${hugLabel}${TIER_ARIA_SUFFIX[this.heatTier(state.code)]}\`;` (declarar `TIER_ARIA_SUFFIX` acima do `@Component`, importando o tipo `HeatTier` que o arquivo já importa).

- [ ] **Step 5: Verificar**

```bash
cd frontend && npx vitest run src/app/features/abracos && npm run typecheck
grep -nE "#[0-9a-fA-F]{3,8}\b|rgba?\(" frontend/src/app/features/abracos/brazil-map.component.ts
```
Esperado: PASS; o `grep` não deve retornar nada (nenhum hex/rgba no mapa).

- [ ] **Step 6: Commit (somente quando o usuário autorizar)**

```bash
git add -p frontend/src/app/features/abracos/brazil-map.component.ts
git add -p frontend/src/app/features/abracos/brazil-map.component.spec.ts
git commit -m "refactor(abracos): mapa com tokens de tier, rótulo por intensidade e motion só em transform"
```

## Task 9: Mapa maior, legenda e tooltip legíveis

Spec 3.3: "legenda e tooltip maiores". O "tooltip" é o inspetor `role="status"` já existente (hover **e** foco).

**Files:**
- Modify: `frontend/src/app/features/abracos/brazil-map.component.ts` (SVG linha 159; legenda 202-230)

- [ ] **Step 1: Ajustes de tamanho** (sem lógica nova, cobertos pelo spec do mapa já existente)
  - SVG: `class="h-auto w-full max-w-[30rem]"` -> `class="h-auto w-full max-w-[36rem]"`.
  - Contêiner da legenda (linha 203): `text-xs` -> `text-sm`.
  - Inspetor (linha 219-224): trocar a classe por `min-h-[1.5rem] tabular-nums text-sm font-bold text-[var(--text-primary)]` (altura mínima evita salto de layout ao aparecer o texto).

- [ ] **Step 2: Verificar**

```bash
cd frontend && npx vitest run src/app/features/abracos/brazil-map.component.spec.ts
```
Esperado: PASS.

- [ ] **Step 3: Commit (somente quando o usuário autorizar)** — pode ser agrupado com a T8 (`git add -p` do mesmo arquivo) ou separado: `style(abracos): ampliar mapa, legenda e inspetor`.

## Task 10: Chips de países (substituem o card "Abraços pelo Mundo")

Spec 4: grupo de botões com `aria-pressed` que filtram o ranking; sem países, frase de incentivo com botão que abre o drawer. Mantêm os `data-testid="intl-country-XX"` e o texto "Abraços pelo Mundo" (specs existentes). O botão "Mostrar todos os países" some: clicar no chip ativo já desmarca (`onCountrySelected` alterna).

**Files:**
- Modify: `frontend/src/app/features/abracos/abracos-page.component.ts` (bloco `<aside aria-label="Abraços pelo Mundo">`, linhas 214-284)
- Modify (test): `frontend/src/app/features/abracos/abracos-page.component.spec.ts`

**Interfaces:** nenhuma nova no TS (reusa `internationalEntries()`, `selectedCountry()`, `onCountrySelected()`, `openRequestDrawer()`).

- [ ] **Step 1: Testes que falham**

```ts
  it('chips de países: aria-pressed alterna, filtram o ranking e o chip ativo limpa o filtro', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const chip = el.querySelector<HTMLButtonElement>('[data-testid="intl-country-PT"]')!;
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect(chip.getAttribute('aria-label') ?? chip.textContent).toContain('Portugal');

    chip.click();
    httpMock
      .expectOne((r) => r.url === '/api/teen-bases/ranking' && r.params.get('country_code') === 'PT')
      .flush(MOCK_BASES.filter((b) => b.country_code === 'PT'));
    fixture.detectChanges();
    expect(chip.getAttribute('aria-pressed')).toBe('true');

    chip.click();
    httpMock
      .expectOne((r) => r.url === '/api/teen-bases/ranking' && !r.params.has('country_code'))
      .flush(MOCK_BASES);
    fixture.detectChanges();
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    httpMock.verify();
  });

  it('sem países internacionais: mostra frase de incentivo e o botão abre o drawer', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock, MOCK_BASES, { ...MOCK_KPIS, international_counts: {} });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="intl-empty"]')?.textContent).toContain('Ainda não há');
    el.querySelector<HTMLButtonElement>('[data-testid="intl-empty-cta"] button')!.click();
    fixture.detectChanges();
    expect(drawerPanel()).not.toBeNull();
    httpMock.verify();
  });
```
Rodar -> FALHAM (sem `intl-empty*`; o 1º já passa se o aside atual for equivalente, serve de guarda).

- [ ] **Step 2: Implementar** — substituir o `<aside …>…</aside>` (linhas 214-284) por (ainda dentro da mesma `<section>` em grid; a T11 reposiciona):

```html
        <section
          aria-labelledby="abracos-world-heading"
          class="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 id="abracos-world-heading" class="text-base font-extrabold text-[var(--text-primary)]">
              Abraços pelo Mundo
            </h2>
            <span
              class="tabular-nums rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] px-3 py-1 text-xs font-bold text-[var(--text-primary)]"
            >
              {{ internationalEntries().length }} país(es)
            </span>
          </div>

          @if (internationalEntries().length > 0) {
            <ul class="mt-3 flex flex-wrap gap-2">
              @for (entry of internationalEntries(); track entry.code) {
                <li>
                  <button
                    type="button"
                    [attr.data-testid]="'intl-country-' + entry.code"
                    [attr.aria-pressed]="selectedCountry() === entry.code ? 'true' : 'false'"
                    (click)="onCountrySelected(entry.code)"
                    class="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--pill-radius)] border px-3.5 text-sm font-bold transition-colors"
                    [class.border-[var(--bg-sculpt)]]="selectedCountry() === entry.code"
                    [class.bg-[var(--bg-sculpt)]]="selectedCountry() === entry.code"
                    [class.text-[var(--text-on-sculpt)]]="selectedCountry() === entry.code"
                    [class.border-[var(--border-strong)]]="selectedCountry() !== entry.code"
                    [class.text-[var(--text-primary)]]="selectedCountry() !== entry.code"
                  >
                    @if (selectedCountry() === entry.code) {
                      <span aria-hidden="true">✓</span>
                    }
                    <span>{{ entry.name }}</span>
                    <span class="tabular-nums">{{ entry.hugs }}<span class="sr-only"> abraço(s)</span></span>
                  </button>
                </li>
              }
            </ul>
          } @else {
            <div data-testid="intl-empty" class="mt-3 space-y-3 text-sm text-[var(--text-body)]">
              <p>Ainda não há abraços fora do Brasil. Que tal ser a primeira base do seu país?</p>
              <lmd-pill-button
                data-testid="intl-empty-cta"
                variant="amber"
                size="md"
                (clicked)="openRequestDrawer()"
              >
                Pedir um abraço
              </lmd-pill-button>
            </div>
          }
        </section>
```
O ✓ + troca de fundo/borda dão cue não cromático além do `aria-pressed`; `:focus-visible` global vem de `styles.css` (conferir na T17).

- [ ] **Step 3: Verificar**

```bash
cd frontend && npx vitest run src/app/features/abracos
```
Esperado: PASS (os testes antigos com `intl-country-PT`, "Portugal" e "Estados Unidos" continuam válidos).

- [ ] **Step 4: Commit (somente quando o usuário autorizar)**

```bash
git add -p frontend/src/app/features/abracos/abracos-page.component.ts
git add -p frontend/src/app/features/abracos/abracos-page.component.spec.ts
git commit -m "feat(abracos): trocar card de países por chips filtráveis com estado vazio"
```

## Task 11: Layout lado a lado (>= 1024px) com tabela/cards por container query

Spec 3.3: duas colunas em `lg`, empilhado abaixo, ordem mobile mapa -> chips -> filtros -> pódio -> lista. A coluna do ranking passa a ter ~7/12 da largura; o corte tabela/cards hoje é por viewport (`@media (min-width: 700px)`, linhas 101-109) e deixaria a tabela espremida. Passa a ser por container (`@container`). **Fallback sem suporte = cards** (sempre utilizável).

**Files:**
- Modify: `frontend/src/app/features/abracos/abracos-page.component.ts` (CSS 90-109; seção do mapa 203-285 já alterada na T10; pódio 287-344; ranking 346-503)
- Modify (test): `frontend/src/app/features/abracos/abracos-page.component.spec.ts`

**Interfaces:** nenhuma no TS. Marcadores: `data-testid="abracos-explorer"` (grid), `data-testid="abracos-map-col"`, `data-testid="abracos-ranking-col"`.

- [ ] **Step 1: Teste que falha (contrato de ordem/estrutura; o CSS em si é validado na T18)**

```ts
  it('layout: mapa e ranking no mesmo grid, na ordem mapa -> chips -> pódio -> lista', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const grid = el.querySelector('[data-testid="abracos-explorer"]')!;
    const map = grid.querySelector('lmd-brazil-map')!;
    const chips = grid.querySelector('#abracos-world-heading')!;
    const podium = grid.querySelector('[data-testid="abracos-podium"]')!;
    const list = grid.querySelector('[data-testid="abracos-ranking-table"]')!;

    const before = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(before(map, chips)).toBe(true);
    expect(before(chips, podium)).toBe(true);
    expect(before(podium, list)).toBe(true);
    expect(grid.querySelector('[data-testid="abracos-map-col"] lmd-brazil-map')).not.toBeNull();
    expect(grid.querySelector('[data-testid="abracos-ranking-col"] [data-testid="abracos-podium"]')).not.toBeNull();
    httpMock.verify();
  });
```
Rodar -> FALHA (`abracos-explorer` inexistente).

- [ ] **Step 2: CSS do componente** — substituir o trecho `.abracos-ranking-table-wrap … @media (min-width: 700px) {…}` (linhas 91-109) por:

```css
    :host {
      --abracos-sticky-top: 5.5rem;
    }

    .abracos-ranking-list {
      container-type: inline-size;
    }

    .abracos-ranking-table-wrap {
      display: none;
    }

    .abracos-ranking-cards {
      display: grid;
      gap: 0.875rem;
      grid-template-columns: 1fr;
    }

    @container (min-width: 40rem) {
      .abracos-ranking-table-wrap {
        display: block;
      }

      .abracos-ranking-cards {
        display: none;
      }
    }
```
(`5.5rem` = o `scroll-margin-top` global de `styles.css:60-71`, altura da nav sticky.)

- [ ] **Step 3: Template** — (a) abrir o grid no lugar da `<section aria-label="Mapa coroplético…" class="grid …">`:

```html
      <section
        aria-label="Mapa e ranking de Bases Teen"
        data-testid="abracos-explorer"
        class="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start"
      >
        <div data-testid="abracos-map-col" class="space-y-6">
          <lmd-brazil-map … />            <!-- inalterado -->
          <section aria-labelledby="abracos-world-heading" …> … </section>   <!-- chips (T10) -->
        </div>

        <div data-testid="abracos-ranking-col" class="space-y-8">
          <!-- @if (podiumBases().length > 0) { <section data-testid="abracos-podium" …> … } -->
          <!-- <section aria-label="Ranking pesquisável de Bases Teen" …> … </section> -->
        </div>
      </section>
```
Os comentários indicam apenas **onde mover** os blocos existentes (pódio, linhas 287-344, e seção de ranking, 346-503), sem alterar o conteúdo; remover os comentários ao terminar. (b) No `lmd-state-view` do ranking, envolver com `<div class="abracos-ranking-list"> … </div>` (a tabela e os cards ficam dentro do wrapper que é o container). (c) No pódio trocar `class="grid gap-5 md:grid-cols-3"` (linha 303) por `class="abracos-podium-grid grid gap-4"` e acrescentar ao CSS do componente:

```css
    .abracos-podium-grid {
      grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    }
```
(`auto-fit` também resolve pódio com 1 ou 2 bases, sem media query).

- [ ] **Step 4: Verificar**

```bash
cd frontend && npx vitest run src/app/features/abracos && npm run typecheck && npm run build
grep -n "<!-- @if (podium\|<!-- <section aria-label=\"Ranking" src/app/features/abracos/abracos-page.component.ts
```
Esperado: PASS; build ok (valida `@container` no compilador de estilos do Angular); grep sem saída. Se o build recusar `@container`, cair para `@media (min-width: 1100px)` no mesmo seletor e registrar no relatório (perde precisão em telas intermediárias, mantém o fallback de cards).

- [ ] **Step 5: Commit (somente quando o usuário autorizar)**

```bash
git add -p frontend/src/app/features/abracos/abracos-page.component.ts
git add -p frontend/src/app/features/abracos/abracos-page.component.spec.ts
git commit -m "feat(abracos): layout lado a lado em lg com tabela por container query"
```

## Task 12: Fechamento da Fatia 2

**Files:** nenhum.

- [ ] **Step 1:** `cd frontend && npx vitest run src/app/features/abracos src/styles src/app/shared/ui && npm run lint && npm run typecheck` -> verde, sem falha nova vs. baseline da T0.
- [ ] **Step 2:** conferir critérios: chips filtram e têm CTA quando vazio (T10); mapa com UF focável + rótulo por tier (T8); lado a lado em `lg` e empilhado abaixo (T11); sem hex no mapa (T8 Step 5).
- [ ] **Step 3: Reversão** — `git revert` dos commits T7-T11; a Fatia 1 permanece intacta.

# FATIA 3 — Ranking (filtros sticky, contagem, pódio e estados)

## Task 13: Cabeçalho do ranking, filtros sticky, contagem `aria-live` e CTA do ranking

Spec 3.3/4/13: filtros no topo da coluna, sticky no desktop; contagem em `aria-live="polite"` usando `items.length`; CTA do ranking abre o drawer; foco não pode ficar atrás da faixa sticky (2.4.11). Hoje o `Pedir um Abraço` só existe no hero.

**Files:**
- Modify: `frontend/src/app/features/abracos/abracos-page.component.ts` (seção do ranking 346-412, já dentro de `abracos-ranking-col` desde a T11; classe: novo computed)
- Modify: `frontend/src/styles.css` (após a regra de `scroll-margin`, linhas 60-71)
- Modify (test): `frontend/src/app/features/abracos/abracos-page.component.spec.ts`

**Interfaces:**

```ts
readonly rankingCountLabel = computed<string>(() => {
  if (this.rankingLoading()) {
    return 'Carregando bases…';
  }
  if (this.rankingViewState() === 'error') {
    return '';
  }
  const n = this.rankingBases().length;
  if (n >= DEFAULT_RANKING_LIMIT) {
    return `Mostrando as ${n} primeiras bases`;
  }
  return n === 1 ? '1 base encontrada' : `${n} bases encontradas`;
});
```
(`items.length` até a spec de backend entregar `total`; com 100 itens o texto evita afirmar um total que o backend não informa. Usa `rankingLoading()` direto, e não `rankingViewState()`, porque este só vira `loading` quando a lista está vazia; ao refiltrar com itens antigos na tela o anúncio "Carregando" ainda deve ocorrer.)

- [ ] **Step 1: Testes que falham**

```ts
  it('ranking: contagem aria-live usa items.length e acompanha filtros', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const count = el.querySelector<HTMLElement>('[data-testid="abracos-ranking-count"]')!;
    expect(count.getAttribute('aria-live')).toBe('polite');
    expect(count.textContent?.trim()).toBe('4 bases encontradas');

    fixture.componentInstance.onSearchChange('Campinas');
    fixture.detectChanges();
    expect(count.textContent?.trim()).toBe('Carregando bases…');
    httpMock
      .expectOne((r) => r.url === '/api/teen-bases/ranking' && r.params.get('q') === 'Campinas')
      .flush([MOCK_BASES[0]]);
    fixture.detectChanges();
    expect(count.textContent?.trim()).toBe('1 base encontrada');
    httpMock.verify();
  });

  it('ranking: com 100 itens não afirma total (limite do backend)', async () => {
    const { fixture, httpMock } = await setup();
    const many = Array.from({ length: 100 }, (_, i) => ({ ...MOCK_BASES[0]!, id: `tb-${i}` }));
    flushInitial(httpMock, many);
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="abracos-ranking-count"]')
        ?.textContent,
    ).toContain('Mostrando as 100 primeiras bases');
    httpMock.verify();
  });

  it('ranking: filtros sticky no desktop e CTA do ranking abre o drawer', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const filters = el.querySelector<HTMLElement>('[data-testid="abracos-filters"]')!;
    expect(filters.className).toContain('lg:sticky');
    expect(filters.querySelector('lmd-search-bar')).not.toBeNull();
    expect(filters.querySelectorAll('lmd-select')).toHaveLength(2);

    el.querySelector<HTMLButtonElement>('[data-testid="ranking-request-cta"] button')!.click();
    fixture.detectChanges();
    expect(drawerPanel()).not.toBeNull();
    httpMock.verify();
  });
```
Rodar -> FALHAM.

- [ ] **Step 2: Classe** — adicionar `rankingCountLabel` (acima) junto aos outros `computed` (depois de `emptyDescription`, linha ~854).

- [ ] **Step 3: Template** — dentro de `abracos-ranking-col`, a seção do ranking passa a ter esta ordem: cabeçalho -> filtros -> contagem -> pódio -> lista. Substituir o cabeçalho + grade de filtros (linhas 346-412) por:

```html
        <section aria-labelledby="abracos-ranking-heading" class="space-y-4">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p class="text-xs font-bold uppercase tracking-wider text-[var(--brand-accent)]">
                Lista Completa
              </p>
              <h2 id="abracos-ranking-heading" class="text-2xl font-extrabold text-[var(--text-primary)]">
                Ranking de Bases Teen
              </h2>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              @if (hasActiveFilters()) {
                <button
                  type="button"
                  (click)="resetFilters()"
                  class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-4 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
                >
                  Limpar filtros
                </button>
              }
              <lmd-pill-button
                data-testid="ranking-request-cta"
                variant="amber"
                size="md"
                (clicked)="openRequestDrawer()"
              >
                Pedir um Abraço
              </lmd-pill-button>
            </div>
          </div>

          <div
            data-testid="abracos-filters"
            class="grid gap-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-card)] sm:grid-cols-2 lg:sticky lg:top-[var(--abracos-sticky-top)] lg:z-[var(--z-sticky)]"
          >
            <div class="sm:col-span-2">
              <lmd-search-bar … />          <!-- inalterado (linhas 371-377) -->
            </div>
            <!-- bloco "Filtrar por UF" inalterado (linhas 379-394) -->
            <!-- bloco "País / Internacional" inalterado (linhas 396-411) -->
          </div>

          <p
            data-testid="abracos-ranking-count"
            role="status"
            aria-live="polite"
            class="min-h-[1.25rem] text-sm font-bold text-[var(--text-body)]"
          >
            {{ rankingCountLabel() }}
          </p>

          <!-- AQUI: mover o bloco do pódio (@if podiumBases…) para dentro desta section -->

          <div data-sticky-offset class="abracos-ranking-list">
            <lmd-state-view …> … </lmd-state-view>      <!-- inalterado, já com o wrapper da T11 -->
          </div>
        </section>
```
Os comentários `<!-- … -->` marcam onde reaproveitar blocos existentes; remover ao final. O `data-sticky-offset` fica **na lista**, não nos filtros (a regra global abaixo só vale dentro dele). Se o pódio também tiver botões focáveis (`lmd-notched-card` com `actionLabel`), adicionar `data-sticky-offset` no wrapper do pódio.

- [ ] **Step 4: CSS global (WCAG 2.4.11)** — em `styles.css`, logo após o bloco das linhas 60-71 (mesmo `@layer`), acrescentar:

```css
  /* Faixa sticky de filtros em /abracos (>= lg): o foco não pode ficar atrás dela. */
  @media (min-width: 1024px) {
    [data-sticky-offset] a,
    [data-sticky-offset] button,
    [data-sticky-offset] input,
    [data-sticky-offset] select,
    [data-sticky-offset] textarea,
    [data-sticky-offset] [tabindex],
    [data-sticky-offset] [id] {
      scroll-margin-top: 14rem;
    }
  }
```
`14rem` ≈ nav (5.5rem) + altura da faixa de filtros (~8,5rem); confirmar medindo na T18 e ajustar o número lá. Regra global (não no CSS do componente) porque os botões vivem dentro de componentes filhos (encapsulamento de estilo).

- [ ] **Step 5: Verificar**

```bash
cd frontend && npx vitest run src/app/features/abracos && npm run typecheck
grep -n "<!-- AQUI\|inalterado" src/app/features/abracos/abracos-page.component.ts
```
Esperado: PASS; grep sem saída.

- [ ] **Step 6: Commit (somente quando o usuário autorizar)**

```bash
git add -p frontend/src/app/features/abracos/abracos-page.component.ts
git add -p frontend/src/app/features/abracos/abracos-page.component.spec.ts
git add -p frontend/src/styles.css
git commit -m "feat(abracos): filtros sticky, contagem aria-live e CTA no ranking"
```

## Task 14: Pódio com casos de borda (0, 1, 2 bases; localização sem UF)

Spec 4/11. O layout `auto-fit` da T11 já acomoda pódio incompleto; esta task só **trava o comportamento com testes** (sem mudança de código esperada). Se algum caso falhar, corrigir no `@if (podiumBases().length > 0)` / `formatBaseLocation` (linhas 287 e 1002-1009).

**Files:**
- Modify (test): `frontend/src/app/features/abracos/abracos-page.component.spec.ts`

- [ ] **Step 1: Testes**

```ts
  it('pódio: 0 bases não renderiza o pódio; 1 e 2 bases renderizam só os cards existentes', async () => {
    for (const [count, expected] of [[0, 0], [1, 1], [2, 2]] as const) {
      TestBed.resetTestingModule();
      const { fixture, httpMock } = await setup();
      flushInitial(httpMock, MOCK_BASES.slice(0, count));
      fixture.detectChanges();

      const podium = (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="abracos-podium"]',
      );
      if (expected === 0) {
        expect(podium).toBeNull();
      } else {
        expect(podium!.querySelectorAll('lmd-notched-card')).toHaveLength(expected);
      }
      httpMock.verify();
    }
  });

  it('localização: país não-BR sem state_code não imprime vírgula solta', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();

    const table = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="abracos-ranking-table"]',
    );
    expect(table?.textContent).toContain('Lisboa · Portugal');
    expect(table?.textContent).not.toContain(', Portugal');
    httpMock.verify();
  });
```

- [ ] **Step 2: Rodar**

```bash
cd frontend && npx vitest run src/app/features/abracos/abracos-page.component.spec.ts -t "pódio|localização"
```
Esperado: PASS (se o `resetTestingModule` interferir com os `afterEach` do spec, extrair os 3 tamanhos em 3 `it` separados — mesmo conteúdo).

- [ ] **Step 3: Commit (somente quando o usuário autorizar)**

```bash
git add -p frontend/src/app/features/abracos/abracos-page.component.spec.ts
git commit -m "test(abracos): cobrir pódio incompleto e localização sem UF"
```

## Task 15: Estados do ranking (loading/erro/vazio) e KPI zero

Spec 3.2/4/11: `loading` mantém o layout (skeleton já existe via `lmd-state-view`); `error` com "Tentar de novo"; `empty` **com filtros** -> "Limpar filtros"; `empty` **sem filtros** -> convite para pedir um abraço; KPI zero com frase de incentivo. Hoje `emptyActionLabel` é `null` sem filtros (linha 420) e, ao refiltrar com itens antigos, a lista não dá nenhum sinal de carregamento.

**Files:**
- Modify: `frontend/src/app/features/abracos/abracos-page.component.ts` (state-view 414-426; computed `emptyDescription` 850-854; seção de KPIs 190-201)
- Modify (test): `frontend/src/app/features/abracos/abracos-page.component.spec.ts`

**Interfaces:**

```ts
readonly emptyActionLabel = computed(() => (this.hasActiveFilters() ? 'Limpar filtros' : 'Pedir um abraço'));
readonly isKpisEmpty = computed(() => (this.kpis()?.total_hugs ?? -1) === 0);
onEmptyAction(): void; // filtros ativos -> resetFilters(); senão -> openRequestDrawer()
```

- [ ] **Step 1: Testes que falham**

```ts
  const buttonByText = (root: ParentNode, text: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(text),
    );

  it('vazio com filtros: oferece "Limpar filtros"; vazio sem filtros: convida a pedir um abraço', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock, []);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).toContain('Nenhuma base encontrada');
    const invite = buttonByText(el.querySelector('.abracos-ranking-list')!, 'Pedir um abraço');
    expect(invite).toBeDefined();
    invite!.click();
    fixture.detectChanges();
    expect(drawerPanel()).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    fixture.componentInstance.onSearchChange('xyz');
    fixture.detectChanges();
    httpMock
      .expectOne((r) => r.url === '/api/teen-bases/ranking' && r.params.get('q') === 'xyz')
      .flush([]);
    fixture.detectChanges();
    expect(buttonByText(el.querySelector('.abracos-ranking-list')!, 'Limpar filtros')).toBeDefined();
    expect(el.textContent).toContain('Nenhuma base encontrada para os filtros selecionados');
    httpMock.verify();
  });

  it('erro: mostra "Tentar de novo" e refaz a requisição', async () => {
    const { fixture, httpMock } = await setup();
    httpMock.expectOne('/api/teen-bases/kpis').flush(MOCK_KPIS);
    httpMock
      .expectOne((r) => r.url === '/api/teen-bases/ranking')
      .flush('x', { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const retry = buttonByText(el, 'Tentar de novo');
    expect(retry).toBeDefined();
    retry!.click();
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === '/api/teen-bases/ranking').flush(MOCK_BASES);
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="abracos-ranking-table"]')).not.toBeNull();
    httpMock.verify();
  });

  it('loading: aria-busy na lista ao refiltrar e KPI zero mostra frase de incentivo', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock, MOCK_BASES, { ...MOCK_KPIS, total_hugs: 0 });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="kpi-zero-hint"]')?.textContent).toContain('Seja');
    const list = el.querySelector('.abracos-ranking-list')!;
    expect(list.getAttribute('aria-busy')).toBe('false');

    fixture.componentInstance.onSearchChange('Campinas');
    fixture.detectChanges();
    expect(list.getAttribute('aria-busy')).toBe('true');
    httpMock
      .expectOne((r) => r.url === '/api/teen-bases/ranking' && r.params.get('q') === 'Campinas')
      .flush([MOCK_BASES[0]]);
    fixture.detectChanges();
    expect(list.getAttribute('aria-busy')).toBe('false');
    httpMock.verify();
  });
```
Rodar -> FALHAM. Se `lmd-state-view` renderizar o rótulo de retry com outro texto, passar `retryLabel="Tentar de novo"` (Step 2) resolve.

- [ ] **Step 2: Classe** — junto de `emptyDescription` (linhas 850-854), substituí-lo e adicionar:

```ts
  readonly emptyDescription = computed(() =>
    this.hasActiveFilters()
      ? 'Nenhuma base encontrada para os filtros selecionados. Tente limpar os filtros.'
      : 'Ainda não há bases teen no ranking. Peça um abraço para a sua base e apareça aqui.',
  );

  readonly emptyActionLabel = computed(() =>
    this.hasActiveFilters() ? 'Limpar filtros' : 'Pedir um abraço',
  );

  readonly isKpisEmpty = computed(() => this.kpis()?.total_hugs === 0);

  onEmptyAction(): void {
    if (this.hasActiveFilters()) {
      this.resetFilters();
      return;
    }
    this.openRequestDrawer();
  }
```

- [ ] **Step 3: Template** — (a) `lmd-state-view` do ranking (linhas 414-426): `[emptyActionLabel]="emptyActionLabel()"`, `retryLabel="Tentar de novo"`, `(emptyAction)="onEmptyAction()"`; (b) wrapper `.abracos-ranking-list` (T11/T13) ganha `[attr.aria-busy]="rankingLoading() ? 'true' : 'false'"` e `class="abracos-ranking-list transition-opacity motion-reduce:transition-none"` + `[class.opacity-60]="rankingLoading() && rankingBases().length > 0"` (só `opacity` anima; reduced-motion desliga); (c) na seção de KPIs (linhas 198-200), depois de `<lmd-kpi-abracos …/>`:

```html
          @if (isKpisEmpty()) {
            <p
              data-testid="kpi-zero-hint"
              class="mt-3 rounded-xl border border-dashed border-[var(--border-strong)] p-3 text-sm text-[var(--text-body)]"
            >
              Ainda não há abraços registrados. Seja a primeira base a pedir um abraço!
            </p>
          }
```

- [ ] **Step 4: Verificar**

```bash
cd frontend && npx vitest run src/app/features/abracos && npm run typecheck && npm run lint
```
Esperado: PASS.

- [ ] **Step 5: Commit (somente quando o usuário autorizar)**

```bash
git add -p frontend/src/app/features/abracos/abracos-page.component.ts
git add -p frontend/src/app/features/abracos/abracos-page.component.spec.ts
git commit -m "feat(abracos): estados vazio, erro e carregando do ranking e frase de KPI zero"
```

## Task 16: Fechamento da Fatia 3

**Files:** nenhum.

- [ ] **Step 1:** `cd frontend && npx vitest run && npm run lint && npm run typecheck` -> sem falha nova vs. baseline (T0).
- [ ] **Step 2:** critérios: estados loading/erro/vazio/sucesso anunciados (T13/T15); filtros sticky em `lg` (T13); pódio incompleto ok (T14).
- [ ] **Step 3: Reversão** — `git revert` dos commits T13-T15; Fatias 1 e 2 intactas.

# FATIA 4 — Ajustes finais e validação

## Task 17: E2E da tela (drawer, alvos 44px, motion, foco não obscurecido)

jsdom não calcula layout; alvo de 44px, overflow horizontal, `scroll-margin` e `prefers-reduced-motion` só se verificam em navegador. Playwright já existe (`frontend/playwright.config.ts`, 5 projetos de viewport). As chamadas de API são interceptadas com `page.route` (sem backend).

**Files:**
- Create: `frontend/e2e/abracos.spec.ts`

**Interfaces:** helper local `mockApi(page)`; `ROUTE = '/abracos'`; seletores = `data-testid` das tasks T3-T15.

- [ ] **Step 1: Criar o spec**

```ts
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const ROUTE = '/abracos';

const BASES = Array.from({ length: 12 }, (_, i) => ({
  id: `tb-${i}`,
  base_name: `Base ${i + 1}`,
  church_or_district: 'Distrito Central',
  city: 'Curitiba',
  state_code: 'PR',
  country_code: 'BR',
  hug_count: 40 - i,
  rank: i + 1,
}));

async function mockApi(page: Page): Promise<void> {
  await page.route('**/api/teen-bases/kpis', (r) =>
    r.fulfill({
      json: {
        total_hugs: 480,
        total_bases: 12,
        states_reached: 6,
        countries_reached: 2,
        uf_counts: { PR: 300, SP: 100, RJ: 80 },
        uf_base_counts: { PR: 6, SP: 4, RJ: 2 },
        international_counts: { PT: 12 },
      },
    }),
  );
  await page.route('**/api/teen-bases/ranking**', (r) => r.fulfill({ json: BASES }));
}

test.describe('/abracos', () => {
  test.beforeEach(async ({ page }) => {
    await mockApi(page);
    await page.goto(ROUTE, { waitUntil: 'networkidle' });
  });

  test('drawer: abre pelo CTA, Esc fecha e o foco volta ao CTA', async ({ page }) => {
    const cta = page.getByTestId('hero-request-cta').getByRole('button');
    await cta.click();
    const dialog = page.getByRole('dialog', { name: 'Pedir um Abraço' });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(cta).toBeFocused();
  });

  test('drawer: enviar vazio foca o primeiro campo inválido', async ({ page }) => {
    await page.getByTestId('hero-request-cta').getByRole('button').click();
    await page.getByRole('button', { name: /Enviar Pedido de Abraço/ }).click();
    await expect(page.locator('#hug-base-name')).toBeFocused();
  });

  test('sem overflow horizontal e com layout lado a lado só em >= 1024px', async ({ page }) => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);

    const map = await page.getByTestId('abracos-map-col').boundingBox();
    const ranking = await page.getByTestId('abracos-ranking-col').boundingBox();
    const width = page.viewportSize()!.width;
    if (width >= 1024) {
      expect(ranking!.x).toBeGreaterThan(map!.x + map!.width - 1);
    } else {
      expect(ranking!.y).toBeGreaterThanOrEqual(map!.y + map!.height - 1);
    }
  });

  test('alvos interativos têm >= 44px (exceto UFs do mapa, cobertas pelo select de UF)', async ({
    page,
  }) => {
    const small = await page.evaluate(() => {
      const nodes = document.querySelectorAll<HTMLElement>(
        'main button, main a[href], main input:not([type="hidden"]), main select',
      );
      return Array.from(nodes)
        .filter((n) => !n.closest('lmd-brazil-map') && !n.classList.contains('sr-only'))
        .map((n) => ({ n, r: n.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5))
        .map(({ n, r }) => `${n.tagName}.${n.className.toString().slice(0, 40)} ${r.width}x${r.height}`);
    });
    expect(small).toEqual([]);
  });

  test('prefers-reduced-motion desativa as transições do mapa', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const duration = await page
      .locator('lmd-brazil-map [data-uf="SP"]')
      .evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(['0s', '']).toContain(duration);
  });

  test('foco por teclado em >= lg não fica atrás da faixa sticky de filtros', async ({ page }) => {
    test.skip(page.viewportSize()!.width < 1024, 'sticky só em lg');
    const filters = page.getByTestId('abracos-filters');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const cta = page.getByTestId('ranking-request-cta').getByRole('button');
    await cta.focus();
    const f = await filters.boundingBox();
    const c = await cta.boundingBox();
    expect(c!.y).toBeGreaterThanOrEqual(f!.y + f!.height - 1);
  });
});
```
Notas: nomes dos campos do mock seguem `TeenBaseItem`/`TeenBasesKpis` em `core/services/teen-bases.service.ts`; **antes de rodar**, abrir esse arquivo e ajustar qualquer chave divergente (os valores dos mocks de `abracos-page.component.spec.ts` são a fonte). O alvo de 44px exclui as UFs do mapa porque as formas SVG pequenas (AL, SE, DF, RN…) são irregulares; a alternativa de 44px é o `lmd-select` de UF dos filtros (decisão da spec: "mapa no mobile usa o select de UF como alternativa mínima").

- [ ] **Step 2: Build e execução**

```bash
cd frontend && npm run build && npx playwright test e2e/abracos.spec.ts
```
Esperado: PASS nos 5 projetos. Se o teste de 44px listar elementos, corrigir **na origem** (`min-h-[44px]`/`min-w-[44px]` na classe do elemento, ou `size="md"` -> conferir `min-height` em `pill-button.component.ts`), não relaxar o seletor do teste. Se o servidor SSR (`dist/lamed-frontend/server/server.mjs`) não existir após o build, rodar o app com `BASE_URL=http://localhost:4200 npx playwright test …` (o `ng serve` do `npm start`).

- [ ] **Step 3: Commit (somente quando o usuário autorizar)**

```bash
git add frontend/e2e/abracos.spec.ts
git commit -m "test(abracos): e2e de drawer, alvos de toque, motion e foco com faixa sticky"
```

## Task 18: Validação nos temas (axe + checagens manuais)

Existem 3 temas no código (claro, escuro, alto contraste); **Capycro não existe** e não é criado aqui (ver Riscos). Contraste de tokens já é automatizado (T2/T7); aqui entra a renderização real.

**Files:**
- Modify: `frontend/e2e/abracos.spec.ts` (novo `describe`)
- Modify (se a medição pedir): `frontend/src/styles.css` (`scroll-margin-top: 14rem` da T13)

- [ ] **Step 1: Axe por tema** — acrescentar ao final de `abracos.spec.ts`:

```ts
for (const theme of ['light', 'dark', 'high-contrast'] as const) {
  test(`axe sem violações WCAG 2.2 AA no tema ${theme} (página e drawer)`, async ({ page }) => {
    await mockApi(page);
    await page.goto(ROUTE, { waitUntil: 'networkidle' });
    await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);

    const run = () =>
      new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();

    expect((await run()).violations).toEqual([]);

    await page.getByTestId('hero-request-cta').getByRole('button').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect((await run()).violations).toEqual([]);
  });
}
```

- [ ] **Step 2: Rodar**

```bash
cd frontend && npx playwright test e2e/abracos.spec.ts -g "axe"
```
Esperado: PASS. Violação de `color-contrast` em UF do mapa -> ajustar o **token** `--map-tier-*` do tema indicado (T7) e repetir `npx vitest run src/styles`.

- [ ] **Step 3: Checklist manual** (cada item: tema claro, escuro, alto contraste; viewports 360, 768, 1024, 1440; anotar no relatório de sessão)
  - [ ] Hero: CTA secundário legível; foco visível nos dois CTAs.
  - [ ] Mapa: 5 tiers distinguíveis em escala de cinza (borda tracejada no 0, grossa no 4); UF selecionada com traço e escala.
  - [ ] Chips: selecionado tem ✓ + fundo; foco visível.
  - [ ] Drawer: foco preso, Esc, foco volta ao CTA; em < 768px é bottom-sheet de 85dvh (ver Riscos 5).
  - [ ] Ranking sticky: com Tab, o item focado não fica atrás dos filtros; medir a faixa (DevTools) e ajustar `14rem` do `styles.css` se difere de nav + faixa.
  - [ ] APCA (manual): corpo Lc >= 75, texto auxiliar Lc >= 60 (ferramenta externa; sem automação).
  - [ ] Zoom 200% e texto 200%: sem perda de conteúdo ou rolagem horizontal (WCAG 1.4.4/1.4.10).
  - [ ] Windows Forced Colors (ou emulação do Chrome DevTools): mapa com contorno `ButtonText`, seleção com `Highlight`.
  - [ ] Leitor de tela: contagem do ranking e resultado do envio anunciados uma vez cada.

- [ ] **Step 4: Commit (somente quando o usuário autorizar)**

```bash
git add frontend/e2e/abracos.spec.ts
git add -p frontend/src/styles.css
git commit -m "test(abracos): axe por tema e ajuste do offset de foco sticky"
```

## Task 19: Verificação final e critérios de aceite

**Files:** nenhum (relatório opcional em `docs/ai/reports/2026-12-10-abracos-redesign-validacao.md`, se o usuário pedir).

- [ ] **Step 1: Verificação completa do frontend**

```bash
cd frontend && npm run lint && npm run typecheck && npm run test:ci && npm run build
```
Esperado: verde; cobertura >= 80% (thresholds do `vitest.config.ts`); placar de testes >= baseline da T0 (nenhuma falha nova).

- [ ] **Step 2: E2E completo** — `cd frontend && npx playwright test` (inclui o `smoke.spec.ts` com axe em `/abracos`).

- [ ] **Step 3: Higiene do diff**

```bash
git status --short
grep -rnE "#[0-9a-fA-F]{3,8}\b" frontend/src/app/features/abracos/*.component.ts | grep -v "spec"
grep -rn "TODO\|FIXME\|<!-- AQUI\|inalterado" frontend/src/app/features/abracos
```
Esperado: nenhum hex nos componentes de Abraços; nenhum marcador residual; `git status` só com arquivos desta feature (mais os já sujos antes da T0, listados na T0 Step 1).

- [ ] **Step 4: Critérios de aceite da spec (seção 15)** — marcar com evidência (teste ou checklist da T18):
  - [ ] CTA secundário com contraste >= 4.5:1 nos temas existentes (T2).
  - [ ] Drawer: foco preso, Esc, foco retorna, backdrop bloqueado durante envio (T3, T5, T17).
  - [ ] Estados idle/submitting/success/error com protocolo (T5).
  - [ ] Mapa focável com `aria-label` e tier sem depender só de cor (T8).
  - [ ] Chips com `aria-pressed` e estado vazio com CTA (T10).
  - [ ] Lado a lado >= 1024px; empilhado abaixo; ordem de leitura correta (T11).
  - [ ] Contagem `aria-live` com `items.length` (T13).
  - [ ] Loading/erro/vazio com e sem filtros (T15).
  - [ ] `prefers-reduced-motion`, só tokens, `scroll-margin` (2.4.11), alvos 44px (T7, T8, T17, T18).
  - [ ] Lint, tipos, testes, build e axe verdes (Steps 1-2).

- [ ] **Step 5: Parar e pedir aprovação** — apresentar ao usuário o resultado e esperar o "sim" antes de qualquer commit (regra do `AGENTS.md`).

---

## Riscos e divergências spec x código (achados na leitura do código real)

1. **Capycro não existe.** A spec exige 4 temas; `tokens.css` e `theme-switcher` só têm `light`, `dark` e `high-contrast`. O plano valida os 3 reais e **não** cria o tema (decisão do usuário/outra spec). O memo `lamed-themes.md` cita 4 temas: está defasado em relação ao código.
2. **Árvore de trabalho já suja** (`abracos-page.component.ts`, `brazil-map.component.ts`, `tokens.css`, `styles.css`, vários `shared/ui/*`). `git add <arquivo>` incluiria trabalho alheio: usar `git add -p` e conferir `git diff --staged` antes de cada commit; ou o usuário decide commitar o trabalho prévio antes.
3. **Specs atuais da página quebram** ao mover o formulário para o drawer (portal no `body`, só existe aberto). Tratado na T4 mantendo `data-testid`/`id`s.
4. **Largura do drawer** = `min(28rem, 92vw)`, não 36rem como na spec: o formulário vira coluna única (UF e país em 2 colunas). `lmd-drawer` não é alterado.
5. **Mobile:** `lmd-drawer` em modo `auto` vira bottom-sheet de 85dvh abaixo de 768px; a spec fala em "tela inteira" abaixo de 1024px. Não alterado (mudar o primitivo foge do escopo). Decidir depois da validação da T18.
6. **Esc fecha o drawer mesmo durante `submitting`** (`@HostListener('document:keydown.escape')` incondicional); só o backdrop é controlável por input. Mitigação: o estado vive na página (dados e protocolo preservados) e o toast de sucesso inclui o protocolo (T5).
7. **`TeenBaseRankingResponse` sem `total`:** a contagem usa `items.length` com texto "Mostrando as N primeiras" no limite (T13). `total` só depois da spec de backend.
8. **Hex fixos no mapa** (`brazil-map.component.ts:17-47`) e rótulo creme sobre âmbar no tema escuro (~2:1) corrigidos pelos tokens da T7. Hover do CTA primário em alto contraste (branco sobre branco) corrigido na T2.
9. **Tier só por cor** no mapa: cue por traço (tracejado/grosso) e sufixo de `aria-label` (T8).
10. **`@container`** exige Angular/Chrome recentes: fallback = cards (T11). Se o build recusar, `@media (min-width: 1100px)`.
11. **Pontos em aberto (spec 14):** mapa no mobile = select de UF como alternativa mínima (já existe nos filtros); ADR: nenhum necessário, decisão registrada como explícita na spec.

## Checagem final do plano

**Cobertura da spec:** ver tabela "Mapa spec -> tasks". Seções 3, 4, 5, 6, 8, 10, 11, 13 e 15 mapeadas; a 14 está em Riscos (itens 5 e 11). A seção 12 (rollback em 4 fatias) corresponde aos fechamentos T6, T12, T16 e T19.

**Placeholders:** os únicos marcadores `<!-- … -->` presentes nos blocos de template (T3, T11, T13) são instruções de "mover bloco existente" com número de linha e têm verificação de grep (T3 Step 6, T11 Step 4, T13 Step 5, T19 Step 3). Nenhum "TBD/TODO".

**Consistência de tipos/nomes:** `requestDrawerOpen`, `openRequestDrawer`, `closeRequestDrawer`, `startNewRequest` (T3) usados em T5, T10, T13, T15; `rankingCountLabel`, `emptyActionLabel`, `isKpisEmpty`, `onEmptyAction` definidos na T13/T15 e usados só nelas; `PillButtonVariant 'inverse'` (T1) usada na T3; tokens `--map-tier-N` e `--map-tier-N-text` (T7) usados na T8; `data-testid` `hero-request-cta`, `hero-guide-cta`, `ranking-request-cta`, `intl-empty(-cta)`, `abracos-explorer|map-col|ranking-col|filters|ranking-count`, `kpi-zero-hint`, `hug-new-request` definidos antes de serem consultados nos testes e no e2e; `DEFAULT_RANKING_LIMIT` (T13) deve ser confirmada em `abracos-page.component.ts` (grep `RANKING_LIMIT`; se o nome for outro, usar o real).
