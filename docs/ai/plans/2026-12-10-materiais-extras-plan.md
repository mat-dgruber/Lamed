# Plano de Implementação — Materiais Extras & Kits da Aula

- **Data:** 2026-12-10
- **Spec de referência:** `docs/ai/specs/2026-12-10-materiais-extras-design.md` (v2, aprovada)
- **Escopo:** `frontend/src/app/features/bundles/` (somente)
- **Status:** aguardando aprovação explícita antes de implementar

---

## Objetivo & Problema

Alinhar `/materiais-extras` à linguagem visual da Home e atacar três problemas do usuário: filtros pesados (card branco), cards repetitivos e kicker/textos excessivos no topo. Manter a capa grande de cada kit.

**Fora do escopo:** API de bundles, paginação por cursor, rota `/bundle/:id`, Home, Artigos e `lmd-notched-card` em `shared/ui`.

## Restrições

- Angular standalone, `OnPush`, sinais. Sem nova dependência de UI.
- Contrato da API e cursor (`start_after_id`) inalterados.
- Sem `LucideAngularModule.pick(...)` em `imports` (NG2012).
- Só tokens semânticos; zero cor hardcoded.
- `fetchpriority="high"` na capa do hero; `loading="lazy"` nas capas dos cards.

## Alternativas (resumo; detalhe na spec §12)

- **A. Compactar o atual:** descartada, não alinha com a Home.
- **B. Alinhar à Home (escolhida):** coerência visual, escopo contido.
- **C. Agrupar por trimestre:** descartada, paginação por cursor exigiria mudança no backend.

## Casos de Borda & Invariantes

| Caso | Comportamento esperado |
| :--- | :--- |
| Duplo clique em pill ou trimestre | `resetPaginationAndLoad` é idempotente; não duplica request. Já há guarda em `selectResourceType` (ignora se igual). |
| Troca de filtro com request anterior em voo | Resposta antiga não pode sobrescrever a nova. Usar `takeUntilDestroyed` + cancelamento de request obsoleto (`switchMap` no `BundleService.list` ou guarda por token de requisição). **Verificar na Fase 1 se já existe; se não, implementar.** |
| `latestBundle` nulo ou erro no `getLatest` | Hero não renderiza; `<h1>` no cabeçalho simples. Nunca spinner infinito. |
| Bundle sem `thumbnail_url` nem `video_id` | Card sem bloco de imagem (não quebra o layout); título e chips seguem. |
| `title`/`description` muito longos | `line-clamp` aplicado; `text-wrap: balance` no `h1–h3`. |
| Lista vazia com filtros ativos | Estado vazio com "Limpar filtros". |
| Erro de rede | Estado de erro com "Tentar novamente" (`retry`). Sem dado parcial corrompido. |
| `total` ausente da resposta | Contador oculto (já tratado com `typeof ... === 'number'`). |
| Pills em viewport estreito | Scroll horizontal; nenhum item cortado sem acesso. |

---

## Ordem de execução (TDD: red → green → refactor)

### Fase 0 — Baseline
1. Rodar `make test`, `make lint` e `make typecheck` na branch atual e registrar o resultado. Qualquer falha pré-existente vira ressalva, não regressão desta entrega.

### Fase 1 — Testes primeiro (red)
2. Atualizar `bundle-list.component.spec.ts` com os casos da spec §8:
   - Hero renderiza com `latestBundle`, não renderiza sem ele; CTA aponta para `/bundle/:id`.
   - Busca dispara `onSearchChange`; trimestre dispara `onQuarterSelect`; `aria-pressed` correto; "Todos" reseta o tipo.
   - Capa do card com `alt` descritivo; nenhum `scale`/`rotate` em `<img>`.
   - Loading mostra skeleton; vazio mostra "Limpar filtros" e limpa; erro mostra "Tentar novamente".
   - Próximo/anterior trocam o cursor e recarregam.
   - Um único `h1`; `role="group"` nas pills.
