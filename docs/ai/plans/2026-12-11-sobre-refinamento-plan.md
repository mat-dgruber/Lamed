# Refinamento UI/UX da página Sobre — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para executar tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Goal:** Refinar a página `/sobre` (editorial com tokens), restaurar o conteúdo de produção (história, Foco/Missão/Meta, simbolismo da letra Lamed) e corrigir estatística zerada e grade da equipe.

**Architecture:** Componente standalone único (`SobreComponent`, template inline). Os dados estáticos continuam em constantes no próprio arquivo. A faixa de estatísticas passa a ser um `computed` que filtra valores `0`. Cores hex viram `var(--…)` mapeados para tokens já existentes em `frontend/src/styles/tokens.css`. Ícones do simbolismo são SVG inline, sem nova dependência.

**Tech Stack:** Angular (standalone, signals, `@for`/`@if`), Tailwind, CSS custom properties (tokens), Vitest (`npm test`), ESLint (`npm run lint`), TypeScript (`npm run typecheck`).

## Global Constraints

- Sem nova dependência de pacote. Ícones em SVG inline com `aria-hidden="true"`.
- Sem backend, sem alteração de `HomeService`, sem alteração de rotas.
- Nenhum hex fixo no template nem nos estilos do componente (exceto dentro de `tokens.css`).
- Visão e valores permanecem fora (não existem na produção).
- Um único eyebrow na página (hero).
- Movimento: qualquer transição de entrada tem alternativa em `@media (prefers-reduced-motion: reduce)`; o conteúdo fica visível por padrão, sem depender de classe disparada por transição. Só `transform` e `opacity`. Sem `requestAnimationFrame` nem contadores animados.
- WCAG 2.4.11: `scroll-padding-top` no `:host` para que elementos focados não fiquem sob o header sticky.
- Estados de UI: seguir a tabela da seção 9.3 da spec (estatísticas com fallback em loading/erro, item oculto em zero, bloco estático sem estado de vazio).
- Commits só quando o usuário pedir explicitamente (regra global do repo). Formato `tipo(escopo): descrição`.

## Mapa de tokens (hex → token)

| Hex atual | Token | Uso |
|---|---|---|
| `#940312` | `var(--brand-accent)` (= `--lamed-wine-700`) | eyebrow, links, fundo do split |
| `#7a020f` / `--bg-sculpt` | `var(--bg-sculpt)` | faixas vinho |
| `#f8941b` | `var(--lamed-amber-500)` | destaques em fundo escuro |
| `#2c1e10` | `var(--text-primary)` | títulos sobre claro |
| `#4a4a4a` | `var(--text-body)` | corpo sobre claro |
| `#fffaf2` | `var(--text-on-sculpt)` | texto sobre vinho |
| `#e8d9c7` | `var(--lamed-earth-200)` | rótulos sobre vinho |
| `#fed7aa` | `var(--lamed-parchment-200)` | eyebrow sobre vinho |
| `#facc15` / `#111` / `#000` | `var(--lamed-hc-yellow)` / `var(--lamed-near-black)` / `var(--lamed-black)` | tema alto contraste |

---

### Task 1: Testes de comportamento (red)

**Files:**
- Modify: `frontend/src/app/features/institucional/sobre.component.spec.ts`

**Interfaces:**
- Consumes: `makeSummaryFixture` já existente no spec (linha ~10); `HomeService` mockado como hoje.
- Produces: testes que falham antes das tarefas 2 a 6.

- [ ] **Step 1: Escrever os testes novos**

Adicionar ao `describe` existente. Reaproveitar o mock de `HomeService` e `makeSummaryFixture` do arquivo.

