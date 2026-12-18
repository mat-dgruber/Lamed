# Spec de Design v3 — Refinamento da Home Lamed (`/`)

- **Data:** 2026-12-11
- **Status:** rascunho para `/plan-criticize` e aprovação explícita
- **Base:** `docs/ai/specs/2026-12-09-home-ui-design.md` (v2). Esta spec altera apenas o que está listado aqui; o restante da v2 segue válido.
- **Escopo:** imagens do Hero (sem mudança de layout) e refinamento visual/conteúdo das Faixas 2 a 6.

---

## 1. Diagnóstico

- Os arquivos de imagem existem em `frontend/public/assets/`. O "não carregam" não é caminho quebrado. Causas candidatas, a confirmar no navegador na fase de verificação:
  - Capa sem tratamento de erro: se `thumbnail_url` ou o `ytimg` falharem, a imagem fica vazia.
  - Pesos excessivos: `brand/Fundo_Lamed.png` e `brand/Fundo_Lamed-total.png` pesam 2,8 MB cada (2048×1152). Fotos em `team/` vão de 0,16 a 2,4 MB (`matheus-diniz.jpg` é 2786×3715).
- Card **Vídeos** usa `team/matheus-diniz.jpg`, foto pessoal, em vez de imagem do acervo de vídeos.
- Crop e qualidade: a capa usa `aspect-[16/10]` com `object-cover`. Para thumbnails 16:9 do YouTube, isso corta a imagem. Confirmar visualmente.

## 2. Imagens do Hero (layout intacto)

### 2.1 Variantes otimizadas
- Gerar, para cada fundo e foto usados na home, duas variantes WebP: `*-800.webp` e `*-1600.webp`.
- Destino: `frontend/public/assets/brand/optimized/` e `frontend/public/assets/team/optimized/`.
- Originais ficam intactos. Não são removidos nem sobrescritos.
- Foto `matheus-diniz` não entra mais na home (ver 2.3); a variante de equipe para as Faixas 5 e 6 é gerada à parte.
- **Desvio da implementação:** a equipe tem apenas a variante `-320.webp` (avatares de 44 px). As variantes `-800` não foram geradas, porque o uso é só como avatar pequeno.

### 2.2 Capa da Lição em Destaque
- Ordem de fonte: `bundle.thumbnail_url` → `https://i.ytimg.com/vi/{video_id}/hqdefault.jpg` → fallback `brand/optimized/Fundo_Lamed-1600.webp`.
- Estado de falha: `(error)` no `<img>` troca a fonte para o fallback via signal (`coverFailed`), sem loop. Se o fallback também falhar, mantém o bloco com cor `--lamed-wine-800`.
- `width` e `height` fixos (`1600×1000`) para evitar CLS. `fetchpriority="high"` e `decoding="async"` permanecem apenas nesta imagem.
- `srcset` (800w, 1600w) e `sizes="(min-width: 1024px) 50vw, 100vw"` quando a fonte for o fallback WebP.
- Crop: `aspect-[16/10]` com `object-cover` e `object-position: center`. Se a thumbnail do YouTube (16:9) cortar título ou rosto, ajustar `object-position`. Decisão de visual na fase de design.

### 2.3 Portais (Artigos, Vídeos, Abraços)
- **Artigos** e **Abraços**: fundo WebP `*-800.webp` (mobile) e `*-1600.webp` (desktop), com `srcset`. `alt=""` e `aria-hidden` mantidos (decorativo).
- **Vídeos**: thumbnail do vídeo mais recente, usando o dado que a home já carrega. Fonte: `https://i.ytimg.com/vi/{video_id}/hqdefault.jpg`. Fallback: fundo WebP de Artigos. A foto `matheus-diniz.jpg` sai da home.
- Hover: sem zoom na imagem (`no-image-hover`). Feedback só por anel âmbar.

## 3. Faixas 2 a 6 (refinamento com `/design` e `/impeccable`)

