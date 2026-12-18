---
title: Guia Corporativo de Padrões de Resiliência Defensiva: Frontend e Backend
description: Diretriz normativa corporativa de resiliência e estabilidade defensiva, estabelecendo separação canônica entre Frontend e Backend, tolerância a falhas, Circuit Breaker, Retry com Jitter, Idempotência e observabilidade.
version: 1.4.0
date: 2026-12-14
author: Comitê Corporativo de Arquitetura & Engenharia de Software
---

<!-- markdownlint-disable MD022 MD025 MD031 MD032 MD040 MD026 -->

<!--
LOG DE MANUTENÇÃO E ALTERAÇÕES DO DOCUMENTO

| Data          | Autor                                                      | Descrição da Alteração                                                                 |
| ------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| 2026-08-27    | Comitê Corporativo de Arquitetura & Engenharia de Software | Criação do Guia Técnico Oficial de Padrões de Resiliência Defensiva (v1.0.0).          |
| 2026-08-31    | Comitê Corporativo de Arquitetura & Engenharia de Software | Generalização arquitetural multi-paradigma, remoção de termos proprietários e          |
|               |                                                            | inclusão de snippets conceituais idiomáticos poliglotas.                               |
| 2026-09-01    | Comitê Corporativo de Arquitetura & Engenharia de Software | v2.0.0 — Expansão abrangente de Resiliência: Preservação de todos os Casos Reais       |
|               |                                                            | e Regras de Ouro; Interceptação funcional, Transactional Outbox; Graceful Shutdown;    |
|               |                                                            | K8s Probes (/livez, /readyz); RFC 7807 Problem Details e Métricas OpenTelemetry.       |
| 2026-09-09    | Comitê Corporativo de Arquitetura & Engenharia de Software | v1.1.0 — Reestruturação institucional agnóstica com governança corporativa, divisão    |
|               |                                                            | normativa explícita de responsabilidades (Frontend vs Backend: Bloco A, Bloco B,       |
|               |                                                            | Bloco C Handshake) e neutralização de snippets para formato poliglota não-normativo.   |
| 2026-09-27    | Eduardo Batista                                            | v1.2.1 — RESIL-03 exige teste na suíte que chame /readyz (503 com a infraestrutura     |
|               |                                                            | indisponível); o do proíbe `return corpo, 503` e expor a exceção no corpo.             |
| 2026-09-28    | Eduardo Batista                                            | v1.2.2 — RESIL-03 ensina `text("SELECT 1")` do SQLAlchemy 2 e pede o teste do 200 com  |
|               |                                                            | sessão real, não com mock do `execute`, que aceita a string pura e esconde o erro.     |
| 2026-09-28    | Eduardo Batista                                            | v1.2.3 — RESIL-02 faz pre-flight (ruff check --select); com violação e lint verde no    |
|               |                                                            | baseline, não liga a regra (⚠️ com motivo): o setup não quebra CI que passava.         |
| 2026-10-14    | Eduardo Batista                                            | AGENTS.md como instrução única: referência RESIL-05 passa a ser verificada no AGENTS.md. Bloco na versão 5. |
| 2026-10-27    | Matheus Diniz                                              | v1.3.0 — RESIL-06 e §4.2 estabelecem RFC 9457 (sucessora oficial da RFC 7807) por padrão em projetos novos/sem RFC e sugerem evolução não-destrutiva quando já existir RFC 7807 ou contrato próprio. Bloco na versão 6. |
| 2026-12-07    | Matheus Diniz                                              | v1.3.1 — Exemplo PHP de Full Jitter aplica o teto antes do sorteio (`random_int(0, min(cap, ...))`), NIT-01 da revisão do PR #41. |
| 2026-12-14    | Matheus Diniz                                              | v1.3.2 — Exemplo de idempotência libera a reserva `PROCESSING` na falha (`delete` + commit antes do `raise`), importa `hashlib`/`delete` e documenta índice único e TTL da reserva órfã. Heurística versão 9. |
| 2026-12-14    | Matheus Diniz                                              | v1.3.3 — Exemplo de idempotência libera a reserva só se o efeito não ocorreu (sem reexecução após falha do `DONE`), repassa a chave ao provedor externo, usa `raise` sem `exc` e corrige a ordem das barreiras. Sem mudança de heurística. |
| 2026-12-14    | Matheus Diniz                                              | v1.4.0 — Heurísticas RESIL-07 (idempotência escopada com hash do payload) e RESIL-08 (concorrência em aprovações) para os pontos normativos novos. Heurística versão 10. |

=================================================================================
-->

# 🛡️ Guia Corporativo de Padrões de Resiliência Defensiva: Frontend e Backend

> **Manifesto de Resiliência:** _Resiliência bem-feita não é sobre construir sistemas que nunca falham — é sobre controlar exatamente como, onde e por que o sistema falha, garantindo que falhas parciais permaneçam isoladas e nunca causem colapso sistêmico._

Este guia define o padrão arquitetural e a diretriz normativa corporativa de resiliência e estabilidade defensiva para aplicações modernas e arquiteturas distribuídas (Microsserviços, Monólitos Modulares, BFFs e Aplicações Web/Mobile). Cada padrão abordado nasceu da análise de incidentes reais de produção em sistemas de alta volumetria e missão crítica.

---

## ⚙️ Heurísticas Executáveis

Bloco lido pelo `/setup` e por `skills/setup/scripts/verify_setup.py`. `when`/`verify` são shell (cwd = raiz do projeto, `AI_GUIDES_RUNTIME` aponta para `.agents/ai-guides`). `do` é shell ou começa com `agent:`.

```yaml heuristics
guide: resiliencia-defensiva
version: 10
requires: []
heuristics:
  - id: RESIL-01
    title: Checklist de resiliência e anti-padrões fatais (§7-8) em .agents/rules/resiliencia-defensiva.md
    when: "! test -f .agents/rules/resiliencia-defensiva.md"
    do: |
      mkdir -p .agents/rules
      awk 'NR==1&&/^---$/{fm=1;print;next} fm&&/^---$/{fm=0} fm&&/^(paths|globs): \[/{next} {print}' "$AI_GUIDES_RUNTIME/templates/rules/resiliencia-defensiva.md" > .agents/rules/resiliencia-defensiva.md
    update: |
      if test -f .agents/rules/resiliencia-defensiva.md && grep -q '<!-- Fonte canônica:' .agents/rules/resiliencia-defensiva.md && { grep -q '^\(paths\|globs\): \[' .agents/rules/resiliencia-defensiva.md || ! grep -q '^paths:' .agents/rules/resiliencia-defensiva.md; }; then
        awk 'NR==1&&/^---$/{fm=1;print;next} fm&&/^---$/{fm=0} fm&&/^(paths|globs): \[/{next} {print}' "$AI_GUIDES_RUNTIME/templates/rules/resiliencia-defensiva.md" > .agents/rules/resiliencia-defensiva.md
      fi
      if test -f .claude/rules/resiliencia-defensiva.md && grep -q '<!-- Fonte canônica:' .claude/rules/resiliencia-defensiva.md && ! grep -q '^paths:' .claude/rules/resiliencia-defensiva.md; then
        cp "$AI_GUIDES_RUNTIME/templates/rules/resiliencia-defensiva.md" .claude/rules/resiliencia-defensiva.md
      fi
    verify: "grep -q 'Timeouts Granulares' .agents/rules/resiliencia-defensiva.md && ! grep -q '^\\(paths\\|globs\\): \\[' .agents/rules/resiliencia-defensiva.md"

  - id: RESIL-02
    title: "Ruff fiscaliza requisições sem timeout (§I Timeout: S113)"
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/in_each.sh" --any python "! python3 "$AI_GUIDES_RUNTIME/templates/architecture/check_ruff_rules.py" --declared S113 >/dev/null 2>&1"
    do: |
      agent: Pre-flight antes de ligar, pelo runner do projeto (`uv run --frozen ruff`, `poetry run ruff` ou `ruff`):
      ruff check --no-fix --select S113 . — sem violação, ligue. Com violação e o lint do projeto verde no baseline da Fase 4
      (linha `lint <dir>: verde` do test_baseline.sh save), não ligue: deixaria vermelho o lint e o CI que passavam. O id
      fica ⚠️ e o relatório traz `⚠️ RESIL-02: N violações pré-existentes de S113; ligar quebraria o lint verde`. Lint já
      vermelho, ou projeto fora do baseline de lint: ligue.
      Para ligar: em pyproject.toml (ou ruff.toml/.ruff.toml, se for onde o Ruff está configurado) acrescente a
      [tool.ruff.lint] extend-select os códigos S113, preservando os existentes; se [tool.ruff] não existir,
      crie [tool.ruff.lint] extend-select = ["S113"] e adicione ruff às dependências de desenvolvimento.
      Valide o TOML com: python3 "$AI_GUIDES_RUNTIME/templates/testing/check_toml.py" pyproject.toml
    verify: |
      sh "$AI_GUIDES_RUNTIME/templates/in_each.sh" --all python "python3 "$AI_GUIDES_RUNTIME/templates/architecture/check_ruff_rules.py" --declared S113"
    optional: true

  - id: RESIL-03
    title: Probes /livez (processo) e /readyz (infraestrutura crítica) na API, com teste que prova o 503 (§4.1)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" backend && ! { git grep -q --untracked -e livez -- ':!.agents' ':!docs' ':!*.md' && git grep -q --untracked -e readyz -- ':(glob)**/test*/**' ':(glob)**/__tests__/**' ':(glob)**/test_*' ':(glob)**/tests.*' ':(glob)**/test.*' ':(glob)**/*_test.*' ':(glob)**/*.test.*' ':(glob)**/*.spec.*' ':(glob)**/*Test.*' ':(exclude,glob)**/testdata/**' ':!.agents'; }
    do: |
      agent: Conforme §4.1, crie GET /livez (responde 200 sem tocar banco/cache/broker) e GET /readyz (verifica a
      conectividade com a infraestrutura crítica e responde 503 quando indisponível) na stack do projeto, fora do schema
      público. Se já existirem endpoints equivalentes (/health, /ready), acrescente /livez e /readyz como aliases.
      O 503 sai pelo framework (FastAPI: `JSONResponse(status_code=503, content={"status": "not_ready"})`; nunca
      `return corpo, 503`, que no FastAPI vira 200) e o corpo não expõe a exceção: logue-a e responda só o status.
      Com SQLAlchemy 2, a consulta é `await session.execute(text("SELECT 1"))`: string pura levanta ArgumentError e o
      /readyz responde 503 sempre. No teste do 200, prefira uma sessão real (banco de teste do projeto ou SQLite em
      memória) a mock do `execute`: o mock aceita a string pura e esconde o erro.
      Escreva na suíte do projeto testes que chamem /livez (200) e /readyz com a infraestrutura simulada indisponível
      (503) e disponível (200), e rode-os: o G6 (`test_baseline.sh check`) acusa teste novo falhando.
    verify: "git grep -q --untracked -e livez -- ':!.agents' ':!docs' ':!*.md' && git grep -q --untracked -e readyz -- ':(glob)**/test*/**' ':(glob)**/__tests__/**' ':(glob)**/test_*' ':(glob)**/tests.*' ':(glob)**/test.*' ':(glob)**/*_test.*' ':(glob)**/*.test.*' ':(glob)**/*.spec.*' ':(glob)**/*Test.*' ':(exclude,glob)**/testdata/**' ':!.agents'"

  - id: RESIL-04
    title: HEALTHCHECK no Dockerfile apontando para /livez (§4.1)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/in_each.sh" --any docker "! grep -q '^HEALTHCHECK' Dockerfile 2>/dev/null"
    do: |
      agent: Acrescente ao Dockerfile, antes do CMD/ENTRYPOINT final, a instrução
      HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 CMD curl -fsS http://localhost:<porta>/livez || exit 1
      (use a porta real da aplicação; se a imagem não tiver curl, instale-o ou use wget -qO-). Nunca verifique o banco no
      HEALTHCHECK/liveness (anti-padrão 4 da §7).
    verify: |
      sh "$AI_GUIDES_RUNTIME/templates/in_each.sh" --all docker "! test -f Dockerfile || grep -q '^HEALTHCHECK' Dockerfile"
    optional: true

  - id: RESIL-05
    title: AGENTS.md referencia o guia
    when: "! grep -q 'guia-padroes-resiliencia-defensiva' AGENTS.md 2>/dev/null"
    do: |
      agent: Acrescente ao AGENTS.md, na seção de guias normativos, a linha:
      "- **Resiliência:** Siga `.agents/ai-guides/guides/architecture/guia-padroes-resiliencia-defensiva.md` (timeouts em todo cliente, retry só em 5xx com jitter, circuit breaker por dependência, Idempotency-Key, Outbox, /livez e /readyz, e respostas de erro RFC 9457 Problem Details; checklist em `.agents/rules/resiliencia-defensiva.md`)." Se a linha da categoria já existir, complete-a com este guia em vez de duplicá-la.
      Se AGENTS.md não existir, aplique antes o guia harness-commit-memoria.
    verify: "grep -q 'guia-padroes-resiliencia-defensiva' AGENTS.md"

  - id: RESIL-06
    title: "Respostas de erro padronizadas em RFC 9457 (application/problem+json) por padrão em projetos novos ou evolução sugerida de RFC 7807 (§4.2)"
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" backend && ! git grep -Eq --untracked 'application/problem\+json|RFC[ -]?9457|ProblemDetails?|APPLICATION_PROBLEM_JSON|problem_details' -- ':!.agents' ':!docs' ':!*.md'
    do: |
      agent: Conforme §4.2, inspecione como a API backend formata respostas HTTP de erro (4xx/5xx):
      1. **Projeto novo ou sem tratamento padronizado de erro / sem RFC:** implemente **por padrão a RFC 9457 (Problem Details for HTTP APIs)** (`Content-Type: application/problem+json`) em um exception handler centralizado da stack, retornando os campos canônicos `type` (URI/identificador estável do erro; use `"about:blank"` apenas quando `title` for idêntico à razão HTTP padrão), `title`, `status`, `detail`, `instance` e a extensão `errors` (array de falhas por campo em erros 400/422), sem jamais expor stack traces ou exceções de banco, e escreva teste automatizado provando o retorno `application/problem+json`.
      2. **Projeto existente que já possui RFC 7807 ou envelope próprio de erro em produção:** **NÃO force a troca destrutiva** para não quebrar consumidores ativos.
         - Se o projeto já usa **RFC 7807** (formalmente obsoletada pela RFC 9457 em jul/2023): sugira ao usuário atualizar para a **RFC 9457** (100% retrocompatível no media type `application/problem+json`, adicionando a extensão `errors[]` para múltiplos problemas e disciplina de `type: "about:blank"`) e anote a referência `RFC 9457` no handler de erros.
         - Se o projeto usa envelope legado próprio: sugira adotar a **RFC 9457** em novas rotas/versões (`/api/v2`) ou via negociação `Accept: application/problem+json` e documente a diretriz `RFC 9457` no handler central ou ADR de contrato para satisfazer o verify sem quebrar clientes legados.
    update: |
      agent: Atualização incremental para a v6 do guia de Resiliência Defensiva (§4.2 — RFC 9457 Problem Details):
      1. Se a API já possui handler RFC 7807 (`application/problem+json`), evolua de forma 100% retrocompatível para a
         **RFC 9457** (garantindo `type: "about:blank"` quando aplicável e extensão `errors` em validações 400/422) e
         registre a referência `RFC 9457` no handler.
      2. Se a API não possui Problem Details nem envelope legado congelado, adicione o exception handler RFC 9457
         (`Content-Type: application/problem+json`) com teste automatizado provando o retorno.
      3. Se a API usa envelope legado consumido em produção que não pode mudar agora, documente a diretriz `RFC 9457`
         para novas rotas no handler central sem quebrar os consumidores atuais.
    verify: "git grep -Eq --untracked 'application/problem\\+json|RFC[ -]?9457|ProblemDetails?|APPLICATION_PROBLEM_JSON|problem_details' -- ':!.agents' ':!docs' ':!*.md'"
    optional: true

  - id: RESIL-07
    title: Idempotência escopada por tenant + usuário + rota, com hash do payload (422 se divergir)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" backend && ! git grep -q --untracked -e 'Idempotency-Key' -- ':!.agents' ':!docs' ':!*.md'
    do: |
      agent: Nas rotas que criam ou alteram recursos com efeito colateral (cobrança, envio, escrita em provedor externo), implemente a
      Idempotency-Key conforme o guia: chave escopada por tenant + usuário + rota, hash canônico do payload gravado junto (mesma chave
      com payload divergente responde 422), autorização antes da reserva, reserva PROCESSING com índice único na chave, e liberação
      da reserva só se o efeito não ocorreu. Escreva teste que prove a resposta cacheada para a mesma chave e o 422 para payload divergente.
    verify: |
      git grep -q --untracked -e 'Idempotency-Key' -- ':!.agents' ':!docs' ':!*.md' && git grep -Eq --untracked -e 'hash_payload' -e 'payload_hash' -e 'request_hash' -e 'requestHash' -e 'hashPayload' -- ':!.agents' ':!docs' ':!*.md'
    optional: true

  - id: RESIL-08
    title: Concorrência em aprovações com transição condicional (WHERE status) e lock otimista
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" backend && git grep -Eqi --untracked -e 'aprova' -e 'approv' -- ':!.agents' ':!docs' ':!*.md' && ! git grep -Eq --untracked -e 'If-Match' -e 'OptimisticLock' -e '@Version' -e 'version_id' -e 'rowversion' -- ':!.agents' ':!docs' ':!*.md'
    do: |
      agent: Nas transições de estado de aprovação, grave a mudança com UPDATE condicionado ao estado atual (`UPDATE ... WHERE status = :esperado`)
      e verifique o número de linhas afetadas; zero linhas responde 409. Adicione lock otimista (coluna `version` ou `If-Match`, 412/409)
      quando o recurso for editado por mais de um ator. Segregue funções: quem solicita não aprova o próprio pedido. Escreva teste
      de concorrência com duas aprovações simultâneas, em que apenas uma vence.
    verify: |
      git grep -Eq --untracked -e 'If-Match' -e 'OptimisticLock' -e '@Version' -e 'version_id' -e 'rowversion' -e 'WHERE.*status' -- ':!.agents' ':!docs' ':!*.md'
    optional: true
```

