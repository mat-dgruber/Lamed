# Refinamento UI/UX da página Sobre

- Data: 2026-12-11
- Rota: `/sobre`
- Componente: `frontend/src/app/features/institucional/sobre.component.ts` (+ `.spec.ts`)
- Direção aprovada: **Editorial com tokens** (`huashu-design` como estrutura, `grill-me-design-system` como governança de tokens, `mobile-design` como lente transversal)
- Status: aguardando aprovação final do usuário

## 1. Objetivo

Refinar a página Sobre com quatro metas, na ordem de prioridade acordada:

1. Impacto no hero (primeira dobra).
2. Equipe mais memorável.
3. Conduzir o visitante ao Apoie e ao Mapa de Abraços.
4. Leitura e experiência em mobile.

Restaurar o conteúdo que existia na página de produção (`origin/main`, `frontend/src/app/componentes/sobre/sobre.html`): história, Foco / Missão / Meta e o significado da letra Lamed com símbolos.

## 2. Fora de escopo

- Visão e valores: não existem na produção. Permanecem fora.
- Alterações no backend, na API de resumo (`HomeService.getSummary`) ou no Mapa de Abraços.
- Modelo de dados da equipe: os cinco integrantes e suas bios permanecem como estão em `TEAM_MEMBERS`.
- Os demais blocos de dados vivos (contadores) continuam vindo da API, com os mesmos fallbacks.

## 3. Estrutura da página (ordem)

| # | Bloco | Conteúdo | Observação |
|---|-------|----------|------------|
| 1 | Hero | Eyebrow "Sobre o Ministério Lamed", título em escala maior, texto de apresentação, faixa de estatísticas, dois links (Apoie e Mapa de Abraços) | Único eyebrow da página. Estatística com valor 0 é ocultada. |
| 2 | Por que "Lamed"? | Letra ל monumental sobre a linha de base (SVG), texto dos verbos *lamad* e *limmed*, três pilares (Aprender, Ensinar, Elevar o Coração) | Mantém o conteúdo atual dos pilares. |
| 3 | Significado da letra | Raízes *lamad*, *lilmod*, *lelamed*, *limmud*; quatro símbolos (Elevação e Aspiração, Coração, Prefixo "Para", Aguilhão/Cajado de Pastor); valor numérico 30 | Texto de produção. Ícones Lucide em linha, sem caixas pesadas. |
| 4 | Nossa História | Linha do tempo com quatro marcos (Origem, Aos 15 anos, Expansão, Hoje) | Texto de produção. "Hoje" recebe destaque visual. Sem grade de cards idênticos. |
| 5 | Foco, Missão e Meta | Três colunas tipográficas, sem cards, com CTA "Apoie o ministério" | Texto de produção. |
| 6 | Citação | Blockquote atual, mantido | Cores via tokens. |
| 7 | Como estudamos / Para quem fazemos | Split atual | Cores via tokens. |
| 8 | Nossa Equipe | Grade sem vaga na última linha, foto maior, modal com bio e versículo | Mantém o modal acessível atual. |
| 9 | Fechamento | Apoie e Mapa de Abraços com peso de CTA | Reaproveita o bloco atual. |

## 4. Regras de design

- **Tipografia**: título do hero com `clamp()` máximo de 6rem; letter-spacing de display não menor que -0.04em; `text-wrap: balance` em h1 a h3 e `text-wrap: pretty` em parágrafos longos; medida de leitura entre 65 e 75ch.
- **Cor**: todos os hex fixos (`#940312`, `#f8941b`, `#2c1e10`, `#fffaf2`, `#e8d9c7`, `#4a4a4a`, `#fed7aa`) são trocados por tokens `var(--…)` existentes ou por tokens novos definidos na camada de governança. Contraste mínimo de 4.5:1 para texto corrente e 3:1 para texto grande.
- **Eyebrow**: apenas um, no hero. Demais seções usam título e parágrafo.
- **Cards**: sem cards aninhados. Equipe e timeline usam estrutura distinta, não o mesmo card repetido.
- **Movimento**: qualquer animação de entrada precisa de alternativa em `prefers-reduced-motion: reduce`. O conteúdo fica visível por padrão, sem depender de transição disparada por classe.
- **Mobile**: teste obrigatório em 390px. Alvos de toque de 44px ou mais. Títulos não podem estourar o contêiner.
- **Acessibilidade**: WCAG 2.2 AA, `:focus-visible` explícito, hierarquia de títulos sem saltos (h1 > h2 > h3), SVGs com `role="img"` e `aria-label`.
- **Semântica**: `<section>` com `aria-labelledby` nos blocos principais; estatísticas com `<dl>`; timeline com `<ol>`.

## 5. Dados e comportamento

- Estatísticas do hero: valores de `summary()`, com fallback atual. Item com valor `0` não é renderizado.
- Contador de Abraços Teen: passa a ser ocultado quando zero, em vez de exibir `0`.
- Modal da equipe: sem mudança de comportamento. Apenas revisão visual e de foco.
- SEO: `configureSeo()` e o JSON-LD permanecem como estão.

## 6. Testes

- Atualizar `sobre.component.spec.ts` para cobrir:
  - ocultação de estatística com valor zero;
  - renderização dos cinco integrantes e abertura do modal;
  - presença dos blocos de história, Foco / Missão / Meta e símbolos da letra;
  - ausência de hex fixo no template (regra de tokens).
- Verificação visual em 1440px e 390px, em tema claro, escuro e alto contraste.
- Rodar `make test` e o lint do frontend antes de concluir.

