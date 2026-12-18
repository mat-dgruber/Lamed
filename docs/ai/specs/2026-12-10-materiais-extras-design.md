# Spec de Design — Materiais Extras & Kits da Aula (Alinhamento à Home)

- **Data:** 2026-12-10
- **Escopo:** Redesenho visual da rota `/materiais-extras` (`BundleListComponent`, `frontend/src/app/features/bundles/bundle-list.component.ts`).
- **Fora do escopo:** contrato da API de bundles, paginação por cursor (`start_after_id`), rota `/bundle/:id`, hero duplicado na Home.
- **Abordagem escolhida:** 2 — Alinhar à Home (chassi vinho, filtros sem caixa, cards com capa grande, estados completos).
- **Referências:** `docs/ai/specs/2026-12-09-home-ui-design.md` (linguagem visual da Home).

---

## 1. Objetivo

Trazer a listagem de materiais para a mesma linguagem visual da Home nova, reduzir o peso dos filtros e dar hierarquia aos kits, mantendo a capa grande como elemento principal de cada card.

**Problemas a resolver (levantados pelo usuário):**
- Filtros pesados: card branco grande com busca, select e pills antes do acervo.
- Cards repetitivos: grid de 3 colunas com cards iguais e pouca hierarquia.
- Kicker e textos: eyebrow "Biblioteca da Escola Sabatina" e textos longos no topo.

---

## 2. Direção Visual & Guardrails (`/impeccable`, `/design`, `/animacao`)

- **Cor:** Vinho Lamed (`--lamed-wine-800` `#7a020f`; Dark `#54010a`; AAA `#000000`) no chassi do hero. Superfícies de leitura em `--bg-canvas` e `--bg-surface`. Âmbar (`--brand-action`) só para CTA principal.
- **Contraste:** corpo ≥ 4.5:1; texto grande e controles ≥ 3:1. Sobre o vinho, usar apenas `#fffaf2` (sem cinza lavado).
- **Temas:** validar nos 4 temas (Claro, Escuro, Capycro, Alto Contraste) via tokens de `frontend/src/styles/tokens.css`. Nenhuma cor hardcoded.

| Guardrail | Regra aplicada |
| :--- | :--- |
| `ban-eyebrow-on-every-section` | Remover o kicker "Biblioteca da Escola Sabatina". Fica só `<h1>`. |
| `ban-identical-card-grids` | Hierarquia visível no grid (ver §4). |
| `no-image-hover` | Nenhum `scale`/`rotate`/`translate` em `<img>`. Hover só em anel/borda âmbar. |
| `ban-codex-ghost-card` | Sem `border` 1px + `box-shadow` difuso ≥ 16px no mesmo elemento. |
| `ban-codex-over-round` | Cards em `rounded-2xl` (16px). O `--card-radius` atual (24px) não é usado nos cards desta tela. |
| Tipografia | `clamp()` do `h1` ≤ 3.4rem; `letter-spacing` ≥ -0.02em; `text-wrap: balance` em `h1–h3`; `max-width: 65ch` em prosa. |
| Motion | Easing exponencial, sem bounce. Reveal nunca oculta conteúdo por padrão. |

---

## 3. Hero — Lição da Semana (`lmd-sculpt-hero`) — SUBSTITUÍDO pela §16

> Revisão v3: o hero sculpt foi substituído pelo destaque split do padrão de Artigos (§16). Mantido aqui só como histórico.


- Chassi `bg-[var(--bg-sculpt)]` (vinho), texto `text-[var(--text-on-sculpt)]`.
- Ordem: badge "Lição da Semana" + "Semana N" (`tabular-nums`) → `<h1>` com título do bundle → descrição resumida (até 200 caracteres, sem URLs) → metadados (`N tipos de recurso`, data) → CTAs.
- CTAs: "Abrir Kit da Aula" (âmbar, `routerLink /bundle/:id`) e "Baixar Tudo (.ZIP)" (contorno, só se `zip_url` existir).
- Capa 16:9 à direita, `loading="eager"`, `fetchpriority="high"`, `alt` descritivo.
- Sem `latestBundle`: o hero não renderiza. O `<h1>` continua na página (vai no topo do bloco de filtros).

