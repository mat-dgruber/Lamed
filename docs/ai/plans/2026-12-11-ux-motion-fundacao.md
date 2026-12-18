# UX Motion — Onda A (Fundação) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Camada de motion/micro-interação consistente (tokens, transição de rota Home↔páginas, tema, enter/exit, reveal, count-up, feedback), links no texto do kit e Guia de Estudos fora da navegação — sem alterar o visual aprovado.

**Architecture:** Tokens CSS em `tokens.css` + utilitários globais em `styles.css`; duas diretivas standalone (`lmdReveal`, `lmdCountUp`) em `shared/ui/`; View Transitions nativas via `withViewTransitions` do router e `document.startViewTransition` no theme-switcher. Tom "vivo" por página via atributo `data-motion="lively"` no host.

**Tech Stack:** Angular 19.2 (SSR, standalone, signals), Tailwind 3.4, vitest + TestBed, FastAPI/pytest (só SEO).

**Spec:** `docs/ai/specs/2026-12-11-ux-motion-fundacao-design.md` (commit `7ae253d`).

## Objetivo e escopo

- **Problema:** o site tem visual aprovado, mas trocas de página, tema, toasts e listas são instantâneas e sem feedback; tempos de animação estão espalhados; o foco de teclado some em CTAs; links no texto do kit não aparecem; o Guia de Estudos, despriorizado, segue no menu.
- **Dentro:** spec §3 (F1–F7, P1–P5, B1, G). **Fora:** spec §4 (itens do Guia, saída de `@if`, fade de imagens, Ondas B e C).
- **Critério de pronto:** todas as tasks com gates verdes + matriz manual da "Verificação final" + verdict PASS do subagente `verification`.

## Alternativas

Comparação completa na spec §7. Escolhida: **A — CSS nativo + View Transitions + diretiva/componente** (0 deps, SSR-safe, degrada sozinho). Rejeitadas: B Lean (não entrega transição Home↔páginas nem count-up/reveal) e C `@angular/animations`/GSAP (API em descontinuação; +70 KB). Desvio consciente no plano: `lmdCountUp` vira componente `<lmd-count-up>` (Task 3) por ser menor que diretiva manipulando DOM irmão.

**RFC 9457 / resiliência de API:** não aplicável — nenhuma rota nova ou alterada; o backend só deixa de listar uma URL no sitemap/llms.txt (Task 11).

## Global Constraints

- Zero dependência nova (sem GSAP, sem `@angular/animations`).
- SSR-safe: `window`/`document`/`matchMedia`/`IntersectionObserver` só dentro de `afterNextRender` ou atrás de `isPlatformBrowser`. HTML do servidor sai com conteúdo visível e valores finais.
- `prefers-reduced-motion: reduce` → nenhuma animação JS; reset global `tokens.css:300-312` permanece intacto.
- Código novo anima só `transform`, `opacity`, `clip-path`.
- Loops rAF derivam progresso de `performance.now()` (independente de frame rate).
- Tokens: `--dur-fast: 150ms`, `--dur-base: 220ms`, `--dur-slow: 340ms`, `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`, `--ease-spring: cubic-bezier(0.34, 1.4, 0.64, 1)`; calmo `--motion-shift: 6px`, vivo `10px`.
- Páginas vivas: Home, Abraços, Apoie, Sobre. Mola só em entradas e confirmações.
- `LucideAngularModule` sem `.pick()` em `imports` standalone.
- Tema `high-contrast`: troca instantânea.
- Commits convencionais atômicos em pt-BR, um por task.
- Gates frontend (rodar de `frontend/`): `npx vitest run <path>`, `npx eslint <path>`, `npx tsc -p tsconfig.app.json --noEmit`. Backend (de `backend/`): `uv run pytest <path> -q --no-cov -p no:cacheprovider`, `uv run ruff check <path>`, `uv run ruff format --check <path>`.
- Linhas citadas são de 2026-12-11; **confirme com Read antes de editar** (arquivos têm alterações locais não commitadas).

## File Structure

| Arquivo                                                                                                         | Responsabilidade                                                          | Tasks       |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ----------- |
| `frontend/src/styles/tokens.css`                                                                              | tokens de motion + tom vivo                                               | 1           |
| `frontend/src/styles.css`                                                                                     | utilitários globais: shake, reveal, enter, refreshing, VT de rota e tema | 1,2,4,5,6,8 |
| `frontend/src/app/shared/ui/reveal.directive.ts` (+spec)                                                      | `lmdReveal`                                                             | 2           |
| `frontend/src/app/shared/ui/count-up.component.ts` (+spec)                                                    | `<lmd-count-up>` (contrato de `lmdCountUp` da spec)                   | 3           |
| `frontend/src/app/shared/ui/toast-region/*`                                                                   | saída animada do toast                                                   | 4           |
| `frontend/src/app/core/layout/view-transitions.ts` (+spec)                                                    | `onViewTransitionCreated`                                               | 5           |
| `frontend/src/app/app.config.ts`                                                                              | registrar `withViewTransitions`                                         | 5           |
| `frontend/src/app/shared/ui/theme-switcher/*`                                                                 | reveal circular                                                           | 6           |
| `frontend/tailwind.config.js`                                                                                 | `hoverOnlyWhenSupported`                                                | 7           |
| `frontend/src/app/features/bundles/bundle-detail.component.ts` (+spec)                                        | links no texto do kit                                                     | 10          |
| `core/layout/lamed-navigation.constants.ts`, Abraços, Sobre, `backend/app/modules/seo/router.py` (+testes) | retirar Guia                                                              | 11          |

Ordem: 1 → (2, 3, 4 independentes) → 5 → 6 → 7 → 8 → 9 → 10 → 11. Tasks 10 e 11 não dependem de 1–9 e podem ir primeiro se desejado.

---

### Task 1: Tokens de motion, tom vivo e dedupe do shake

**Files:**

- Modify: `frontend/src/styles/tokens.css` (novo bloco antes do reset reduced-motion `:300`)
- Modify: `frontend/src/styles.css`
- Modify: `app-shell.component.ts:63-73`, `shared/ui/modal/modal.component.ts:61`, `shared/ui/drawer/drawer.component.ts:56`, `shared/ui/notched-card/notched-card.component.ts:87`, `shared/ui/accordion/accordion.component.ts:38`
- Modify: `features/institucional/contato.component.ts:86` e `features/abracos/abracos-page.component.ts:131` (remover keyframe local)
- Modify: hosts de `home.component.ts`, `abracos-page.component.ts`, `apoie.component.ts`, `sobre.component.ts`

**Interfaces:**

- Produces: variáveis CSS `--dur-fast|base|slow`, `--ease-out`, `--ease-spring`, `--motion-shift`, `--motion-ease`, `--motion-dur`; keyframe global `lmd-shake`; classe `.lmd-field-shake`; atributo `data-motion="lively"`.

- [ ] **Step 1: Adicionar tokens** em `tokens.css`, fora de qualquer `[data-theme]`:

