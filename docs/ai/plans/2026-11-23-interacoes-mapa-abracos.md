# Plano: Interações do mapa de Abraços

## Restrições, segurança e casos de borda
- Escopo somente client-side em `/abracos`; sem I/O, endpoints, autenticação, credenciais, PII nova ou mudança de contrato. Portanto RFC 9457, autorização/tenant, timeout/retry, rate limit, idempotência de API e circuit breaker não se aplicam.
- Entradas do gesto são eventos do navegador; filtrar estado apenas por UFs já presentes em `top_bases`. Não inferir contagens ou bases ausentes.
- Invariantes de gesto/câmera: escala sempre em [1, 2,6]; offsets limitados ou centralizados por eixo; drag com delta total desde pointerdown e clamp em cada move; pointercancel/lost capture inesperado encerra sem seleção; click suprimido uma vez somente para mesmo pointerId; touch vertical não intercepta scroll. Se outro `pointerdown` ocorrer durante gesto ativo, ignorar o novo ponteiro até o ativo terminar. Mudança de tamanho/viewport deve ser observada via `ResizeObserver`; recalcular dimensões e aplicar clamp/centramento aos offsets atuais sem alterar escala ou seleção.

- Lista vazia após filtro deve manter a ação de limpar; limpar restaura exatamente `top_bases`; reset da câmera não afeta seleção. Ausência de contagem equivale a zero.
- Sem concorrência compartilhada ou escrita persistente; gestos concorrentes não podem substituir estado ativo de outro `pointerId` nem consumir sua supressão de click.

## Objetivo e escopo
Implementar a spec aprovada em `docs/ai/specs/2026-11-23-interacoes-mapa-abracos.md`: tooltip e seleção acessível de UF, filtro local do `top_bases`, zoom e pan acessível por ponteiro/controles. Preservar os 27 paths atuais, dados, API, serviços e dependências. Não incluir itens fora da spec.

## Contexto do código
- `MapaBrasilComponent` já contém os 27 paths e emite `ufSelected`; o SVG/HTML já oferece click e teclado. Não há câmera atualmente.
- `Abbracos` recebe `uf_counts` e passa `top_bases` diretamente a `PodioComponent`; filtro deve permanecer nesse componente pai.
- Layout mapa/pódio responsivo, foco, reduced-motion, forced-colors e tabela acessível já existem; estender sem regressão.

## Decisão e alternativas
- **Escolhida — câmera e eventos no componente existente:** manter estado de escala/offsets e gestos em `MapaBrasilComponent`, seleção/filtro no pai. Reutiliza estrutura e evita dependência ou novo componente.
- **Lean:** tooltip/seleção/filtro sem zoom/pan; não atende exploração ampliada prevista.
- **Biblioteca de mapas:** substituição/dependência desnecessária e risco à geometria existente.

## Sequência de implementação