```ts
it('oculta a estatística quando o valor é exatamente 0', () => {
  const fixture = createSobre(makeSummaryFixture({ abracos_kpis: { total_hugs: 0 } }));
  const labels = fixture.nativeElement.querySelectorAll('[data-stat]');
  const texts = Array.from(labels).map((el: HTMLElement) => el.textContent?.trim());
  expect(texts.some((t) => t?.includes('Abraços Teen'))).toBe(false);
});

it('usa o fallback quando o valor está ausente (null/undefined), sem ocultar', () => {
  const fixture = createSobre(makeSummaryFixture({ abracos_kpis: null }));
  expect(fixture.nativeElement.textContent).toContain('1.400+');
});

it('renderiza os cinco integrantes da equipe', () => {
  const fixture = createSobre();
  expect(fixture.nativeElement.querySelectorAll('[data-team-card]').length).toBe(5);
});

it('abre o modal do integrante ao clicar no card', () => {
  const fixture = createSobre();
  const card = fixture.nativeElement.querySelector('[data-team-card="matheus-diniz"]') as HTMLElement;
  card.querySelector('button')?.click();
  fixture.detectChanges();
  expect(fixture.componentInstance.selectedMember()?.name).toBe('Matheus Diniz');
});

it('contém os blocos de produção: história, Foco/Missão/Meta e símbolos da letra', () => {
  const text = createSobre().nativeElement.textContent as string;
  expect(text).toContain('Origem');
  expect(text).toContain('Nossa Missão');
  expect(text).toContain('Nossa Meta');
  expect(text).toContain('Nosso Foco');
  expect(text).toContain('Aguilhão/Cajado de Pastor');
});

it('não usa cor hex fixa no template', () => {
  const source = readFileSync(
    resolve(__dirname, 'sobre.component.ts'),
    'utf8',
  );
  const template = source.slice(source.indexOf('template:'));
  expect(template.match(/#[0-9a-fA-F]{3,6}\b/g) ?? []).toEqual([]);
});

it('mantém um único eyebrow (hero) na página', () => {
  const eyebrows = createSobre().nativeElement.querySelectorAll('[data-eyebrow]');
  expect(eyebrows.length).toBe(1);
});
```

Helper esperado no spec (se não existir, criar junto):

```ts
function createSobre(summary = makeSummaryFixture()) {
  // reutilizar o TestBed existente; apenas garantir que o HomeService devolve `summary`
}
```

- [ ] **Step 2: Rodar e confirmar falha**

Run: `cd frontend && npx vitest run src/app/features/institucional/sobre.component.spec.ts`
Expected: FAIL nos testes de estatística zerada, Foco/Missão/Meta, símbolos, hex, eyebrow único e atributos `data-stat`/`data-eyebrow`.

- [ ] **Step 3: Commit** (somente se o usuário pedir)

---

### Task 2: Estatísticas do hero com filtro de zero

**Files:**
- Modify: `frontend/src/app/features/institucional/sobre.component.ts` (classe `SobreComponent`, template bloco hero)

**Interfaces:**
- Consumes: `summary: Signal<HomeSummary | null>` existente.
- Produces: `statItems: Signal<ReadonlyArray<{ label: string; value: string | number }>>`, consumido pelo template do hero.

- [ ] **Step 1: Adicionar `computed` na classe**

```ts
readonly statItems = computed(() => {
  const s = this.summary();
  return [
    { label: 'Vídeos @Lamed148', value: s?.stats?.total_videos ?? '386+' },
    { label: 'Kits Semanais', value: s?.stats?.total_bundles ?? '44+' },
    { label: 'Artigos Exegéticos', value: s?.stats?.total_articles ?? '28+' },
    { label: 'Abraços Teen', value: s?.abracos_kpis?.total_hugs ?? '1.400+' },
  ].filter((item) => item.value !== 0);
});
```

- [ ] **Step 2: Trocar o bloco `<dl>` do hero por iteração**

```html
<dl class="grid grid-cols-2 gap-x-8 gap-y-4 sm:flex sm:flex-wrap">
  @for (stat of statItems(); track stat.label) {
    <div data-stat>
      <dt class="text-xs text-[var(--lamed-earth-200)]">{{ stat.label }}</dt>
      <dd class="tabular-nums text-3xl font-extrabold text-[var(--lamed-parchment-50)]">
        {{ stat.value }}
      </dd>
    </div>
  }
</dl>
```

- [ ] **Step 3: Rodar a suíte da tarefa**

Run: `cd frontend && npx vitest run src/app/features/institucional/sobre.component.spec.ts -t "estatística"`
Expected: PASS nos testes de zero e de fallback.

- [ ] **Step 4: Commit** (somente se o usuário pedir)

---

### Task 3: Hero e manifesto "Por que Lamed?" com eixo editorial

**Files:**
- Modify: `frontend/src/app/features/institucional/sobre.component.ts` (template blocos 1 e 2; bloco de estilos)