3. Rodar `make test` e confirmar que os novos casos falham pelo motivo certo (não por erro de setup).

### Fase 2 — Hero (green)
4. Remover o kicker "Biblioteca da Escola Sabatina" do template.
5. Hero: aplicar chassi `bg-[var(--bg-sculpt)]` e `text-[var(--text-on-sculpt)]`; manter badge, metadados e CTAs; capa 16:9 com `fetchpriority="high"`.
6. Sem `latestBundle`: renderizar cabeçalho simples com `<h1>` em `--bg-canvas`.

### Fase 3 — Filtros (green)
7. Trocar a caixa branca por faixa com hairlines (`border-y`), sem `bg-surface` e sem sombra.
8. Desktop: busca + select lado a lado; contador `tabular-nums` à direita. Mobile: empilhado.
9. Pills em linha única com `overflow-x-auto` e `scroll-snap-type: x proximity`; alvo ≥ 44px; manter `role="group"` e `aria-pressed`.

### Fase 4 — Cards (green)
10. Verificar o raio de `lmd-notched-card` em `shared/ui`. Se impuser raio > 16px, criar card próprio em `rounded-2xl` dentro de `bundle-list.component.ts`. Não alterar `lmd-notched-card` (fora do escopo).
11. Capa 16:9 `object-cover`, `loading="lazy"`; título `<h3>`; descrição `line-clamp-2`; chips; rodapé com contagem e data.
12. Hover: `ring-2 ring-[var(--brand-action)]`. Sem transform na imagem. Foco visível.

### Fase 5 — Estados (green)
13. Skeleton com formato do card (6 itens), sem pulso sob `prefers-reduced-motion`.
14. Vazio e erro com textos atuais e ações. Paginação intacta.

### Fase 6 — Motion & a11y
15. `@media (prefers-reduced-motion: reduce)` zerando transições de entrada e pulso do skeleton.
16. Conferir que nenhum conteúdo depende de transição para aparecer.

### Fase 7 — Validação
17. `make lint`, `make typecheck`, `make test` — tudo verde.
18. Conferência visual em `localhost` nos 4 temas (Claro, Escuro, Capycro, Alto Contraste) e em mobile/desktop. Checar contraste do texto sobre o vinho (`#fffaf2`).
19. Verificação independente (`verification` agent), por ser mudança com 3+ arquivos.

### Fase 8 — Entrega
20. Só após novo OK explícito: commit atômico `refactor(materiais-extras): alinhar listagem à linguagem visual da Home`, com spec e plano no mesmo commit ou em commit `docs(...)` separado, conforme o pipeline de commit do projeto.

---

## Revisão v3 (padrão de Artigos e ordenação)

Referência: spec §16. Substitui o hero `lmd-sculpt-hero` (fases 2) e o card `lmd-notched-card` (fase 4) pelo padrão visual de `article-list.component.ts`.

### Fase R1 — Testes (red → green)
- Seletores: destaque `[data-featured-bundle]`, cards `[data-bundle-card]`.
- Destaque: texto "Conteúdo Deste Estudo", "3 materiais", "3 Materiais para Download", "Vídeo Principal", "Arquivos:" e classe `bg-[var(--bg-sculpt)]`.
- Dedupe: sem filtros, grid mostra N-1 cards (kit do destaque fora do grid); com filtro ou paginação, mostra todos.
- CTA "Abrir Kit da Aula" dentro do destaque, apontando para `/bundle/:id`.

### Fase R2 — Componente
- Destaque em card vinho (`bg-[var(--bg-sculpt)]`, `text-[var(--text-on-sculpt)]`), split com capa 16:9 (`fetchpriority="high"`) e CTAs.
- Bloco "Conteúdo Deste Estudo": contagem de materiais (singular/plural), "N Materiais para Download", "Vídeo Principal" (só com `video_id`) e chips "Arquivos:" a partir de `resource_types`.
- Cards com `.lmd-bundle-card` (borda diamante, fallback `1rem`), `loading="lazy"`, rodapé com contagem e data.
- `gridBundles` e `hasActiveFilters` como computed.