Todas as faixas mantêm os guardrails da v2: sem ghost card, raio de 16px abaixo da dobra, um único kicker (`Acervo Lamed`), sem marcadores numerados, e `tabular-nums` nos contadores.

- **Faixa 2 — Kit da Semana** (`home-weekly-kit.component.ts`): hierarquia do CTA âmbar versus o secundário `.ZIP`; chips de recursos com contraste AA; espaçamento do split 6/6.
- **Faixa 3 — Últimos Artigos** (`home-articles.component.ts`): ritmo tipográfico do destaque; separação das duas notas laterais com hairline; tags e data alinhadas.
- **Faixa 4 — Vídeos** (`home-videos.component.ts`): badge `Short`/`Episódio`; lista lateral com divisórias `divide-white/15` sobre o vinho; contraste dos títulos sobre `#7a020f`.
- **Faixas 5 e 6 — Abraços, Apoie e Equipe** (`home-community-apoie.component.ts`): KPIs em grade 2×2 abaixo de 640px e `divide-x` a partir de `sm`; bloco Apoie com CTA primário em largura total no mobile; avatares em WebP com `loading="lazy"`, `width`/`height` fixos.
- **Processo**: `/design` executa o fan-out das skills do grupo (`ui-ux-pro-max`, `frontend-design`, `huashu-design`, `impeccable`, `mobile-design`, `design-review`, `ux-reviewer`, `grill-me-design-system`). Cada proposta é apresentada separadamente antes de a decisão ser tomada. `/impeccable` valida o acabamento final.

## 4. Mudanças fora de escopo

- Nenhuma mudança no layout do Hero (grid, slogan, CTA, selo, posição da capa).
- Nenhuma mudança de contrato de API, schema ou `HomeService`.
- Nenhum novo asset de marca; o card Vídeos usa thumbnail dinâmica.

## 5. Arquivos afetados

- `frontend/src/app/features/home/sections/home-hero.component.ts` (capa, portais, fallback)
- `frontend/src/app/features/home/home-formatters.utils.ts` (ordem de fallback da capa, se necessário)
- `frontend/src/app/features/home/sections/home-weekly-kit.component.ts`
- `frontend/src/app/features/home/sections/home-articles.component.ts`
- `frontend/src/app/features/home/sections/home-videos.component.ts`
- `frontend/src/app/features/home/sections/home-community-apoie.component.ts`
- `frontend/public/assets/brand/optimized/*.webp`, `frontend/public/assets/team/optimized/*.webp` (novos)
- `frontend/src/app/features/home/home.component.spec.ts` (testes de fallback e de falha de imagem)

## 6. Verificação

- Testes: `npm --prefix frontend run test` com cenários de fallback da capa (`thumbnail_url` ausente, `ytimg` com erro, fallback com erro) e do card Vídeos sem vídeos.
- Qualidade: `npm --prefix frontend run typecheck` e `npm --prefix frontend run lint`.
- Visual: capturas em 375, 768, 1280 e 1440 px nos temas `light`, `dark` e `high-contrast`. Confirmar carregamento das imagens e ausência de CLS no navegador.
- Performance: conferir no DevTools o peso transferido da home após a troca (meta: fundos e fotos abaixo de 300 KB cada na variante servida).

## 7. Restrições

- **Contratos:** nenhuma mudança em `GET /api/home/summary`, `HomeService` ou schemas Pydantic. O consumo é só leitura de campos existentes (`thumbnail_url`, `video_id`, `title`, `stats`, `abracos_kpis`).
- **Dependências:** nenhuma dependência nova. Geração de WebP é feita uma vez, offline, com ferramenta local, e os arquivos são commitados.
- **Desempenho (mensurável):** cada variante servida ≤ 300 KB. Imagem da capa como LCP. Sem `scale` em `<img>` no hover.
- **Escopo visual:** layout do Hero não muda (grid, slogan, CTA, selo, posição da capa).

## 8. Casos de borda e invariantes