**Interfaces:**
- Consumes: `manifestoPillars` existente.
- Produces: nenhum símbolo público novo.

- [ ] **Step 1: Hero**

- Título com `font-extrabold tracking-[-0.02em] text-[clamp(2.5rem,5vw+1rem,5.5rem)] text-balance` (teto de 6rem).
- Eyebrow com `data-eyebrow` (único da página).
- Dois links: `routerLink="/apoie"` e `routerLink="/abracos"`, usando `lmd-pill-button`.
- Remover o cartão vinho interno; a faixa de stats fica abaixo do texto, separada por `border-t border-[var(--border-subtle)]`.

- [ ] **Step 2: Manifesto**

- Substituir o SVG atual por um SVG com `role="img"` e `aria-label`, mantendo `ל` em tamanho monumental e a linha de base.
- Remover o cartão `border-[#f8941b]/35` e usar `border-[var(--lamed-amber-500)]/35`.
- Pilares em `md:grid-cols-3` sem bordas de cartão repetidas: separador vertical via `border-l` de 1px apenas entre colunas (não é barra de destaque lateral).

- [ ] **Step 3: Rodar o spec**

Run: `cd frontend && npx vitest run src/app/features/institucional/sobre.component.spec.ts`
Expected: os testes de eyebrow único e hex ainda podem falhar até a tarefa 6; os demais passam.

- [ ] **Step 4: Commit** (somente se o usuário pedir)

---

### Task 4: Significado da letra (produção) com símbolos em SVG inline

**Files:**
- Modify: `frontend/src/app/features/institucional/sobre.component.ts` (constante nova `LETTER_SYMBOLS`, template novo bloco)

**Interfaces:**
- Consumes: nada de tarefas anteriores.
- Produces: `LETTER_SYMBOLS: readonly LetterSymbol[]` com `{ title: string; body: string; icon: 'rise' | 'heart' | 'arrow' | 'staff' }`.

- [ ] **Step 1: Adicionar tipo e constante**

```ts
interface LetterSymbol {
  readonly title: string;
  readonly body: string;
  readonly icon: 'rise' | 'heart' | 'arrow' | 'staff';
}

const LETTER_SYMBOLS: readonly LetterSymbol[] = [
  {
    title: 'Elevação e Aspiração',
    body: 'Sendo a única letra que se estende acima da linha de base, aponta para a busca espiritual, crescimento e o desejo de elevar o pensamento. Alguns a veem como um periscópio, permitindo enxergar além do visível imediato.',
    icon: 'rise',
  },
  {
    title: 'Coração (Lev - לֵב)',
    body: 'Algumas interpretações ligam Lamed ao coração, sugerindo que o aprendizado e a sabedoria residem nele, ou que a mente deve guiar o coração.',
    icon: 'heart',
  },
  {
    title: 'Prefixo "Para" (לְ־)',
    body: 'Frequentemente usada como prefixo, indica direção, propósito e finalidade (ex: "le-shalom" - para a paz).',
    icon: 'arrow',
  },
  {
    title: 'Aguilhão/Cajado de Pastor',
    body: 'Historicamente, sua forma lembra um aguilhão, usado para guiar. Traz a ideia de direção na vida, apontando para o caminho certo. Conecta-se à autoridade para ensinar, tradicionalmente aos 30 anos (valor numérico da Lamed).',
    icon: 'staff',
  },
];
```

- [ ] **Step 2: Template do bloco (após o manifesto)**

Raízes em lista `<dl>` (lamad, lilmod, lelamed, limmud) e grade de 4 itens, cada um com SVG inline:

```html
<section aria-labelledby="sobre-letter-title" data-sobre-letter class="space-y-8">
  <h2 id="sobre-letter-title" class="font-extrabold text-[var(--text-primary)]">
    O significado de "Lamed" (ל)
  </h2>
  <div class="grid gap-8 md:grid-cols-2">
    @for (symbol of letterSymbols; track symbol.title) {
      <article class="flex gap-4">
        <svg aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="none"
             stroke="currentColor" stroke-width="1.75" stroke-linecap="round"
             stroke-linejoin="round" class="shrink-0 text-[var(--brand-accent)]">
          @switch (symbol.icon) {
            @case ('rise') { <path d="M12 3v18M7 8l5-5 5 5" /> }
            @case ('heart') { <path d="M12 21s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9z" /> }
            @case ('arrow') { <path d="M4 12h14M13 6l6 6-6 6" /> }
            @case ('staff') { <path d="M6 4v16M6 4c4 0 7 2 7 5s-3 4-7 4" /> }
          }
        </svg>
        <div class="space-y-2">
          <h3 class="font-extrabold text-[var(--text-primary)]">{{ symbol.title }}</h3>
          <p class="text-sm leading-relaxed text-[var(--text-body)]">{{ symbol.body }}</p>
        </div>
      </article>
    }
  </div>
</section>
```

