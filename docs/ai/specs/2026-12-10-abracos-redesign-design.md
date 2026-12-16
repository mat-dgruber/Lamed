# Redesign de UI/UX — Tela de Abraços

Data: 2026-12-10
Status: v3 aprovada pelo usuário em 2026-12-10 (`/plan-criticize` risk score 0/100)
Artefato: `docs/ai/specs/` (padrão do harness)
Escopo: `frontend/src/app/features/abracos/`

## 1. Objetivo

Reorganizar a tela de Abraços (Bases Teen) para equilibrar duas metas:

- **Conversão:** o visitante entende o que é um abraço e envia o pedido.
- **Exploração:** o visitante navega por UF e país no mapa e no ranking com clareza.

Mantém a identidade atual (vinho, creme, hero), corrige contraste e simplifica a hierarquia visual.

## 2. Decisões já tomadas

| Tema | Decisão |
|---|---|
| Prioridade | Equilíbrio entre conversão e exploração |
| Formulário "Pedir um Abraço" | `lmd-drawer` de `shared/ui` (reuso), acionado pelo CTA do hero e pelo CTA do ranking |
| Mapa + ranking | Lado a lado no desktop (≥1024px), empilhados abaixo |
| Card "Abraços pelo Mundo" | Faixa compacta de chips abaixo do mapa; vazio vira frase de incentivo |
| Direção visual | Refinar a identidade atual (sem mudança de paleta) |

## 3. Estrutura da página (desktop, de cima para baixo)

1. **Breadcrumb + Hero** (`lmd-sculpt-hero`): CTA primário "Pedir um Abraço" abre o drawer. CTA secundário "Guia de Estudos" com contraste corrigido (texto creme sobre `--bg-sculpt`). Card LGPD (Art. 14) à direita.
2. **KPIs** (`lmd-kpi-abracos`): 4 cards mantidos, número em destaque e rótulo claro. Estado zero com frase de incentivo.
3. **Mapa + ranking** (≥1024px, duas colunas):
   - Esquerda: `lmd-brazil-map` com legenda e tooltip maiores. Abaixo, faixa de chips de países.
   - Direita: busca e filtros (UF, país) no topo, sticky no desktop; contagem de resultados; pódio Top 3; lista de bases.
4. **Drawer "Pedir um Abraço"**: `lmd-drawer` (`shared/ui`), modo `auto` (lateral no desktop, bottom-sheet abaixo de 768px). Aviso LGPD no topo. Mesmos campos de hoje, honeypot oculto. O estado do formulário continua no componente da página, então fechar o drawer não perde o que foi digitado.
5. **Rodapé**: sem mudanças.

Abaixo de 1024px: mapa → chips → filtros → pódio → lista, em coluna única. Drawer ocupa a tela inteira.

## 4. Componentes e estados

**Drawer de pedido (reuso de `shared/ui/drawer`)**
- Usa `lmd-drawer` já existente. Já entrega: foco preso, Esc, retorno de foco, bloqueio de scroll e `prefers-reduced-motion`. Nada novo para foco.
- `closeOnBackdrop` fica `false` enquanto `submitting`, para evitar fechar no meio do envio.
- Validação ao enviar: foco vai ao primeiro campo inválido (lógica da página, a ser adicionada).
- Estados de envio: `idle`, `submitting` (botão desabilitado, `aria-busy`), `success` (protocolo exibido no drawer), `error` (mensagem inline + toast).
- Nenhum componente novo. Nenhum primitivo novo em `shared/ui`.

**Chips de países**
- Grupo de botões com `aria-pressed`, que filtram o ranking.
- Sem países: frase curta com botão "Pedir um abraço" que abre o drawer.

**Mapa (`brazil-map.component.ts`)**
- Cada UF focável (Tab, Enter/Espaço), com `aria-label` do tipo "AP: 3 bases".
- Tooltip em hover e foco. Clique em UF sincroniza ranking e legenda.
- Tiers (0, baixo, médio, alto, destaque) com rótulo textual ou padrão, não só cor.

**Ranking**
- Estados: `loading` (skeleton mantendo o layout), `error` (`lmd-state-view` com "Tentar de novo"), `empty` com filtros (botão "Limpar filtros"), `empty` sem filtros (convite para pedir um abraço), `success`.
- Contagem de resultados em `aria-live="polite"`. Hoje `total` do ranking é `len(items)` depois do `limit` (máx. 100), então não reflete o total real. A contagem anunciada usa `total` só depois que a spec de backend (`2026-12-10-abracos-backend-design.md`, seção 4.3) for entregue; até lá usa `items.length`.