### 1. Mapa: estado e câmera
**Arquivos:** `frontend/src/app/componentes/abracos/mapa-brasil/mapa-brasil.component.ts`, `frontend/src/app/componentes/abracos/mapa-brasil/mapa-brasil.component.html`, `frontend/src/app/componentes/abracos/mapa-brasil/mapa-brasil.component.scss`.
- Adicionar nomes oficiais locais das UFs para acessibilidade/tooltip; manter os paths `UFS` intactos.
- Criar viewport relativa com overflow oculto; medir dimensões CSS do SVG e viewport para calcular centramento e bounds por eixo.
- Implementar zoom de 1×–2,6× em passos de 0,2×, ancorado no ponto definido pela spec; controles ancoram no centro, reset centraliza em 1×; normalizar `wheel` e prevenir default apenas quando a escala muda.
- Aplicar transform `translate(offsetX, offsetY) scale(scale)` com origem 0 0. Controles ficam fora da viewport.
- Implementar pan direcional de 40 CSS px, enabled/disabled por escala e bounds; controles não iniciam drag.
- Implementar estado de gesto por `pointerId`/`pointerType`, pointer capture, limiar de 6 CSS px, cálculo por delta total desde `pointerdown`, clamp em cada movimento, seleção só em gesto abaixo do limiar e cancelamento sem seleção. Mouse/pen movem ambos os eixos; touch usa `touch-action: pan-y`, só move horizontalmente quando dominante, sem interceptar scroll vertical.
- Garantir supressão de click pós-drag apenas para mesmo ponteiro, consumida uma vez e descartada no próximo `pointerdown`; ignorar perda esperada de capture após `pointerup`.
- Implementar estado de gesto único: enquanto houver ponteiro ativo, ignorar `pointerdown` de outro `pointerId` até o gesto ativo terminar; capturar e liberar capture de forma correspondente. Estado de hover/foco pode continuar independente do gesto.
- Observar viewport e SVG com `ResizeObserver`; após resize, medir novamente, preservar escala, aplicar clamp/centramento aos offsets atuais e manter seleção. Se resize ocorrer durante gesto ativo, cancelar esse gesto sem seleção nem supressão de click, liberar pointer capture se ainda pertencente ao gesto e descartar a posição inicial capturada; gestos seguintes usam as dimensões atualizadas. Testar resize que force clamp, centralização por eixo e resize durante gesto ativo.
- Renderizar tooltip visível em hover/foco junto ao mapa, com `role="status"` e `aria-live="polite"`; cada path referencia o tooltip ativo por `aria-describedby`. Manter conteúdo enquanto houver foco, esconder quando sair hover e não houver foco. Testar conteúdo acessível em foco e remoção após blur/pointerleave.
- Hover/foco expõe nome completo, sigla e contagem (fallback zero), sem acoplar tooltip à seleção. Preservar foco visível, forced-colors e desativar transições de câmera em reduced motion.

### 2. Testes do mapa
**Arquivo:** `frontend/src/app/componentes/abracos/mapa-brasil/mapa-brasil.component.spec.ts`.
- Cobrir tooltip visível e acessível (`role="status"`, `aria-live="polite"`, `aria-describedby`), conteúdo em hover/foco, persistência até blur e remoção após pointerleave sem foco; click/Enter/Espaço, bounds de zoom e âncora, wheel, reset sem limpar seleção, controles direcionais e `disabled` por limites.
- Exercitar click vs drag no limiar, sequência de `pointermove` com reversão e clamp sem deriva, segundo `pointerdown` ignorado durante gesto ativo, pointerId, descarte de supressão órfã, pointer capture normal/inesperado/cancelado e regras de mouse/pen/touch.
- Simular mudanças de tamanho do viewport/SVG observadas por `ResizeObserver`; verificar novo clamp em resize que reduz viewport e centralização por eixo quando mapa fica menor, preservando escala e seleção.
- Confirmar 27 paths e tabela de dados existentes continuam presentes.

### 3. Filtro e integração com pódio
**Arquivos:** `frontend/src/app/componentes/abracos/abracos.ts`, `frontend/src/app/componentes/abracos/abracos.html`, `frontend/src/app/componentes/abracos/abracos.spec.ts`.
- Manter a UF selecionada no pai, associar o output do mapa e derivar lista exibida filtrando apenas `summary().top_bases` por igualdade de `TeenBase.uf`.
- Exibir “Limpar filtro” enquanto há seleção, incluindo resultado vazio; limpar restaura exatamente `top_bases` original e não altera câmera. Pódio recebe lista filtrada ou original, sem mudar ordenação/animação.
- Testar seleção com correspondências, UF sem correspondências e restauração idêntica da lista completa.

## Verificação e critérios de aceite
1. Rodar `npm --prefix frontend test` e `npm --prefix frontend run build`.
2. Abrir `/abracos` em runtime e observar hover/foco, seleção/limpeza, zoom por botões/roda/reset, drag, limites e pan direcional; console sem erros novos.
3. Validar teclado/toque, foco visível, forced-colors e prefers-reduced-motion.
4. Confirmar geometrias inalteradas e que loading/erro/vazio/sucesso existentes não mudaram.

## Riscos, reversão e limites
- Risco central: click confundido com drag ou filtro não restaurar a lista; coberto por testes de gesto e integração.
- Alterações ficam isoladas aos sete arquivos acima; reversão limita-se às mudanças desta implementação, preservando modificações preexistentes.
- Sem I/O, endpoints, persistência, alteração de backend, API ou dependências; controles de resiliência HTTP e ADR não se aplicam.
