# Spec de Design v4 — Linguagem orgânica nas faixas 2 a 6 da Home (`/`)

- **Data:** 2026-12-11
- **Status:** rascunho para `/plan-criticize` e aprovação explícita
- **Base:** `docs/ai/specs/2026-12-11-home-ui-v3-design.md` (v3). Esta spec é um delta: altera só o que está listado aqui. O restante da v3 e da v2 segue válido.
- **Escopo:** forma visual das faixas 2 a 6 (intensidade moderada) e espaçamento entre faixas. Hero, contratos de API e lógica de dados não mudam.

---

## 1. Decisões já tomadas

- Intensidade **moderada**: a linguagem orgânica entra só em mídia (capas, thumbnails, mapa do Brasil). Cards de texto, chips, botões e KPIs seguem com raio de 16 px.
- Sem divisores em onda entre faixas e sem formas decorativas de fundo (ficaram para uma eventual "intensidade forte").
- Avatares da equipe continuam circulares.

## 2. Exceção ao guardrail da v2

A v2 fixa raio de 16 px nos componentes abaixo da dobra. Esta v4 abre **uma exceção documentada**: mídias (`<img>` de capa e thumbnail, e o mapa decorativo) podem ter raio assimétrico ou máscara em arco. Nenhum componente de texto ou controle muda.

## 3. Diagnóstico (prints de 2026-12-11)

- Faixa 2 e 3: o título "Últimos Artigos" encosta no card do Kit (~8 px). Falta respiro entre faixas.
- Faixa 2: CTA âmbar e `.ZIP` com peso visual parecido.
- Faixa 3: capa do destaque é retangular, sem assinatura visual própria.
- Faixa 4: thumbnails retangulares idênticas entre o destaque e as miniaturas.
- Faixa 5: mapa decorativo só aparece no hero; na faixa 5 há apenas KPIs.
- Faixa 6: Apoie e Equipe estão corretos; não há mudança estrutural.

## 4. Desenho por faixa

### 4.1 Faixa 2 — Kit da Semana (`home-weekly-kit.component.ts`)
- **Capa** com máscara em arco: `border-radius: 999px 999px 16px 16px` (topo em arco, base em 16 px). Aplicada só na capa, não no card.
- **Hierarquia do CTA:** "Abrir Kit Completo" é primário (âmbar, `--brand-action`). O `.ZIP` vira secundário (contorno, `--border-strong`).
- **Chips de recurso:** texto em `--text-body` sobre fundo `--bg-surface-warm`, contraste ≥ 4,5:1.
- **Espaçamento:** `pt-16` (64 px) entre o card do Kit e o título de "Últimos Artigos" no mobile; `pt-24` (96 px) a partir de `lg`.
- **Split 6/6** mantido; a capa ocupa a coluna direita.

### 4.2 Faixa 3 — Últimos Artigos (`home-articles.component.ts`)
- **Capa do destaque** com cantos assimétricos: `border-radius: 24px 4px 24px 4px` (superior esquerdo e inferior direito em 24 px).
- **Notas laterais:** hairline `border-t` entre elas, não bordas laterais coloridas.
- **Tag e data:** alinhadas na mesma linha de base (`items-baseline`).
- Capas das notas laterais (se houver) seguem a mesma regra, em escala menor.

### 4.3 Faixa 4 — Vídeos & Shorts (`home-videos.component.ts`)
- **Thumbnails** com cantos assimétricos alternados: destaque em `24px 4px 24px 4px`; laterais em `4px 24px 4px 24px`.
- **Badge** `Short`/`Episódio` e lista lateral com `divide-white/15` sobre `#7a020f`.
- **Contraste:** títulos em `--text-on-sculpt` sobre o vinho, ≥ 4,5:1.
- **Sem hover com zoom na imagem.** Feedback só por anel âmbar no link (regra `no-image-hover`).

### 4.4 Faixa 5 — Mapa de Abraços (`home-community-apoie.component.ts`)
- **Mapa decorativo** (`BRAZIL_STATES` + `BRAZIL_MAP_VIEWBOX`) como forma de fundo do bloco, `opacity-30`, `aria-hidden`.
- **KPIs** em grade 2×2 abaixo de 640 px e `divide-x` a partir de `sm`.
- `tabular-nums` nos contadores.
- Mapa não é interativo nesta faixa (o `lmd-brazil-map` continua restrito à página `/abracos`).

### 4.5 Faixa 6 — Apoie + Equipe (`home-community-apoie.component.ts`)
- **Card Apoie:** raio 16 px. CTA primário "Apoiar o Ministério" em largura total no mobile.
- **Avatares:** circulares, `width`/`height` fixos (44 px), `loading="lazy"`, variante `-320.webp`.
- Sem mudança estrutural.

## 5. Espaçamento entre faixas (regra geral)

- Entre faixas: `space-y-16` no mobile e `space-y-24` a partir de `lg`. A mesma escala do hero.
- Nenhuma faixa usa margem negativa para encostar na anterior.

## 5.1 Restrições