**Reuso:** `lmd-search-bar`, `lmd-select`, `lmd-state-view`, `lmd-notched-card`, `lmd-kpi-abracos`, `lmd-brazil-map`, `lmd-sculpt-hero`. Ajustes visuais apenas.

## 5. Visual, cor e contraste

- **Tipografia:** 3 níveis. Display serifado só no hero e títulos de seção. Números de KPI em peso forte. Corpo e rótulos no sans atual.
- **Cores:** apenas tokens (`--bg-canvas`, `--bg-surface`, `--bg-sculpt`, `--text-muted`, `--brand-action`). Sem hex solto.
- **Contraste:** texto ≥ 4.5:1 (WCAG AA), alvo AAA no texto corrido. Componentes de UI e bordas de foco ≥ 3:1.
- **Superfícies:** bordas hairline e sombra leve só no drawer e no pódio. Cards de KPI sem borda redundante.
- **Temas:** validar nos 4 obrigatórios — Claro, Escuro, Capycro, Alto Contraste. No Alto Contraste, os tiers do mapa seguem distinguíveis sem depender de cor.

## 6. Acessibilidade (WCAG 2.2 AA)

- Teclado completo: mapa, chips, filtros, drawer.
- `:focus-visible` explícito em UFs, chips e CTAs.
- Alvos de toque ≥ 44px no mobile. O select de UF continua como alternativa ao mapa.
- `aria-live="polite"` para contagem do ranking e resultado do envio.
- `prefers-reduced-motion` respeitado em transições do mapa e do drawer.

## 7. Arquivos afetados

| Arquivo | Mudança |
|---|---|
| `features/abracos/abracos-page.component.ts` | Template e estilos do hero, KPIs, layout e rodapé; integração com o drawer |
| `shared/ui/drawer` | Sem mudança (reuso do `lmd-drawer` existente) |
| `features/abracos/brazil-map.component.ts` | Tiers com rótulo, foco e tooltip |
| `features/abracos/abracos.constants.ts` | Só se os tiers mudarem |
| `styles/tokens.css` | Só se faltar token de contraste para o hero |
| `abracos-page.component.spec.ts` | Novos casos (drawer, chips, estados) |
| `brazil-map.component.spec.ts` | Teclado e labels por tier |

Fora do escopo: nav sticky do `app-shell`; backend; contratos de API; mudanças de conteúdo.

## 8. Testes e verificação

- **Unit (Karma/Jasmine):**
  - Drawer abre pelo CTA, fecha com Esc e devolve o foco.
  - Chips filtram o ranking.
  - Estados loading, erro, vazio e sucesso.
  - Mapa: seleção por teclado e labels por tier.
- **Baseline:** rodar a suíte antes e depois; nenhuma regressão.
- **Lint e build:** `make lint` e build do Angular sem erros.
- **Visual:** Playwright nos 4 temas, em desktop (1440px) e mobile (390px).
- **Contraste:** checagem dos pares de cor usados no hero e nos tiers.

## 9. Riscos e pontos em aberto

- **Mapa no mobile:** UFs pequenas (SE, AL, PE) podem ficar difíceis de tocar. Mitigação: select de UF como alternativa, sem depender do mapa.
- **Arquivo grande:** `abracos-page.component.ts` tem template inline extenso. Extrair o template para arquivo separado é opcional e fica fora do escopo por padrão.
- **Fan-out do `/design`:** as skills de design ainda não foram comparadas lado a lado. Pode ser feito antes da implementação se o usuário pedir.
- **Nav sticky sobrepondo conteúdo:** problema do `app-shell`, não desta tela. Tratado em separado.

## 10. Restrições

- **Escopo técnico:** somente frontend Angular. Sem mudança de backend, rotas, DTOs nem contrato de API. O drawer usa o endpoint de pedido já existente.
- **Compatibilidade:** os 4 temas obrigatórios e o layout responsivo (390px, 1024px, 1440px) são requisitos, não opcionais.
- **Performance:** sem bibliotecas novas. Transições apenas em `transform` e `opacity`. Nenhum loop de `requestAnimationFrame`.
- **Prazo:** não declarado. Fatiamento por seção permite entrega incremental (ver seção 12).
- **Conteúdo e LGPD:** textos e aviso de menores permanecem como hoje. Nenhum dado pessoal novo é coletado.