```css
/* Motion */
:root {
  --dur-fast: 150ms;
  --dur-base: 220ms;
  --dur-slow: 340ms;
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-spring: cubic-bezier(0.34, 1.4, 0.64, 1);
  --motion-shift: 6px;
  --motion-ease: var(--ease-out);
  --motion-dur: var(--dur-base);
}

[data-motion='lively'] {
  --motion-shift: 10px;
  --motion-ease: var(--ease-spring);
  --motion-dur: var(--dur-slow);
}
```

- [ ] **Step 2: Shake global.** Leia o keyframe em `contato.component.ts:86` (e a classe que o usa). Mova **a mesma definição** para `styles.css` como:

```css
@keyframes lmd-shake {
  0%, 100% { transform: translateX(0); }
  20%, 60% { transform: translateX(-4px); }
  40%, 80% { transform: translateX(4px); }
}
.lmd-field-shake { animation: lmd-shake 320ms var(--ease-out); }
@media (prefers-reduced-motion: reduce) {
  .lmd-field-shake { animation: none; }
}
```

Se os passos do keyframe existente diferirem do acima, preserve os do Contato. Remova o `@keyframes` e a classe duplicada de `contato.component.ts` e `abracos-page.component.ts`, mantendo o uso de classe no template do Contato apontando para `.lmd-field-shake` (renomeie o uso se a classe local tinha outro nome).

- [ ] **Step 3: Migrar durações.** Em cada arquivo da lista, substitua o literal pelo token: `320ms`→`var(--dur-slow)`, `260ms`/`240ms`/`200ms`→`var(--dur-base)`, `180ms`→`var(--dur-fast)`, `cubic-bezier(0.22, 1, 0.36, 1)`→`var(--ease-out)`. Não mude nada além do literal.
- [ ] **Step 4: Tom vivo.** Em cada um dos 4 componentes de página, adicione ao `@Component` (mesclando se já houver `host`):

```ts
host: { 'data-motion': 'lively' },
```

- [ ] **Step 5: Verificar**

Run: `cd frontend && npx vitest run src/app && npx eslint src/app && npx tsc -p tsconfig.app.json --noEmit`
Expected: mesma contagem de testes passando que antes (rode `npx vitest run src/app` antes do Step 1 e anote o baseline).

- [ ] **Step 6: Commit**

```bash
git add frontend/src/styles/tokens.css frontend/src/styles.css frontend/src/app
git commit -m "refactor(motion): centralizar tokens de duração e easing e unificar shake"
```

---

### Task 2: Diretiva `lmdReveal`

**Files:**

- Create: `frontend/src/app/shared/ui/reveal.directive.ts`
- Create: `frontend/src/app/shared/ui/reveal.directive.spec.ts`
- Modify: `frontend/src/app/shared/ui/index.ts` (export)
- Modify: `frontend/src/styles.css`
- Modify: seções da Home (`features/home/sections/home-weekly-kit|home-articles|home-videos|home-community-apoie.component.ts` — elemento raiz `<section>` de cada) e os blocos de `sobre.component.ts:372-734`

**Interfaces:**

- Produces: `RevealDirective` (selector `[lmdReveal]`, input `lmdRevealIndex: number`, default 0). Classes `.lmd-reveal`, `.is-in`.

- [ ] **Step 1: Teste falhando**

```ts
// reveal.directive.spec.ts
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RevealDirective } from './reveal.directive';

@Component({
  standalone: true,
  imports: [RevealDirective],
  template: `<section lmdReveal [lmdRevealIndex]="2">x</section>`,
})
class HostComponent {}

describe('RevealDirective', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps content visible when IntersectionObserver is unavailable', async () => {
    // Arrange
    vi.stubGlobal('IntersectionObserver', undefined);
    const fixture = TestBed.createComponent(HostComponent);

    // Act
    fixture.detectChanges();
    await fixture.whenStable();

    // Assert
    const el: HTMLElement = fixture.nativeElement.querySelector('section');
    expect(el.classList.contains('lmd-reveal')).toBe(false);
  });

  it('hides then reveals once the element intersects', async () => {
    // Arrange
    let callback!: IntersectionObserverCallback;
    const disconnect = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: IntersectionObserverCallback) {
          callback = cb;
        }
        observe = vi.fn();
        disconnect = disconnect;
      },
    );
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 5000,
      bottom: 5100,
    } as DOMRect);
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement.querySelector('section');

    // Act
    callback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);

    // Assert
    expect(el.classList.contains('lmd-reveal')).toBe(true);
    expect(el.classList.contains('is-in')).toBe(true);
    expect(el.style.getPropertyValue('--reveal-i')).toBe('2');
    expect(disconnect).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Rodar** `npx vitest run src/app/shared/ui/reveal.directive.spec.ts` → FAIL (módulo não existe).
- [ ] **Step 3: Implementar**

```ts
// reveal.directive.ts
import { Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';

@Directive({ selector: '[lmdReveal]', standalone: true })
export class RevealDirective {
  readonly lmdRevealIndex = input(0);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    afterNextRender(() => {
      const node = this.el.nativeElement;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (typeof IntersectionObserver === 'undefined' || reduce) {
        return;
      }
      // SSR já pintou o conteúdo visível: esconder o que está na dobra causaria flash.
      if (node.getBoundingClientRect().top < window.innerHeight) {
        return;
      }
      node.style.setProperty('--reveal-i', String(Math.min(this.lmdRevealIndex(), 6)));
      node.classList.add('lmd-reveal');
      const io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            node.classList.add('is-in');
            io.disconnect();
          }
        },
        { threshold: 0.15, rootMargin: '0px 0px -10% 0px' },
      );
      io.observe(node);
    });
  }
}
```

Elementos já na dobra na hidratação ficam intocados (sem flash); só o que está abaixo anima ao rolar.

CSS em `styles.css`:

```css
.lmd-reveal {
  opacity: 0;
  transform: translateY(var(--motion-shift));
  transition:
    opacity var(--motion-dur) var(--motion-ease),
    transform var(--motion-dur) var(--motion-ease);
  transition-delay: calc(var(--reveal-i, 0) * 60ms);
}
.lmd-reveal.is-in { opacity: 1; transform: none; }
@media print { .lmd-reveal { opacity: 1; transform: none; } }
```

Export em `shared/ui/index.ts`: `export * from './reveal.directive';`

- [ ] **Step 4: Rodar** o spec → PASS.
- [ ] **Step 5: Aplicar.** Importe `RevealDirective` e adicione `lmdReveal` ao elemento raiz de cada seção da Home listada e a cada um dos blocos de primeiro nível de `sobre.component.ts:372-734`. Em grades de cards (Sobre: equipe), use `lmdReveal [lmdRevealIndex]="$index"` dentro do `@for`.
- [ ] **Step 6: Gates** `npx vitest run src/app/features/home src/app/features/institucional src/app/shared && npx eslint src/app && npx tsc -p tsconfig.app.json --noEmit` → PASS.
- [ ] **Step 7: Commit** `git commit -m "feat(motion): adicionar diretiva lmdReveal e aplicar na Home e no Sobre"`

---

### Task 3: Componente `<lmd-count-up>`

**Files:**

- Create: `frontend/src/app/shared/ui/count-up.component.ts` (+ `.spec.ts`)
- Modify: `shared/ui/index.ts`
- Modify: `features/home/sections/home-hero.component.ts:439,464,492`, `features/home/sections/home-community-apoie.component.ts:65-91`, `features/institucional/sobre.component.ts:803-806` (+ template que renderiza os stats), `features/institucional/apoie.component.ts:48,56`

**Interfaces:**

- Produces: `CountUpComponent`, selector `lmd-count-up`, inputs `value: number | null`, `prefix = ''`, `suffix = ''`, conteúdo projetado = fallback quando `value` é `null`.

Decisão de implementação: a spec pede span animado `aria-hidden` + `sr-only` irmão; com diretiva isso exige criar DOM irmão à mão. Um **componente** de 2 spans é menor e declarativo — mesmo contrato.

- [ ] **Step 1: Teste falhando**

```ts
// count-up.component.spec.ts
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CountUpComponent } from './count-up.component';

