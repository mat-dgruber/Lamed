# Redesign visual da página /videos — Spec de design

- **Data:** 2026-12-10
- **Status:** Rascunho aguardando aprovação
- **Escopo:** `frontend/src/app/features/videos/videos-page.component.ts` e seu spec
- **Fora de escopo:** dados (lista de trimestres vazia, contador "Playlists —", rótulo duplicado do seletor), backend e mudanças de API

## 1. Contexto

A página `/videos` (Vídeos & Shorts — @Lamed148) tem um hero vermelho de ~500px que repete a contagem de vídeos, um card lateral "Acervo YouTube" e cards de aula e Shorts com elementos redundantes (eyebrow "AULA", ícone de seta). O cabeçalho não segue o padrão visual de `article-list` e `bundle-list`, que usam `h1` serif extrabold, eyebrow em caixa alta na cor de marca e `lmd-search-bar`.

## 2. Objetivo

Aproximar a página de /videos da linguagem visual de artigos e kits, com hierarquia mais clara, cabeçalho mais enxuto e cards mais limpos, mantendo todo o comportamento funcional atual.

## 3. Decisões de design

### 3.1 Cabeçalho (direção C — editorial + barra sticky)

- Breadcrumb mantido.
- Bloco editorial sem faixa vermelha:
  - Eyebrow "Canal oficial · @Lamed148" em caixa alta, cor `--brand-accent`.
  - `h1` "Vídeos & Shorts" em serif extrabold, com `text-wrap: balance`.
  - Subtítulo curto.
  - CTAs "Inscrever-se no @Lamed148" e "Clube de Membros" em linha.
  - Linha de métricas em texto: "N vídeos · M trimestres". Não há card lateral.
- Barra sticky com `lmd-search-bar`, `lmd-select` de trimestre e abas Aulas / Shorts. Fica fixa ao rolar, com `top` igual à altura do header global.

### 3.2 Grade de Aulas

- Destaque editorial: o vídeo mais recente aparece em card largo acima da grade. Só na aba Aulas, na página 1, sem filtro de busca ou trimestre.
- Demais aulas em card compacto: thumbnail 16:9 em cima, título serif, 3 colunas em `lg`, 2 em `md`, 1 no mobile.
- Todos os cards de aula (destaque e compacto) usam o mesmo markup de `lmd-article-card` (artigos) e `lmd-bundle-card` (kits): canto recortado por `border-shape: polygon` com fallback progressivo, botão de seta no canto superior direito, eyebrow, título serif e rodapé com borda superior. O `lmd-notched-card` deixa de ser usado nesta página.
- Eyebrow "Aula · {trimestre}" mantido quando houver trimestre.
- Badge "Slides & PDFs" e data de publicação mantidos.

### 3.3 Grade de Shorts

- Grade vertical: 4 colunas em `lg`, 2 em `sm`, 1 no mobile.
- Todos os reels com proporção 9:16 uniforme, na largura total da coluna, com cards de mesma altura (sem `max-w` que deixe thumbnails estreitas e alturas desiguais).
- Mesmo markup de card de aula (canto recortado, título serif, botão de seta no canto), com eyebrow "Short · {trimestre}" quando houver trimestre.
- Sem carrossel e sem mudança de número de colunas.

### 3.4 Sem mudança

- Paginação por cursor, `lmd-state-view` (loading, vazio, erro), modal de reprodução, JSON-LD e SEO.
- `data-testid` `videos-grid-aulas` e `videos-grid-shorts`.
- `aria-label` dos botões de reprodução.
- Footer global.

## 4. Componentes e tokens

- Reaproveitar `lmd-search-bar`, `lmd-select`, `lmd-tabs`, `lmd-pagination` e `lmd-state-view`.
- Cards de vídeo: estilos locais no próprio componente, espelhando `.lmd-article-card` e `.lmd-article-card-action` de `article-list.component.ts`. Sem novo componente compartilhado e sem `lmd-notched-card`. Se o padrão precisar ser compartilhado por mais de uma página, registrar ADR antes de extrair.
- Cores, tipografia e espaçamento apenas via tokens (`--brand-accent`, `--text-primary`, `--bg-surface`, `--border-subtle` etc.). Proibido cor arbitrária ou estilo inline.
- Funcionar nos 4 temas: Claro, Escuro, Capycro e Alto Contraste.

## 5. Acessibilidade

- WCAG 2.2 AA, com contraste do texto no destaque editorial verificado nos 4 temas.
- `:focus-visible` explícito em todos os controles, incluindo a barra sticky.
- Alvos de toque de 44px.
- Animações de hover respeitam `prefers-reduced-motion`.
- A barra sticky não cobre o elemento focado durante navegação por teclado (usar `scroll-margin-top` ou `scroll-padding-top` conforme necessário).

## 6. Riscos e pontos de atenção

- **Sticky sobre o header global:** o header também é sticky. O `top` da barra precisa refletir a altura real do header em todas as larguras.
- **Destaque e paginação:** o destaque só aparece na página 1 sem filtros. Trocar de página ou filtrar remove o destaque e a grade volta ao modo compacto.
- **Dados:** enquanto a lista de trimestres estiver vazia, o seletor só terá "Todos os trimestres" e o resumo mostrará "—". Isso não bloqueia o redesign, mas é visível no resultado final.

## 7. Testes e critérios de aceite

- **Unitários** (`videos-page.component.spec.ts`, padrão AAA):
  - Destaque aparece só na aba Aulas, página 1, sem filtro. Com filtro ou troca de página, a grade volta a ser compacta.
  - Grade de Shorts usa 4 colunas em `lg`, e os `data-testid` continuam presentes.
  - Estados de loading, vazio e erro seguem funcionando.
  - Troca de aba, filtro de trimestre, busca e paginação não regridem.
- **Gates:**
  - `npx ngc -p tsconfig.app.json --noEmit`.
  - `npx eslint` nos arquivos alterados.
  - `npx vitest run src/app/features/videos`.
- **Verificação visual:** capturas desktop e mobile nos 4 temas, com revisão de contraste e foco.
- **Critério de aceite:** nenhuma regressão nos testes existentes da feature, cabeçalho e cards alinhados ao padrão de artigos e kits, e sem cor fora de token.

## 8. Fora de escopo

- Correção de dados de trimestre e de playlists.
- Mudança na API ou no `VideoService`.
- Novas abas, filtros ou formas de ordenação.
- Carrossel de Shorts.

## 9. Restrições

- Mudança apenas de frontend (template, estilos e o componente `videos-page`). Sem alteração de contrato HTTP, backend, schema ou Firestore.
- Sem novas dependências: usar apenas Angular, Tailwind e os componentes e tokens já existentes.
- Nenhuma decisão estrutural nova, portanto sem ADR. Se surgir necessidade de novo componente compartilhado, registrar ADR antes.
- Animações limitadas a `transition` de hover/foco em `transform` e `opacity`, com fallback sem movimento sob `prefers-reduced-motion`.

## 10. Rollback

- Mudança concentrada em um componente e seu spec. Rollback por `git revert` do(s) commit(s) de implementação, sem migração de dados e sem impacto em outras rotas.
- Commits atômicos por etapa (cabeçalho, grade de aulas, grade de Shorts, testes), para reverter parcialmente se necessário.
- Verificação pós-deploy: smoke da rota `/videos` nos dois modos (Aulas e Shorts) e nos 4 temas.