**Ponto aberto:** o `<h1>` precisa existir mesmo sem hero. Decisão: quando não houver `latestBundle`, o `<h1>` "Materiais Extras & Kits da Aula" vai para um cabeçalho simples em `--bg-canvas`, sem chassi.

---

## 4. Filtros e Cards

### 4.1 Faixa de filtros (sem caixa branca)
- Container sem `bg-surface` e sem sombra. Hairline superior e inferior (`border-y border-[var(--border-subtle)]`).
- Desktop (`md+`): busca (`lmd-search-bar`) e select de trimestre (`lmd-select`) lado a lado. Contador "N kits disponíveis" (`tabular-nums`) à direita.
- Mobile: empilhados, busca primeiro.
- Pills de tipo de recurso em uma linha com scroll horizontal (`overflow-x-auto`, `scroll-snap-type: x proximity`). Alvo mínimo 44px. `role="group"` e `aria-pressed` mantidos.
- Rótulos visíveis mantidos (`Trimestre`, `Tipo de recurso`); a classe `uppercase` sai do rótulo de tipo de recurso para reduzir ruído.

### 4.2 Card de kit — SUBSTITUÍDO pela §16 (`lmd-bundle-card`, padrão de Artigos)
- Capa 16:9 (`aspect-video`, `object-cover`), `loading="lazy"`, `rounded-xl` na imagem.
- Título (`<h3>`), descrição em `line-clamp-2`, chips de recursos (`PDF`, `Slides`, `Infográfico`, `Guia`, `Áudio`).
- Rodapé: contagem de recursos (`tabular-nums`) e data. Sem eyebrow.
- Hover: `ring-2 ring-[var(--brand-action)]` no card. Imagem sem transformação.
- Área clicável inteira via link (`actionRouterLink`), foco visível em `:focus-visible`.

**Decisão a confirmar na implementação:** manter `lmd-notched-card` (reuso) ou criar card próprio em `rounded-2xl` para cumprir o guardrail de raio. Recomendação: criar card próprio se `lmd-notched-card` impuser raio maior que 16px.

### 4.3 Grid — ajustado pela §16
- Grid de cards da §16. O kit do destaque não aparece no grid quando não há filtros ativos nem paginação.

---

## 5. Estados

| Estado | Comportamento |
| :--- | :--- |
| `loading` | Skeleton com o mesmo formato do card (6 itens), capa em bloco cinza do token. |
| `success` | Grid + paginação por cursor (`lmd-pagination`) mantida sem alteração de contrato. |
| `empty` | Título "Nenhum kit encontrado", descrição atual e botão "Limpar filtros". |
| `error` | Título "Erro ao carregar materiais extras", detalhe da mensagem e botão "Tentar novamente" (`retry`). |

---

## 6. Acessibilidade & Movimento

- WCAG 2.2 AA (AAA em contraste/tipografia quando possível). `:focus-visible` explícito em busca, select, pills, cards e CTAs.
- Navegação completa por teclado. Ordem de foco: hero → filtros → cards → paginação.
- `prefers-reduced-motion: reduce`: sem transições de entrada; skeleton sem animação de pulso.
- Conteúdo visível por padrão. Nenhuma animação de entrada oculta cards até disparar.
- `forced-colors: active` coberto pelos tokens existentes.

---

## 7. Dados & SEO (sem mudança de contrato)

- Chamadas: `BundleService.getLatest()` e `BundleService.list(params)` mantidas.
- `SeoService.update` e JSON-LD (`CollectionPage`, `ItemList`) mantidos.
- Parâmetros de filtro (`q`, `year`, `quarter`, `resource_type`, `limit=12`, `start_after_id`) mantidos.

---

## 8. Testes (AAA)

Atualizar `frontend/src/app/features/bundles/bundle-list.component.spec.ts` (e os utilitários de `bundle-ui.utils.spec.ts` se formatação mudar):