@Component({
  standalone: true,
  imports: [CountUpComponent],
  template: `<lmd-count-up [value]="value()" prefix="+" suffix=" abraços">—</lmd-count-up>`,
})
class HostComponent {
  readonly value = signal<number | null>(1400);
}

function stubReducedMotion(matches: boolean): void {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce') && matches }));
}

describe('CountUpComponent', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('renders the final pt-BR value for screen readers and visual text under reduced motion', async () => {
    // Arrange
    stubReducedMotion(true);
    const fixture = TestBed.createComponent(HostComponent);

    // Act
    fixture.detectChanges();
    await fixture.whenStable();

    // Assert
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.sr-only')?.textContent?.trim()).toBe('+1.400 abraços');
    expect(el.querySelector('[aria-hidden="true"]')?.textContent?.trim()).toBe('+1.400 abraços');
  });

  it('keeps projected fallback when value is null', async () => {
    // Arrange
    stubReducedMotion(true);
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.value.set(null);

    // Act
    fixture.detectChanges();
    await fixture.whenStable();

    // Assert
    expect(fixture.nativeElement.textContent.trim()).toBe('—');
  });
});
```

- [ ] **Step 2: Rodar** → FAIL.
- [ ] **Step 3: Implementar**

```ts
// count-up.component.ts
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';

const FMT = new Intl.NumberFormat('pt-BR');
const DURATION_MS = 900;

@Component({
  selector: 'lmd-count-up',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (value() === null) {
      <ng-content />
    } @else {
      <span aria-hidden="true" class="tabular-nums">{{ prefix() }}{{ display() }}{{ suffix() }}</span>
      <span class="sr-only">{{ prefix() }}{{ finalText() }}{{ suffix() }}</span>
    }
  `,
})
export class CountUpComponent {
  readonly value = input<number | null>(null);
  readonly prefix = input('');
  readonly suffix = input('');

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly shown = signal<number | null>(null);
  private hydrated = false;
  private visible = false;
  private frame = 0;

  readonly finalText = computed(() => FMT.format(this.value() ?? 0));
  readonly display = computed(() => FMT.format(Math.round(this.shown() ?? this.value() ?? 0)));

  constructor() {
    afterNextRender(() => {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduce || typeof IntersectionObserver === 'undefined') {
        this.hydrated = true;
        return;
      }
      this.hydrated = true;
      const rect = this.el.nativeElement.getBoundingClientRect();
      // ponytail: visível na hidratação → valor presente fica estático (evita flash final→0→final);
      // valor tardio (null → número) anima via effect.
      if (rect.top < window.innerHeight && rect.bottom > 0) {
        this.visible = true;
        return;
      }
      if (this.value() !== null) {
        this.shown.set(0);
      }
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          this.visible = true;
          io.disconnect();
          this.animateTo(this.value());
        }
      });
      io.observe(this.el.nativeElement);
    });

    effect(() => {
      const target = this.value();
      untracked(() => {
        if (this.hydrated && this.visible) {
          this.animateTo(target);
        }
      });
    });
  }

  private animateTo(target: number | null): void {
    if (target === null) {
      return;
    }
    const from = this.shown() ?? 0;
    if (from === target) {
      this.shown.set(target);
      return;
    }
    cancelAnimationFrame(this.frame);
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min((now - start) / DURATION_MS, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      this.shown.set(from + (target - from) * eased);
      if (t < 1) {
        this.frame = requestAnimationFrame(step);
      }
    };
    this.frame = requestAnimationFrame(step);
  }
}
```

Nota de comportamento: valor `null` na hidratação → `shown` é `null`; quando a API entrega o número e o elemento está visível, `effect` anima de `0` (porque `shown() ?? 0`) até o alvo — é o caso "valor tardio" da spec. Confirme que `sr-only` existe como utilitário Tailwind (existe por padrão).

Export: `export * from './count-up.component';` em `shared/ui/index.ts`.

- [ ] **Step 4: Rodar** → PASS.
- [ ] **Step 5: Teste de independência de frame rate** (adicionar ao mesmo spec):

```ts
it('reaches the target based on elapsed time, not frame count', async () => {
  // Arrange
  stubReducedMotion(false);
  let now = 0;
  const rafQueue: FrameRequestCallback[] = [];
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => rafQueue.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
  vi.stubGlobal(
    'IntersectionObserver',
    class { observe() {} disconnect() {} constructor() {} },
  );
  const fixture = TestBed.createComponent(HostComponent);
  fixture.componentInstance.value.set(null);
  fixture.detectChanges();
  await fixture.whenStable();

  // Act: valor tardio, um único frame 900ms depois
  fixture.componentInstance.value.set(500);
  fixture.detectChanges();
  now = 900;
  rafQueue.shift()?.(now);
  fixture.detectChanges();

  // Assert
  expect(fixture.nativeElement.querySelector('[aria-hidden="true"]').textContent.trim()).toBe('+500 abraços');
});
```

Se o elemento em jsdom tiver `getBoundingClientRect` zerado (`top 0 < innerHeight`), ele conta como visível na hidratação — que é o que o teste precisa.

- [ ] **Step 6: Rodar** → PASS.
- [ ] **Step 7: Aplicar.** Leia cada ponto e troque a interpolação numérica por `<lmd-count-up [value]="X">{{ fallbackAtual }}</lmd-count-up>`, mantendo as classes tipográficas no elemento pai:

  - `home-hero.component.ts:439,464,492` (KPIs vindos da API; fallback atual, ex. `—`).
  - `home-community-apoie.component.ts:65-91`.
  - `sobre.component.ts:803-806`: mude o modelo dos stats de `value: '1.400+'` para `value: 1400, suffix: '+'` (ajuste a interface local) e renderize `<lmd-count-up [value]="stat.value" [suffix]="stat.suffix ?? ''" />`.
  - `apoie.component.ts:48,56`: `<lmd-count-up [value]="55" suffix="%" />` e `45`.
    Ajuste asserções de texto nos specs dessas páginas se quebrarem (o texto final é o mesmo, mas agora aparece duas vezes: visível + sr-only → use `toContain` ou consulte `[aria-hidden="true"]`).
- [ ] **Step 8: Gates** `npx vitest run src/app && npx eslint src/app && npx tsc -p tsconfig.app.json --noEmit` → PASS.
- [ ] **Step 9: Commit** `git commit -m "feat(motion): adicionar contador animado lmd-count-up e aplicar em KPIs"`

---

### Task 4: Toast com saída animada + utilitário `.lmd-enter`

**Files:**

- Modify: `frontend/src/app/shared/ui/toast-region/toast.service.ts`
- Modify: `frontend/src/app/shared/ui/toast-region/toast-region.component.ts`
- Create/Modify: `frontend/src/app/shared/ui/toast-region/toast.service.spec.ts` (criar se não existir)
- Modify: `frontend/src/styles.css`
- Modify (só adicionar classe): `features/articles/article-list.component.ts:375`, `features/institucional/contato.component.ts:209,234`, `features/abracos/abracos-page.component.ts:264,548,572`

**Interfaces:**

- Produces: `ToastItem.leaving?: boolean`; `ToastService.dismiss(id)` assíncrono em 2 fases; classe global `.lmd-enter`.

- [ ] **Step 1: Teste falhando**

```ts
// toast.service.spec.ts
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastService } from './toast.service';

describe('ToastService.dismiss', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'browser' }] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('marks the toast as leaving before removing it', () => {
    // Arrange
    const service = TestBed.inject(ToastService);
    const id = service.show('Oi', { durationMs: 0 });

    // Act
    service.dismiss(id);

    // Assert
    expect(service.toasts()[0]?.leaving).toBe(true);
    vi.advanceTimersByTime(150);
    expect(service.toasts()).toHaveLength(0);
  });

  it('removes immediately under reduced motion', () => {
    // Arrange
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const service = TestBed.inject(ToastService);
    const id = service.show('Oi', { durationMs: 0 });

    // Act
    service.dismiss(id);

    // Assert
    expect(service.toasts()).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Rodar** → FAIL.
- [ ] **Step 3: Implementar** em `toast.service.ts`:

```ts
export interface ToastItem {
  id: string;
  title?: string;
  message: string;
  tone: ToastTone;
  durationMs: number;
  leaving?: boolean;
}

const LEAVE_MS = 150; // = --dur-fast

  dismiss(id: string): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    const reduce =
      !isPlatformBrowser(this.platformId) ||
      globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      this.remove(id);
      return;
    }
    this._toasts.update((items) =>
      items.map((item) => (item.id === id ? { ...item, leaving: true } : item)),
    );
    setTimeout(() => this.remove(id), LEAVE_MS);
  }

  private remove(id: string): void {
    this._toasts.update((items) => items.filter((item) => item.id !== id));
  }