## 7. Riscos e decisões em aberto

- **Ícones Lucide**: confirmar que os quatro ícones (`TrendingUp`, `Heart`, `MoveRight`, `SignpostBig`) existem no pacote instalado e que o import segue o padrão de módulo sem `.pick()`.
- **Tokens novos**: se a camada de tokens não cobrir tons da marca (vinho, âmbar, creme), é preciso criar tokens semânticos antes de trocar os hex.
- **Dados vivos**: se a API passar a retornar Abraços Teen maior que zero, o item reaparece automaticamente.

## 8. Critérios de aceite

- Os blocos da seção 3 aparecem na ordem indicada, com o conteúdo de produção restaurado.
- Não há hex fixo no template da página.
- Só existe um eyebrow na página.
- A equipe não deixa espaço vazio na última linha em 1440px e 390px.
- Estatística zerada não aparece.
- Suíte de testes e lint passam.

## 9. Blindagem (resposta ao `/plan-criticize`, v2)

Risk score inicial: 70/100. Os apontamentos de Zero-Trust e RFC 9457 vêm de domínios que não se aplicam a esta mudança (página institucional estática, sem API nova). Cada lente abaixo traz a resposta ou a justificativa de não aplicabilidade.

### 9.1 Restrições (lente 2)

- Sem alteração de backend, contratos de API ou schema. A página consome `HomeService.getSummary()` como hoje.
- Sem dependências novas. Ícones vêm do Lucide já instalado (ver seção 7).
- Performance: o SVG da letra é inline, sem download extra. Fotos da equipe permanecem `loading="lazy"`.

### 9.2 Casos de borda (lente 3)

- **Zero explícito vs. ausência**: o item é ocultado somente quando o valor é `=== 0`. `null` ou campo ausente usam o fallback atual.
- **API indisponível**: `summary` fica `null`; a página exibe os fallbacks e segue funcional. Nenhuma ação depende da API.
- **Entrada do usuário**: nenhuma. Todo o conteúdo é estático, então não há vetor de injeção nem de payload anômalo.

### 9.3 Estados de UI (domínio design)

| Estado | Estatísticas do hero | Equipe e textos |
|---|---|---|
| Loading | Fallbacks atuais (sem skeleton, para não haver salto de conteúdo textual) | Estático, sem estado |
| Sucesso | Valores da API | Estático |
| Erro | Fallbacks atuais | Estático |
| Zero | Item oculto | Não aplicável |
| Vazio | Não aplicável (página sempre tem conteúdo) | Não aplicável |

Ponto em aberto: ao ocultar "Abraços Teen" após a API responder com zero, a faixa muda de tamanho. Ver seção 9.8.

### 9.4 Acessibilidade e tokens (domínio design)

- Contraste verificado por WCAG 2.x (4.5:1 / 3:1). APCA (Lc) será conferida na verificação visual, não é bloqueante para esta entrega.
- WCAG 2.2: `2.4.11 Focus Not Obscured` exige `scroll-padding-top` ao focar elementos sob o header sticky. Incluído como requisito.
- `2.5.7 Dragging Movements`: não se aplica (sem arrastar; a timeline não é carrossel).
- `3.3.8 Accessible Authentication`: não se aplica (sem autenticação).
- Tokens: a troca de hex fixos é requisito (seção 4).

### 9.5 Animação e motion (domínio motion)

- Não há loop imperativo (`requestAnimationFrame`, física ou contadores animados). Portanto `deltaTime` não se aplica.
- Motion limitado a transições CSS em `transform` e `opacity`.
- `prefers-reduced-motion: reduce` desativa qualquer transição de entrada. O conteúdo permanece visível por padrão.
- `prefers-reduced-transparency`: não há efeito de transparência nesta entrega.

### 9.6 Segurança, arquitetura e normas (domínios segurança, arquitetura e CPB)

- **Zero-Trust / AuthZ / segredos**: página pública, sem autenticação, sem entrada de usuário, sem segredos. Não se aplica.
- **LGPD**: nenhum dado pessoal novo. Fotos e bios já estão publicadas na produção. Ponto de confirmação na seção 9.8.
- **Links externos**: os links do footer já existentes mantêm `rel="noopener"` quando aplicável.
- **RFC 9457**: não se aplica. Nenhuma rota de erro nova.
- **ADR**: não necessário. Mudança local, sem alteração estrutural, sem nova dependência, sem quebra de contrato. Se a camada de tokens ganhar tokens semânticos novos, o registro fica em `docs/ai/specs/` desta entrega, não em ADR.
- **Artefato**: spec em `docs/ai/specs/`, conforme AGENTS.md.

### 9.7 Testabilidade e reversibilidade (lentes 4 e 6)

- Testes unitários: ver seção 6, com cobertura de zero explícito, ausência de valor, modal e presença dos blocos.
- Verificação visual manual em 1440px e 390px, nos três temas.
- Rollback: mudança restrita a um componente e aos seus testes. Reverter o commit restaura a página. Sem migração de dados.

### 9.8 Decisões abertas para o usuário

1. **Salto de layout**: ocultar "Abraços Teen" quando a API responder zero causa um pequeno deslocamento da faixa de estatísticas. Aceitar esse deslocamento ou reservar o espaço do item?
2. **Consentimento das bios e fotos**: a spec assume que o uso já aprovado na produção continua válido. Confirmar.
3. **Ícones Lucide**: confirmar que os quatro ícones existem na versão instalada antes de implementar.