1. **Hero:** renderiza com `latestBundle`; não renderiza sem ele; CTA aponta para `/bundle/:id`.
2. **Filtros:** busca dispara `onSearchChange`; trimestre dispara `onQuarterSelect`; pills marcam `aria-pressed` corretamente; "Todos" reseta o tipo.
3. **Cards:** capa com `alt` descritivo; título e chips renderizados; sem `scale`/`rotate` no `<img>`.
4. **Estados:** loading mostra skeleton; vazio mostra "Limpar filtros" e limpa; erro mostra "Tentar novamente".
5. **Paginação:** próximo/anterior mudam o cursor e recarregam.
6. **A11y:** `h1` único; `role="group"` nas pills; foco visível (checagem via classe).

Validação antes de concluir: `make test` (ou o alvo de frontend equivalente) e `npm run lint` no frontend.

---

## 9. Critérios de Aceite

- [ ] Kicker "Biblioteca da Escola Sabatina" removido.
- [ ] Filtros sem card branco; hairlines; pills com scroll horizontal no mobile.
- [ ] Cards com capa 16:9 grande, raio de 16px, hover só em anel âmbar.
- [ ] Estados loading, vazio, erro e paginação funcionando.
- [ ] Contraste AA/AAA verificado nos 4 temas.
- [ ] Testes de §8 passando; sem regressão nas specs de Home e Artigos.

---

## 10. Riscos & Pontos Abertos

- **Raio dos cards:** `lmd-notched-card` pode impor raio fixo. Mitigação: card próprio (ver §4.2).
- **Tokens de tema:** o `--card-radius` global (24px) fica para outras telas; não alterar token global nesta entrega.
- **Hero sem `latestBundle`:** cabeçalho simples (ver §3).
- **Sem commit:** o artefato só é commitado após aprovação explícita da spec e do plano.

---

## 11. Restrições

- **Técnicas:** Angular standalone, `OnPush`, sinais (`signal`/`computed`); sem nova dependência de UI. Tokens existentes em `tokens.css`.
- **Contrato:** API de bundles inalterada; paginação por cursor mantida.
- **Build:** não usar `LucideAngularModule.pick(...)` em `imports` (NG2012). Usar o módulo bare.
- **Performance:** capa do hero com `fetchpriority="high"`; capas dos cards com `loading="lazy"`; sem `scale`/`rotate` em `<img>`.
- **Prazo & escopo:** entrega somente visual nesta rota; nenhuma mudança em Home, Artigos ou rota `/bundle/:id`.

---

## 12. Alternativas Consideradas

| Abordagem | Resumo | Veredito |
| :--- | :--- | :--- |
| **A. Compactar o atual** | Filtros em faixa única, kicker removido, hierarquia leve nos cards. | Descartada: não alinha com a identidade da Home. |
| **B. Alinhar à Home (escolhida)** | Hero vinho, filtros sem caixa, cards com capa grande, estados completos. | Escolhida: maior coerência visual, escopo contido em uma rota. |
| **C. Agrupar por trimestre** | Cabeçalhos por trimestre com cards dentro. | Descartada: a paginação por cursor impede agrupar sem mudar o backend. Custo e risco altos. |

---

## 13. Rollback & Reversibilidade

- **Natureza da mudança:** somente template, estilos e spec da rota `/materiais-extras`. Sem migração de dados, sem mudança de schema, sem mudança de contrato de API.
- **Procedimento:** reverter o commit de implementação (`git revert <sha>`). Nenhum estado persistido é afetado.
- **Impacto em caso de falha:** a rota volta ao layout anterior; a Home e as demais rotas não são tocadas.
- **Verificação pós-rollback:** `make test` e checagem manual de `/materiais-extras` nos 4 temas.

---

## 14. Arquivos Previstos (mapa de implementação)

| Arquivo | Mudança |
| :--- | :--- |
| `frontend/src/app/features/bundles/bundle-list.component.ts` | Template e estilos (hero, filtros, cards, estados). |
| `frontend/src/app/features/bundles/bundle-list.component.spec.ts` | Testes de §8. |
| `frontend/src/app/features/bundles/bundle-ui.utils.ts` | Só se a formatação mudar (ex.: label de chip). |
| `frontend/src/app/features/bundles/bundle-ui.utils.spec.ts` | Só se `bundle-ui.utils.ts` mudar. |

