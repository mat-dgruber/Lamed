# Refinamento do footer — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reorganizar o footer do `AppShellComponent` em faixa de ações (redes + Libras), corpo em duas colunas e base legível, removendo o link RSS do footer.

**Architecture:** Mudança restrita ao template e ao spec de `app-shell.component.ts`. Sem novos componentes, serviços ou dependências. A lógica de Libras (`activateLibras()`, `librasLoaded()`) não muda; só a posição do botão no markup.

**Tech Stack:** Angular (standalone, control flow `@for`/`@switch`), Tailwind com tokens CSS (`var(--*)`), Vitest + Testing Library-style queries via `TestBed`.

## Global Constraints

- Spec de referência: `docs/ai/specs/2026-12-11-footer-design.md` (aprovada em 2026-12-11).
- Sem dependências novas. Sem cores hex nem valores arbitrários: usar apenas tokens `var(--*)` existentes.
- Alvos de toque com `min-h-[44px]` em links e botões do footer.
- Texto normal com contraste WCAG AA (razão >= 4,5:1). Controles com APCA `Lc >= 60`; texto de corpo `Lc >= 75`.
- `data-vlibras-trigger` e `[disabled]="librasLoaded()"` no botão Libras são preservados (o spec existente depende deles).
- RSS removido do footer. O feed `/rss.xml` no backend não muda.
- Não alterar o botão Libras do menu mobile do drawer (`app-shell.component.ts:245-251`).
- Commits atômicos em Conventional Commits, em pt-BR no assunto.

---

## Arquivos

- Modify: `frontend/src/app/core/layout/app-shell.component.ts:263-382` (footer)
- Modify: `frontend/src/app/core/layout/app-shell.component.spec.ts:27-69` (teste do footer)
- Read (somente leitura para contraste): `frontend/src/styles/tokens.css`

---

### Task 1: Atualizar o spec do footer (testes primeiro, em vermelho)

**Files:**
- Modify: `frontend/src/app/core/layout/app-shell.component.spec.ts:27` (título) e `:66` (asserção de RSS)
- Test: `frontend/src/app/core/layout/app-shell.component.spec.ts`

**Interfaces:**
- Consumes: `LAMED_SOCIAL_LINKS` (já importado de `./index`), seletor `[data-vlibras-trigger]` (já existente).
- Produces: marcadores `[data-social-row]` e `[data-institutional-list]` que a Task 2 deve criar no template.

- [ ] **Step 1: Remover a asserção de RSS e ajustar o título do primeiro teste**

Em `app-shell.component.spec.ts`, troque o título da linha 27 e remova a linha 66.

Antes (linha 27):
```ts
  it('renders sticky navbar, landmarks, all required nav links, footer #2c1e10, social @Lamed148, RSS and email on inner routes', async () => {
```
Depois:
```ts
  it('renders sticky navbar, landmarks, all required nav links, footer #2c1e10, social @Lamed148 and email on inner routes', async () => {
```

Remova esta linha (66):
```ts
    expect(footer.querySelector('a[href="/rss.xml"]')).not.toBeNull();
```

- [ ] **Step 2: Adicionar o teste de estrutura do footer**

Insira este `it` dentro do `describe`, antes do último `});` do arquivo:

```ts
  it('footer: sem RSS, Libras fora do grupo de redes e Institucional em duas colunas', async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    const footer = fixture.nativeElement.querySelector('footer') as HTMLElement;
    expect(footer.querySelector('a[href="/rss.xml"]')).toBeNull();

    const socialRow = footer.querySelector('[data-social-row]') as HTMLElement;
    expect(socialRow).not.toBeNull();
    expect(socialRow.querySelector('[data-vlibras-trigger]')).toBeNull();
    expect(socialRow.querySelectorAll('a[target="_blank"]').length).toBe(LAMED_SOCIAL_LINKS.length);

    expect(footer.querySelector('[data-vlibras-trigger]')).not.toBeNull();

    const institutionalList = footer.querySelector('[data-institutional-list]') as HTMLElement;
    expect(institutionalList).not.toBeNull();
    expect(institutionalList.className).toContain('grid-cols-2');
  });
```

- [ ] **Step 3: Rodar o teste e confirmar que falha**

