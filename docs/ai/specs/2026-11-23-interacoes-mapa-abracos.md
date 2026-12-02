# Interações do mapa de Abraços

## Objetivo
Adicionar exploração interativa aos 27 paths SVG estaduais já existentes em `/abracos`, preservando a geometria atual, que representa as UFs em uma composição estilizada com contiguidade visual; não declarar precisão geodésica, projeção cartográfica nem fonte externa não documentada. O mapa explora os dados de abraços por UF; não introduz geolocalização de bases nem dados novos.

## Direção visual
- Manter mapa à esquerda e ranking à direita em telas largas; empilhar em telas estreitas.
- Manter paleta, tipografia, superfícies e tokens Lamed.
- Hover/foco realça UF sem depender apenas de cor. Controles ficam junto ao título, fora da área dos estados.
- Respeitar `prefers-reduced-motion`; transições somente em propriedades visuais leves.

## Interações e fluxo
1. Hover/foco em UF realça o path e mostra tooltip com nome completo, sigla e contagem (zero quando ausente). O nome completo vem de uma constante local imutável, verificada contra a tabela oficial de Unidades da Federação do IBGE; não vem do payload. Cada path referencia o tooltip ativo com `aria-describedby`; o tooltip usa `role="status"` e `aria-live="polite"`. Foco mantém o tooltip até blur; `pointerleave` remove hover, mas mantém o tooltip se houver foco e nunca apaga seleção. Testar conteúdo e atributos em foco, persistência até blur e remoção após `pointerleave` sem foco.
2. Clique, Enter ou Espaço seleciona UF e filtra ranking. Enquanto houver UF selecionada, exibir ação “Limpar filtro”, haja resultados ou não; acioná-la limpa a UF selecionada e restaura toda a lista originalmente fornecida em `top_bases`.
3. Zoom de 1x a 2,6x via `+`/`−`, em passos de 0,2x, reset e roda. A viewport é o content box de um contêiner `position: relative; overflow: hidden`, medido por `clientWidth`/`clientHeight` (CSS px); controles ficam fora. O SVG fica posicionado em `(0,0)` da viewport, mede em zoom 1 as dimensões CSS efetivas `svg.clientWidth`/`svg.clientHeight` preservando `viewBox` e aspect ratio, e recebe transformação `translate(offsetX, offsetY) scale(scale)` com `transform-origin: 0 0`. `offsetX/Y` são CSS px relativos à origem da viewport. O tamanho visual é `scaledMapWidth/Height = svg.clientWidth/Height × scale`; em cada eixo, limites de offset são `[viewportSize - scaledMapSize, 0]` se mapa escalado ≥ viewport, senão usar o único offset central `(viewportSize - scaledMapSize) / 2`. Offset inicial usa esse centramento na escala atual. Para zoom ancorado, converter o ponto do ponteiro relativo à origem da viewport para coordenada SVG local `(pointerPosition - offset) / scale`; após atualizar a escala, calcular novo offset `pointerPosition - localPoint × newScale`, então aplicar os limites/centramento. Botões +/− ancoram no centro da viewport; reset retorna escala 1 e offsets centralizados. `wheel` normaliza `deltaMode`, aplica um passo de 0,2x conforme sinal de `deltaY` e chama `preventDefault()` somente se a escala efetivamente mudar.
4. Pan por arraste começa quando o deslocamento desde `pointerdown` atinge 6 CSS px. Abaixo de 6 px, `pointerup` mantém comportamento de clique; ao atingir o limiar, o gesto não seleciona UF e, se escala > 1, move a câmera. Em 1x, arraste não move a câmera, mas deslocamento ≥ 6 px continua sendo gesto de arraste e não seleciona UF. Classificar pelo `PointerEvent.pointerType`: `mouse` e `pen` seguem pan nos dois eixos; `touch` segue `touch-action: pan-y`, dono do gesto vertical permanece com o navegador, e somente deslocamento horizontal dominante (|dx| ≥ 6 CSS px e |dx| > |dy|) pode mover o mapa horizontalmente se escala > 1. Para cada `pointermove` de um drag ativo, calcular o deslocamento total `dx = currentX - startX` e `dy = currentY - startY` em CSS px desde o `pointerdown`; obter os offsets candidatos somando esse delta aos offsets capturados no `pointerdown`, sem acumular deltas entre eventos. Aplicar clamp/centramento aos offsets candidatos em cada `pointermove` antes de atualizar a câmera. Em toque, usar `startOffsetX + dx` no eixo horizontal e manter `startOffsetY` no valor capturado, com clamp por evento; movimento vertical não move a câmera. Após `pointerup` de um drag, armar supressão para o evento `click` subsequente apenas se ele tiver o mesmo `pointerId`; o handler consome a supressão uma única vez. Clicks de teclado (`detail === 0`) e de outros ponteiros nunca são suprimidos. Desarmar a supressão no início do próximo `pointerdown`, caso o click esperado não tenha ocorrido. `pointercancel` quando o navegador assume o scroll vertical encerra o gesto sem seleção nem `preventDefault()` do scroll. Pan vertical por toque é feito pelos botões direcionais. Toque cancelado pelo navegador termina sem seleção.
5. Oferecer botões direcionais como alternativa ao arraste, operáveis por teclado e toque: cada ativação solicita deslocamento de 40 CSS px no eixo indicado. Pan por qualquer meio (arraste ou botões direcionais) só é permitido quando `scale > 1`; em 1x, desabilitar todos os botões direcionais e não alterar offsets por arraste. Com escala > 1, para offset `x`/`y`, restringir a câmera aos intervalos `[viewportWidth - scaledMapWidth, 0]` e `[viewportHeight - scaledMapHeight, 0]`, respectivamente. Se a dimensão escalada do mapa for menor que a viewport naquele eixo, centralizar no eixo (offset `(viewportSize - scaledMapSize) / 2`) e desabilitar ambos os botões correspondentes. Caso contrário, limitar o offset a esse intervalo e desabilitar a direção quando estiver no extremo respectivo; direção para esquerda/cima move offset em direção a zero e direita/baixo move em direção ao limite mínimo. O deslocamento nunca ultrapassa os limites. Controles não iniciam arraste.
6. Usar pointer capture enquanto houver gesto ativo. Enquanto um `pointerId` mantiver gesto ativo, ignorar `pointerdown` de outro `pointerId`; o novo ponteiro não substitui nem encerra o estado ativo. `pointerup` é a única conclusão normal e encerra o estado ativo antes de liberar capture; o `lostpointercapture` esperado após essa liberação é ignorado e não cancela seleção. `pointercancel` ou `lostpointercapture` inesperado enquanto o gesto ainda está ativo cancela sem seleção e sem armar supressão de click.
7. Observar a viewport e o SVG por `ResizeObserver`. Após resize, medir novamente dimensões CSS, preservar escala e seleção e aplicar clamp/centramento aos offsets atuais; não reiniciar a câmera nem alterar a seleção. Se resize ocorrer durante gesto ativo, cancelar esse gesto sem seleção nem supressão de click, liberar pointer capture se ainda pertencente ao gesto e descartar a posição inicial capturada; gestos seguintes usam as dimensões atualizadas. Cobrir resize que force clamp e resize em que o mapa fique menor que a viewport, verificando centralização por eixo, além de resize durante gesto ativo.
8. Reset restaura escala/posição iniciais, sem limpar a UF selecionada; limpar filtro não muda câmera.