Nenhum outro arquivo é alterado.

---

## 16. Revisão v3 — Padrão de Artigos e Ordenação

**Motivo:** revisão do usuário após a conferência visual: (a) o kit de destaque e o conjunto não estavam em ordem do mais recente; (b) os cards devem seguir o padrão de Artigos; (c) destaque em split, como na versão anterior.

### 16.1 Destaque (card vinho, padrão de `article-list.component.ts`)
- Card vinho com `bg-[var(--bg-sculpt)]` e `text-[var(--text-on-sculpt)]`, layout split: capa 16:9 à esquerda (`lg:col-span-6`), conteúdo à direita. Atributo `data-featured-bundle`.
- Capa com overlay "Vídeo da lição" (badge com ícone de play, fundo `--bg-surface-warm`, texto `--brand-accent`) somente quando `video_id` existe.
- Textos em `--text-on-sculpt` com cor explícita em cada elemento (título, link, descrição, rótulos). Estilos globais de `a`, `h3` e `h4` sobrescreviam a cor herdada.
- Eyebrow em duas partes: chip "Lição da Semana" e uma linha com lição, trimestre (`formatBundleEyebrow`) e data (`<time>` com `formatBundleDate`). `<h3>` com o título do kit (o `<h1>` fica no cabeçalho da página).
- Vídeo aparece uma única vez, como overlay na capa. Não há "Vídeo Principal" no bloco de conteúdo. Decisão do usuário (2026-12-10) que substitui o pedido original de listar "Vídeo Principal" no bloco.
- Bloco "Conteúdo Deste Estudo" (`<section>` com `aria-labelledby`):
  - Uma única linha de chips por tipo de material, com ícone e contagem (ex.: "PDF ×2", "Slides ×1"). Tipos e contagens vêm de `resources[].type`, com rótulos de `getTypeLabel`.
  - Substitui os badges "N materiais" e "N Materiais para Download" e o rótulo "Arquivos:".
  - Sem o `border-t` pesado nem o rótulo em caixa-alta: o bloco perde peso visual para o título.
- Capa com anel fino de contorno para dar presença à imagem. Sem transform, zoom ou escala.
- Se `resources[].type` vier ausente ou desconhecido, o chip cai em "Outros" com a mesma contagem. Não some.
- Bloco "Conteúdo Deste Estudo" oculto quando não há nenhum material (`resources` vazio e `resource_types` vazio).
- Legado: documento sem o array `resources` mas com `resource_types` usa `resource_types` como fonte, com contagem 1 por tipo.
- CTAs: "Abrir Kit da Aula" (link para `/bundle/:id`) e "Baixar Tudo (.ZIP)" (só se `zip_url`).
- `fetchpriority="high"` na capa do destaque.
- Verificação de contraste sobre o vinho pendente (ver §9 e a recaptura visual nos temas Claro, Escuro e Alto Contraste).

### 16.2 Cards (padrão de `lmd-article-card`)
- Borda diamante com canto de ação e fallback retangular de `1rem` (`@supports`), espelhando `.lmd-article-card` de Artigos.
- Atributo `data-bundle-card`. Capa 16:9 `object-cover`, `loading="lazy"`, título `<h3>`, descrição em `line-clamp-2`, chips de recursos, rodapé com contagem (`N recursos`) e data.
- Hover em `(hover: hover)`, anel âmbar; sem transform em `<img>`; `prefers-reduced-motion` respeitado.
- `lmd-notched-card` e `lmd-sculpt-hero` deixam de ser usados nesta tela. Nenhum componente em `shared/ui` é alterado.

### 16.3 Dedupe
- `gridBundles` (computed): sem filtros ativos e na página 1, remove o kit do destaque do grid. Com filtro ou paginação, mostra a lista completa.
- Contador "N kits disponíveis" continua usando `total` da resposta.