Run: `cd frontend && npx vitest run src/app/core/layout/app-shell.component.spec.ts`
Expected: FAIL no novo teste com `expected null not to be null` em `[data-social-row]` (marcador ainda não existe).

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/core/layout/app-shell.component.spec.ts
git commit -m "test(footer): cobrir remoção do RSS e posição do Libras"
```

---

### Task 2: Reorganizar o template do footer

**Files:**
- Modify: `frontend/src/app/core/layout/app-shell.component.ts:263-381` (bloco `<div class="lmd-footer-shell">`)

**Interfaces:**
- Consumes: `institutionalLinks`, `socialLinks`, `contactEmail`, `librasLoaded()`, `activateLibras()` (já existentes na classe).
- Produces: `[data-social-row]`, `[data-institutional-list]`, `[data-vlibras-trigger]` (consumidos pelo spec da Task 1).

- [ ] **Step 1: Confirmar o bloco atual**

Run: `sed -n '263,381p' frontend/src/app/core/layout/app-shell.component.ts`
Expected: o `<footer>` com três colunas (`md:grid-cols-3`), RSS em `:353-362` e botão Libras em `:366-374`.

- [ ] **Step 2: Substituir o conteúdo interno do `<footer>` pela nova estrutura**

Substitua as linhas 265-380 (desde `<div class="grid gap-8 md:grid-cols-3">` até o fechamento do bloco de copyright) pelo markup abaixo. Mantenha `<div class="lmd-footer-shell">` e o `</footer>` externos como estão.

```html
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-6">
          <div data-social-row class="flex flex-wrap gap-2">
            @for (social of socialLinks; track social.id) {
              <a
                [href]="social.url"
                target="_blank"
                rel="noopener noreferrer"
                [attr.aria-label]="social.label + ' (' + social.handle + ')'"
                class="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-[var(--text-on-sculpt)] transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--lamed-parchment-50)]"
              >
                @switch (social.id) {
                  @case ('youtube') {
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" />
                    </svg>
                  }
                  @case ('instagram') {
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                      <rect x="2" y="2" width="20" height="20" rx="5" />
                      <circle cx="12" cy="12" r="4" />
                      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
                    </svg>
                  }
                  @case ('tiktok') {
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.8a8.18 8.18 0 0 0 4.76 1.52V6.87a4.84 4.84 0 0 1-1-.18Z" />
                    </svg>
                  }
                }
                <span>{{ social.label }}</span>
              </a>
            }
          </div>

          <button
            type="button"
            data-vlibras-trigger
            [disabled]="librasLoaded()"
            (click)="activateLibras()"
            class="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--lamed-parchment-50)] px-4 text-sm font-bold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-action)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--lamed-parchment-50)] disabled:opacity-70 sm:w-auto"
          >
            {{ librasLoaded() ? 'VLibras Ativado' : 'Ativar Libras' }}
          </button>
        </div>

        <div class="mt-8 grid gap-8 md:grid-cols-2">
          <div class="space-y-3">
            <div class="flex items-center gap-2.5">
              <img
                src="/assets/brand/lamed-logo.png"
                alt="Logo Lamed"
                width="32"
                height="32"
                loading="lazy"
                class="h-8 w-8 rounded-full bg-[var(--lamed-parchment-50)] object-cover"
              />
              <span class="text-lg font-extrabold text-[var(--text-on-sculpt)]">Lamed (&#64;Lamed148)</span>
            </div>
            <p class="text-sm leading-relaxed opacity-90">
              Estudos bíblicos profundos, acessíveis e visuais para adolescentes, jovens e
              professores da Escola Sabatina.
            </p>
            <p class="text-sm">
              Contato:
              <a
                [href]="'mailto:' + contactEmail"
                class="font-bold text-[var(--link-on-dark)] underline underline-offset-4"
              >
                {{ contactEmail }}
              </a>
            </p>
          </div>

          <div>
            <h2 class="mb-3 text-sm font-extrabold uppercase tracking-wider text-[var(--brand-action)]">
              Institucional
            </h2>
            <ul data-institutional-list class="grid grid-cols-2 gap-x-6 text-sm">
              @for (item of institutionalLinks; track item.path) {
                <li>
                  <a
                    [routerLink]="item.path"
                    class="inline-flex min-h-[44px] items-center hover:text-[var(--link-on-dark)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--lamed-parchment-50)]"
                  >
                    {{ item.label }}
                  </a>
                </li>
              }
            </ul>
          </div>
        </div>

        <div class="mx-auto mt-8 max-w-6xl border-t border-[var(--border-subtle)] pt-5 text-xs">
          <p>Lamed — Estudos Bíblicos • &#64;Lamed148</p>
        </div>
```

Observações sobre o trecho:
- O bloco `@switch` de redes sociais mantém os três `@case` (YouTube, Instagram, TikTok). O `@default` com ícone genérico foi removido porque `LAMED_SOCIAL_LINKS` tem só essas três entradas (verificado pelo spec: `length` é 3). Se alguém adicionar uma rede nova, o ícone precisa ser adicionado aqui.
- O `<h2>` de Institucional usa o mesmo estilo de antes.
- O copyright perde `opacity-80` e ganha contraste total.

- [ ] **Step 3: Rodar o spec e confirmar que passa**

Run: `cd frontend && npx vitest run src/app/core/layout/app-shell.component.spec.ts`
Expected: PASS nos três testes do arquivo.

- [ ] **Step 4: Rodar o lint do arquivo alterado**

Run: `cd frontend && npx eslint src/app/core/layout/app-shell.component.ts src/app/core/layout/app-shell.component.spec.ts`
Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/core/layout/app-shell.component.ts
git commit -m "feat(footer): reorganizar faixa de ações e corpo em duas colunas"
```

---

### Task 3: Validar contraste com os tokens reais e ajustar cores do Libras e do copyright

**Files:**
- Read: `frontend/src/styles/tokens.css` (valores de `--bg-footer`, `--text-on-sculpt`, `--brand-action`, `--lamed-parchment-50`, `--text-primary`, `--border-strong`)
- Modify (somente se reprovar): `frontend/src/app/core/layout/app-shell.component.ts` (classes do botão Libras e da base)

**Interfaces:**
- Consumes: markup da Task 2.
- Produces: par de cores aprovado para botão Libras e rótulos de seção.

- [ ] **Step 1: Ler os valores dos tokens**

Run: `grep -nE "^\s*--(bg-footer|text-on-sculpt|brand-action|lamed-parchment-50|text-primary|border-strong|link-on-dark|lamed-earth-800)\s*:" frontend/src/styles/tokens.css`
Expected: uma linha por token com o valor (hex, rgb ou oklch). Se algum token não existir, parar e reportar.

- [ ] **Step 2: Calcular a razão WCAG 2.x (script one-off fora do repo)**

Crie `/tmp/contraste.py` (não versionar; sem dependências):

```python
def luminancia(hex_cor: str) -> float:
    h = hex_cor.lstrip("#")
    canais = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in canais]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def razao(a: str, b: str) -> float:
    la, lb = sorted([luminancia(a), luminancia(b)], reverse=True)
    return (la + 0.05) / (lb + 0.05)


if __name__ == "__main__":
    import sys
    fundo, texto = sys.argv[1], sys.argv[2]
    print(f"{razao(fundo, texto):.2f}:1")
```

Run: `python3 /tmp/contraste.py <cor-fundo-hex> <cor-texto-hex>` para cada par:
- Botão Libras proposto: fundo `--lamed-parchment-50` × texto `--text-primary`.
- Rótulo de seção: fundo `--bg-footer` × texto `--brand-action`.
- Copyright: fundo `--bg-footer` × texto `--text-on-sculpt`.

Expected: >= 4.50:1 para os três pares. Se algum par reprovar, passe ao Step 3.

- [ ] **Step 3: Ajustar apenas os pares reprovados**

Se o botão Libras reprovar, troque apenas as classes de cor do botão Libras por tokens que passem no Step 2. Se o rótulo `--brand-action` reprovar sobre `--bg-footer`, use o token de cor de destaque que passe, sem alterar o layout. Nunca introduzir cor hex.

Exemplo de troca válida (se o par principal passar, nenhuma troca é feita):
```html
class="... bg-[var(--lamed-parchment-50)] text-[var(--text-primary)] ..."
```

- [ ] **Step 4: Verificar APCA para controles e corpo**

Calcule o `Lc` com um calculador APCA externo (sem dependência no repo) para o botão Libras (alvo `Lc >= 60`) e para o copyright (alvo `Lc >= 75`). Se algum reprovar, volte ao Step 3.

- [ ] **Step 5: Rodar o spec**

Run: `cd frontend && npx vitest run src/app/core/layout/app-shell.component.spec.ts`
Expected: PASS.

- [ ] **Step 6: Commit (somente se houve ajuste no Step 3)**

```bash
git add frontend/src/app/core/layout/app-shell.component.ts
git commit -m "style(footer): ajustar contraste do botão Libras e do copyright"
```

---

### Task 4: Verificação completa e revisão visual

**Files:**
- Nenhum arquivo alterado nesta tarefa. Só verificação.

- [ ] **Step 1: Typecheck**

Run: `cd frontend && npm run typecheck`
Expected: sem erros.

- [ ] **Step 2: Suíte de testes completa**

Run: `cd frontend && npx vitest run`
Expected: todos os testes passam. Se algum falhar fora de `app-shell.component.spec.ts`, comparar com o baseline em `docs/ai/` antes de concluir que é regressão desta mudança.

- [ ] **Step 3: Build de desenvolvimento**

Run: `cd frontend && npx ng build --configuration development`
Expected: build sem erros (`NG2012`, `NG0304` ou similares não podem aparecer).

- [ ] **Step 4: Revisão visual em 360px e 1440px, nos três temas**

Confirmar o script de desenvolvimento em `frontend/package.json` (grep por `"start"` ou `"dev"`), subir o servidor e abrir qualquer rota interna (ex.: `/artigos`) para ver o footer.

Checklist visual:
- 360px: chips de redes quebram em linha, botão Libras ocupa largura total, Institucional em duas colunas.
- 1440px: redes à esquerda e Libras à direita na faixa; corpo em duas colunas.
- Temas `light`, `dark` e `high-contrast`: contraste do botão Libras, dos rótulos e do copyright.
- Navegação por teclado: foco visível em redes, Libras e links de Institucional.

- [ ] **Step 5: Confirmar que o RSS sumiu do footer e o feed ainda existe**

Run: `grep -n 'rss' frontend/src/app/core/layout/app-shell.component.ts`
Expected: nenhuma ocorrência no footer. O feed `/rss.xml` continua no backend (`backend/app/modules/seo/router.py:173`).

---

## Blindagem (`/plan-criticize`)

**Alternativas consideradas (da sessão de brainstorming):**
- A. Três colunas com Libras em faixa separada: rejeitada, mantém altura e não resolve o RSS órfão de forma limpa.
- B. Faixa de ações no topo + corpo em duas colunas: escolhida. Separa navegação de ação de acessibilidade sem mudar rotas.
- C. Centralizado e compacto: rejeitada, perde a hierarquia entre marca e navegação.

**Casos de borda do Libras:**
- Clique duplo: coberto. `activateLibras()` (`app-shell.component.ts:440-481`) retorna cedo se `librasLoaded()` já é `true`, e seta esse sinal de forma síncrona na primeira chamada. A inserção do script também é guardada por `querySelector('script[data-lmd-vlibras]')`. Nenhuma mudança necessária.
- Falha ao carregar o script do VLibras: `librasLoaded` permanece `true` mesmo se o `onload` nunca rodar. Comportamento atual, fora deste escopo. Registrar como débito, sem alterar a lógica de Libras nesta entrega.
- Rota sem footer: o footer é global no `AppShellComponent`, então o layout vale para todas as rotas.

**Fora de escopo, aplicável só se houver mudança futura:**
- API e erro HTTP (RFC 9457): não há endpoint alterado. O feed `/rss.xml` não muda.
- Segurança Zero-Trust e LGPD: não há entrada de usuário, dado pessoal nem credencial nesta mudança.
- Animação e `prefers-reduced-motion`: o footer não tem animação nova. Transições de cor usam `transition-colors` já existente.
- ADR: não exigido. Mudança de UI sem alteração estrutural nem de dependência.

**Pré-requisito verificado:** comportamento de `activateLibras()` lido e confirmado (ver casos de borda acima). Nenhuma pendência para a Task 2.

## Cobertura da spec

| Requisito da spec | Task |
|---|---|
| Faixa de redes sem RSS e sem item órfão | 1 (teste), 2 (template) |
| Libras fora da coluna de redes, com botão próprio | 1, 2 |
| Institucional em grade de 2 colunas | 1, 2 |
| Copyright com opacidade total | 2 |
| Contraste AA e APCA com tokens reais | 3 |
| Mobile: Libras em largura total, redes quebram | 2, 4 (visual) |
| Testes, lint, typecheck e build | 1, 2, 4 |
| Remoção do RSS e feed mantido | 1, 4 |