## Dados e responsabilidades
- `MapaBrasilComponent` mantém paths SVG, estados visuais e câmera; emite a UF selecionada ao pai.
- `Abbracos` mantém seleção e filtra localmente somente `summary().top_bases`, por igualdade entre `TeenBase.uf` e UF selecionada. Não afirmar que o ranking contém todas as bases cadastradas.
- `PodioComponent` recebe a lista filtrada ou original e preserva ordenação/animação atuais.
- UF sem correspondências em `top_bases` mostra ranking vazio com ação acessível para limpar.
- Contagens vêm apenas de `uf_counts`; não inferir dados.

## Acessibilidade e estados
- UFs mantêm foco por teclado, nomes acessíveis e seleção por Enter/Espaço.
- Botões de zoom/pan têm `aria-label`, foco visível, alvos operáveis por toque e `disabled` nos limites.
- Tooltip visível oferece o mesmo conteúdo em hover/foco; cada path aponta para o tooltip ativo via `aria-describedby`, e o tooltip usa `role="status"` e `aria-live="polite"`. Foco mantém o tooltip após `pointerleave`; sem foco, `pointerleave` o remove. Testar semântica, conteúdo, persistência e remoção.
- Mostrar zoom atual e disponibilizar reset.
- Respeitar `forced-colors`; desativar transições de câmera em `prefers-reduced-motion: reduce`.