### 16.4 Ordenação com fallback (backend)
- `_bundle_sort_key` (`backend/app/modules/bundles/repository.py`) ordena por `(year, quarter, timestamp, week_number, id)` desc. O timestamp vem antes de `week_number`.
- Se `year` ou `quarter` são ausentes (dados legados no Firestore), cada campo ausente é derivado de `published_at`, ou de `created_at` quando aquele faltar. `week_number` ausente vira 0.
- **Limitação conhecida:** a data do vídeo do YouTube (`video_id`) não é guardada no bundle; o fallback não consulta a coleção `videos`. Isso exigiria lookup extra e fica fora desta entrega.
- **Limitação conhecida:** os filtros `year`/`quarter` (`use_cases.py`) continuam comparando os campos brutos. Bundles legados sem `year` não aparecem em filtros de período, mas aparecem na listagem ordenada.
- Teste: `test_legacy_bundle_without_year_quarter_is_ordered_by_created_at_fallback` em `backend/tests/unit/test_wave1a_bundles.py`.

### 16.5 Arquivos desta revisão
| Arquivo | Mudança |
| :--- | :--- |
| `frontend/src/app/features/bundles/bundle-list.component.ts` | Destaque em card vinho com "Conteúdo Deste Estudo", cards padrão Artigos, dedupe. |
| `frontend/src/app/features/bundles/bundle-list.component.spec.ts` | Seletores `[data-featured-bundle]` e `[data-bundle-card]`; expectativas de dedupe; bloco de conteúdo do destaque. |
| `backend/app/modules/bundles/repository.py` | Fallback de ordenação por data. |
| `backend/tests/unit/test_wave1a_bundles.py` | Teste de fallback (AAA). |

---

### 16.6 Revisão v5 — Destaque em superfície neutra (refino pós-recaptura)

**Motivo:** na recaptura visual (Claro, Escuro e Alto Contraste, desktop e mobile) o usuário não aprovou o card vinho. Incomodaram três pontos: peso visual do bloco vinho inteiro, chips de conteúdo poluídos e capa com overlay. Decisões aprovadas em 2026-12-10, substituem §16.1 nos pontos abaixo.

- **Bloco sem fundo vinho.** Superfície `--bg-surface`, borda fina `--border-subtle`. Sem `bg-[var(--bg-sculpt)]` nem `text-[var(--text-on-sculpt)]` no destaque. Vinho (`--brand-accent`) fica só no eyebrow e nos CTAs.
- **Textos.** Título em `--text-primary`, descrição em `--text-body`. Sem cor explícita de contraste sobre vinho, já que o fundo deixa de ser vinho.
- **Eyebrow.** O chip "Lição da Semana" e a linha de semana e data saem do bloco do destaque (pedido do usuário em 2026-12-10). A capa e a lista já mostram essas informações.
- **Chips de conteúdo.** Contorno fino (`--border-subtle`), fundo transparente, ícone por tipo em `--brand-accent`, contagem com `tabular-nums`. Sem preenchimento colorido. Mesma regra de agrupamento de §16.1 (`featuredContent`, "Outros" e legado).
- **Capa.** 16:9 com anel fino de contorno (`--border-strong`). Sem transform. No desktop (`lg`), a capa ocupa 7 das 12 colunas e o texto 5 (ajuste pós-v5, pedido pelo usuário em 2026-12-10). O selo "Vídeo da lição" vira pastilha pequena no canto superior esquerdo, com fundo `--bg-surface-warm`, sem cobrir a arte. Aparece só com `video_id`.
- **Mobile.** Capa em largura total; chips quebram linha; descrição com `line-clamp-3`.
- **CTA "Abrir Kit da Aula".** Vira link com seta em `--brand-accent`, sem preenchimento, com sublinhado no hover e `:focus-visible` explícito. Continua apontando para `/bundle/:id`. "Baixar Tudo (.ZIP)" segue como pill. Sem alteração de contrato, dados ou da §16.2 a §16.5.
- **Fora de escopo:** tema Capycro. O código define só `light`, `dark` e `high-contrast`; a lista de quatro temas da memória do projeto não tem implementação em `tokens.css`. Fica como ressalva.
- **Skills de design:** `/prototype` e `/impeccable` são usados só depois da aprovação desta spec, para o acabamento visual.