- **Layout e performance:** nenhuma imagem nova. As máscaras são CSS e não aumentam o peso da home.
- **Contraste e tema:** valem para `light`, `dark` e `high-contrast`. A forma não pode depender de cor para ser percebida.
- **Compatibilidade:** `border-radius` assimétrico e máscara em arco com suporte em todos os navegadores da faixa A da plataforma web (sem fallback).
- **Prazo:** sem data de entrega. A implementação só começa após aprovação explícita desta spec.
- **Dependências:** nenhuma nova.

## 6. Mudanças fora de escopo

- Nenhuma mudança no Hero (grid, slogan, CTA, selo, capa).
- Nenhuma mudança de contrato de API, schema ou `HomeService`.
- Nenhuma nova dependência. Nenhum novo asset: as formas são CSS (`border-radius`) e o mapa já existe em `abracos.constants.ts`.
- Nenhuma forma orgânica em texto, controle ou card de conteúdo.

## 7. Arquivos afetados

- `frontend/src/app/features/home/sections/home-weekly-kit.component.ts`
- `frontend/src/app/features/home/sections/home-articles.component.ts`
- `frontend/src/app/features/home/sections/home-videos.component.ts`
- `frontend/src/app/features/home/sections/home-community-apoie.component.ts`
- `frontend/src/app/features/home/home.component.ts` (só espaçamento entre faixas, se necessário)
- `frontend/src/app/features/home/home.component.spec.ts` (testes de classe/atributo das formas e do espaçamento)

## 8. Casos de borda

| Caso | Comportamento esperado |
|---|---|
| `latestBundle` nulo | Capa usa o fallback WebP com a mesma máscara em arco |
| Capa do artigo ausente | Fallback WebP com cantos assimétricos (mesma regra do destaque) |
| Lista de vídeos com 1 item | Destaque ocupa 12 colunas; sem miniaturas laterais, sem alternância |
| Lista de vídeos vazia | Estado vazio existente da faixa 4 |
| 360 px | Máscara em arco reduzida (`border-radius` em `px`, não em `%`) para não cortar texto sobreposto |
| Tema alto contraste | Bordas de máscara não dependem de cor; contorno de 1 px em `--border-strong` quando a forma recorta o fundo |
| `prefers-reduced-motion` | Sem transições novas. Hover só altera cor de borda |

## 9. Acessibilidade e conformidade

- **Contraste:** texto ≥ 4,5:1; texto grande ≥ 3:1 (WCAG 2.2 AA). Verificar chips, badges e títulos sobre o vinho.
- **Foco:** `:focus-visible` explícito nos links e botões das faixas.
- **Decorativo:** mapa e máscaras com `aria-hidden="true"`; imagens com `alt=""`.
- **Motion:** nenhuma animação nova. `prefers-reduced-motion` respeitado.
- **Segurança:** nenhuma URL nova. Thumbnails continuam passando pela guarda `isSafeImageUrl` da v3.
- **RFC 9457 / Zero-Trust / ADR:** N/A. Sem mudança de API, persistência ou dependência.

## 10. Alternativas consideradas

| Abordagem | Descrição | Decisão |
|---|---|---|
| **A — Moderada (aprovada)** | Forma orgânica só em mídia; cards e controles em 16 px | **Escolhida** |
| **B — Forte** | Cards orgânicos, divisores em onda e formas de fundo | Rejeitada: sai do padrão de `notched-card` e `sculpt-hero` e aumenta risco de contraste |
| **C — Só divisores** | Mantém mídia e cards; muda só transições entre faixas | Rejeitada: pouco visível para o objetivo de "mais orgânico" |

## 11. Pre-mortem

- **Falha provável 1:** máscara em arco corta título ou texto sobreposto em 360 px. Mitigação: máscara só na mídia, sem texto sobreposto; teste visual em 360 px.
- **Falha provável 2:** cantos assimétricos parecem erro de renderização em thumbnails de crop 16:9. Mitigação: revisão visual nos 3 temas antes do commit.
- **Falha provável 3:** a exceção ao guardrail 16 px vira precedente para cards. Mitigação: registrar a exceção na spec v4 e na checklist de design.
- **Falha provável 4:** espaçamento de 96 px quebra a dobra em telas médias. Mitigação: `pt-24` só a partir de `lg`.

## 12. Rollback

- Reversível com `git revert` nos quatro componentes de seção. Sem mudança de API, schema ou assets.
- Sem migração de dados.

## 13. Verificação

- **Testes:** `npx vitest run src/app/features/home` com os casos de classe e atributo das formas e do espaçamento.
- **Qualidade:** `npm run typecheck`, `npx eslint src/app/features/home` e `npx ng build` (valida templates).
- **Visual:** capturas em 375, 768, 1280 e 1440 px nos temas `light`, `dark` e `high-contrast`.
- **Contraste:** medição de chips, badges e títulos sobre `#7a020f`.
- **Backend:** sem mudança. Rodar `uv run pytest tests/unit/test_wave1a_home.py` só se algum contrato for tocado (não previsto).