## Escopo fora
Não copiar painel de status de filiais, pontos de unidades, métricas operacionais ou estilização Tailwind do Gertec. Não adicionar bibliotecas, endpoints, persistência ou mudanças de backend.

## Decisões, restrições e alternativas
- Zoom/pan escolhidos para permitir exploração dos estados e alvos SVG pequenos sem trocar a interação de seleção; controles direcionais preservam pan acessível sem drag. A alternativa lean não permite ampliar áreas pequenas nem navegar pela visualização ampliada.
- Escopo restrito à UI de `/abracos`; sem I/O novo, persistência, autenticação, credenciais ou dados pessoais. Timeout/retry, rate limit, idempotência e RFC 9457 não se aplicam; não há API/HTTP novo.
- Sem dependências novas; reutilizar SVG, Angular, inputs/outputs e tokens existentes.
- Alternativas:
  - **A — interação completa (escolhida):** hover/foco, seleção e filtro local, zoom, pan por arraste e botões direcionais acessíveis.
  - **B — lean:** hover/foco e seleção/filtro sem zoom/pan; não atende exploração ampliada das áreas pequenas.
  - **C — biblioteca de mapas:** nova dependência e substituição desnecessária do SVG.
- Uma câmera SVG e estado de UF selecionada no pai. Sem seleção, ranking permanece `top_bases` original; UF sem correspondências mantém estado vazio e ação de limpar.

## Casos de borda e reversão
- Contagem ausente equivale a zero; dados existentes não são alterados.
- Deslocamento < 6 CSS px é clique; deslocamento ≥ 6 CSS px é drag sem seleção e suprime o evento `click` subsequente originado pelo mesmo ponteiro. Em cada `pointermove`, offsets candidatos são os offsets capturados no `pointerdown` mais o delta total desde esse evento; aplicar clamp/centramento antes de atualizar a câmera, sem acumular deltas entre eventos. Pan indisponível em 1x.
- Zoom mínimo 1x e máximo 2,6x; pan por arraste e botões direcionais somente acima de 1x; em 1x todos os botões direcionais ficam desabilitados e arraste não altera offsets. Acima de 1x, offsets respeitam os intervalos definidos e o centramento por eixo descrito no fluxo.
- `pointercancel` ou `lostpointercapture` inesperado durante gesto ativo termina sem seleção nem supressão de click; a perda de capture esperada após `pointerup` normal é ignorada. Drag ≥ 6 CSS px não seleciona; se escala > 1, move a câmera e suprime uma única vez apenas o click subsequente do mesmo `pointerId`. Em 1x, o arraste não move nem seleciona. A supressão é descartada no próximo `pointerdown` se o click não ocorreu. Click de teclado e de outro ponteiro permanece válido. Em toque, deslocamento vertical mantém scroll da página e não seleciona; movimento horizontal dominante só move o mapa se escala > 1. `wheel` nos limites não impede rolagem da página se não houver mudança de escala.
- Limpar seleção restaura `top_bases`; reset da câmera não limpa seleção. Fora do mapa, rolagem normal permanece.
- Reverter apenas alterações desta implementação nos arquivos de UI; preservar alterações preexistentes no working tree.
- Principal risco: conflito entre click/drag ou filtro que não restaura lista. Cobrir ambos com testes observáveis.