### Fase R3 — Ordenação (backend)
- `_bundle_sort_key` com fallback para `published_at` / `created_at` quando `year` ausente.
- Teste AAA de caso legado.
- Limitação registrada: data do vídeo do YouTube não é guardada no bundle (não entra no fallback nesta entrega).

### Fase R4 — Validação
- `npx vitest run src/app/features/bundles`, `npx tsc --noEmit -p tsconfig.app.json`, `npx eslint src/app/features/bundles`.
- `uv run ruff check` e `uv run pytest tests/unit/test_wave1a_bundles.py --no-cov`.
- Recaptura visual nos temas Claro, Escuro e Alto Contraste, desktop e mobile.
- Verificação independente (agente `verification`), por ter 3+ arquivos editados.

### Critérios de pronto da revisão v3
- Testes de frontend e backend desta área verdes.
- Lint e typecheck sem erro novo nos arquivos tocados (falhas pré-existentes em `article-rich-text` e `article-detail` ficam como ressalva).
- Sem commit até aprovação explícita.

---

## Revisão v4 (refino do card de destaque)

Referência: spec §16.1 (aprovada 2026-12-10, com defaults de bloco vazio e legado).

### Fase V1 — Testes (red)
- Vídeo aparece uma única vez: overlay `Vídeo da lição` na capa; sem `Vídeo Principal` no bloco.
- Chips por tipo com contagem a partir de `resources[].type` (ex.: "PDF ×2", "Slides ×1").
- Tipo ausente ou desconhecido cai em "Outros" com contagem.
- Bloco "Conteúdo Deste Estudo" oculto com `resources` e `resource_types` vazios.
- Legado: sem `resources` e com `resource_types`, usa `resource_types` com contagem 1 por tipo.
- Remover dos testes atuais as asserções de "3 materiais", "3 Materiais para Download" e "Vídeo Principal" dentro do bloco.

### Fase V2 — Template (green)
- Eyebrow em duas partes: chip "Lição da Semana" e linha com lição, trimestre e `<time>`.
- Remover o badge de vídeo do bloco e os badges de contagem; remover o rótulo "Arquivos:" e o `border-t` do bloco.
- Substituir por uma linha de chips por tipo, com ícone e contagem, usando `getTypeLabel`.
- Anel fino de contorno na capa, sem transform.
- Computed para agrupar tipos e contagens (`resources` com fallback para `resource_types`).

### Fase V3 — Validação
- `npx vitest run src/app/features/bundles`, `npx tsc --noEmit -p tsconfig.app.json`, `npx eslint src/app/features/bundles`.
- Contraste do anel sobre `--bg-sculpt` em Claro, Escuro e Alto Contraste (mínimo 3:1 para contraste não textual).
- Conferir `resources[].type` no Firestore antes de ligar em produção.
- Verificação independente (agente `verification`), por ter 3+ arquivos editados.

### Critérios de pronto da revisão v4
- Spec §16.1 e testes alinhados.
- Sem commit até aprovação explícita.

### Rollback
- `git revert` do commit de UI. Sem migração, sem dados.

---

## Revisão v5 (destaque em superfície neutra)

Referência: spec §16.6 (aprovada 2026-12-10). Substitui o visual vinho das fases V1–V2 no destaque.

### Crítica manual (o script `/plan-criticize` não existe no repositório)
- **Contraste sobre a superfície neutra:** texto em `--text-primary`/`--text-body` sobre `--bg-surface` precisa de 4.5:1 (WCAG). Conferir nos três temas.
- **Affordance no Alto Contraste:** chips e eyebrow dependem da borda, não do fundo. Conferir que o contorno tem contraste não textual de 3:1.
- **Acoplamento dos testes a classes:** os asserts de `bg-[var(--bg-sculpt)]` saem. Os novos testam comportamento (texto, `aria-labelledby`, selo, ausência de fundo vinho pelo token), não estilo interno.
- **Rollback:** `git revert` do commit de UI. Sem migração.