```

`dismissLatest` deve ignorar itens já `leaving`: `const latest = items.filter((i) => !i.leaving).at(-1);`.

Em `toast-region.component.ts`, no `.lmd-toast-card` acrescente ao CSS:

```css
.lmd-toast-card {
  transition: opacity var(--dur-fast) var(--ease-out), transform var(--dur-fast) var(--ease-out);
}
@starting-style {
  .lmd-toast-card { opacity: 0; transform: translateY(8px); }
}
.lmd-toast-card.is-leaving { opacity: 0; transform: translateY(4px); }
```

e no template `[class.is-leaving]="toast.leaving"`.

- [ ] **Step 4: Rodar** → PASS.
- [ ] **Step 5: `.lmd-enter`** em `styles.css`:

```css
.lmd-enter {
  transition: opacity var(--motion-dur) var(--motion-ease), transform var(--motion-dur) var(--motion-ease);
}
@starting-style {
  .lmd-enter { opacity: 0; transform: translateY(var(--motion-shift)); }
}
```

Adicione `lmd-enter` à lista de classes do elemento **raiz do bloco dentro do `@if`** em cada ponto listado (Limpar, sucesso/erro do Contato, alerta/sucesso de Abraços, ✓ de país).

- [ ] **Step 6: Gates** `npx vitest run src/app && npx eslint src/app && npx tsc -p tsconfig.app.json --noEmit` → PASS.
- [ ] **Step 7: Commit** `git commit -m "feat(motion): animar entrada e saída de toasts e blocos condicionais"`

---

### Task 5: View Transitions de rota (Home ↔ páginas)

**Files:**

- Create: `frontend/src/app/core/layout/view-transitions.ts` (+ `.spec.ts`)
- Modify: `frontend/src/app/app.config.ts`
- Modify: `frontend/src/app/core/layout/app-shell.component.ts` (`<header>` navbar, logo `:136`, nav `:155`, ações `:168`)
- Modify: `frontend/src/app/features/home/sections/home-hero.component.ts` (logo `:81`, nav `:108`, ações `:124`)
- Modify: `frontend/src/styles.css`
- Modify: cards de `article-list.component.ts` e `bundle-list.component.ts` + H1 de `article-detail.component.ts` e `bundle-detail.component.ts`

**Interfaces:**

- Produces: `export function onViewTransitionCreated(info: ViewTransitionInfo): void`; signal `morphingId` por lista; nomes `lmd-logo`, `lmd-nav`, `lmd-actions`, `lmd-navbar`, `lmd-item-title`; atributo `html[data-vt]` ∈ `leave-home | enter-home | page | theme`.

- [ ] **Step 1: Teste falhando**

```ts
// view-transitions.spec.ts
import { ViewTransitionInfo } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onViewTransitionCreated } from './view-transitions';

function info(fromUrl: string, toUrl: string) {
  const skipTransition = vi.fn();
  let resolve!: () => void;
  const finished = new Promise<void>((r) => (resolve = r));
  const snap = (url: string) => ({ url: url.split('?')[0].split('/').filter(Boolean).map((path) => ({ path })) });
  const value = {
    transition: { skipTransition, finished },
    from: snap(fromUrl),
    to: snap(toUrl),
  } as unknown as ViewTransitionInfo;
  return { value, skipTransition, resolve };
}