## 11. Resiliência, casos de borda e contrato de erro

**Envio do pedido (drawer)**
- Double-submit: botão desabilitado durante `submitting`, e o envio ignora cliques enquanto o estado está ativo.
- Honeypot preservado. Nenhum campo novo exposto a bots.
- Erros tratados como hoje: 4xx mostra mensagem do campo, 5xx e falha de rede mostram erro genérico com toast. Após erro, o formulário mantém os dados digitados.
- Timeout e retry: o cliente HTTP atual é reutilizado. Retry automático não é adicionado para `POST`, por não ser idempotente.

**Ranking e filtros**
- Mudança de filtro cancela a requisição anterior: o fluxo `rankingTrigger$` já usa `switchMap` (`abracos-page.component.ts:880`). Sem mudança necessária.
- Casos de borda a cobrir nos testes: 0 bases, 1 ou 2 bases (pódio incompleto), UF sem bases, país sem registros, busca sem resultado, payload com `state_code` nulo.

**Contrato de erro (RFC 9457)**
- Não aplicável nesta entrega: nenhuma rota nova ou alterada. Qualquer padronização de erro HTTP fica para uma spec de backend.

**Idempotência**
- Não aplicável: a tela só lê dados e envia um pedido, cujo endpoint já trata duplicidade no backend. Se o endpoint não tiver idempotência, isso vira ponto em aberto (seção 14).

## 12. Rollback e entrega incremental

- **Procedimento:** a mudança é só de frontend e não tem migração. Reverter é um `git revert` dos commits da feature. Nenhum dado é alterado.
- **Entrega em fatias**, cada uma reversível sozinha:
  1. Hero e CTA (contraste e drawer).
  2. Mapa, chips e layout lado a lado.
  3. Ranking (estados e filtros).
  4. Ajustes visuais finais nos 4 temas.
- **Feature flag:** não adicionada. Não é necessária para uma mudança visual sem risco de dados. Ver ponto em aberto (seção 14).

## 13. Animação, motion e WCAG 2.2

- **Sem loops imperativos:** as transições são CSS (`transition`), sem `requestAnimationFrame`. Por isso `deltaTime` não se aplica.
- **Só propriedades de compositor:** `transform` e `opacity`. Nada de animar `top`, `left`, `width` ou `height`.
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` desativa transições de mapa, chips e drawer. O drawer abre sem animação nesse caso.
- **Contraste:** WCAG ≥ 4.5:1 no corpo e ≥ 3:1 em controles, além de APCA `Lc ≥ 75` no corpo e `Lc ≥ 60` em controles e textos grandes.
- **WCAG 2.2:**
  - `2.4.11 Focus Not Obscured`: `scroll-padding` para que foco não fique sob a nav sticky nem sob os filtros sticky.
  - `2.5.7 Dragging`: nenhum gesto de arrasto é usado. O mapa é só clique e teclado.
  - `3.3.8 Accessible Authentication`: não se aplica (sem login), mas o campo de mensagem e os demais aceitam colagem normalmente.

## 14. Pontos em aberto (decidir antes da implementação)

1. **Idempotência do endpoint de pedido:** confirmar se o backend deduplica pedidos repetidos. Se não, avaliar `Idempotency-Key` em outra spec.
2. **Feature flag:** dispensada por padrão. Confirmar se o usuário quer uma flag para liberar o drawer gradualmente.
3. ~~`switchMap` no ranking~~ — resolvido: já existe (`abracos-page.component.ts:880`).
4. **Mapa no mobile:** validar se o select de UF basta como alternativa, ou se é preciso lista textual das UFs.
5. **ADR:** nenhuma decisão estrutural nova (drawer reutilizado, sem primitivo novo). Nenhum ADR necessário.

## 15. Critérios de aceite

- CTA do hero abre o drawer; Esc fecha e o foco volta ao CTA.
- Botão secundário do hero legível em todos os temas (contraste ≥ 4.5:1).
- Mapa e ranking lado a lado em ≥1024px; empilhados abaixo.
- Chips de países filtram o ranking; sem países, frase de incentivo aparece.
- Estados loading, erro, vazio e sucesso funcionam e são anunciados.
- Nenhuma cor fora dos tokens.
- Suíte de testes sem regressão; lint e build limpos.