### Fase W1 — Testes (red)
- Destaque sem `bg-[var(--bg-sculpt)]`: `[data-featured-bundle]` não contém a classe.
- Selo "Vídeo da lição" presente com `video_id` e ausente sem ele; continua única ocorrência.
- Chips com borda: cada `li` do bloco tem `border`; contagens e rótulos de v4 preservados.
- Bloco oculto sem materiais e legado com `resource_types` continuam passando.

### Fase W2 — Template (green)
- Trocar fundo e textos do `<article data-featured-bundle>` por tokens de superfície.
- Eyebrow: chip com borda `--border-strong`.
- Chips do bloco: contorno `--border-subtle`, fundo transparente, ícone `--brand-accent`.
- Selo de vídeo: pastilha no canto superior esquerdo, pequena.
- Anel da capa: `--border-strong`, sem transform.

### Fase W3 — Validação
- `npx vitest run src/app/features/bundles`, `npx tsc --noEmit -p tsconfig.app.json`, `npx eslint src/app/features/bundles`, com códigos de saída reais.
- Recaptura com `/tmp/recapture/recapture.mjs` nos temas Claro, Escuro e Alto Contraste, desktop e mobile. Conferir contraste dos textos e a affordance dos chips no Alto Contraste.
- Verificação independente (agente `verification`), por ter 3+ arquivos editados.

### Critérios de pronto da revisão v5
- Spec §16.6 e testes alinhados.
- Ajuste de tamanho da capa: `lg:col-span-7` na capa e `lg:col-span-5` no texto (escolha do usuário, 2026-12-10). Sem nova fase de testes; validar com a recaptura.
- Recaptura aprovada pelo usuário nos três temas.
- Sem commit até aprovação explícita.

---

## Revisão v6 (página de detalhe `/bundle/:id`)

Referência: spec §16.7 (desenho aprovado em 2026-12-10). Escopo: cabeçalho, nota de ZIP ausente, links na descrição e ordem das ações. Vídeo, áudio, infográficos, documentos e resumo não mudam.

### Crítica manual
- **Resultado do `/plan-criticize`:** o scanner deu PASS em tudo, mas ele se baseia em palavras-chave. A análise abaixo é a que vale.
- **Pergunta 1 (alternativa lean):** a solução já é a menor. Não há dependência nova, nem rota, nem API. O único arquivo compartilhado é `lmd-share-bar`, e a mudança é um input opcional com padrão `false`.
- **Pergunta 2 (resiliência):** não há I/O novo. O helper de URLs é função pura. Não se aplica backoff, timeout ou circuit breaker.
- **Pergunta 3 (testes):** unit no helper, unit no `lmd-share-bar` e componente no detalhe. Sem E2E novo, porque nenhuma rota muda.
- **Segurança:** o helper aceita só `https?://`. Sem `innerHTML`. O `href` vem do regex e o restante do texto passa pela interpolação do Angular.
- **Contraste e acessibilidade:** meta e descrição em `--text-body`. Ícones do compartilhar com `aria-label`. Alvos de 44px.
- **Acoplamento:** os asserts testam texto, `href`, `aria-label` e ausência de chip. Não testam classes internas.
- **Rollback:** um `git revert` por commit. Sem migração.