### 16.7 Revisão v6 — Página de detalhe `/bundle/:id`

**Motivo:** o usuário enviou quatro screenshots da página de detalhe e pediu refino. Pontos marcados como problema: cabeçalho redundante, aviso de ZIP indisponível com peso excessivo, URLs brutas na descrição e hierarquia dos botões de ação. Decisões aprovadas em 2026-12-10.

- **Escopo.** Só `bundle-detail.component.ts`, seu spec e um helper puro em `bundle-ui.utils.ts`. Vídeo, áudio, infográficos, documentos e resumo não mudam. Sem alteração de contrato, rota ou dados.
- **Cabeçalho em uma linha de meta.** Saem o eyebrow em caixa-alta, o chip "Semana N" e o `<span>` de data. Entra um único texto acima do `h1`: `Semana N · dd de mmm. de aaaa`. Sem semana, mostra só a data. Sem semana e sem data, não mostra nada. Cor `--text-body` em `text-sm`, e não `--text-muted`, por causa da ressalva de contraste AAA no tema Claro (ver ressalvas em §16.6).
- **Aviso de ZIP ausente como nota.** Sem fundo nem borda. Uma linha: "Pacote .ZIP indisponível para este kit. Downloads individuais abaixo ↓". O link aponta para `#recursos-individuais`, com área de toque de 44px e `:focus-visible` explícito.
- **Descrição com links de rótulo curto.** Um helper puro detecta URLs `https?://` e devolve segmentos de texto e de link. Cada link renderiza como `<a target="_blank" rel="noopener noreferrer">` com o domínio sem `www.` e `↗`. O texto continua inteiro. Sem `innerHTML`. Interpolação do Angular escapa o restante.
- **Ações com hierarquia.** Uma linha: "Baixar Tudo (.ZIP)" (`lmd-pill-button` `amber`, `lg`) à esquerda e o compartilhar à direita, em aparência secundária. `lmd-share-bar` ganha um input `compact` (boolean, padrão `false`). Com `compact=true`, os botões viram ícones de 44px com `aria-label` e `title` por canal, sem rótulo visível. Com o padrão, o comportamento atual não muda, e os usos em artigos e em outras páginas não são afetados. Sem `.ZIP`, a linha mostra só o compartilhar.
- **Estados.** Sem mudança em `lmd-state-view`. Loading, erro e 404 continuam iguais.
- **Acessibilidade.** Alvos de toque de 44px nos links e no botão. `:focus-visible` explícito. Ordem de leitura preservada: meta, título, descrição, autor, ações.
- **Testes (AAA).** Helper de URLs: texto sem URL, uma URL, duas URLs, URL no meio do texto e URL com pontuação final. Componente: meta com semana e data, meta só com data, ausência do chip e do eyebrow, nota sem `bg-` nem `border`, link do ZIP com `href`, compartilhar presente, descrição com link `target="_blank"`.
- **Rollback.** Só UI. Reverter o commit basta. Sem migração, sem mudança de API.
- **Fora de escopo.** Ressalva de Capycro (§16.6) e contraste de `--border-strong` no Claro continuam abertos.

## 15. Aplicabilidade de Critérios do `/plan-criticize`

- **RFC 9457 (Problem Details):** não se aplica. Nenhuma rota HTTP é criada ou alterada. Os estados de erro são de UI, tratados por `lmd-state-view`.
- **`deltaTime` / `requestAnimationFrame`:** não se aplica. Não há loop imperativo nesta entrega. O movimento é apenas CSS (`transition`/`opacity`/`transform` no compositor).
- **`prefers-reduced-motion`:** aplicável e coberto em §6 (transições e skeleton sem pulso).
- **ADR:** não exigido. Nenhuma decisão estrutural, dependência nova ou troca de padrão.