---

## 📚 Fundamentos

### 🧭 Sumário Executivo

1. [Visão Geral e Filosofia de Resiliência](#-1-visão-geral-e-filosofia-de-resiliência)
2. [Divisão Normativa de Responsabilidades: Resiliência de Frontend vs Backend](#-2-divisão-normativa-de-responsabilidades-resiliência-de-frontend-vs-backend)
   - [2.1. Bloco A: Padrões Canônicos de Resiliência no Frontend (Client-Side / UI / Edge)](#21-bloco-a-padrões-canônicos-de-resiliência-no-frontend-client-side--ui--edge)
   - [2.2. Bloco B: Padrões Canônicos de Resiliência no Backend (BFF / Microservices / Workers)](#22-bloco-b-padrões-canônicos-de-resiliência-no-backend-bff--microservices--workers)
   - [2.3. Bloco C: Contrato de Resiliência Front ↔ Back (Handshake)](#23-bloco-c-contrato-de-resiliência-front--back-handshake)
3. [Os 10 Padrões Essenciais de Resiliência](#-3-os-10-padrões-essenciais-de-resiliência)
   - [I. Timeout — O Padrão-Base de Tudo](#i-timeout--o-padrão-base-de-tudo)
   - [II. Retry com Backoff Exponencial & Jitter — Repetir sem Piorar](#ii-retry-com-backoff-exponencial--jitter--repetir-sem-piorar)
   - [III. Circuit Breaker — Falhar Rápido para Poder Recuperar](#iii-circuit-breaker--falhar-rápido-para-poder-recuperar)
   - [IV. Fallback & Graceful Degradation — Degradação Controlada](#iv-fallback--graceful-degradation--degradação-controlada)
   - [V. Bulkhead — Compartimentos Estanques (Isolamento de Recursos)](#v-bulkhead--compartimentos-estanques-isolamento-de-recursos)
   - [VI. Rate Limiting, Throttling & Load Shedding — Proteção de Carga](#vi-rate-limiting-throttling--load-shedding--proteção-de-carga)
   - [VII. Dead Letter Queue (DLQ) — Tratamento de Mensagens Envenenadas](#vii-dead-letter-queue-dlq--tratamento-de-mensagens-envenenadas)
   - [VIII. Idempotência — O Alicerce da Consistência Distribuída](#viii-idempotência--o-que-torna-todo-o-resto-seguro)
   - [IX. Transactional Outbox Pattern — Publicação Confiável de Eventos](#ix-transactional-outbox-pattern--publicação-confiável-de-eventos)
   - [X. Graceful Shutdown & Gestão de Ciclo de Vida](#x-graceful-shutdown--gestão-de-ciclo-de-vida)
4. [Infraestrutura, Orquestração e Observabilidade](#-4-infraestrutura-orquestração-e-observabilidade)
   - [4.1. Health Checks e Probes de Orquestração (Kubernetes Livez / Readyz)](#41-health-checks-e-probes-de-orquestração-kubernetes-livez--readyz)
   - [4.2. Respostas de Erro Padronizadas (RFC 7807 / RFC 9457 Problem Details)](#42-respostas-de-erro-padronizadas-rfc-7807--rfc-9457-problem-details)
   - [4.3. Métricas e Telemetria OpenTelemetry de Resiliência](#43-métricas-e-telemetria-opentelemetry-de-resiliência)
5. [A Pilha Completa Integrada (The Full Resilience Call Stack)](#-5-a-pilha-completa-integrada-the-full-resilience-call-stack)
6. [Matriz Diagnóstica Rápida: Sintoma ➔ Padrão ➔ Camada](#-6-matriz-diagnóstica-rápida-sintoma--padrão--camada)
7. [Catálogo de Anti-Padrões Fatais (O que NUNCA fazer)](#-7-catálogo-de-anti-padrões-fatais-o-que-nunca-fazer)
8. [Checklist de Homologação e Code Review de Resiliência](#-8-checklist-de-homologação-e-code-review-de-resiliência)
9. [Referências Canônicas e Bibliotecas Recomendadas](#-9-referências-canônicas-e-bibliotecas-recomendadas)

---

### 🏛️ 1. Visão Geral e Filosofia de Resiliência

Em arquiteturas cliente-servidor modernas e microsserviços, todo componente remoto é inerentemente instável:

- **A rede é imprevisível:** Pacotes sofrem latência variável (_jitter_), timeouts e perdas temporárias.
- **Dependências degradam:** Serviços de terceiros (gateways de pagamento, provedores de mensageria, APIs parceiras) ficam lentos ou fora do ar.
- **Recursos são finitos:** Pools de conexão de banco de dados, threads de workers assíncronos e memória possuem limites matemáticos rígidos.

Sem padrões defensivos, a lentidão de uma única rota secundária (ex: consulta de aniversariantes ou feed periférico) monopoliza todos os recursos do servidor, gerando uma **cascata de exaustão de recursos (_Resource Exhaustion Cascade_)** que derruba endpoints vitais (como Autenticação, Checkout e Processamento Transacional).

---

### ⚖️ 2. Divisão Normativa de Responsabilidades: Resiliência de Frontend vs Backend

A resiliência em ecossistemas de software corporativo é uma responsabilidade compartilhada, mas rigorosamente especializada. Cada camada de rede opera sob premissas físicas e contextuais distintas: o **Frontend** gerencia a experiência humana sob redes instáveis, enquanto o **Backend** protege a integridade transacional e a sustentabilidade de recursos finitos. A separação estrita de fronteiras impede que a falha de um subsistema transborde e resulte no colapso sistêmico da plataforma.

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│               FRONTEND (Client-Side / UI / Edge — Web, Mobile, Desktop)                │
│  - UX Timeouts rígidos e cancelamento ativo de spinners infinitos                      │
│  - Throttling de cliques e Debounce de digitação/filtros (300ms - 500ms)               │
│  - Cancelamento de requisições em voo (In-flight Cancellation / AbortController)       │
│  - Geração de chaves de idempotência na origem por intenção de mutação (UUIDv4)        │
│  - Atualizações otimistas com rollback automatizado e transparente                     │
│  - Isolamento de falhas de renderização via Error Boundaries e fallbacks de UI         │
│  - Fila atômica de renovação de credenciais (Token Refresh Queue transparente)         │
│  - Caching defensivo offline / contingência em storage local                           │
└───────────────────────────────────────────┬────────────────────────────────────────────┘
                                            │
                                            │ HANDSHAKE DE RESILIÊNCIA (BLOCO C)
                                            │ - W3C Traceparent / X-Correlation-ID
                                            │ - Header Idempotency-Key
                                            │ - Mapeamento Semântico de Erros HTTP
                                            │ - Respeito Obrigatório ao Header Retry-After
                                            │ - RFC 7807 / RFC 9457 (application/problem+json)
                                            ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                   BACKEND (BFF / Microservices / Core APIs / Workers)                  │
│  - Rate Limiting distribuído (Token Bucket / Leaky Bucket) e Load Shedding na borda    │
│  - Bulkheads de concorrência e segregação de pools de execução e conexão               │
│  - Circuit Breakers dedicados por dependência e parceiro externo                       │
│  - Retry com Backoff Exponencial e Full Jitter apenas para falhas transitórias         │
│  - Deduplicação e bloqueios atômicos de Idempotência transacional                      │
│  - Timeouts granulares em camadas (socket, conexão, query de banco statement_timeout)  │
│  - Transactional Outbox Pattern para consistência atômica de eventos                   │
│  - Dead Letter Queues (DLQ) para quarentena de mensagens envenenadas                   │
│  - Graceful Shutdown com drenagem ordenada de conexões e probes K8s (/livez, /readyz)  │
└───────────────────────────────────────────┬────────────────────────────────────────────┘
                                            │
                    ┌───────────────────────┴───────────────────────┐
                    ▼                                               ▼
┌───────────────────────────────────────┐   ┌───────────────────────────────────────────┐
│     PERSISTÊNCIA & STORAGE LOCAL      │   │      MESSAGING & BACKGROUND WORKERS       │
│  - statement_timeout rígido no banco  │   │  - Dead Letter Queue (DLQ) com alertas    │
│  - Pool Sizing isolado por criticidade│   │  - Workers assíncronos compartimentados   │
│  - Lock timeouts defensivos           │   │  - Max retries com Poison Message Guard   │
│  - Outbox Table com Relay assíncrono  │   │  - Drenagem graciosa de filas no SIGTERM  │
└───────────────────────────────────────┘   └───────────────────────────────────────────┘
```

---

#### 2.1. Bloco A: Padrões Canônicos de Resiliência no Frontend (Client-Side / UI / Edge)

No lado do cliente (navegadores, aplicativos móveis e edge runtimes), a resiliência concentra-se na percepção do usuário, na proteção contra desperdício de dados e na blindagem contra panes completas da interface:

1. **Timeouts Centrados na Experiência (UX Timeouts):**
   - Requisições não podem aguardar indefinidamente na rede do usuário. Devem existir limites rígidos e progressivos:
     - Feedback tátil imediato: $< 100\text{ms}$;
     - Exibição de skeleton screen ou indicador de progresso: $< 300\text{ms}$;
     - Notificação de lentidão transitória da conexão: $2\text{s} - 3\text{s}$;
     - Aborto formal da requisição com renderização de fallback/erro compreensível: $5\text{s} - 8\text{s}$ (teto de $10\text{s}$ para uploads volumosos).
   - Eliminação terminante de *spinners infinitos*: nenhum componente visual pode permanecer indefinidamente bloqueado em estado de carregamento.
2. **Throttling e Debounce de Ações do Usuário:**
   - **Debounce:** Aplicado a campos de busca, digitação e autocompletes. Atrasa a emissão da requisição até que o usuário cesse a digitação por uma janela deliberada (padrão de $300\text{ms}$ a $500\text{ms}$), eliminando requisições intermediárias irrelevantes.
   - **Throttling:** Aplicado a cliques de botões de ação e submissões de formulários. O botão de ação (ex: "Confirmar Pagamento", "Submeter Pedido") deve ser desabilitado visual e funcionalmente no primeiro clique, prevenindo submissões duplicadas causadas por duplo clique involuntário.
3. **Cancelamento de Requisições Obsoletas (In-flight Cancellation):**
   - Ao navegar entre telas, descarregar componentes, fechar modais ou quando o usuário altera filtros de busca em rápida sucessão, todas as requisições HTTP ativas originadas pelo contexto anterior DEVEM ser canceladas imediatamente.
   - Padrão arquitetural: uso de primitivas nativas de cancelamento como `AbortController` / `AbortSignal` ou descarte automatizado de subscrições em streams reativas no ciclo de vida de destruição dos componentes.
4. **Geração de Chaves de Idempotência no Cliente:**
   - Para qualquer operação de mutação que altere estado crítico (criação de pedidos, transferências financeiras, envio de formulários de checkout), o cliente gera um identificador único universal (UUIDv4) no exato instante em que a intenção do usuário é manifestada.
   - Esse identificador é enviado no cabeçalho HTTP `Idempotency-Key`. Se a conexão sofrer oscilação e o usuário clicar em "Tentar Novamente", o cliente DEVE reutilizar a mesma chave, garantindo que o backend reconheça a retentativa da mesma intenção.
5. **Atualizações Otimistas com Rollback Automatizado:**
   - Para interações de alta frequência (curtidas, arquivamento de itens, marcação de tarefas, adição a listas), a interface atualiza imediatamente o estado visual antes mesmo de a confirmação do servidor retornar (*Optimistic UI*).
   - A camada de estado armazena um snapshot do estado anterior. Caso o backend retorne erro de validação ou indisponibilidade, a aplicação reverte de forma atômica o estado para o valor prévio e exibe notificação contextual clara.
6. **Error Boundaries e Tratamento Visual de Falhas:**
   - Isolamento de erros no DOM e na árvore de componentes. Uma falha de renderização ou exceção JavaScript em um componente secundário (ex: carrossel de recomendações, widget de clima) NUNCA deve provocar tela em branco na aplicação inteira.
   - O erro deve ser interceptado pelo nó pai através de *Error Boundaries* ou handlers globais, substituindo o fragmento defeituoso por um componente de contingência amigável e encaminhando o evento para telemetria.
7. **Fila de Renovação de Tokens (Token Refresh Queue):**
   - Ao expirar o token de acesso (HTTP 401), múltiplas requisições paralelas podem falhar ao mesmo tempo.
   - O cliente deve implementar um interceptor com fila atômica: a primeira requisição 401 suspende o pipeline e dispara a renovação com o *refresh token*; todas as demais requisições concorrentes são retidas em fila em memória; após o sucesso da renovação, todas as chamadas represadas são reenviadas com o novo token, sem interrupção para o usuário.
8. **Fallbacks Visuais e Offline Caching:**
   - Utilização de armazenamento local (IndexedDB / CacheStorage via Service Workers) para manter dados vitais disponíveis em modo offline ou conexões degradadas.
   - Componentes estruturados com estados explícitos: carregando, erro recuperável, erro não-recuperável e modo degradado (*Empty States* informativos).

---

#### 2.2. Bloco B: Padrões Canônicos de Resiliência no Backend (BFF / Microservices / Workers)

No lado do servidor e infraestrutura de execução, a resiliência concentra-se na garantia de consistência de dados, proteção de recursos computacionais e isolamento de dependências instáveis:

1. **Circuit Breaker com Máquina de Estados (Closed, Open, Half-Open):**
   - Interrupção automatizada do tráfego para dependências externas ou microsserviços quando a taxa de erro excede um limiar pré-definido dentro de uma janela temporal.
   - **CLOSED:** Tráfego flui normalmente; falhas incrementam contadores de erro.
   - **OPEN:** Limiar atingido; chamadas falham instantaneamente ($< 1\text{ms}$) sem tocar na rede, preservando pools de threads do servidor e aliviando a dependência degradada.
   - **HALF-OPEN:** Após o reset timeout, um volume controlado de requisições de teste é liberado para verificar a recuperação do serviço remoto.
2. **Retry com Backoff Exponencial e Full Jitter:**
   - Proibição absoluta de repetições imediatas ou com intervalos fixos. Toda política de retentativa deve adotar crescimento exponencial com dispersão aleatória total (*Full Jitter*: o atraso é sorteado entre zero e o teto exponencial, sem somar jitter ao teto). Fonte: https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/ (acesso em 2026-12-07):
     $$t_{\text{sleep}} = \min(t_{\text{max}}, t_{\text{base}} \times 2^{\text{tentativa}-1})$$
     $$t_{\text{delay}} = \text{random}(0, t_{\text{sleep}})$$
   - A aleatoriedade desfaz o alinhamento de ondas de clientes simultâneos, eliminando a colisão de tráfego (*Thundering Herd*).
3. **Bulkheads de Concorrência e Pools:**
   - Compartimentação estanque de recursos físicos e lógicos (pools de conexões de banco de dados, semáforos assíncronos, threads e filas de workers) por domínio ou nível de criticidade.
   - Cargas intensivas, relatórios pesados ou rotinas analíticas não podem disputar recursos no mesmo pool das transações vitais de negócio (ex: checkout, login).
4. **Rate Limiting Distribuído e Load Shedding:**
   - Mecanismos de controle de vazão através de algoritmos canônicos (*Token Bucket*, *Leaky Bucket*, Janela Deslizante) centralizados em store compartilhado (ex: cluster Redis).
   - **Load Shedding:** Descarte planejado e ordenado de requisições excedentes ou de menor prioridade na camada de borda antes que o sistema entre em exaustão de CPU/memória, garantindo que usuários já em fluxo crítico concluam suas tarefas.
5. **Idempotência Transacional Distribuída:**
   - Garantia de que a repetição de uma mesma requisição produza exatamente o mesmo efeito sem duplicidade transacional.
   - Mecanismo: reserva atômica de chave com lock distribuído em status `PROCESSING` antes da chamada transacional; persistência do payload de resposta em status `DONE`; e retorno imediato da resposta armazenada em caso de retentativa com a mesma chave.
6. **Transactional Outbox Pattern & Dead Letter Queues (DLQ):**
   - **Transactional Outbox:** Elimina a inconsistência do padrão *Dual-Write*. A alteração de estado no banco e o registro do evento na tabela `outbox` ocorrem na mesmíssima transação relacional, garantindo entrega posterior confiável via processo de relay ou CDC.
   - **Dead Letter Queue (DLQ):** Destino seguro para mensagens envenenadas (*Poison Messages*). Ao atingir o limite de tentativas com falha, a mensagem é isolada em fila morta para análise e posterior reprocessamento (*redrive*), evitando o bloqueio da fila principal.
7. **Graceful Shutdown e Health Probes (K8s/Container):**
   - Ao receber o sinal `SIGTERM`, a aplicação interrompe a recepção de novas requisições, drena ordenadamente os processos e transações em voo (com timeout limite de $30\text{s}$) e encerra conexões com pools de banco e mensageria.
   - **Health Probes desacopladas:**
     - `/startupz`: Valida inicialização preliminar e migrações;
     - `/livez`: Avalia estritamente a saúde do processo e loop de eventos (sem dependências externas);
     - `/readyz`: Avalia prontidão para receber tráfego com base em dependências vitais.
8. **Normalização de Erros Padronizada — RFC 9457 por Padrão (Evolução da RFC 7807):**
   - **Projetos novos ou ainda sem padronização de erros:** devem adotar **por padrão a RFC 9457 (*Problem Details for HTTP APIs*, que obsoletou a RFC 7807)**, retornando `Content-Type: application/problem+json` com corpo estruturado contendo `type`, `title`, `status`, `detail`, `instance` e extensões semânticas (`errors[]`, `code`, `correlation_id`, `retry_after_ms`).
   - **Projetos existentes (com RFC 7807 ou contrato próprio):** não forçar substituição destrutiva que quebre clientes em produção; sugerir evolução compatível para a **RFC 9457** (especialmente quando já utilizam a RFC 7807) ou adoção progressiva em novas rotas.

---

#### 2.3. Bloco C: Contrato de Resiliência Front ↔ Back (Handshake)

A cooperação confiável entre cliente e servidor depende de um contrato normativo explícito (Handshake de Resiliência), governado pelos seguintes pilares:

1. **Propagação de Correlation IDs e Rastreamento Distribuído:**
   - Toda interação deve propagar identificadores únicos de rastreamento através dos cabeçalhos canônicos `X-Correlation-ID` / `X-Request-ID` ou do padrão W3C Trace Context (`traceparent`).
   - Se o cliente não fornecer o cabeçalho, o API Gateway/BFF deve criá-lo no ingresso e propagá-lo em todos os logs, chamadas internas, filas assíncronas e na resposta final de erro ao cliente para correlação rápida em diagnósticos.
2. **Mapeamento Semântico de Códigos de Status HTTP e Diretrizes de Resiliência:**

| Status HTTP | Significado Semântico | Comportamento Obrigatório do Frontend | Comportamento Obrigatório do Backend |
| :--- | :--- | :--- | :--- |
| **`400 Bad Request`** | Sintaxe ou estrutura inválida na requisição | **NÃO retentar.** Exibir mensagem de formato inválido. | Devolver `application/problem+json` com detalhe do campo inválido. |
| **`401 Unauthorized`** | Credencial ausente, inválida ou expirada | **Pausar requisições em voo** e executar Token Refresh Queue; se falhar, redirecionar ao login. | Invalidar sessão e responder limpo sem expor segredos internos. |
| **`403 Forbidden`** | Autenticado, porém sem permissão de acesso | **NÃO retentar.** Exibir tela/aviso de acesso negado. | Registrar tentativa de violação e auditar permissões. |
| **`404 Not Found`** | Recurso solicitado não existe | **NÃO retentar.** Renderizar estado vazio (*Empty State*) ou página 404. | Retornar problem details informando recurso ausente. |
| **`409 Conflict`** | Conflito de estado ou mutação simultânea de chave | **NÃO retentar cegamente.** Notificar o usuário que a ação já está em andamento. | Proteger atomicidade; retornar detalhes do bloqueio em curso. |
| **`422 Unprocessable Content`** | Validação semântica de regras de negócio falhou | **NÃO retentar.** Mapear e destacar erros pontuais nos campos da UI. | Listar todas as violações em formato estruturado sem exceções internas. |
| **`429 Too Many Requests`** | Cota de taxa ou limite de requisições atingido | **Respeitar `Retry-After`.** Bloquear novas submissões até a expiração do tempo informado. | Incluir cabeçalho `Retry-After` obrigatório e payload informativo. |
| **`500 Internal Server Error`** | Falha não tratada no servidor | **NÃO retentar automaticamente sem jitter.** Exibir tela de erro com Correlation ID. | Alertar observabilidade imediatamente; registrar stack trace internamente. |
| **`502 Bad Gateway`** | Falha de rede entre servidores ou proxy reverso | **Retentar apenas se idempotente**, com backoff exponencial e full jitter. | Monitorar upstream degradado e isolar dependência afetada. |
| **`503 Service Unavailable`** | Servidor sobrecarregado ou circuito aberto | **Respeitar `Retry-After`.** Retentar somente se a operação for idempotente. | Responder com `Retry-After` obrigatório e não enfileirar requisições além da capacidade. |
| **`504 Gateway Timeout`** | Timeout na camada de rede ou proxy | **Atenção em mutações.** Se requisição não for idempotente, não retentar automaticamente. | Cortar conexões com cancelamento em cascata e registrar latência upstream. |

3. **Respeito Obrigatório ao Header `Retry-After`:**
   - Quando o Backend responde com HTTP `429 Too Many Requests` ou HTTP `503 Service Unavailable`, ele DEVE incluir obrigatoriamente o cabeçalho `Retry-After`, expressando o tempo de espera em segundos inteiros (ex: `Retry-After: 30`) ou uma HTTP-date ([RFC 9110 §10.2.3](https://www.rfc-editor.org/rfc/rfc9110#section-10.2.3), que tornou obsoleta a RFC 7231; acesso em 2026-12-07) (`Retry-After: Wed, 09 Sep 2026 15:30:00 GMT`).
   - O Frontend e qualquer cliente automatizado DEVEM suspender ativamente novas chamadas para o recurso afetado até que o prazo expire, protegendo o servidor contra avalanches de requisições de clientes desgovernados.
   - Opcional: anunciar a cota antes do bloqueio com os campos `RateLimit-Policy`/`RateLimit` ([draft-ietf-httpapi-ratelimit-headers-12](https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/), Internet-Draft ativo, ainda não RFC; acesso em 2026-12-07). O `Idempotency-Key` usado nos retries segue o [draft-ietf-httpapi-idempotency-key-header-09](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/) (também Internet-Draft ativo).

---

### 🧩 3. Os 10 Padrões Essenciais de Resiliência

---

#### I. Timeout — O Padrão-Base de Tudo

> **Classificação:** Base de Estabilidade  
> **Problema Central:** Dependências lentas retêm conexões e threads indefinidamente, esgotando os pools do chamador.

##### 💥 O Caso Real

Um endpoint de autenticação chama um serviço de diretório externo de forma síncrona. Durante uma oscilação na rede, o serviço passa a responder em 45 segundos em vez de 30 milissegundos. Sem um timeout explícito, cada requisição de login retém um worker da aplicação por 45 segundos. Com 50 requisições simultâneas, o pool esgota em 3 segundos e a aplicação inteira fica fora do ar — inclusive para usuários que já estavam autenticados.

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Configuração de Timeouts em Cliente HTTP e Banco de Dados (Referência em Python)

```python
import httpx
from fastapi import APIRouter, HTTPException, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/integracoes", tags=["Integracoes"])

# 1. Configuração estrita de timeouts no cliente HTTP
CLIENT_TIMEOUT = httpx.Timeout(
    connect=2.0,   # Máximo de 2s para o handshake TCP/TLS
    read=3.0,      # Máximo de 3s aguardando dados
    write=2.0,     # Máximo de 2s para envio de payload
    pool=5.0       # Máximo de 5s para obter conexão livre do pool
)

async def consultar_servico_externo(item_id: int) -> dict:
    async with httpx.AsyncClient(timeout=CLIENT_TIMEOUT) as client:
        try:
            response = await client.get(f"https://api.externa.com/itens/{item_id}")
            response.raise_for_status()
            return response.json()
        except httpx.TimeoutException as exc:
            # Transforma timeout de rede em erro 504 controlado
            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail="Tempo limite esgotado ao consultar o serviço externo."
            ) from exc

# 2. Timeout defensivo a nível de Banco de Dados
async def consulta_defensiva_banco(session: AsyncSession):
    # Estabelece limite rígido para tempo de execução / lock
    await session.execute(text("SET statement_timeout = 3000;")) # 3 segundos max
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Timeouts Granulares de Conexão e Execução no Banco (Referência em PHP)

```php
namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\Client\ConnectionException;
use Symfony\Component\HttpKernel\Exception\HttpException;

class IntegracaoExternaService
{
    public function consultarItem(int $itemId): array
    {
        try {
            // 1. Timeouts granulares de conexão e resposta
            $response = Http::connectTimeout(2) // 2s max para TCP/TLS handshake
                ->timeout(3)                    // 3s max aguardando resposta
                ->get("https://api.externa.com/itens/{$itemId}");

            if ($response->failed()) {
                throw new HttpException($response->status(), 'Falha na resposta do serviço externo.');
            }

            return $response->json();
        } catch (ConnectionException $e) {
            // Converte timeout ou falha de conexão em erro 504 limpo
            throw new HttpException(504, 'Tempo limite esgotado no serviço externo.', $e);
        }
    }

    public function executarQueryComTimeout(): void
    {
        // 2. Timeout defensivo no banco de dados (ex: PostgreSQL)
        DB::statement("SET statement_timeout = '3000ms';");
    }
}
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Interceptação de Timeout Global e Granular no Cliente (Referência em TypeScript)

```typescript
// 1. Padrão Interceptor Funcional (Timeout Global com override via Headers)
import { HttpInterceptorFn, HttpErrorResponse } from "@angular/common/http";
import { timeout, catchError } from "rxjs/operators";
import { TimeoutError, throwError } from "rxjs";

export const timeoutInterceptor: HttpInterceptorFn = (req, next) => {
  const timeoutDuration = Number(req.headers.get("X-Request-Timeout")) || 5000;
  const cleanReq = req.clone({
    headers: req.headers.delete("X-Request-Timeout"),
  });

  return next(cleanReq).pipe(
    timeout(timeoutDuration),
    catchError((error) => {
      if (error instanceof TimeoutError) {
        console.error(
          `[TimeoutInterceptor] Requisição abortada após ${timeoutDuration}ms: ${req.url}`,
        );
        return throwError(
          () =>
            new HttpErrorResponse({
              status: 504,
              statusText: "Gateway Timeout",
              url: req.url,
              error: {
                message:
                  "O servidor demorou muito para responder. Tente novamente.",
              },
            }),
        );
      }
      return throwError(() => error);
    }),
  );
};

// 2. Padrão Granular no Service com operador timeout() do RxJS
import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { Observable } from "rxjs";

export interface ItemResponse {
  id: number;
  descricao: string;
}

@Injectable({ providedIn: "root" })
export class EstoqueService {
  private readonly http = inject(HttpClient);

  buscarItem(id: number): Observable<ItemResponse> {
    return this.http.get<ItemResponse>(`/api/v1/estoque/${id}`).pipe(
      timeout(3000), // Teto absoluto de 3.000ms para a resposta
      catchError((error) => {
        if (error instanceof TimeoutError) {
          console.error(`[EstoqueService] Timeout na consulta do item ${id}`);
          return throwError(
            () =>
              new Error(
                "O servidor demorou muito para responder. Tente novamente.",
              ),
          );
        }
        return throwError(() => error);
      }),
    );
  }
}
```

##### ⚠️ Regras de Ouro & Armadilhas

- **Cascata Decrescente Obrigatória:** Se a experiência do usuário tem teto de $5s$, a camada de borda deve ter timeout de $<5s$, o backend de $<4s$ e a chamada interna de banco/API de $<3s$ ($A > B > C$). Se o serviço interno tiver timeout maior que o externo, o chamador desistirá antes e o processamento interno será descartado como lixo (_wasted compute_).
- **Calibragem por Métricas Reais:** Nunca defina timeouts por intuição. Utilize $p99 \times 1.5$. Timeouts agressivos demais convertem variações saudáveis de latência em falhas prematuras.

##### ⏱️ Padrão Avançado: Distributed Deadlines (Deadlines Distribuídos e Fail-Fast via W3C Baggage)

Em sistemas distribuídos com chamadas encadeadas em múltiplos saltos ($A \to B \to C \to D$), timeouts estáticos isolados por nó falham em evitar processamento zumbi (*Wasted Compute*):

- **Propagação do Prazo Residual:** O ponto de entrada (API Gateway / BFF) calcula o prazo absoluto da transação (`deadline = now() + 2500ms`) e propaga esse timestamp nos cabeçalhos de contexto distribuído via **W3C Baggage** (`baggage: request-deadline-ms=1730000000000`) e OpenTelemetry Context.
- **Fail-Fast Pró-Ativo no Downstream:** Cada microsserviço subsequente na cadeia calcula o tempo restante antes de executar qualquer operação intensiva:
  $$\text{tempo\_residual} = \text{deadline} - \text{agora}()$$
  Se $\text{tempo\_residual} < \text{custo\_mínimo\_op}$ (ex.: restam $20\text{ms}$ para uma query que exige pelo menos $50\text{ms}$), o serviço aborta preventivamente com `HTTP 504 Gateway Timeout` e header `X-Deadline-Exceeded: true`, poupando banco de dados, CPU e conexões de transações que o cliente já abandonou.
- **Premissa de Relógio Sincronizado (NTP & Clock Drift):** O padrão assume que os nós do cluster mantêm relógios sincronizados via NTP (ex.: Amazon Time Sync Service / Chrony). Para absorver drifts de 1 a 10ms típicos entre zonas de disponibilidade, utilize margem de tolerância:
  $$\text{tempo\_residual} < \text{custo\_mínimo\_op} + 50\text{ms}$$

---

#### II. Retry com Backoff Exponencial & Jitter — Repetir sem Piorar

> **Classificação:** Tolerância a Falhas Transitórias  
> **Problema Central:** Retries ingênuos e instantâneos sobrecarregam dependências em recuperação, disparando o efeito _Thundering Herd_.

##### 💥 O Caso Real

Uma API externa de validação cadastral sofre um pico momentâneo e começa a retornar HTTP 503. Mil clientes configurados com 3 tentativas de repetição imediata reenviam suas requisições no mesmo milissegundo. O tráfego para a API quadruplica no momento de maior estresse, impedindo que ela se recomponha e prolongando a queda por horas.

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Retry com Backoff Exponencial e Full Jitter (Referência em Python)

```python
import httpx
import logging
from tenacity import (
    retry,
    stop_after_attempt,
    wait_random_exponential,
    retry_if_exception_type,
    before_sleep_log
)

logger = logging.getLogger(__name__)

# Configuração de retry com Full Jitter:
# Full Jitter (Brooker/AWS): sleep = random(0, min(cap, base * 2**attempt))
@retry(
    stop=stop_after_attempt(3),                            # Máximo 3 tentativas
    wait=wait_random_exponential(multiplier=0.2, max=2.0), # Backoff exponencial (0.2s a 2s) com Jitter aleatório
    retry=retry_if_exception_type((httpx.TransportError, httpx.NetworkError)), # Apenas transitórios
    reraise=True,
    before_sleep=before_sleep_log(logger, logging.WARNING)
)
async def disparar_webhook_resiliente(client: httpx.AsyncClient, payload: dict, event_id: str) -> httpx.Response:
    # POST não é idempotente: a mesma Idempotency-Key em todas as tentativas permite ao receptor deduplicar.
    response = await client.post(
        "https://api.externa.com/v1/eventos",
        json=payload,
        headers={"Idempotency-Key": event_id},
    )
    if response.status_code in {502, 503, 504}:
        raise httpx.NetworkError(f"Erro transitório de infraestrutura: {response.status_code}")
    return response
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Política de Retry com Jitter e Filtro de Erros Transitórios (Referência em PHP)

```php
namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Http\Client\RequestException;

class WebhookDispatcherService
{
    public function disparar(array $payload)
    {
        return Http::retry(
            3, // Máximo de 3 tentativas
            function (int $attempt, \Exception $exception) {
                // Backoff exponencial com Full Jitter: random(0, min(teto, 150ms * 2^(attempt-1))), teto de 3s
                // O teto é aplicado antes do sorteio, para que o intervalo nunca ultrapasse 3s.
                $cap = 3000;
                $exponential = 150 * (2 ** ($attempt - 1));
                $delayMs = random_int(0, min($cap, $exponential));

                Log::warning("[HttpRetry] Tentativa {$attempt} falhou. Novo retry em {$delayMs}ms");
                return $delayMs;
            },
            function (\Exception $exception, $request) {
                // NUNCA retentar erros 4xx de cliente/validação
                if ($exception instanceof RequestException && $exception->response) {
                    return $exception->response->serverError(); // Apenas 5xx
                }
                return true; // Falhas de conexão/transporte de rede
            }
        )->post('https://api.externa.com/v1/eventos', $payload);
    }
}
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Interceptor de Retry com Jitter em Operações Idempotentes (Referência em TypeScript)

```typescript
// 1. Interceptor Funcional Global com Jitter
import { HttpInterceptorFn, HttpErrorResponse } from "@angular/common/http";
import { retry, timer } from "rxjs";

export const retryWithJitterInterceptor: HttpInterceptorFn = (req, next) => {
  const isSafeForRetry =
    ["GET", "HEAD", "OPTIONS", "PUT", "DELETE"].includes(req.method) ||
    req.headers.has("Idempotency-Key");

  if (!isSafeForRetry) {
    return next(req);
  }

  return next(req).pipe(
    retry({
      count: 3,
      delay: (error: unknown, retryCount: number) => {
        if (
          error instanceof HttpErrorResponse &&
          error.status > 0 &&
          error.status < 500
        ) {
          throw error;
        }

        const exponentialDelay = 150 * Math.pow(2, retryCount - 1);
        const jitter = Math.random() * exponentialDelay;
        const finalDelay = Math.min(jitter, 2500);

        console.warn(
          `[RetryInterceptor] Tentativa ${retryCount}/3 para ${req.url}. Delay: ${finalDelay.toFixed(0)}ms`,
        );
        return timer(finalDelay);
      },
    }),
  );
};

// 2. Implementação Direta no Service Angular
import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { Observable } from "rxjs";

@Injectable({ providedIn: "root" })
export class NotificacaoService {
  private readonly http = inject(HttpClient);

  enviarNotificacao(dados: Record<string, unknown>): Observable<unknown> {
    return this.http.post("/api/v1/notificacoes", dados).pipe(
      retry({
        count: 3,
        delay: (error: unknown, retryCount: number) => {
          if (
            error instanceof HttpErrorResponse &&
            error.status > 0 &&
            error.status < 500
          ) {
            throw error;
          }

          const exponentialDelay = 150 * Math.pow(2, retryCount - 1);
          const jitter = Math.random() * exponentialDelay;
          const finalDelay = Math.min(jitter, 3000);

          console.warn(
            `[NotificacaoService] Tentativa ${retryCount} falhou. Novo retry em ${finalDelay.toFixed(0)}ms`,
          );
          return timer(finalDelay);
        },
      }),
    );
  }
}
```

##### ⚠️ Regras de Ouro & Armadilhas

- **Jitter é Obrigatório:** O jitter (adicionar aleatoriedade ao tempo de espera) é a única proteção que desincroniza os clientes e evita o _Thundering Herd_.
- **Apenas Operações Idempotentes:** NUNCA execute retry automático em endpoints POST não-idempotentes (como pagamento direto sem chave única).
- **Retry Budget:** Limite a porcentagem global de tráfego que pode ser gasta em retries (ex: no máximo 10% das chamadas). Se mais de 10% falharem, o problema não é transitório.

---

#### III. Circuit Breaker — Falhar Rápido para Poder Recuperar

> **Classificação:** Isolamento de Falhas Persistentes  
> **Problema Central:** Quando um serviço externo já está fora do ar, continuar enviando requisições desperdiça conexões e trava o chamador.

##### 💥 O Caso Real

Um gateway externo de validação antifraude fica indisponível após um incidente de infraestrutura. Cada checkout gasta 5 segundos de timeout tentando consultá-lo. As requisições acumulam na fila e a API inteira trava. Com o Circuit Breaker, após 5 falhas consecutivas o circuito abre: os próximos 10.000 checkouts ignoram a rede externa instantaneamente em $<1ms$, desviam para o fluxo de contingência e mantêm a plataforma saudável.

##### 🔄 Estados do Disjuntor

```
      [ CLOSED ] ──(Taxa de falha > Limiar na janela)──► [ OPEN ]
          ▲                                                 │
          │                                        (Reset Timeout expira)
     (Sucesso no                                            │
      teste)                                                ▼
          └─────────── [ HALF-OPEN ] ◄──────────────────────┘
                               │
                     (Falha no teste de sonda)
                               ▼
                            [ OPEN ]
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Máquina de Estados de Circuit Breaker Assíncrona (Referência em Python)

```python
import asyncio
import time
import logging
from typing import Callable, Any
from fastapi import HTTPException, status

logger = logging.getLogger(__name__)

class AsyncCircuitBreaker:
    # Implementação assíncrona de Circuit Breaker para serviços de backend
    def __init__(self, fail_max: int = 5, reset_timeout_seconds: float = 30.0):
        self.fail_max = fail_max
        self.reset_timeout = reset_timeout_seconds
        self.state = "CLOSED"
        self.failure_count = 0
        self.last_failure_time = 0.0

    async def call(self, func: Callable, *args, **kwargs) -> Any:
        now = time.monotonic()

        # Transição OPEN -> HALF-OPEN
        if self.state == "OPEN":
            if now - self.last_failure_time > self.reset_timeout:
                logger.info("[CircuitBreaker] Transicionando para HALF-OPEN (Testando dependência)")
                self.state = "HALF-OPEN"
            else:
                # Falha rápida imediata sem chamar a rede
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="Serviço temporariamente indisponível (Circuito Aberto)."
                )

        try:
            result = await func(*args, **kwargs)
            if self.state == "HALF-OPEN":
                logger.info("[CircuitBreaker] Teste com sucesso. Circuito redefinido para CLOSED.")
                self.state = "CLOSED"
                self.failure_count = 0
            return result
        except Exception as exc:
            self.failure_count += 1
            self.last_failure_time = now
            logger.warning(f"[CircuitBreaker] Falha registrada ({self.failure_count}/{self.fail_max}): {exc}")

            if self.failure_count >= self.fail_max or self.state == "HALF-OPEN":
                logger.error("[CircuitBreaker] Limite atingido! Circuito transicionou para OPEN.")
                self.state = "OPEN"
            raise exc

payment_gateway_circuit_breaker = AsyncCircuitBreaker(fail_max=5, reset_timeout_seconds=20.0)
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Circuit Breaker Distribuído em Camada de Cache Compartilhado (Referência em PHP)

```php
namespace App\Services\Resilience;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpKernel\Exception\HttpException;

class CircuitBreaker
{
    public function __construct(
        private string $serviceName,
        private int $failMax = 5,
        private int $resetTimeoutSeconds = 30
    ) {}

    public function execute(callable $callback): mixed
    {
        $stateKey = "circuit:{$this->serviceName}:state";
        $failsKey = "circuit:{$this->serviceName}:fails";
        $lastFailKey = "circuit:{$this->serviceName}:last_fail";

        $state = Cache::get($stateKey, 'CLOSED');
        $lastFail = (float) Cache::get($lastFailKey, 0);

        if ($state === 'OPEN') {
            if (microtime(true) - $lastFail > $this->resetTimeoutSeconds) {
                Cache::put($stateKey, 'HALF-OPEN', $this->resetTimeoutSeconds);
                $state = 'HALF-OPEN';
            } else {
                throw new HttpException(503, "Serviço {$this->serviceName} indisponível temporariamente (Circuito Aberto).");
            }
        }

        try {
            $result = $callback();

            if ($state === 'HALF-OPEN') {
                Cache::put($stateKey, 'CLOSED');
                Cache::forget($failsKey);
                Log::info("[CircuitBreaker] Serviço {$this->serviceName} recuperado. Circuito CLOSED.");
            }

            return $result;
        } catch (\Throwable $e) {
            $fails = (int) Cache::increment($failsKey);
            Cache::put($lastFailKey, microtime(true), $this->resetTimeoutSeconds * 2);

            if ($fails >= $this->failMax || $state === 'HALF-OPEN') {
                Cache::put($stateKey, 'OPEN', $this->resetTimeoutSeconds);
                Log::error("[CircuitBreaker] Limite de falhas atingido para {$this->serviceName}. Circuito OPEN.");
            }

            throw $e;
        }
    }
}
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Gerenciamento de Estado de Circuit Breaker no Cliente (Referência em TypeScript)

```typescript
import { Injectable, signal, computed } from "@angular/core";

@Injectable({ providedIn: "root" })
export class CircuitBreakerStateService {
  private readonly falhasConsecutivas = signal<number>(0);
  private readonly ultimaFalha = signal<number>(0);
  private readonly timeoutResetMs = 30000; // 30s
  private readonly limiteFalhas = 5;

  readonly isCircuitoAberto = computed(() => {
    if (this.falhasConsecutivas() < this.limiteFalhas) return false;
    const tempoDecorrido = Date.now() - this.ultimaFalha();
    return tempoDecorrido < this.timeoutResetMs;
  });

  registrarSucesso(): void {
    this.falhasConsecutivas.set(0);
  }

  registrarFalha(): void {
    this.falhasConsecutivas.update((f) => f + 1);
    this.ultimaFalha.set(Date.now());
  }
}
```

---

#### IV. Fallback & Graceful Degradation — Degradação Controlada

> **Classificação:** Proteção de Experiência do Usuário (UX)  
> **Problema Central:** Falhas em funcionalidades periféricas ou não-críticas derrubam a aplicação inteira em vez de fornecer uma experiência simplificada.

##### 💥 O Caso Real

No painel principal da aplicação, a página inicial agrega 4 componentes: Perfil do Usuário, Notificações Urgentes, Clima/Tempo e Feed de Aniversariantes. O serviço de terceiros que fornece o Clima entra em manutenção e retorna HTTP 500. Sem fallback defensivo, a página inteira falha e o usuário não consegue trabalhar. Com o Fallback gracioso, o widget de clima exibe uma mensagem amigável ("Previsão indisponível") e todas as funcionalidades essenciais operam normalmente.

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Degradação Graciosa com Cache Stale de Contingência (Referência em Python)

```python
import json
import logging
from typing import List

logger = logging.getLogger(__name__)

async def obter_noticias_com_fallback(cache_client, api_client) -> List[dict]:
    CACHE_KEY = "noticias_home_stale"

    # 1. Tenta obter dados frescos da API primária
    try:
        dados_frescos = await api_client.buscar_noticias_recentes()
        await cache_client.set(CACHE_KEY, json.dumps(dados_frescos), ex=86400)
        return dados_frescos
    except Exception as exc:
        # 2. Registra o incidente na telemetria (nunca silenciar falhas)
        logger.warning(f"[GracefulDegradation] API de notícias indisponível ({exc}). Acionando cache stale.")

        # 3. Fallback Nível 1: Cache Antigo/Stale
        dados_stale = await cache_client.get(CACHE_KEY)
        if dados_stale:
            return json.loads(dados_stale)

        # 4. Fallback Nível 2: Lista vazia segura
        return []
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Hierarquia de Fallback com Cache em Memória (Referência em PHP)

```php
namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class FeedNoticiasService
{
    public function obterFeed(): array
    {
        $staleKey = 'feed_noticias_stale';

        try {
            $response = Http::timeout(2)->get('https://api.externa.com/v1/feed');
            if ($response->successful()) {
                $dados = $response->json();
                Cache::put($staleKey, $dados, now()->addHours(24));
                return $dados;
            }
        } catch (\Throwable $e) {
            Log::warning("[GracefulDegradation] API de feed falhou ({$e->getMessage()}). Buscando fallback.");
        }

        // Fallback Nível 1: Cache Stale
        if (Cache::has($staleKey)) {
            return Cache::get($staleKey);
        }

        // Fallback Nível 2: Resposta padrão segura
        return [];
    }
}
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Fallback Reativo e Modo Degradado na Interface (Referência em TypeScript)

```typescript
import { Injectable, inject, signal } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { of } from "rxjs";
import { catchError, tap } from "rxjs/operators";

export interface FeedItem {
  id: number;
  titulo: string;
}

@Injectable({ providedIn: "root" })
export class PainelPrincipalService {
  private readonly http = inject(HttpClient);
  readonly emModoDegradado = signal<boolean>(false);

  carregarFeed() {
    return this.http.get<FeedItem[]>("/api/v1/feed").pipe(
      tap(() => this.emModoDegradado.set(false)),
      catchError((err) => {
        console.warn(
          "[PainelPrincipal] Falha no feed. Ativando fallback visual.",
        );
        this.emModoDegradado.set(true);
        return of([] as FeedItem[]);
      }),
    );
  }
}
```

##### ⚠️ Regras de Ouro

- **Hierarquia de Degradação:** Dado Fresco ➔ Cache _Stale_ (Memória/Local) ➔ Valor Estático Seguro (Default) ➔ Mensagem Honesta de Indisponibilidade.
- **Nunca Mascarar Falhas sem Log:** Toda execução de fallback deve emitir log estruturado e métrica para o painel de observabilidade. Fallbacks sem monitoramento ocultam bugs graves.

---

#### V. Bulkhead — Compartimentos Estanques (Isolamento de Recursos)

> **Classificação:** Isolamento de Carga  
> **Problema Central:** O consumo excessivo de recursos por um fluxo secundário ou consumidor abusivo esgota o pool compartilhado da aplicação.

##### 💥 O Caso Real

O módulo financeiro do sistema possui dois tipos de operação: (1) Consulta rápida de saldo (chamada 10.000 vezes ao dia, latência média de 40ms) e (2) Emissão de Relatório Analítico em PDF (chamada 30 vezes ao dia, consome 12 segundos e muita CPU). Sem isolamento, no fechamento do mês vários usuários geram relatórios simultaneamente. Os relatórios tomam todas as conexões do backend. Ninguém mais consegue consultar saldo ou autenticar no sistema.

```
SEM BULKHEAD (Pool Único Compartilhado):
[ Relatório Lento ] ──┐
[ Relatório Lento ] ──┼──► [ Pool Global (100 conexões) ] ◄── [ Login Bloqueado! ]
[ Relatório Lento ] ──┘     (100% Ocupado por Relatórios)

COM BULKHEAD (Semáforos / Pools Isolados):
[ Relatórios ] ──────────► [ Semáforo Relatórios (Max 5)  ] ──► Fila controlada
[ Consultas Rápidas ] ───► [ Semáforo Consultas (Max 80)   ] ──► 100% Disponível!
```

> [!IMPORTANT]
> **Resiliência em Integrações com Diretórios Corporativos (Active Directory / LDAP):**
> Domain Controllers (DCs) são infraestruturas críticas e compartilhadas que operam sob limites restritos de conexões simultâneas de bind. Requisições de autenticação corporativa devem obrigatoriamente operar sob um **Bulkhead dedicado de conexões** (ex.: máximo de 20 a 50 sockets por instância da aplicação) e **Timeout estrito de 3 a 5 segundos**, prevenindo que tempestades de requisições ou ataques volumétricos esgotem os sockets do Active Directory e degradem outros serviços corporativos dependentes (DNS, Kerberos, SMB).

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Bulkhead com Semáforos Assíncronos por Tipo de Carga (Referência em Python)

```python
import asyncio
from fastapi import APIRouter, HTTPException, status

router = APIRouter(prefix="/financeiro", tags=["Financeiro"])

# Limites estritos de concorrência por tipo de carga (Compartimentos estanques)
BULKHEAD_CONSULTAS_SALDO = asyncio.Semaphore(100) # Permite até 100 consultas simultâneas
BULKHEAD_RELATORIOS_PESADOS = asyncio.Semaphore(5)  # Permite no máximo 5 relatórios simultâneos

@router.get("/saldo/{conta_id}")
async def obter_saldo(conta_id: int):
    # Rota prioritária com alta concorrência
    async with BULKHEAD_CONSULTAS_SALDO:
        return {"conta_id": conta_id, "saldo": 450.00}

@router.post("/relatorio-analitico")
async def gerar_relatorio_analitico():
    # Se já houver 5 relatórios rodando, rejeita imediatamente com 429
    if BULKHEAD_RELATORIOS_PESADOS.locked():
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Capacidade máxima de relatórios em processamento. Tente em 1 minuto."
        )

    async with BULKHEAD_RELATORIOS_PESADOS:
        await asyncio.sleep(8.0) # Processamento intensivo
        return {"status": "Relatório gerado com sucesso"}
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Isolamento de Concorrência e Processamento por Fila (Referência em PHP)

```php
namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use App\Jobs\GerarRelatorioAnaliticoJob;
use Symfony\Component\HttpKernel\Exception\HttpException;

class RelatorioController extends Controller
{
    public function gerar(Request $request)
    {
        // 1. Bulkhead em memória / lock com limite estrito de concorrência
        $executando = RateLimiter::attempt(
            'bulkhead:relatorios-pesados',
            $maxAttempts = 5,
            function () use ($request) {
                // Despacha para fila isolada de baixa prioridade/pesada
                GerarRelatorioAnaliticoJob::dispatch($request->all())
                    ->onQueue('reports-heavy');
            },
            $decaySeconds = 60
        );

        if (!$executando) {
            throw new HttpException(429, 'Capacidade máxima de relatórios em processamento atingida.');
        }

        return response()->json(['message' => 'Relatório enfileirado para processamento.']);
    }
}
```

> **Nota de Arquitetura de Filas e Concorrência:** Configure workers dedicados em seu orquestrador de processos com concorrência estrita por criticidade de carga:
>
> ```bash
> # Worker Transacional Prioritário
> php artisan queue:work --queue=high,default --concurrency=20
> # Worker Isolado para Tarefas Pesadas (Bulkhead Físico)
> php artisan queue:work --queue=reports-heavy --concurrency=2
> ```

---

#### VI. Rate Limiting, Throttling & Load Shedding — Proteção de Carga

> **Classificação:** Estabilidade e Proteção contra Saturação  
> **Problema Central:** Sistemas que tentam atender a todo custo mais requisições do que suportam acabam degradando a latência de todos os clientes até a queda total.

##### 💥 O Caso Real

Um script automatizado entra em loop infinito e envia 4.000 requisições por segundo para o endpoint de busca. O banco de dados bate 100% de CPU. Com Rate Limiting (Token Bucket), o cliente abusivo recebe instantaneamente HTTP 429 com o cabeçalho `Retry-After: 60`, e as requisições legítimas continuam sendo respondidas em menos de 15ms.

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Algoritmo Token Bucket para Proteção de Endpoints (Referência em Python)

```python
import time
from fastapi import Request, HTTPException, status

class TokenBucketRateLimiter:
    # Algoritmo Token Bucket em memória (idealmente centralizado via Redis em cluster)
    def __init__(self, capacidade: int = 60, taxa_recarga_por_segundo: float = 1.0):
        self.capacidade = capacidade
        self.taxa = taxa_recarga_por_segundo
        self.tokens = float(capacidade)
        self.ultimo_timestamp = time.monotonic()

    def consumir(self, tokens_necessarios: int = 1) -> bool:
        agora = time.monotonic()
        tempo_passado = agora - self.ultimo_timestamp
        self.ultimo_timestamp = agora

        # Repõe tokens proporcionalmente ao tempo decorrido
        self.tokens = min(self.capacidade, self.tokens + tempo_passado * self.taxa)

        if self.tokens >= tokens_necessarios:
            self.tokens -= tokens_necessarios
            return True
        return False

limiter_pesquisa = TokenBucketRateLimiter(capacidade=30, taxa_recarga_por_segundo=5.0)

async def rate_limit_guard(request: Request):
    if not limiter_pesquisa.consumir():
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Limite de requisições excedido.",
            headers={"Retry-After": "5"}
        )
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Rate Limiting por Chave de Usuário/IP com Retry-After (Referência em PHP)

```php
namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\Support\Providers\RouteServiceProvider as ServiceProvider;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;

class RouteServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        // Define limitador de taxa por usuário autenticado ou IP
        RateLimiter::for('api-pesquisa', function (Request $request) {
            return Limit::perMinute(60)
                ->by($request->user()?->id ?: $request->ip())
                ->response(function (Request $request, array $headers) {
                    return response()->json([
                        'message' => 'Limite de requisições excedido. Reduza o volume de chamadas.',
                    ], 429, [
                        'Retry-After' => $headers['Retry-After'] ?? 60,
                    ]);
                });
        });
    }
}
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Debounce e Cancelamento de Requisições Obsoletas no Cliente (Referência em TypeScript)

```typescript
import { Component, inject, DestroyRef } from "@angular/core";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { HttpClient } from "@angular/common/http";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { debounceTime, distinctUntilChanged, switchMap } from "rxjs/operators";

@Component({
  selector: "app-busca-itens",
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <input
      type="text"
      [formControl]="buscaControl"
      placeholder="Digite para pesquisar..."
      class="rounded border border-border bg-canvas px-3 py-2 text-sm text-ink"
    />
  `,
})
export class BuscaItensComponent {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  readonly buscaControl = new FormControl("");

  constructor() {
    this.buscaControl.valueChanges
      .pipe(
        // 1. Aguarda 300ms de inatividade após o último toque no teclado
        debounceTime(300),
        // 2. Não dispara se o termo for idêntico ao anterior
        distinctUntilChanged(),
        // 3. Cancela requisições anteriores em voo se um novo termo chegar
        switchMap((termo) =>
          this.http.get<any[]>(`/api/v1/itens/busca?q=${termo}`),
        ),
        // 4. Previne vazamento de memória e cancela streams quando o componente é destruído
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (resultados) => console.log("Resultados:", resultados),
        error: (err) => console.error("Erro na busca:", err),
      });
  }
}
```

##### 🚦 Padrão Avançado: Adaptive Concurrency Limits (Limitação Adaptativa via Lei de Little)

Limites estáticos de concorrência (`max_connections = 100`) são perigosos: ou subutilizam o hardware em períodos normais ou causam esgotamento de threads quando o banco fica momentaneamente lento. A limitação adaptativa aplica a **Lei de Little** ($L = \lambda W$) e algoritmos de controle de congestionamento de rede (**TCP Vegas / CoDel / Netflix Concurrency Limits**):

- **Monitoramento de RTT:** O limitador mede continuamente o tempo mínimo de resposta em carga ideal ($RTT_{\min}$) e o tempo de resposta mediano da janela recente ($RTT$).
- **Detecção de Filas:** Quando $RTT > RTT_{\min} \times \alpha$, o sistema detecta que o hardware começou a enfileirar requisições em vez de processá-las em paralelo.
- **Ajuste Dinâmico (AIMD):** O teto de concorrência permitida é reduzido multiplicativamente para proteger o servidor contra colapso (*Load Shedding* descartando requisições com `HTTP 503` ou `HTTP 429`); quando a latência volta ao $RTT_{\min}$, o teto é ampliado aditivamente.

##### 🛡️ Padrão Avançado: Defesas contra Cache Stampede (Dogpiling / Thundering Herd em Caching)

Quando uma chave de cache muito consultada expira, múltiplos nós podem emitir simultaneamente queries pesadas contra o banco primário:

1. **XFetch Probabilístico:** Algoritmo estatístico que antecipa a revalidação da chave em background antes da expiração:
   $$\Delta t - \beta \cdot \delta \cdot \ln(\text{rand}()) < 0$$
   Onde $\Delta t$ é o tempo até expirar, $\delta$ é o tempo de computação da chave e $\beta > 0$ é a agressividade (calibragem padrão $\beta = 1.0$). A função $\text{rand}()$ deve ser um gerador pseudo-aleatório leve da biblioteca padrão (ex.: `random.random()` em Python ou `Math.random()` em TypeScript), dispensando geradores criptográficos (`secrets`). À medida que o TTL se aproxima do fim, a chance de um cliente recomputar a chave silenciosamente em background sobe assintoticamente para 100%, eliminando o instante de *cache miss* total.
2. **Single-Flight Distributed Mutex:** Utiliza lock atômico distribuído no Redis (`SET lock_key token NX PX 5000`) para que apenas um único worker execute o cálculo pesado no banco de dados, enquanto os demais aguardam ou servem temporariamente o valor *stale* (*Stale-While-Revalidate*).

---

#### VII. Dead Letter Queue (DLQ) — Tratamento de Mensagens Envenenadas

> **Classificação:** Mensageria Assíncrona & Resiliência de Filas  
> **Problema Central:** Mensagens malformadas (_Poison Messages_) causam exceções no consumidor, são reentregues infinitamente e bloqueiam toda a fila de processamento.

##### 💥 O Caso Real

Um lote de notificações assíncronas contém uma mensagem cujo payload tem um campo nulo inesperado. O worker da fila lança exceção não tratada. A mensagem volta ao topo da fila e é imediatamente reprocessada pelo mesmo ou outro worker. Durante 6 horas, 150.000 mensagens válidas ficam represadas atrás da mensagem corrompida.

```
Fila Principal ──► [ Consumidor ] ──(Exceção)──► Tentativa 1..N
                         ▲                              │
                         └──────(Reenfileira)───────────┘
                                                        │ (N > MaxRetries)
                                                        ▼
                                             [ Dead Letter Queue (DLQ) ]
                                             (Alerta emitido + Redrive após fix)
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Consumidor Assíncrono com Dead-Letter Guard (Referência em Python)

```python
import json
import logging
from typing import Dict, Any

logger = logging.getLogger(__name__)

MAX_TENTATIVAS = 3

async def processar_mensagem_com_dlq(broker_client, mensagem_raw: Dict[str, Any]):
    tentativas = mensagem_raw.get("tentativas", 0)
    mensagem_id = mensagem_raw.get("id")

    try:
        payload = json.loads(mensagem_raw["body"])
        await executar_processamento_negocio(payload)
        await broker_client.ack(mensagem_id)

    except Exception as exc:
        tentativas += 1
        logger.error(f"[Worker] Erro na mensagem {mensagem_id} (Tentativa {tentativas}/{MAX_TENTATIVAS}): {exc}")

        if tentativas >= MAX_TENTATIVAS:
            logger.critical(f"[DLQ] Mensagem {mensagem_id} envenenada! Movendo para a Dead Letter Queue.")
            await broker_client.enviar_para_dlq(
                payload=mensagem_raw,
                motivo_erro=str(exc),
                total_tentativas=tentativas
            )
            await broker_client.ack(mensagem_id) # Desbloqueia a fila principal
        else:
            mensagem_raw["tentativas"] = tentativas
            await broker_client.reagendar_com_delay(mensagem_raw, delay_segundos=10 * tentativas)
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Manipulação de Falhas Fatais e Isolamento em DLQ (Referência em PHP)

```php
namespace App\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\DB;
use Throwable;

class ProcessarNotificacaoJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;                // Teto de 3 tentativas
    public array $backoff = [10, 30, 60]; // Backoff incremental em segundos

    public function __construct(public array $payload) {}

    public function handle(): void
    {
        if (!isset($this->payload['destinatario'])) {
            throw new \InvalidArgumentException("Payload sem destinatario.");
        }
    }

    public function failed(Throwable $exception): void
    {
        // Acionado automaticamente quando as 3 tentativas forem esgotadas
        Log::critical("[DLQ] Job movido para Dead Letter Queue: {$exception->getMessage()}", [
            'payload' => $this->payload,
            'exception' => $exception->getTraceAsString()
        ]);

        // Grava no repositório de DLQ para inspeção e posterior redrive
        DB::table('dead_letter_jobs')->insert([
            'queue' => $this->queue ?? 'default',
            'payload' => json_encode($this->payload),
            'exception' => $exception->getMessage(),
            'failed_at' => now(),
        ]);
    }
}
```

---

#### VIII. Idempotência — O Alicerce da Consistência Distribuída

> **Classificação:** Consistência e Confiabilidade Transacional  
> **Problema Central:** Retries e reentregas de mensagens em rede instável duplicam efeitos colaterais (cobranças financeiras, pedidos criados, disparos de e-mail).

##### 💥 O Caso Real

O usuário clica no botão "Aprovar Transação". O backend processa o débito com sucesso, mas a conexão cai milissegundos antes da resposta HTTP 200 chegar ao cliente. O frontend ou o usuário retenta a requisição. Sem chave de idempotência, o backend executa a transação novamente, debitando o usuário em duplicidade.

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Reserva Atômica de Idempotência no Banco de Dados (Referência em Python)

```python
import hashlib
import json

from fastapi import APIRouter, Header, HTTPException, Request, status, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import IntegrityError
from sqlalchemy import select, insert, update, delete

router = APIRouter(prefix="/transacoes", tags=["Transacoes"])

@router.post("")
async def processar_transacao_idempotente(
    payload: dict,
    request: Request,
    idempotency_key: str = Header(..., alias="Idempotency-Key"),
    # 0. AuthN/AuthZ (RBAC + posse/tenant) resolvidos ANTES de tocar na chave:
    #    um 401/403 nunca "queima" a Idempotency-Key.
    usuario: Usuario = Depends(exigir_permissao("TRANSACAO_APROVAR")),
    db: AsyncSession = Depends(get_db_session)
):
    # Chave escopada por tenant + usuário + rota: a mesma Idempotency-Key enviada
    # por outro tenant/usuário NUNCA colide nem devolve resposta cacheada alheia.
    chave = f"{usuario.tenant_id}:{usuario.id}:{request.url.path}:{idempotency_key}"
    # Hash canônico do payload: mesma chave com corpo diferente é erro de cliente.
    hash_payload = hashlib.sha256(
        json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()

    # 1. Reserva atomicamente a chave no banco ANTES de executar o efeito
    try:
        stmt_reserva = insert(IdempotencyRecord).values(
            chave=chave,
            hash_payload=hash_payload,
            status="PROCESSING"
        )
        await db.execute(stmt_reserva)
        await db.commit()
    except IntegrityError:
        await db.rollback()
        stmt_consulta = select(IdempotencyRecord).where(IdempotencyRecord.chave == chave)
        registro = (await db.execute(stmt_consulta)).scalar_one_or_none()

        if registro and registro.hash_payload != hash_payload:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Idempotency-Key reutilizada com payload diferente."
            )

        if registro and registro.status == "DONE":
            # Retorna exatamente o resultado gravado previamente
            return registro.response_payload

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Operação já em processamento por outra requisição simultânea."
        )

    # 2. Executa o efeito colateral UMA ÚNICA VEZ
    efeito_executado = False
    try:
        # A mesma chave é repassada ao provedor externo para deduplicação do lado dele
        resultado = await executar_transacao_externa(payload, idempotency_key=chave)
        efeito_executado = True

        # 3. Atualiza o registro para DONE
        stmt_update = update(IdempotencyRecord).where(
            IdempotencyRecord.chave == chave
        ).values(status="DONE", response_payload=resultado)
        await db.execute(stmt_update)
        await db.commit()
        return resultado
    except Exception:
        await db.rollback()
        # Libera a reserva só se o efeito NÃO ocorreu: sem isso a retentativa veria PROCESSING indefinidamente
        if not efeito_executado:
            await db.execute(delete(IdempotencyRecord).where(IdempotencyRecord.chave == chave))
            await db.commit()
        raise
```

> **Notas do exemplo:** `chave` já contém tenant, usuário e rota, por isso a coluna `chave` deve ter índice único; `hash_payload` é gravado junto para a comparação que devolve `422`. Se o efeito ocorreu e o `DONE` falhou, a reserva **não** é liberada: reexecutar o efeito duplicaria o débito, nem mesmo após TTL. Nesse caso, reconcilie pelo provedor externo (que recebe a mesma chave) ou pelo resultado gravado. Um `PROCESSING` órfão por crash antes do efeito pode expirar por TTL com segurança, para que a retentativa após o prazo reassuma a chave em vez de receber `409` indefinidamente.

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Middleware de Idempotência com Lock Distribuído e Cache (Referência em PHP)

```php
namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

class IdempotencyMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $idempotencyKey = $request->header('Idempotency-Key');
        if (!$idempotencyKey) {
            return $next($request);
        }

        $lockKey = "idempotency:lock:{$idempotencyKey}";
        $cacheKey = "idempotency:response:{$idempotencyKey}";

        // 1. Se a resposta já foi gravada com sucesso, retorna cache instantaneamente
        if ($cachedResponse = Cache::get($cacheKey)) {
            return response()->json($cachedResponse['data'], $cachedResponse['status']);
        }

        // 2. Lock atômico com timeout de 30s para evitar processamentos simultâneos
        $lock = Cache::lock($lockKey, 30);
        if (!$lock->get()) {
            return response()->json(['message' => 'Operação já em processamento.'], 409);
        }

        try {
            $response = $next($request);

            // 3. Salva a resposta bem-sucedida por 24h
            if ($response->isSuccessful()) {
                Cache::put($cacheKey, [
                    'data' => json_decode($response->getContent(), true),
                    'status' => $response->getStatusCode(),
                ], now()->addHours(24));
            }

            return $response;
        } finally {
            $lock->release();
        }
    }
}
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Injeção de Idempotency-Key e Retentativa Segura no Cliente (Referência em TypeScript)

```typescript
// 1. Interceptor Funcional que anexa Idempotency-Key
import { HttpInterceptorFn } from "@angular/common/http";

export const idempotencyInterceptor: HttpInterceptorFn = (req, next) => {
  if (
    req.method === "POST" &&
    req.headers.has("X-Require-Idempotency") &&
    !req.headers.has("Idempotency-Key")
  ) {
    const key = crypto.randomUUID();
    const mutatedReq = req.clone({
      headers: req.headers
        .set("Idempotency-Key", key)
        .delete("X-Require-Idempotency"),
    });
    return next(mutatedReq);
  }

  return next(req);
};

// 2. Exemplo no Service mantendo chave estável em retries
import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { Observable, retry } from "rxjs";

@Injectable({ providedIn: "root" })
export class TransacaoService {
  private readonly http = inject(HttpClient);

  executarTransacao(dados: Record<string, unknown>): Observable<unknown> {
    const idempotencyKey = crypto.randomUUID();

    return this.http
      .post("/api/v1/transacoes", dados, {
        headers: {
          "Idempotency-Key": idempotencyKey,
        },
      })
      .pipe(
        // Seguro para retentar exatamente porque o backend é idempotente
        retry({ count: 2, delay: 500 }),
      );
  }
}
```

##### Idempotência não basta: Concorrência em Aprovações e Mutações de Estado

A `Idempotency-Key` protege o **retry do mesmo clique**. Ela não impede que **dois aprovadores distintos** (ou duas abas) decidam o mesmo registro ao mesmo tempo, cada um com sua própria chave. Fluxos financeiros e de aprovação exigem, além da idempotência:

1. **Máquina de Estados no Servidor:** a transição só é válida a partir do estado de origem esperado (`PENDING → APPROVED`). Implemente como `UPDATE ... SET status='APPROVED' WHERE id = :id AND status = 'PENDING'` e trate `rowcount == 0` como conflito (`409`), nunca como sucesso silencioso.
2. **Lock Otimista (`version` / `ETag`):** o cliente envia `If-Match` (ou `version`) lido na tela; o servidor compara na escrita (`WHERE id = :id AND version = :version`) e responde `412`/`409` se o registro mudou. Use `SELECT ... FOR UPDATE` apenas quando a decisão depender de múltiplas linhas (ex.: saldo e limite).
3. **Segregação de Funções (SoD):** quem criou ou solicitou a operação não pode aprová-la; a regra é validada no backend junto do RBAC, não na visibilidade do botão.
4. **Ordem das Barreiras:** AuthN → RBAC/ownership/tenant → validação de payload → reserva da `Idempotency-Key` → transição de estado com lock otimista (itens 1 e 2, não ilustrados no exemplo acima) → efeito colateral. Falhas de autorização nunca consomem a chave.

---

#### IX. Transactional Outbox Pattern — Publicação Confiável de Eventos

> **Classificação:** Confiabilidade em Mensageria e Arquitetura Orientada a Eventos
> **Problema Central:** O padrão _Dual-Write_ (gravar no banco e publicar no broker de mensageria em passos separados) gera inconsistências irreversíveis quando a aplicação sofre crash ou a rede do broker falha logo após o commit no banco de dados.

##### 💥 O Caso Real

Um pedido de compra é inserido no PostgreSQL. Logo em seguida, o backend tenta publicar o evento `PedidoCriado` no RabbitMQ/Kafka. O broker está temporariamente indisponível. O pedido foi gravado, o cliente recebeu confirmação, mas o serviço de faturamento e o estoque nunca souberam do evento, gerando perda financeira e divergência de inventário.

```
DUAL-WRITE INSEGURO:
[ Backend ] ──1. Commit DB (Sucesso)──► [ PostgreSQL ]
     │
     └──2. Publica no Broker (Crash / Falha de Rede!) ──X──► [ Kafka/RabbitMQ ] (EVENTO PERDIDO!)

TRANSACTIONAL OUTBOX SEGURO:
[ Backend ] ──1. Commit Atômico (Tabela Negócio + Tabela Outbox)──► [ PostgreSQL ]
                                                                           │
[ Outbox Relay Worker ] ◄──2. Lê eventos não-publicados (Polling / CDC)───┘
     │
     └──3. Publica com Retry + Jitter──► [ Kafka/RabbitMQ ] ──4. Marca evento como PUBLICADO
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Transação Atômica Negócio + Outbox e Relay Assíncrono (Referência em Python)

```python
import uuid
import json
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update

async def criar_pedido_com_outbox(session: AsyncSession, dados_pedido: dict) -> str:
    pedido_id = str(uuid.uuid4())

    # 1. Executa a gravação de negócio E o evento na mesma transação atômica
    async with session.begin():
        novo_pedido = Pedido(id=pedido_id, total=dados_pedido["total"], status="CRIADO")
        session.add(novo_pedido)

        evento_outbox = OutboxEvent(
            id=str(uuid.uuid4()),
            aggregate_type="PEDIDO",
            aggregate_id=pedido_id,
            event_type="PedidoCriado",
            payload=json.dumps({"pedido_id": pedido_id, "total": dados_pedido["total"]}),
            status="PENDING",
            created_at=datetime.now(timezone.utc)
        )
        session.add(evento_outbox)
        # Commit atômico conjunto: se falhar, nenhum dado é persistido

    return pedido_id

# Worker isolado que faz o relay contínuo dos eventos para o broker
async def outbox_relay_worker(session: AsyncSession, message_broker):
    stmt = select(OutboxEvent).where(OutboxEvent.status == "PENDING").order_by(OutboxEvent.created_at).limit(50)
    eventos = (await session.execute(stmt)).scalars().all()

    for evento in eventos:
        try:
            await message_broker.publish(
                topic=evento.event_type,
                key=evento.aggregate_id,
                payload=json.loads(evento.payload)
            )
            evento.status = "PUBLISHED"
            evento.published_at = datetime.now(timezone.utc)
            await session.commit()
        except Exception as exc:
            logger.error(f"[OutboxRelay] Falha ao publicar evento {evento.id}: {exc}")
            await session.rollback()
            break
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Persistência Conjunta de Entidade e Outbox em Transação (Referência em PHP)

```php
namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PedidoService
{
    public function criarPedido(array $dados): string
    {
        $pedidoId = (string) Str::uuid();

        DB::transaction(function () use ($pedidoId, $dados) {
            // 1. Grava o pedido
            DB::table('pedidos')->insert([
                'id' => $pedidoId,
                'total' => $dados['total'],
                'status' => 'CRIADO',
                'created_at' => now(),
            ]);

            // 2. Grava o evento na tabela outbox dentro da mesma transação
            DB::table('outbox_events')->insert([
                'id' => (string) Str::uuid(),
                'aggregate_type' => 'PEDIDO',
                'aggregate_id' => $pedidoId,
                'event_type' => 'PedidoCriado',
                'payload' => json_encode(['pedido_id' => $pedidoId, 'total' => $dados['total']]),
                'status' => 'PENDING',
                'created_at' => now(),
            ]);
        });

        return $pedidoId;
    }
}
```

---

#### X. Graceful Shutdown & Gestão de Ciclo de Vida

> **Classificação:** Estabilidade Operacional e Deploy Zero-Downtime
> **Problema Central:** Ao receber `SIGTERM` durante deploys ou auto-scaling, servidores e workers que morrem abruptamente interrompem transações no meio, deixando o banco corrompido ou conexões HTTP cortadas.

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Drenagem de Tarefas Ativas e Ciclo de Vida Gracioso (Referência em Python)

```python
import asyncio
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI

logger = logging.getLogger(__name__)

background_tasks = set()

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("[Lifecycle] Inicializando pools de banco e conexões de rede...")
    yield
    logger.info("[Lifecycle] SIGTERM recebido! Iniciando Graceful Shutdown...")

    if background_tasks:
        logger.info(f"[Lifecycle] Aguardando conclusão de {len(background_tasks)} tarefas ativas...")
        done, pending = await asyncio.wait(background_tasks, timeout=30.0)
        for task in pending:
            logger.warning(f"[Lifecycle] Cancelando tarefa zumbi que excedeu timeout: {task}")
            task.cancel()

    logger.info("[Lifecycle] Fechando pool de conexões do banco de dados...")
    await database_engine.dispose()
    logger.info("[Lifecycle] Graceful Shutdown concluído com sucesso.")

app = FastAPI(lifespan=lifespan)
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Interceptação de Sinais de Parada em Workers de Fila (Referência em PHP)

```bash
# Execução defensiva de workers gerenciada pelo Supervisor / K8s:
php artisan queue:work --timeout=60 --tries=3 --max-jobs=1000 --rest=1
```

```php
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Log;

Queue::stopping(function () {
    Log::info('[GracefulShutdown] Worker recebeu sinal de parada. Drenando conexões ativas.');
});
```

---

### 🏗️ 4. Infraestrutura, Orquestração e Observabilidade

---

#### 4.1. Health Checks e Probes de Orquestração (Kubernetes Livez / Readyz)

A integração entre padrões de resiliência (como Circuit Breaker) e o orquestrador (Kubernetes) deve seguir uma regra estrita: **Falhas transitórias em dependências periféricas NÃO devem matar o pod**.

```
PROBE TYPE         ENDPOINT      PROPÓSITO                                  AÇÃO EM FALHA
Startup Probe      /startupz     Avisa quando o app terminou de iniciar      K8s aguarda antes de checar liveness
Liveness Probe     /livez        Verifica se o processo interno travou       K8s REINICIA o container
Readiness Probe    /readyz       Verifica se o app pode receber tráfego      K8s REMOVE o pod do Load Balancer
```

###### Exemplo Conceitual Ilustrativo (Não-Normativo / Poliglota): Implementação de Probes Desacopladas de Liveness e Readiness (Referência em Python)

```python
import logging

from fastapi import APIRouter, Response, status

logger = logging.getLogger(__name__)
probe_router = APIRouter(tags=["Probes"])

@probe_router.get("/livez")
async def liveness_probe():
    # Verifica apenas a saúde interna do processo (CPU/Loop de eventos)
    # NUNCA consultar banco ou APIs externas aqui!
    return {"status": "alive"}

@probe_router.get("/readyz")
async def readiness_probe(response: Response):
    # Verifica se os recursos CRÍTICOS essenciais estão operacionais (ex: Banco Principal)
    try:
        await check_database_connectivity()
        return {"status": "ready"}
    except Exception as exc:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        # Detalhe técnico (host, DSN, driver) vai só para o log; a resposta pública usa código fixo
        logger.warning("readyz falhou", exc_info=exc)
        return {"status": "unready", "reason": "db_unreachable"}
```

> **Regra de Ouro:** Se o Circuit Breaker para a API de SMS abrir, o `/readyz` **NÃO deve retornar 503**. A aplicação continua pronta para atender checkout e login; apenas o envio de SMS operará em contingência.
> **Higiene de Segurança em Probes (`/livez`, `/readyz`, `/health/*`):** Endpoints públicos de saúde devem retornar **exclusivamente status booleano ou código fixo** (e erros em RFC 9457 sem detalhes internos). É estritamente proibido expor endereços internos RFC 1918 (LDAP, banco de dados, serviços internos), rotas administrativas, IDs de objetos ou tokens de validação em respostas de health check ou telemetria pública.

---

#### 4.2. Respostas de Erro Padronizadas (RFC 7807 / RFC 9457 Problem Details)

A **IETF RFC 9457 (*Problem Details for HTTP APIs*, julho de 2023)** é a sucessora oficial que tornou obsoleta a **RFC 7807**, padronizando o media type **`application/problem+json`** para que clientes automatizados, BFFs e frontends tratem falhas de negócio e de resiliência de forma determinística.

##### 🧭 Política Corporativa de Adoção (Projetos Novos vs. Projetos Existentes)

1. **Projetos Novos ou Sem Padronização de Erros (Greenfield / Sem RFC):**
   - Adote **obrigatoriamente a RFC 9457 por padrão** desde o primeiro endpoint, através de um *Exception Handler* global na aplicação.
   - Campos canônicos da RFC 9457:
     - `type` (URI ou identificador estável do tipo de problema; se omitido ou `"about:blank"`, o `title` **deve** ser idêntico à razão oficial do status HTTP, como `"Not Found"` ou `"Unprocessable Content"`);
     - `title` (resumo curto e legível da categoria do problema — invariante entre ocorrências do mesmo `type`);
     - `status` (inteiro idêntico ao código HTTP da resposta);
     - `detail` (explicação legível e específica desta ocorrência, **sem jamais vazar stack traces, queries SQL ou caminhos internos**);
     - `instance` (URI que identifica a requisição ou ocorrência específica);
     - **Extensões recomendadas pela RFC 9457:** `errors` (array de objetos `{ "field": "...", "pointer": "#/campo", "detail": "...", "code": "..." }` para agregar múltiplas falhas de validação em uma única resposta `400`/`422`), `code`, `correlation_id` e `retry_after_ms`.
2. **Projetos Existentes que já utilizam a RFC 7807:**
   - **Não force reescrita destrutiva**, mas **sugira proativamente a atualização para a RFC 9457**. Como a RFC 9457 mantém o mesmo `Content-Type: application/problem+json` e os mesmos 5 membros base da RFC 7807, a evolução é **100% retrocompatível** para consumidores existentes e agrega:
     - Padronização de múltiplos erros simultâneos via membro de extensão `errors[]`;
     - Disciplina estrita sobre `type: "about:blank"` vs. URIs de domínio;
     - Alinhamento com o registro oficial *IANA HTTP Problem Types Registry*.
3. **Projetos Legados com Envelope Próprio em Produção:**
   - **Nunca force a substituição abrupta** de um envelope já consumido por apps móveis ou clientes externos ativos. Sugira introduzir a **RFC 9457** em novas versões de rota (`/api/v2/`) ou mediante negociação de conteúdo (`Accept: application/problem+json`).

##### Exemplo Canônico RFC 9457 (Rate Limit / Resiliência — HTTP 429)

```json
{
  "type": "https://api.empresa.com/errors/rate-limit-exceeded",
  "title": "Limite de Requisições Excedido",
  "status": 429,
  "detail": "Você excedeu a cota de 60 requisições por minuto para a rota de pesquisa.",
  "instance": "/api/v1/itens/busca",
  "retry_after_ms": 5000,
  "code": "RATE_LIMIT_EXCEEDED",
  "correlation_id": "req-9f8c7b6a",
  "timestamp": "2026-09-01T15:20:00Z"
}
```

##### Exemplo Canônico RFC 9457 com Extensão `errors[]` (Validação — HTTP 422)

```json
{
  "type": "https://api.empresa.com/errors/validation-error",
  "title": "Falha de Validação nos Dados Enviados",
  "status": 422,
  "detail": "Um ou mais campos da requisição contêm valores inválidos.",
  "instance": "/api/v1/pedidos",
  "code": "VALIDATION_ERROR",
  "errors": [
    {
      "pointer": "#/itens/0/quantidade",
      "field": "itens[0].quantidade",
      "code": "MIN_VALUE",
      "detail": "A quantidade mínima permitida por item é 1."
    }
  ]
}
```

---

#### 4.3. Métricas e Telemetria OpenTelemetry de Resiliência

Todo padrão de resiliência implementado deve exportar métricas padronizadas para visualização no Prometheus/Grafana. Os nomes seguem as diretrizes de nomenclatura do OpenTelemetry (namespaces com ponto, sem unidade e sem sufixo `_total` no nome); são convenções internas, não semconv oficiais. Os atributos reutilizam semconv estáveis (`service.name`, `server.address`, `http.route`, `http.response.status_code`, `error.type`, `messaging.destination.name`). Ao exportar para Prometheus, o exporter converte pontos em `_` e acrescenta `_total` aos contadores monotônicos. Fontes: https://opentelemetry.io/docs/specs/semconv/general/naming/ · https://opentelemetry.io/docs/specs/otel/compatibility/prometheus_and_openmetrics/ (acesso em 2026-12-07).

A latência das dependências não precisa de métrica própria: use as semconv de cliente `http.client.request.duration` e `db.client.operation.duration` (esta com status *Stable*). Ao migrar instrumentações antigas de banco, defina `OTEL_SEMCONV_STABILITY_OPT_IN=database/dup` para emitir as convenções experimentais e estáveis em paralelo até trocar dashboards e alertas, depois `database`. Fontes: https://opentelemetry.io/docs/specs/semconv/database/database-metrics/ · https://opentelemetry.io/docs/specs/semconv/http/http-metrics/ (acesso em 2026-12-07).

| Padrão                | Nome Canônico da Métrica                  | Tipo                                  | Atributos Recomendados                                              |
| :-------------------- | :---------------------------------------- | :------------------------------------ | :------------------------------------------------------------------ |
| **Circuit Breaker**   | `resilience.circuit_breaker.state`        | Gauge (0=Closed, 1=Half-Open, 2=Open) | `service.name`, `server.address`                                    |
| **Circuit Breaker**   | `resilience.circuit_breaker.transitions`  | Counter                               | `service.name`, `from_state`, `to_state`                            |
| **Retry**             | `resilience.retry.attempts`               | Counter                               | `service.name`, `http.route`, `attempt_bucket` (`1`, `2`, `3+`), `http.response.status_code` |
| **Bulkhead**          | `resilience.bulkhead.available_permits`   | Gauge                                 | `service.name`, `pool_name`                                         |
| **Bulkhead**          | `resilience.bulkhead.rejections`          | Counter                               | `service.name`, `pool_name`                                         |
| **Rate Limiter**      | `resilience.rate_limiter.rejections`      | Counter                               | `service.name`, `http.route`                                        |
| **Dead Letter Queue** | `resilience.dlq.enqueued_messages`        | Counter                               | `service.name`, `messaging.destination.name`, `error.type`          |

> **Cardinalidade:** nunca use como atributo identificadores ilimitados (`client_id`, `user_id`, URL bruta, número exato de tentativa). Use rota templada (`http.route`) e faixas (`attempt_bucket`); identificadores de cliente ficam em logs/traces.

---

### ⚡ 5. A Pilha Completa Integrada (The Full Resilience Call Stack)

Em uma requisição de produção, os padrões de resiliência compõem uma cadeia coordenada:

```
[ Chamada do Usuário / Frontend ]
   │
   ▼
[ 1. Rate Limiter ] ──────────────► Excedeu taxa? ──► Retorna HTTP 429 (Problem Details + Retry-After)
   │ (Passou)
   ▼
[ 2. Bulkhead ] ──────────────────► Sem slots livres no pool? ──► Retorna HTTP 503
   │ (Slot Adquirido)
   ▼
[ 3. Circuit Breaker ] ───────────► Circuito Aberto? ──► Pula direto para o Fallback
   │ (Circuito Fechado/Half-Open)
   ▼
[ 4. Idempotency Guard ] ─────────► Chave já processada? ──► Retorna resultado prévio
   │ (Chave Reservada)
   ▼
[ 5. Retry Pipeline ] ◄──┐
   │                     │ (Falha transitória 5xx: Backoff + Jitter)
   ▼                     │
[ 6. Timeout Guard ] ────┘
   │ (Dentro do teto de tempo)
   ▼
[ 7. Chamada de Rede / Transação ]
   │
   ├─► [ Sucesso ] ──► Grava Idempotência + Outbox ──► Retorna HTTP 200/201
   │
   └─► [ Falha Persistente ] ──► Dispara [ 8. Fallback Gracioso ] (Cache Stale / UI Limpa)
```

---

### 📊 6. Matriz Diagnóstica Rápida: Sintoma ➔ Padrão ➔ Camada

| Sintoma / Incidente Observado                         |    Padrão Recomendado    |      Camada de Atuação       | Cuidado / Parâmetro Crítico                              |
| :---------------------------------------------------- | :----------------------: | :--------------------------: | :------------------------------------------------------- |
| **Requisição trava indefinidamente** e esgota workers |   **Timeout Granular**   |   Frontend + Backend + DB    | Calibrar por $p99 \times 1.5$; Cascata $A > B > C$.      |
| **Falha intermitente/momentânea de rede**             |   **Retry com Jitter**   |   Frontend / Borda Externa   | Somente em operações idempotentes e erros 5xx.           |
| **Dependência externa caiu completamente**            |   **Circuit Breaker**    |   Backend (BFF) / Gateway    | Janela mínima de volume (`volumeThreshold >= 20`).       |
| **Página quebra quando serviço secundário falha**     |  **Graceful Fallback**   |      Frontend + Backend      | Nunca fallback silencioso sem log; preferir cache local. |
| **Serviço lento de relatórios derruba o login**       |       **Bulkhead**       | Backend (APIs, BFFs e Workers) | Semáforos / Queues dedicadas por tipo de carga.          |
| **Pico abusivo de tráfego / loop de cliente**         |    **Rate Limiting**     |      Backend + Frontend      | Sliding Window; cabeçalho `Retry-After` obrigatório.     |
| **Mensagem malformada trava fila assíncrona**         |  **Dead Letter Queue**   |  Broker + Worker Assíncrono  | Alarme na DLQ e processo validado de _redrive_.          |
| **Duplicidade de lançamentos em retries de rede**     |     **Idempotência**     |   Fullstack (Header + DB)    | Reserva atômica da chave _antes_ do efeito colateral.    |
| **Eventos perdem-se após commit do banco**            | **Transactional Outbox** |    Backend + DB + Worker     | Commit de negócio e evento na mesma transação.           |
| **Deploy derruba conexões de usuários no meio**       |  **Graceful Shutdown**   | Backend (Lifespan / SIGTERM) | Drenar tarefas ativas com timeout de 30s.                |

---

### 🚫 7. Catálogo de Anti-Padrões Fatais (O que NUNCA fazer)

1. ❌ **Retentar Erros 4xx:** Erros como `400 Bad Request`, `401 Unauthorized` ou `422 Validation Error` são falhas de negócio/cliente. Retentá-los apenas consome CPU e nunca terá sucesso.
2. ❌ **Retry sem Jitter:** Fazer retries com tempos fixos (ex: exatamente a cada 1 segundo) garante que todos os clientes colidam simultaneamente no backend (_Thundering Herd_).
3. ❌ **Timeout no Banco Ausente:** Deixar queries de banco sem `statement_timeout` ou limite de lock. Um lock de tabela travará todas as conexões da aplicação.
4. ❌ **Liveness Probe Dependendo do Banco:** Colocar verificação de banco no `/livez`. Se o banco sofrer lentidão momentânea, o Kubernetes reiniciará todos os pods da aplicação em massa, agravando a indisponibilidade.
5. ❌ **Fallback que Depende de Outra Rede:** Se o serviço primário na nuvem caiu, tentar chamar outro serviço síncrono na nuvem como fallback tem alta probabilidade de falhar pelo mesmo incidente de infraestrutura.
6. ❌ **DLQ sem Alertas:** Enviar mensagens para uma Dead Letter Queue sem alarme no Grafana/CloudWatch cria um cemitério silencioso de transações perdidas.
7. ❌ **Gravar Idempotência só no Final:** Se a gravação da chave ocorrer após o efeito colateral, duas requisições simultâneas passarão pelo teste inicial e duplicarão a transação.
8. ❌ **Circuit Breaker com Limiar Global:** Usar um único disjuntor para todas as APIs externas. Se o serviço de SMS falhar, o serviço de Pagamentos não deve ser desligado.
9. ❌ **Requisições e Streams sem Cancelamento no Cliente:** Disparar requisições ou assinar fluxos assíncronos sem gerenciamento de ciclo de vida (`AbortController`, descarte de observadores/subscrições), retendo conexões HTTP obsoletas e gerando vazamentos de memória.
10. ❌ **Erros HTTP Ad-Hoc em Projetos Novos ou Vazamento de Exceção Bruta:** Criar novos projetos retornando strings soltas (`{"err": msg}`) ou stack traces de banco/framework em vez de adotar a **RFC 9457 (`application/problem+json`)** por padrão, ou forçar migração quebrando consumidores existentes sem estratégia de compatibilidade.
11. ❌ **Tratamento Ingênuo de Códigos de Erro Externos (`error code 0` / *falsy*):** Assumir sucesso por avaliação *falsy* (`if not error_code:`) ou presumir catálogo fechado de códigos de erro de APIs terceiras. Conectores externos devem validar conjuntamente HTTP status + envelope de erro e operar em modo **fail-closed** para códigos desconhecidos ou zero inesperados (com circuit breaker, retry limitado com backoff + jitter quando idempotente e log estruturado sanitizado, sem derrubar o worker).

---

### ✅ 8. Checklist de Homologação e Code Review de Resiliência

Antes de aprovar Pull Requests ou subir novas rotas de integração para produção, verifique:

- [ ] **Timeouts Granulares:** Todos os clientes HTTP externos (SDKs de rede, HTTP clients) e conexões de persistência possuem limites rígidos de socket, conexão e leitura explicitamente configurados?
- [ ] **Tratamento de 5xx:** Os retries automáticos filtram estritamente erros $\ge 500$ e utilizam _Backoff Exponencial_ com _Jitter_?
- [ ] **Idempotência:** Rotas com efeitos colaterais sensíveis exigem o cabeçalho `Idempotency-Key`, escopada por tenant + usuário + rota, com hash do payload (`422` se divergir) e reservada só depois da autorização?
- [ ] **Concorrência em Aprovações:** Transições de estado usam `WHERE status = <origem>` ou lock otimista (`version`/`If-Match`), tratam conflito como `409`/`412` e aplicam segregação de funções (quem solicita não aprova)?
- [ ] **Isolamento:** Endpoints de relatórios pesados ou exportações possuem limites estritos de concorrência (_Bulkhead_)?
- [ ] **Outbox Pattern:** Eventos de mensageria críticos são persistidos na mesma transação atômica do banco de dados?
- [ ] **Graceful Shutdown:** Servidores web e workers escutam `SIGTERM` e drenam tarefas pendentes antes do término?
- [ ] **Probes Corretas:** `/livez` verifica apenas o processo interno e `/readyz` verifica conectividade com infraestrutura crítica?
- [ ] **Respostas de Erro Padronizadas (RFC 9457):** Projetos novos ou sem padronização retornam `application/problem+json` seguindo a **RFC 9457** (`type`, `title`, `status`, `detail`, `instance`, `errors[]`)? Projetos existentes (especialmente com RFC 7807) receberam sugestão de evolução compatível para a RFC 9457 sem quebrar clientes ativos?
- [ ] **Observabilidade:** Métricas e logs estruturados são emitidos na abertura de disjuntores, quedas para DLQ e ativação de fallbacks?
- [ ] **Códigos de Erro Inesperados (`error code 0`):** Conectores externos validam status HTTP + envelope completo em modo *fail-closed*, sem inferir sucesso por avaliação *falsy* e sem crashar o worker diante de códigos desconhecidos?

---

### 📚 9. Referências Canônicas e Bibliotecas Recomendadas

- **Release It! (Design and Deploy Production-Ready Software)** — Michael T. Nygard. _A obra fundamental de onde surgiram os padrões Circuit Breaker, Bulkhead e Steady State._
- **AWS Architecture Blog & Builders' Library:** _"Timeouts, retries, and backoff with jitter"_ (Marc Brooker).
- **Google SRE Book & SRE Workbook:** _Addressing Cascading Failures, Load Shedding and Graceful Degradation._
- **IETF RFC 7807 / RFC 9457:** _Problem Details for HTTP APIs._
- **Ecossistemas Poliglotas e Ferramentas de Referência:**
  - **Python:** `tenacity` (Retries com Jitter), `pybreaker` (Circuit Breakers), `httpx` (Timeouts granulares), `slowapi` (Rate Limiting).
  - **PHP / Frameworks Modernos:** Clientes HTTP com suporte a retry e timeout (`Guzzle`, wrappers corporativos), gerenciadores de taxa (`RateLimiter`, Redis Token Bucket), workers assíncronos com DLQ e backoff nativo.
  - **TypeScript / Frontend & Node.js:** Primitivas de rede (`fetch` com `AbortController`), bibliotecas reativas e de manipulação assíncrona (`rxjs`, interceptors HTTP), gerenciadores de query/cache com rollback otimista (`TanStack Query`, `Apollo Client`, stores reativos).
  - **Go / Java / JVM / .NET:** **Polly v8** (`ResiliencePipeline`) via `Microsoft.Extensions.Http.Resilience` → `AddStandardResilienceHandler()` (.NET), **Resilience4j 2.x** (Java), `failsafe-go` ou `sony/gobreaker` (Go) para Circuit Breakers, Bulkheads e Rate Limiters de alta performance. **Não** use Hystrix nem ports dele (ex.: `hystrix-go`) em código novo: o Netflix Hystrix está oficialmente em modo de manutenção. Fontes: https://learn.microsoft.com/en-us/dotnet/core/resilience/http-resilience · https://github.com/App-vNext/Polly/releases (8.9.1) · https://github.com/resilience4j/resilience4j/releases (v2.4.0) · https://github.com/Netflix/Hystrix#hystrix-status (acesso em 2026-12-07).