### Fase X1 — Testes (red)
- `bundle-ui.utils.spec.ts`: helper de URLs com texto sem URL, uma URL, duas URLs, URL no meio e URL com pontuação final (ponto, vírgula ou parêntese não entram no link).
- `share-bar.component.spec.ts`: com `compact=true`, cada canal tem `aria-label` e não tem rótulo visível. Sem `compact`, o comportamento atual continua (rótulos visíveis).
- `bundle-detail.component.spec.ts`:
  - meta com semana e data; meta só com data; sem semana e sem data não renderiza meta;
  - sem chip "Semana" e sem eyebrow em caixa-alta;
  - sem ZIP: nota com link `href="#recursos-individuais"`, sem `bg-[var(--bg-surface-warm)]` nem `border` no container;
  - com ZIP: `[data-bundle-zip]` com `href`;
  - descrição com URL vira `<a target="_blank" rel="noopener noreferrer">` com rótulo do domínio;
  - `lmd-share-bar` presente com `compact`.

### Fase X2 — Helper (green)
- `bundle-ui.utils.ts`: `splitTextWithLinks(text)` devolve segmentos `{ type: 'text' | 'link', text, href? }`. O rótulo do link é o domínio sem `www.`, com `↗` no template.

### Fase X3 — `lmd-share-bar` compact (green)
- `share-bar.component.ts`: input `compact = input(false)`. Com `compact`, cada botão e link vira ícone de 44px com `aria-label` e `title` (ex.: "Compartilhar no WhatsApp"). Sem `compact`, o template atual não muda.

### Fase X4 — Template do detalhe (green)
- Cabeçalho: remover eyebrow em caixa-alta e chip "Semana". Meta única `Semana N · data` em `text-sm` e `--text-body`, acima do `h1`.
- Nota de ZIP ausente: uma linha, sem fundo nem borda, com link para `#recursos-individuais`.
- Descrição: renderizar com `splitTextWithLinks`.
- Ações: linha com `Baixar Tudo (.ZIP)` à esquerda e `lmd-share-bar [compact]` à direita.

### Fase X5 — Validação
- `npx vitest run src/app/features/bundles src/app/shared/ui/share-bar`, `npx tsc --noEmit -p tsconfig.app.json`, `npx eslint src/app/features/bundles src/app/shared/ui/share-bar`, com códigos de saída reais.
- Recaptura da página de detalhe em `/bundle/<id>` nos três temas, desktop e mobile. O `recapture.mjs` atual só cobre a listagem; criar variante para o detalhe.
- Verificação independente (agente `verification`), por ter 3+ arquivos editados.

### Commits propostos (atômicos, só após aprovação)
1. `feat(shared-ui): adicionar variante compacta ao lmd-share-bar`
2. `feat(bundles): linkificar URLs na descrição do kit`
3. `refactor(bundles): simplificar cabeçalho e aviso de ZIP do detalhe`

### Critérios de pronto da revisão v6
- Spec §16.7 e testes alinhados.
- Vitest, tsc e eslint com saída zero.
- Recaptura aprovada pelo usuário nos três temas.
- Sem commit até aprovação explícita.

---

## Arquivos

| Arquivo | Ação |
| :--- | :--- |
| `frontend/src/app/features/bundles/bundle-list.component.ts` | Editar (template, estilos, estados). |
| `frontend/src/app/features/bundles/bundle-list.component.spec.ts` | Editar (testes da Fase 1). |
| `frontend/src/app/features/bundles/bundle-ui.utils.ts` | Só se precisar de nova formatação. |
| `frontend/src/app/features/bundles/bundle-ui.utils.spec.ts` | Só junto com o item acima. |

---

## Critérios de pronto

- `make lint`, `make typecheck` e `make test` sem falhas novas.
- Spec §9 (aceite) inteiramente marcada.
- Nenhuma cor hardcoded; só tokens.
- Nenhum arquivo fora da tabela acima.

---

## Rollback

- `git revert <sha>` do commit de implementação. Sem migração, sem dados, sem contrato alterado.

---

## Riscos

- **Raio do card:** `lmd-notched-card` pode impor raio fixo → resolvido no item 10.
- **Contraste sobre vinho:** texto não pode ficar abaixo de `#fffaf2`; checar no Alto Contraste.
- **Baseline vermelho:** falha pré-existente em `make test` não deve ser atribuída a esta entrega (Fase 0).