- [ ] **Step 3: Expor `letterSymbols` na classe**

```ts
readonly letterSymbols = LETTER_SYMBOLS;
```

- [ ] **Step 4: Rodar o spec**

Run: `cd frontend && npx vitest run src/app/features/institucional/sobre.component.spec.ts -t "produção"`
Expected: PASS no teste de símbolos.

- [ ] **Step 5: Commit** (somente se o usuário pedir)

---

### Task 5: História (linha do tempo) e Foco/Missão/Meta

**Files:**
- Modify: `frontend/src/app/features/institucional/sobre.component.ts` (`TIMELINE_MILESTONES`, nova constante `FOCUS_ITEMS`, template)

**Interfaces:**
- Consumes: `timelineMilestones` existente.
- Produces: `FOCUS_ITEMS: readonly { title: string; body: string }[]`.

- [ ] **Step 1: Restaurar textos de produção nos marcos**

Substituir o campo `description` de cada marco por um parágrafo derivado do texto de produção (`origin/main:frontend/src/app/componentes/sobre/sobre.html`, seção "Nossa História"). Manter `era` e `title`. Marcar "Hoje" com `data-milestone-current`.

- [ ] **Step 2: Linha do tempo sem cards idênticos**

Trocar a grade `md:grid-cols-2 lg:grid-cols-4` de cards iguais por lista vertical com linha à esquerda (`border-l` de 2px, sem barra de destaque lateral em card) e marcador circular por item. "Hoje" recebe `font-extrabold` e marcador preenchido `bg-[var(--brand-accent)]`.

```html
<ol class="relative ml-3 space-y-8 border-l-2 border-[var(--border-subtle)] pl-8">
  @for (milestone of timelineMilestones; track milestone.title) {
    <li class="relative" [attr.data-milestone-current]="milestone.era === 'Hoje' ? '' : null">
      <span aria-hidden="true" class="absolute -left-[41px] top-1 h-4 w-4 rounded-full border-2 border-[var(--brand-accent)] bg-[var(--bg-surface)]"></span>
      <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">{{ milestone.era }}</p>
      <h3 class="mt-1 text-lg font-extrabold text-[var(--text-primary)]">{{ milestone.title }}</h3>
      <p class="mt-2 max-w-[65ch] text-sm leading-relaxed text-[var(--text-body)]">{{ milestone.description }}</p>
    </li>
  }
</ol>
```

- [ ] **Step 3: Foco, Missão e Meta**

```ts
const FOCUS_ITEMS: readonly { title: string; body: string }[] = [
  { title: 'Nosso Foco', body: 'Nosso foco é fornecer estudos bíblicos que explorem as narrativas, a teologia e a aplicação das Escrituras de forma criativa e academicamente informada, para que mais pessoas percebam a beleza da Bíblia e se interessem por ela.' },
  { title: 'Nossa Missão', body: 'Nossa missão é equipar e inspirar pessoas a experimentar a Bíblia, promovendo transformação pessoal e comunitária através do estudo das Escrituras.' },
  { title: 'Nossa Meta', body: 'Nossa meta é ser uma referência em conteúdo bíblico de qualidade em língua portuguesa, ajudando pessoas a se conectarem com a Bíblia de maneira significativa, nutrindo os membros da igreja e alcançando os de fora, levando salvação para as pessoas.' },
];
```

Template: `<section aria-labelledby="sobre-focus-title">` com `md:grid-cols-3`, cada coluna com `<h3>` e `<p>`, sem card; botão "Apoie o ministério" via `lmd-pill-button routerLink="/apoie"`.

- [ ] **Step 4: Expor `focusItems` na classe e rodar o spec**