## Verificação
- Atualizar `frontend/src/app/componentes/abracos/mapa-brasil/mapa-brasil.component.spec.ts` para tooltip hover/foco acessível (`role="status"`, `aria-live="polite"`, `aria-describedby`), conteúdo, persistência até blur e remoção após `pointerleave` sem foco; seleção click/teclado; limites de zoom/pan, limiar de 6 CSS px, click-vs-drag, sequência de vários `pointermove` com reversão e clamp nos limites para comprovar cálculo por delta total sem deriva, regras por `pointerType` (mouse/pen nos dois eixos; touch horizontal dominante apenas), segundo `pointerdown` ignorado durante gesto ativo, associação da supressão ao `pointerId`, descarte da supressão órfã no próximo `pointerdown`, perda de capture esperada após `pointerup`, cancelamento de ponteiro, pan horizontal em toque somente acima de 1x, botões direcionais desabilitados em 1x, wheel, botões direcionais e resize via `ResizeObserver` (clamp e centralização por eixo, preservando escala e seleção). Atualizar `frontend/src/app/componentes/abracos/abracos.spec.ts` para filtro por UF e restauração da lista original.
- Executar testes frontend relevantes e build Angular.
- Observar `/abracos` em runtime: hover, foco, selecionar/limpar, zoom por controle/roda/reset, arraste, limites, pan direcional; console sem erros novos.
- Validar teclado/toque, foco visível, `forced-colors` e `prefers-reduced-motion`.
- Loading, erro, vazio e sucesso existentes permanecem inalterados; contagens vazias no mapa são zero.

## Implementação prevista
- Alterar apenas `frontend/src/app/componentes/abracos/mapa-brasil/mapa-brasil.component.ts`, `.html`, `.scss`, `frontend/src/app/componentes/abracos/mapa-brasil/mapa-brasil.component.spec.ts`, `frontend/src/app/componentes/abracos/abracos.ts`, `abracos.html` e `frontend/src/app/componentes/abracos/abracos.spec.ts`.
- Não alterar `TeenBasesService`, `PodioComponent` ou contrato da API; filtro local sobre `top_bases`.
- Câmera via CSS `transform`, sem loop `requestAnimationFrame`; movimento reduzido desativa transição.
- Artefato em `docs/ai/specs/`; não há decisão estrutural que exija ADR.

## Critérios de aceite
- Os 27 paths SVG atuais permanecem inalterados.
- Hover/foco mostra nome completo, sigla e contagem; o tooltip tem `role="status"`, `aria-live="polite"`, é referenciado por `aria-describedby`, permanece até blur quando focado e some após `pointerleave` sem foco; `pointerleave` não apaga seleção.
- Clique/teclado seleciona e filtra somente `top_bases` pela UF; “Limpar filtro” existe para seleção com ou sem resultados e restaura exatamente a lista completa de `top_bases`.
- Drag < 6 CSS px seleciona; drag ≥ 6 CSS px não seleciona, usa os offsets capturados no `pointerdown` mais o delta total do ponteiro e aplica clamp/centramento em cada `pointermove`, move a câmera apenas se escala > 1 e suprime o click subsequente do mesmo `pointerId`; em 1x não move nem seleciona. Um segundo `pointerdown` de outro ponteiro durante gesto ativo é ignorado. `pointercancel`/`lostpointercapture` inesperado não selecionam, e perda de capture esperada após `pointerup` é ignorada.
- Zoom por controles/roda/reset respeita 1x–2,6x, passo 0,2x, transformação e âncora da viewport definidos; wheel só bloqueia scroll quando escala muda.
- Pan por arraste ou botões direcionais só ocorre acima de 1x e obedece aos intervalos de offset/centramento; em 1x, botões direcionais ficam desabilitados. Acima de 1x, `disabled` dos botões também reflete exatamente os limites.
- Resize observado em viewport/SVG recalcula dimensões e aplica clamp/centramento aos offsets atuais, preservando escala e seleção; centraliza por eixo quando mapa fica menor que a viewport.
- Toque vertical rola a página sem seleção; toque horizontal dominante move o mapa somente acima de 1x; pan vertical permanece disponível pelos botões direcionais acima de 1x.
- Build passa, comportamentos principais são observados no navegador e não há erros novos no console.
- Movimento reduzido, forced-colors e navegação por teclado/toque permanecem utilizáveis.