| Caso | Comportamento esperado |
|---|---|
| `latestBundle` nulo | Capa cai para o fallback WebP; texto "Acompanhe o conteúdo..." |
| `thumbnail_url` 404 ou erro de rede | `(error)` troca para `ytimg`; se falhar, troca para o fallback WebP |
| `ytimg` 404 (vídeo novo sem `hqdefault`) | Mesmo tratamento: troca para o fallback WebP |
| `video_id` com caracteres estranhos | Já coberto por `encodeURIComponent` em `resolveBundleCoverUrl` |
| Fallback WebP também falha | Bloco mantém `--lamed-wine-800`, sem loop de erro (guarda booleana `coverFailed`) |
| Lista de vídeos vazia | Card Vídeos usa o fallback WebP; faixa 4 mostra estado vazio existente |
| Lista de vídeos com 1 item | Vídeo principal ocupa 12 colunas (regra da v2 mantida) |
| SSR | `(error)` só ocorre no cliente. No servidor a fonte inicial é renderizada; a troca ocorre após hidratação |
| Pouco espaço (360 px) | Portais em faixas de 84 px; texto com `min-w-0` e `overflow-wrap: break-word` |
| Imagem lenta | Dimensões fixas evitam CLS; a capa não bloqueia a renderização do texto |

## 9. Segurança e conformidade

- **URL de imagem vinda de dado externo:** `thumbnail_url` vem do backend. `resolveBundleCoverUrl` deve aceitar apenas `https://` ou caminho relativo do próprio domínio; qualquer outro esquema (`http:`, `data:`, `javascript:`) cai para o fallback. Teste unitário cobre esse caso.
- **CSP:** verificar se há política `img-src` que bloqueie `i.ytimg.com`. Se houver, ajustar a política em vez de remover a fonte.
- **Segredos e PII:** nenhum. A home não lê credenciais nem dados pessoais. Foto pessoal removida da home.
- **RFC 9457 (Problem Details):** N/A. Não há mudança de API nem de erros.
- **Zero-Trust no backend:** N/A. Nenhuma rota ou escrita é alterada.
- **ADR:** N/A. Sem mudança estrutural, sem dependência nova e sem troca de persistência. Não há decisão difícil de reverter.
- **Motion:** N/A para `deltaTime`. Não há animação nova. O selo circular existente já respeita `prefers-reduced-motion`.

## 10. Alternativas consideradas

| Abordagem | Descrição | Decisão |
|---|---|---|
| **A — Aprovada (v3)** | WebP em 2 tamanhos commitados, capa com fallback por signal, thumbnail dinâmica no card Vídeos | **Escolhida** |
| **B — Lean** | Só trocar a foto por um fundo existente, sem gerar variantes | Rejeitada: mantém o peso de 2,8 MB e não resolve o LCP |
| **C — Robusta** | Pipeline de build com CDN e otimização automática (ex.: serviço de imagem) | Rejeitada: adiciona infraestrutura e dependência para um problema com 4 arquivos (YAGNI). Revisitar se o acervo de imagens crescer |

## 11. Pre-mortem

- **Falha provável 1:** WebP gerado com qualidade baixa e crop errado. Mitigação: revisão visual nos 3 temas antes do commit.
- **Falha provável 2:** `ytimg` retorna 404 para vídeos recém-publicados. Mitigação: fallback coberto nos casos da seção 8.
- **Falha provável 3:** CSP bloqueia o `ytimg` em produção e a capa cai para o fallback sem aviso. Mitigação: checar a CSP antes da implementação (seção 9).
- **Falha provável 4:** troca de fonte no cliente causa piscada na capa. Mitigação: fallback WebP como fonte inicial quando não há thumbnail, e troca só em erro.

## 12. Rollback

- Reversível com `git revert`, sem mudança de API. Os originais em `public/assets/` permanecem.
- Os WebP são adicionados, não substituídos: removê-los não afeta a versão anterior.

- Reversível com `git revert`, sem mudança de API. Os originais em `public/assets/` permanecem.