```ts
readonly focusItems = FOCUS_ITEMS;
```

Run: `cd frontend && npx vitest run src/app/features/institucional/sobre.component.spec.ts -t "produção"`
Expected: PASS no teste de Foco/Missão/Meta e de "Origem".

- [ ] **Step 5: Commit** (somente se o usuário pedir)

---

### Task 6: Equipe, split, fechamento e tokens

**Files:**
- Modify: `frontend/src/app/features/institucional/sobre.component.ts` (template da equipe, split, fechamento; bloco de estilos com tema alto contraste)

**Interfaces:**
- Consumes: `teamMembers`, `openMemberModal` existentes.
- Produces: nenhum símbolo público novo.

- [ ] **Step 1: Grade da equipe sem vaga na última linha**

Usar `sm:grid-cols-2 lg:grid-cols-6` com os dois primeiros cards ocupando `lg:col-span-3` e os três seguintes `lg:col-span-2`. Assim 5 itens preenchem as duas linhas sem buraco. Em `sm` e abaixo, uma coluna.

```html
<div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-6">
  @for (member of teamMembers; track member.id; let i = $index) {
    <lmd-notched-card
      [class]="i < 2 ? 'lg:col-span-3' : 'lg:col-span-2'"
      [attr.data-team-card]="member.id"
      ...
    >
```

- [ ] **Step 2: Foto maior**

Trocar `h-16 w-16` da foto do card por `h-24 w-24` e manter `width`/`height` do atributo iguais ao tamanho visual para evitar layout shift.

- [ ] **Step 3: Remover eyebrows repetidos**

Remover os `<p>` de eyebrow de "Nossa História", "Quem faz acontecer", "Método & Profundidade" e "Comunidade & Alcance". Os títulos `<h2>` seguem sem rótulo acima.

- [ ] **Step 4: Substituir hex do template e dos estilos**

Aplicar o mapa de tokens da seção "Mapa de tokens". No bloco `styles`, os seletores de alto contraste passam a usar `var(--lamed-hc-yellow)`, `var(--lamed-near-black)` e `var(--lamed-black)`.

- [ ] **Step 5: Fechamento**

Manter os dois CTAs. `lmd-pill-button` com `variant="wine"` e `variant="amber"` e `size="lg"` para dar peso de fechamento. Foco visível via `:focus-visible` do próprio componente.

- [ ] **Step 6: Rodar o spec completo**

Run: `cd frontend && npx vitest run src/app/features/institucional/sobre.component.spec.ts`
Expected: PASS em todos os testes (eyebrow único, sem hex, cinco cards, modal, zero/fallback).

- [ ] **Step 7: Commit** (somente se o usuário pedir)

---

### Task 7: Verificação final

**Files:** nenhum arquivo novo.

- [ ] **Step 1: Suíte completa, lint e tipos**

Run: `cd frontend && npm test && npm run lint && npm run typecheck`
Expected: todos passam sem novas falhas em relação ao baseline (`docs/ai/reports` / `lamed-preexisting-test-failures` do repo).

- [ ] **Step 2: Verificação visual**

Subir `npm start` e checar `/sobre` em 1440px e 390px, nos temas claro, escuro e alto contraste. Conferir: uma única eyebrow, zero oculto em Abraços (com fallback forçado para zero), grade da equipe sem buraco, foco visível em todos os links, `prefers-reduced-motion` respeitado.

- [ ] **Step 3: Relatório**

Registrar em `docs/ai/reports/2026-12-11-sobre-refinamento-verificacao.md` o resultado de cada critério de aceite da spec (seção 8).

---

## Self-review

- **Cobertura da spec:** blocos 1 a 9 (tarefas 2 a 6); restauração de produção (tarefas 4 e 5); tokens (tarefa 6); testes (tarefa 1); critérios de aceite (tarefa 7).
- **Desvio da spec:** a spec previa ícones Lucide (seção 7). Como `lucide-angular` não está instalado, este plano usa SVG inline, sem nova dependência. Exige aprovação explícita.
- **Consistência:** `statItems`, `letterSymbols` e `focusItems` são definidos nas tarefas que os usam; `data-stat`, `data-team-card` e `data-eyebrow` são usados nos testes da tarefa 1 e aplicados nas tarefas 2 e 6.