describe('onViewTransitionCreated', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete document.documentElement.dataset['vt'];
  });

  it('skips when only the query changes', () => {
    // Arrange
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const { value, skipTransition } = info('/artigos?page=1', '/artigos?page=2');

    // Act
    onViewTransitionCreated(value);

    // Assert
    expect(skipTransition).toHaveBeenCalled();
  });

  it('marks leave-home when navigating away from home and clears it when finished', async () => {
    // Arrange
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const { value, skipTransition, resolve } = info('/', '/artigos');

    // Act
    onViewTransitionCreated(value);

    // Assert
    expect(skipTransition).not.toHaveBeenCalled();
    expect(document.documentElement.dataset['vt']).toBe('leave-home');
    resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(document.documentElement.dataset['vt']).toBeUndefined();
  });

  it('skips under reduced motion', () => {
    // Arrange
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { value, skipTransition } = info('/', '/artigos');

    // Act
    onViewTransitionCreated(value);

    // Assert
    expect(skipTransition).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Rodar** → FAIL.
- [ ] **Step 3: Implementar**

```ts
// view-transitions.ts
import { ActivatedRouteSnapshot, ViewTransitionInfo } from '@angular/router';

function pathOf(snapshot: ActivatedRouteSnapshot): string {
  // ponytail: rota de 1º nível basta para decidir Home vs página e "mesma página".
  const segments: string[] = [];
  let node: ActivatedRouteSnapshot | null = snapshot;
  while (node) {
    segments.push(...(node.url ?? []).map((s) => s.path));
    node = node.firstChild ?? null;
  }
  return '/' + segments.join('/');
}

export function onViewTransitionCreated({ transition, from, to }: ViewTransitionInfo): void {
  const fromPath = pathOf(from);
  const toPath = pathOf(to);
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (fromPath === toPath || reduce) {
    transition.skipTransition();
    return;
  }
  const root = document.documentElement;
  root.dataset['vt'] = fromPath === '/' ? 'leave-home' : toPath === '/' ? 'enter-home' : 'page';
  transition.finished.finally(() => delete root.dataset['vt']);
}
```

O teste monta `from`/`to` como snapshot raiz com `url` e sem `firstChild` — compatível com `pathOf`. No app real, `from`/`to` são `ActivatedRouteSnapshot` da raiz; o loop desce pelos filhos.

`app.config.ts`:

```ts
import { provideRouter, withComponentInputBinding, withInMemoryScrolling, withViewTransitions } from '@angular/router';
import { onViewTransitionCreated } from './core/layout/view-transitions';
// ...
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' }),
      withViewTransitions({ skipInitialTransition: true, onViewTransitionCreated }),
    ),
```

- [ ] **Step 4: Rodar** → PASS.
- [ ] **Step 5: Nomes no header.** Adicione `style="view-transition-name: lmd-logo"` (idem `lmd-nav`, `lmd-actions`) nos 3 elementos de **cada** lado (home-hero e app-shell) e `style="view-transition-name: lmd-navbar"` no `<header>` da navbar do app-shell. Confirme com Read que `app-shell.component.ts:126` continua sendo `@if (!isHomeRoute())` envolvendo a navbar — é o que garante nome único.
- [ ] **Step 6: CSS** em `styles.css`:

```css
/* Route view transitions */
::view-transition-old(root),
::view-transition-new(root) {
  animation-duration: var(--dur-base);
  animation-timing-function: var(--ease-out);
}
::view-transition-group(lmd-logo),
::view-transition-group(lmd-nav),
::view-transition-group(lmd-actions),
::view-transition-group(lmd-item-title) {
  animation-duration: var(--dur-slow);
  animation-timing-function: var(--ease-spring);
}

@keyframes lmd-vt-recede { to { opacity: 0; transform: scale(0.98); } }
@keyframes lmd-vt-rise { from { opacity: 0; transform: translateY(12px); } }
@keyframes lmd-vt-fade-in { from { opacity: 0; } }
@keyframes lmd-vt-fade-out { to { opacity: 0; } }
@keyframes lmd-vt-lift-out { to { opacity: 0; transform: translateY(-12px); } }
@keyframes lmd-vt-grow-in { from { opacity: 0; transform: scale(0.98); } }

html[data-vt='leave-home']::view-transition-old(root) { animation: lmd-vt-recede var(--dur-slow) var(--ease-out) both; }
html[data-vt='leave-home']::view-transition-new(root) { animation: lmd-vt-rise var(--dur-slow) var(--ease-out) both; }
html[data-vt='leave-home']::view-transition-new(lmd-navbar) { animation: lmd-vt-fade-in var(--dur-base) var(--ease-out) var(--dur-fast) both; }

html[data-vt='enter-home']::view-transition-old(root) { animation: lmd-vt-lift-out var(--dur-slow) var(--ease-out) both; }
html[data-vt='enter-home']::view-transition-new(root) { animation: lmd-vt-grow-in var(--dur-slow) var(--ease-out) both; }
html[data-vt='enter-home']::view-transition-old(lmd-navbar) { animation: lmd-vt-fade-out var(--dur-fast) var(--ease-out) both; }
```

- [ ] **Step 7: Título lista → detalhe.** Em `article-list.component.ts` e `bundle-list.component.ts`:

```ts
readonly morphingId = signal<string | null>(null);
```

No link do card: `(click)="morphingId.set(item.slug)"` (use o identificador da rota: `slug` em artigos, `id` em bundles — confirme o campo com Read) e no elemento do título do card: `[style.view-transition-name]="morphingId() === item.slug ? 'lmd-item-title' : null"`. No H1 do detalhe (`article-detail`, `bundle-detail`): `style="view-transition-name: lmd-item-title"`. A lista é destruída na navegação, então `morphingId` não precisa ser limpo; ao voltar (lista nova), o signal nasce `null`.

- [ ] **Step 8: Gates** `npx vitest run src/app && npx eslint src/app && npx tsc -p tsconfig.app.json --noEmit` → PASS.
- [ ] **Step 9: Verificação manual** (`make dev` ou `npm start` em `frontend/`), Chrome: `/` → Artigos → detalhe → voltar → `/`; filtro em Artigos (não deve animar a página). Repetir com DevTools › Rendering › `prefers-reduced-motion: reduce` (troca instantânea). Viewport 390px e 1440px. Registrar observações no commit se algo foi ajustado.
- [ ] **Step 10: Commit** `git commit -m "feat(motion): adicionar view transitions entre Home e páginas e morph de título"`

---

### Task 6: Troca de tema com reveal circular

**Files:**

- Modify: `frontend/src/app/shared/ui/theme-switcher/theme-switcher.component.ts:32,69,115-120`
- Modify/Create: `frontend/src/app/shared/ui/theme-switcher/theme-switcher.component.spec.ts`
- Modify: `frontend/src/styles.css`

**Interfaces:**

- Consumes: `html[data-vt]` da Task 5 (valor `theme`).
- Produces: `selectTheme(next: LamedTheme, origin?: { x: number; y: number }): void`.

- [ ] **Step 1: Teste falhando** (se já houver spec, adicionar ao `describe` existente; ler antes para reaproveitar o setup):

```ts
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeSwitcherComponent } from './theme-switcher.component';

describe('ThemeSwitcherComponent view transition', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    // @ts-expect-error cleanup of test stub
    delete document.startViewTransition;
  });

  function setup() {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const start = vi.fn((cb: () => void) => {
      cb();
      return { finished: Promise.resolve() };
    });
    Object.assign(document, { startViewTransition: start });
    const fixture = TestBed.createComponent(ThemeSwitcherComponent);
    fixture.detectChanges();
    return { component: fixture.componentInstance, start };
  }

  it('uses a view transition when switching to dark', () => {
    // Arrange
    const { component, start } = setup();

    // Act
    component.selectTheme('dark', { x: 10, y: 20 });

    // Assert
    expect(start).toHaveBeenCalledTimes(1);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('switches instantly to high-contrast', () => {
    // Arrange
    const { component, start } = setup();

    // Act
    component.selectTheme('high-contrast');

    // Assert
    expect(start).not.toHaveBeenCalled();
    expect(document.documentElement.getAttribute('data-theme')).toBe('high-contrast');
  });
});
```

- [ ] **Step 2: Rodar** → FAIL (assinatura/sem VT).
- [ ] **Step 3: Implementar**

```ts
  cycleTheme(event?: MouseEvent): void {
    const idx = this.options.findIndex((opt) => opt.id === this.theme());
    const next = this.options[(idx + 1) % this.options.length]?.id ?? 'light';
    this.selectTheme(next, event ? { x: event.clientX, y: event.clientY } : undefined);
  }

  selectTheme(next: LamedTheme, origin?: { x: number; y: number }): void {
    const previous = this.theme();
    this.theme.set(next);
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const doc = this.document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };
    const reduce = this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const instant =
      !doc.startViewTransition || reduce || next === 'high-contrast' || previous === 'high-contrast';
    if (instant) {
      this.applyTheme(next, true);
      return;
    }
    const root = this.document.documentElement;
    root.style.setProperty('--vt-x', `${origin?.x ?? innerWidth / 2}px`);
    root.style.setProperty('--vt-y', `${origin?.y ?? 0}px`);
    root.dataset['vt'] = 'theme';
    doc
      .startViewTransition(() => this.applyTheme(next, true))
      .finished.finally(() => delete root.dataset['vt']);
  }
```

Templates: `:32` → `(click)="cycleTheme($event)"`; `:69` → `(click)="selectTheme(option.id, { x: $event.clientX, y: $event.clientY })"`. Teclado (Enter/Espaço) gera `clientX/Y = 0` → círculo nasce do canto; aceitável. Melhorar: usar centro do botão (`event.currentTarget.getBoundingClientRect()`) quando `clientX === 0 && clientY === 0`.

CSS em `styles.css`:

```css
@keyframes lmd-vt-theme-reveal {
  from { clip-path: circle(0 at var(--vt-x) var(--vt-y)); }
  to { clip-path: circle(150vmax at var(--vt-x) var(--vt-y)); }
}
html[data-vt='theme']::view-transition-old(root) { animation: none; }
html[data-vt='theme']::view-transition-new(root) { animation: lmd-vt-theme-reveal var(--dur-slow) var(--ease-out); }
```

- [ ] **Step 4: Rodar** spec do theme-switcher + `app-shell.component.spec.ts` (usa o switcher) → PASS.
- [ ] **Step 5: Gates** + verificação manual nos 3 temas (light→dark→high-contrast→light) com e sem reduced-motion.
- [ ] **Step 6: Commit** `git commit -m "feat(motion): animar troca de tema com reveal circular"`

---

### Task 7: Foco visível e hover só em ponteiro fino

**Files:**

- Modify: `frontend/tailwind.config.js`
- Modify: `features/home/sections/home-hero.component.ts:231-240,257,287`, `features/home/sections/home-weekly-kit.component.ts:66-71`, `features/home/sections/home-videos.component.ts:51-53`, `features/institucional/sobre.component.ts:553`, `features/institucional/contato.component.ts:157-168`, `features/institucional/siga-nos.component.ts:178,196`
- Modify (se necessário): `features/videos/videos-page.component.ts:391`, `shared/ui/video-facade/video-facade.component.ts:51`

- [ ] **Step 1: Auditar reveladores de informação.** `Grep` por `group-hover:opacity-100|hover:opacity-100|group-hover:block|group-hover:flex|group-hover:visible` em `frontend/src/app`. Para cada ocorrência que **mostra informação ou controle** (não só realce), adicione a variante sempre visível em touch. Ex. overlay de play:

```html
class="... opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
```

Liste no corpo do commit o que foi alterado.

- [ ] **Step 2: Ativar flag** em `tailwind.config.js` (raiz do objeto exportado):

```js
future: { hoverOnlyWhenSupported: true },
```

- [ ] **Step 3: Foco.** Em cada ponto listado, procure `outline-none`, `focus:outline-none` ou `focus-visible:outline-none`. Remova-os quando não houver `focus-visible:ring-*`/`focus-visible:outline-*` substituto — o global `*:focus-visible` (`styles.css:86-89`) passa a valer. Se o elemento tem `overflow-hidden` num pai que corta o outline, use `focus-visible:outline-offset-[-2px]`.
- [ ] **Step 4: Teste de regressão (1 caso representativo)** — no spec da Home (`home.component.spec.ts`), adicionar:

```ts
it('does not suppress focus outline on hero CTAs', async () => {
  // Arrange
  const fixture = TestBed.createComponent(HomeComponent);

  // Act
  fixture.detectChanges();
  await fixture.whenStable();

  // Assert
  const ctas = fixture.nativeElement.querySelectorAll('[data-home-hero] a, [data-home-hero] button');
  for (const el of ctas) {
    expect(el.className).not.toMatch(/(^|\s)(focus(-visible)?:)?outline-none(\s|$)/);
  }
});
```

Ajuste o seletor `[data-home-hero]` ao atributo real da seção (Read em `home-hero.component.ts`), reaproveitando o setup do spec existente (providers/mocks).

- [ ] **Step 5: Gates** `npx vitest run src/app && npx eslint src/app && npx tsc -p tsconfig.app.json --noEmit` → PASS. Verificação manual: Tab pela Home, Kit, Vídeos, Sobre, Contato, Siga-nos nos 3 temas.
- [ ] **Step 6: Commit** `git commit -m "fix(a11y): restaurar foco visível e limitar hover a ponteiros finos"`

---

### Task 8: Refresh não-destrutivo (P1)

**Files:**

- Modify: `frontend/src/styles.css`
- Modify: `features/articles/article-list.component.ts:~718`, `features/videos/videos-page.component.ts:~541`, `features/bundles/bundle-list.component.ts` (bloco de loading da grade)
- Modify: specs correspondentes

- [ ] **Step 1: CSS**

```css
.lmd-refreshing {
  opacity: 0.55;
  pointer-events: none;
  transition: opacity var(--dur-fast) var(--ease-out);
}
```

- [ ] **Step 2: Teste falhando** (vídeos; repetir padrão para bundles). Leia `videos-page.component.spec.ts` e reaproveite o helper que dispara um filtro com dados já carregados. Asserção:

```ts
// Assert (após disparar troca de filtro com a resposta HTTP ainda pendente)
const grid: HTMLElement = fixture.nativeElement.querySelector('[data-videos-grid]');
expect(grid.classList.contains('lmd-refreshing')).toBe(true);
expect(grid.getAttribute('aria-busy')).toBe('true');
expect(fixture.nativeElement.querySelectorAll('[data-video-skeleton]').length).toBe(0);
```

Use os atributos `data-*` reais do template (Read em `:530-560`); se não existirem, adicione `data-videos-grid` ao contêiner da grade.

- [ ] **Step 3: Rodar** → FAIL.
- [ ] **Step 4: Implementar.** Padrão (copiar de `abracos-page.component.ts:435-437`): a condição do skeleton passa de `loading()` para `loading() && items().length === 0`; o contêiner da grade recebe

```html
[class.lmd-refreshing]="loading() && items().length > 0"
[attr.aria-busy]="loading() ? 'true' : null"
```

(nomes de signal reais de cada componente). Em `article-list`, só o binding de classe/aria (a lista já é mantida).

- [ ] **Step 5: Rodar** specs das 3 listas → PASS.
- [ ] **Step 6: Commit** `git commit -m "feat(ux): manter listas visíveis durante recarga com estado lmd-refreshing"`

---

### Task 9: Cópia, forms, disclosure e imagens (P2–P5)

**Files:**

- Modify: `shared/ui/bible-drawer/bible-drawer.component.ts:~133` (+ spec)
- Modify: `features/institucional/contato.component.ts:209,234`, `features/abracos/abracos-page.component.ts:548,572` e campos do form
- Modify: `features/institucional/sobre.component.ts:551-563`
- Modify: `features/articles/article-rich-text.component.ts:295-303`

- [ ] **Step 1: P2 teste falhando** (bible-drawer spec; reaproveitar setup existente, mock `navigator.clipboard.writeText` resolvido):

```ts
it('shows a check icon for 2s after copying', async () => {
  // Arrange
  vi.useFakeTimers();
  // ...fixture com versículo carregado (setup do spec)
  const button: HTMLButtonElement = fixture.nativeElement.querySelector('[data-copy-reference]');

  // Act
  button.click();
  await Promise.resolve();
  fixture.detectChanges();

  // Assert
  expect(button.getAttribute('data-copied')).toBe('true');
  vi.advanceTimersByTime(2000);
  fixture.detectChanges();
  expect(button.getAttribute('data-copied')).toBeNull();
  vi.useRealTimers();
});
```

- [ ] **Step 2: Implementar P2** copiando o padrão de `share-bar.component.ts:53,64` (Read antes): signal `copied = signal(false)`; após `writeText` resolver → `copied.set(true); setTimeout(() => copied.set(false), 2000)`; no botão `data-copy-reference`, `[attr.data-copied]="copied() || null"`, ícone `@if (copied()) { check } @else { copy }` com classe `lmd-pop` e `<span class="sr-only" aria-live="polite">{{ copied() ? 'Copiado' : '' }}</span>`. CSS global:

```css
@keyframes lmd-pop { from { transform: scale(0.6); opacity: 0; } }
.lmd-pop { animation: lmd-pop var(--dur-base) var(--ease-spring); }
@media (prefers-reduced-motion: reduce) { .lmd-pop { animation: none; } }
```

Rodar spec → PASS.

- [ ] **Step 3: P3 forms.** Nos painéis de sucesso/erro (já com `.lmd-enter` da Task 4): adicionar `tabindex="-1"` e uma template ref `#feedback`. No componente:

```ts
private readonly feedback = viewChild<ElementRef<HTMLElement>>('feedback');
private readonly injector = inject(Injector);

private focusFeedback(): void {
  afterNextRender(() => this.feedback()?.nativeElement.focus(), { injector: this.injector });
}
```

Chamar `focusFeedback()` logo após setar o estado de sucesso/erro. Em Abraços, aplicar `[class.lmd-field-shake]="submitted() && control.invalid"` nos campos (use o nome real do flag de submit; Read em `:540-600`). Teste (Contato): após submit de sucesso mockado, `expect(document.activeElement).toBe(fixture.nativeElement.querySelector('[data-contact-success]'))` — usar atributo real.

- [ ] **Step 4: P4 disclosure.** Em `sobre.component.ts:551-563`, troque o `[hidden]="!expanded()"` por:

```html
<div class="lmd-disclosure" [class.is-open]="expanded()" [attr.inert]="expanded() ? null : ''">
  <div class="min-h-0 overflow-hidden"> ...conteúdo atual... </div>
</div>
```

CSS global:

```css
.lmd-disclosure {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows var(--motion-dur) var(--motion-ease);
}
.lmd-disclosure.is-open { grid-template-rows: 1fr; }
```

(exceção consciente à regra "só transform/opacity": `grid-template-rows` é o único jeito sem JS de animar altura auto; bloco único, curto.) Ajuste o spec do Sobre se ele checava `hidden`: passe a checar `inert`.

- [ ] **Step 5: P5 imagens.** Em `article-rich-text.component.ts:295-303`, ao renderizar o nó de imagem, emitir `[attr.width]="node.attrs?.width ?? null"` e `[attr.height]="node.attrs?.height ?? null"` (nomes reais do modelo — Read antes). Sem fade-in.
- [ ] **Step 6: Gates** `npx vitest run src/app && npx eslint src/app && npx tsc -p tsconfig.app.json --noEmit` → PASS.
- [ ] **Step 7: Commits** (um por item):

  - `feat(ux): confirmar cópia de referência no próprio botão`
  - `feat(ux): focar feedback e destacar campos inválidos nos formulários`
  - `feat(ux): animar abertura da história completa no Sobre`
  - `fix(articles): reservar dimensões das imagens do conteúdo`

---

### Task 10: Links no texto do kit (B1)

> Divergência com a spec: `bundle-detail.component.ts:120` é o `[text]` da share-bar, não a descrição. O texto com referências bíblicas renderizado é `articleParagraphs()` (`:525-537`, a partir de `article_content`), template `:402-419`. É ali que os links entram.

**Files:**

- Modify: `frontend/src/app/features/bundles/bundle-detail.component.ts:46-48,402-419,525-537`
- Modify: `frontend/src/app/features/bundles/bundle-detail.component.spec.ts`

**Interfaces:**

- Consumes: `splitTextWithLinks(text): BundleTextSegment[]` (`bundle-ui.utils.ts:167`, já só casa `https?://`), `splitTextWithBibleReferences(text): BibleTextSegment[]`.
- Produces: `type ParagraphSegment = BibleTextSegment | { type: 'link'; href: string; label: string }`.

- [ ] **Step 1: Teste falhando** (reaproveitar o setup do spec, com `article_content` do mock):

```ts
it('renders http(s) URLs in the kit text as safe external links and keeps other schemes as text', async () => {
  // Arrange
  bundleMock.article_content = 'Leia https://lamed148.com.br/a. Não clique javascript:alert(1) em Jo 3:16.';
  const fixture = await renderDetail(); // helper existente do spec — confirmar nome

  // Act
  const links: HTMLAnchorElement[] = Array.from(
    fixture.nativeElement.querySelectorAll('.reading-measure a'),
  );

  // Assert
  expect(links).toHaveLength(1);
  expect(links[0].getAttribute('href')).toBe('https://lamed148.com.br/a');
  expect(links[0].getAttribute('rel')).toBe('noopener noreferrer');
  expect(links[0].getAttribute('target')).toBe('_blank');
  expect(fixture.nativeElement.querySelector('.reading-measure').textContent).toContain('javascript:alert(1)');
  expect(fixture.nativeElement.querySelector('[data-bible-ref]')).not.toBeNull();
});
```

- [ ] **Step 2: Rodar** `npx vitest run src/app/features/bundles` → FAIL.
- [ ] **Step 3: Implementar**

```ts
import { splitTextWithLinks } from './bundle-ui.utils';

type ParagraphSegment =
  | BibleTextSegment
  | { readonly type: 'link'; readonly href: string; readonly label: string };

interface ArticleParagraph {
  readonly segments: readonly ParagraphSegment[];
}

// em articleParagraphs():
      .map((paragraph) => ({
        segments: splitTextWithBibleReferences(paragraph).flatMap<ParagraphSegment>((seg) =>
          seg.type === 'text' ? splitTextWithLinks(seg.text) : [seg],
        ),
      }));
```

`BundleTextSegment` `{type:'text'}` é compatível com `BibleTextSegment` (`reference` é opcional). Template (`:406-416`):

```html
@for (seg of paragraph.segments; track $index) {
  @switch (seg.type) {
    @case ('reference') {
      <span [attr.data-bible-ref]="seg.text" class="inline rounded px-1 font-bold text-[var(--brand-accent)]">{{ seg.text }}</span>
    }
    @case ('link') {
      <a
        [href]="seg.href"
        target="_blank"
        rel="noopener noreferrer"
        class="font-semibold text-[var(--brand-accent)] underline underline-offset-2"
        >{{ seg.label }}<span aria-hidden="true"> ↗</span><span class="sr-only"> (abre em nova aba)</span></a
      >
    }
    @default {
      <span>{{ seg.text }}</span>
    }
  }
}
```

Se o narrowing do `@switch` não alcançar `seg.href`/`seg.text` no TS estrito, use `@if (seg.type === 'link') { … } @else if (seg.type === 'reference' && seg.reference) { … } @else { … }`. Segurança: o regex só aceita `https?://` e `toDomainLabel` usa `new URL()`; o Angular sanitiza `[href]` adicionalmente.

Mantenha a condição original `seg.type === 'reference' && seg.reference` para referência.

- [ ] **Step 4: Rodar** → PASS. Gates eslint/tsc.
- [ ] **Step 5: Commit** `git commit -m "feat(bundles): exibir links seguros no texto do kit"`

---

### Task 11: Retirar Guia de Estudos da navegação (G)

**Files:**

- Modify: `frontend/src/app/core/layout/lamed-navigation.constants.ts:19`
- Modify: `frontend/src/app/features/abracos/abracos-page.component.ts:~185` (CTA `routerLink="/guia-de-estudos"`)
- Modify: `frontend/src/app/features/institucional/sobre.component.ts:~224`
- Modify: `frontend/src/app/core/layout/app-shell.component.spec.ts:~54`
- Modify: `backend/app/modules/seo/router.py:24,41,62`
- Modify: `backend/tests/unit/test_wave5a_seo.py:38,55,60`
- Não tocar: `app.routes.ts:32`, `e2e/smoke.spec.ts:9`, `backend/app/modules/admin/repositories.py:221`

- [ ] **Step 1: Testes falhando.**
  - Frontend, em `app-shell.component.spec.ts`: localize a asserção de links do nav (`:54`) e troque/adicione:

```ts
expect(navText).not.toContain('Guia de Estudos');
```

- Backend, em `test_wave5a_seo.py`, inverter as 3 asserções:

```python
assert "https://lamed148.com.br/guia-de-estudos" not in locs
assert "https://lamed148.com.br/guia-de-estudos" not in r1.text
assert "/guia-de-estudos" not in r2.text
```

- [ ] **Step 2: Rodar** `cd frontend && npx vitest run src/app/core/layout` e `cd backend && uv run pytest tests/unit/test_wave5a_seo.py -q --no-cov -p no:cacheprovider` → FAIL.
- [ ] **Step 3: Implementar.**

  - Remover `{ label: 'Guia de Estudos', path: '/guia-de-estudos' },` de `LAMED_NAV_LINKS`.
  - Remover o bloco do CTA em Abraços (Read `:175-195` para pegar o elemento inteiro; se o CTA divide linha com outro, remover só ele).
  - Sobre `:224`: remover "Guia de Estudos" da frase mantendo a gramática (ex.: "artigos, materiais extras e vídeos").
  - `seo/router.py`: remover a tupla `("/guia-de-estudos", "weekly", "0.8"),` e as duas linhas de `llms.txt` (`:41`, `:62`).
  - Se algum spec de Abraços/Sobre assertar o texto/link removido, ajustá-lo.
- [ ] **Step 4: Rodar** os mesmos comandos → PASS. Depois `cd frontend && npx vitest run src/app && npx eslint src/app && npx tsc -p tsconfig.app.json --noEmit` e `cd backend && uv run ruff check app/modules/seo tests/unit/test_wave5a_seo.py && uv run ruff format --check app/modules/seo tests/unit/test_wave5a_seo.py`.
- [ ] **Step 5: Commits**

  - `feat(nav): retirar Guia de Estudos da navegação e dos CTAs`
  - `chore(seo): remover Guia de Estudos do sitemap e do llms.txt`

---

## Verificação final (após todas as tasks)

- [ ] `cd frontend && npx vitest run && npx eslint src && npx tsc -p tsconfig.app.json --noEmit`
- [ ] `cd backend && uv run pytest -q --no-cov -p no:cacheprovider && uv run ruff check .`
- [ ] Smoke E2E existente (`frontend/e2e/smoke.spec.ts`) se o ambiente Playwright estiver disponível; `/guia-de-estudos` deve continuar respondendo.
- [ ] Matriz manual: 3 temas × reduced-motion on/off × (`/`→`/artigos`→detalhe→voltar→`/`, troca de tema, filtro em Vídeos, toast via cópia de link) × 390px/1440px. Teclado: Tab completo na Home.
- [ ] Despachar subagente `verification` com spec, plano e lista de arquivos.

## Rollback

Cada task = commit(s) independente(s); `git revert <sha>` por item. Desligar transições sem revert: remover `withViewTransitions(...)` (Task 5) e o ramo `startViewTransition` (Task 6). Tasks 10 e 11 não dependem das demais.

## Contingência

| Sintoma                                                         | Ação                                                                                            |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Transição Home↔página com "salto" de layout no morph        | remover `lmd-nav` (deixar só logo/ações) — nav é o elemento de maior diferença de tamanho |
| Count-up invisível a crawler                                   | não ocorre: SSR renderiza `display()` = valor final (`shown` é `null` no servidor)        |
| `hoverOnlyWhenSupported` some com controles no iPad com mouse | iPad com trackpad reporta `hover: hover`; sem ação                                            |
