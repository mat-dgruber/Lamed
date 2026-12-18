# 🤖 Guia Mestre de Orquestração do Ciclo de Vida: Do Zero ao Release com Agentes & Subagentes

**Data**: 04 de Novembro de 2026
**Versão**: 1.0.0 — Heurísticas Executáveis (slug `orquestracao-ciclo-de-vida-agentes`)
**Status**: Aprovado / Padrão Normativo
**Escopo**: Dual-Harness (Claude Code / OpenClaude `@subagente` & Google Antigravity `invoke_subagent`)
**Autor**: Equipe de Engenharia de IA & Arquitetura de Sistemas

---

## ⚙️ Heurísticas Executáveis

Bloco lido pelo `/setup` e por `skills/setup/scripts/verify_setup.py`. `when`/`verify` são shell (cwd = raiz do projeto, `AI_GUIDES_RUNTIME` aponta para `.agents/ai-guides`). Este guia é processual e normativo: ele padroniza o ciclo de vida, as fronteiras de isolamento e a matriz canônica de despacho dos 43 subagentes do repositório.

```yaml heuristics
guide: orquestracao-ciclo-de-vida-agentes
version: 2
requires:
  - harness-commit-memoria
  - orquestracao-ciclo-de-vida-skills
heuristics:
  - id: AGNT-01
    title: Template de Pull Request com o checklist canônico de governança de subagentes
    when: "! grep -qs 'Governança de Subagentes' .github/PULL_REQUEST_TEMPLATE.md .github/pull_request_template.md docs/pull_request_template.md"
    do: |
      f=""
      for c in .github/PULL_REQUEST_TEMPLATE.md .github/pull_request_template.md docs/pull_request_template.md; do
        if test -f "$c"; then f="$c"; break; fi
      done
      if test -z "$f"; then
        mkdir -p .github
        f=.github/PULL_REQUEST_TEMPLATE.md
        cp "$AI_GUIDES_RUNTIME/templates/harness/PULL_REQUEST_TEMPLATE.md" "$f"
      fi
      printf '\n' >> "$f"
      cat "$AI_GUIDES_RUNTIME/templates/harness/PULL_REQUEST_SUBAGENTES.md" >> "$f"
    verify: "grep -qs 'Governança de Subagentes' .github/PULL_REQUEST_TEMPLATE.md .github/pull_request_template.md docs/pull_request_template.md"
    optional: true

  - id: AGNT-02
    title: AGENTS.md declara a ordem canônica do ciclo de vida e a matriz de despacho de subagentes
    when: "! grep -q 'guia-orquestracao-ciclo-de-vida-agentes' AGENTS.md 2>/dev/null"
    do: |
      agent: Acrescente ao AGENTS.md, na seção de guias normativos, a linha:
      "- **Ciclo de Vida com Agentes & Subagentes:** siga a ordem canônica e a matriz de despacho de `.agents/ai-guides/guides/ai-engineering/guia-orquestracao-ciclo-de-vida-agentes.md`
      — Descoberta (consult.py) → Arqueologia/Legados (archeologist, legacy-archaeologist, spec-miner) → Planejamento & Arquitetura (planner, architect, adr-governor) →
      Design/UI/UX (ui-ux-auditor, motion-developer) → Construção & Review Polyglot (react-reviewer, mobile-developer, tdd-guide, code-reviewer) →
      Segurança & Pentest (security-reviewer, penetration-tester) → QA/Testes/DevOps (qa-automation-engineer, devops-reviewer) → Fechamento & Memória (doc-updater, token-economist)."
      Se AGENTS.md não existir, aplique antes o guia harness-commit-memoria.
    verify: "grep -q 'guia-orquestracao-ciclo-de-vida-agentes' AGENTS.md"
    optional: false
```

---

## 📚 Fundamentos

### 🎯 1. Visão Geral & Filosofia de Execução

No ecossistema corporativo de engenharia orientada a IA, **nenhum agente primário deve operar como um desenvolvedor monolítico sobrecarregado**. A tentativa de conduzir uma demanda completa — desde a engenharia reversa de um monolito legado até a auditoria de segurança OWASP, passando pela escrita de componentes visuais e testes E2E — em uma única janela de contexto contínua leva inevitavelmente ao fenômeno de **Context Rot** (degradação da atenção do modelo, alucinações arquiteturais, esquecimento de invariantes e consumo proibitivo de tokens).

A arquitetura do repositório resolve esse desafio através do **Catálogo de 43 Subagentes Especializados (`agents/*.md`)** operando sob o paradigma de **Fresh Context Dispatch** e isolamento determinístico.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        ORQUESTRADOR SUPERVISOR                         │
│   (Contexto Enxuto • Regras Transversais • Coordenação de Entregáveis)  │
└───────┬────────────────────────┬───────────────────────────────┬───────┘
        │                        │                               │
        ▼                        ▼                               ▼
┌──────────────────┐   ┌──────────────────┐           ┌──────────────────┐
│  SUBAGENTE #1    │   │  SUBAGENTE #2    │           │  SUBAGENTE #3    │
│  (Fresh Context) │   │  (Fresh Context) │           │  (Fresh Context) │
│  Read-Only       │   │  Git Worktree    │           │  Read-Only SAST  │
│  archeologist    │   │  tdd-guide       │           │  security-reviewer│
└──────────────────┘   └──────────────────┘           └──────────────────┘
```

#### 🧠 O Modelo Mental de Context Engineering: A Janela de Contexto como Memória RAM

A janela de contexto de um agente de IA deve ser gerenciada com o mesmo rigor arquitetural que a memória física (RAM) em sistemas operacionais:

1. **Capacidade Finita e Degradação de Atenção (*Context Rot*):** Conforme o histórico da sessão acumula logs brutos, outputs longos de bash e buscas textuais cegas, o modelo sofre do fenômeno *Lost-in-the-Middle*: a atenção difusa degrada a capacidade de raciocínio, induz a alucinações de arquivos e eleva o custo computacional.
2. **Subagentes como Processos Efêmeros com Fresh Context:** Em vez de inflar a sessão mestre, o orquestrador delega tarefas a subagentes com contexto fresco e isolado. O subagente processa dados volumosos, sintetiza as evidências cruciais com referências `caminho:linha` e devolve apenas o resultado destilado, preservando a memória de trabalho do supervisor limpa.
3. **Graphify First como Tabela de Páginas Determinística:** O Grafo de Conhecimento (`graphify-out/graph.json`) atua como uma tabela de páginas de alta fidelidade. Em vez de varrer o disco com buscas textuais cegas (Grep/Glob), consultas estruturadas ao grafo (`graphify query`, `graphify path`) localizam nós, arestas e chamadores com precisão cirúrgica antes de qualquer leitura pontual.

##### ⚖️ Matriz de Decisão: Context Engineering vs. Prompt Engineering Tradicional

| Dimensão | Prompt Engineering Simples | Context Engineering de Agentes |
| :--- | :--- | :--- |
| **Foco Principal** | Redação do texto de entrada, few-shot examples e tom de voz. | Ciclo de vida da janela de contexto, alocação de memória e poda de tokens. |
| **Persistência de Estado** | Efêmera (zero-shot ou turno único). | Durável (checkpoints em `docs/ai/sessions/`, `MEMORY.md` e Graphify). |
| **Tratamento de Dados Volumosos** | Injeção direta de arquivos no prompt (risco imediato de Context Rot). | Delegação para subagentes com Fresh Context + retorno destilado `path:line`. |
| **Quando Utilizar** | Consultas pontuais, perguntas conceituais ou tarefas atômicas isoladas. | Sessões multi-etapas, refatorações amplas, auditorias de segurança e PR reviews. |

#### 🛡️ Por que Fresh Context e Isolamento são Inegociáveis?

1. **Eliminação do Context Rot**: Cada subagente despachado inicia com uma janela de contexto limpa (Fresh Context), contendo estritamente sua persona especializada, instruções normativas e os parâmetros cirúrgicos da tarefa.
2. **Separação Estrita de Privilégios (Read-Only vs Read-Write)**: Investigadores sistêmicos (`archeologist`, `ui-ux-auditor`, `security-reviewer`) possuem apenas ferramentas de leitura (`Read`, `Grep`, `Glob`, `Bash` não mutável), impossibilitando que auditorias modifiquem o código acidentalmente.
3. **Isolamento de Estado em Git Worktrees**: Refatorações estruturais de grande porte, testes pesados ou migrações de esquemas de banco são executados em árvores isoladas gerenciadas por `python3 scripts/worktree_manager.py create <nome>`, garantindo zero poluição do branch ativo do desenvolvedor. Opção nativa no Claude Code: `isolation: worktree` no frontmatter do subagente (ou na chamada `Agent`), que cria a worktree a partir do default branch e pode removê-la se não houver mudanças; use `worktree_manager.py` no Gemini/Antigravity ou quando a base precisar ser o `HEAD` atual (fonte: https://code.claude.com/docs/en/sub-agents, acesso em 2026-12-07).
4. **Graphify First Compulsório**: Todo subagente despachado tem como diretiva mandatória consultar o Grafo de Conhecimento (`graphify query`, `graphify path`, `graphify explain`) antes de qualquer busca textual com Grep/Glob, reduzindo os tokens consumidos em explorações cegas (ganho varia por repositório; meça com `/stoneage-stats`).

#### ⚠️ Riscos da Execução Desordenada de Agentes

- **Despacho sem recomendador (`consult.py` ignorado)**: Despachar o subagente errado (ex: usar `planner` para auditoria de segurança) resulta em análises superficiais sem o ferramental adequado.
- **Despacho sem delimitação de fronteiras**: Subagentes exploratórios sem escopo explícito varrem o repositório indiscriminadamente, estourando orçamentos de sessão.
- **Execução mutável direta no branch de trabalho**: Modificações destrutivas sem validação prévia de `tdd-guide` ou worktree quebram a esteira de desenvolvimento do time.
- **Entrega sem evidência rastreável (`path:line` ausente)**: Pareceres opinativos sem citação exata de linha e arquivo impedem a verificação automatizada.

---

### 🗺️ 2. Mapa Geral do Ciclo de Vida dos Agentes

O ciclo de vida de orquestração de subagentes se divide em **5 Estados de Execução**, partindo da recomendação até a homologação final e consolidação de memória:

```mermaid
flowchart TD
    subgraph ESTADO0["0. Descoberta & Recomendação"]
        direction TB
        E0A["Desafio / Requisito do Desenvolvedor"]
        E0B["python3 scripts/consult.py '<desafio>'<br/><i>(Mapeamento de Domínio, Subagentes & Guias)</i>"]
        E0A --> E0B
    end

    subgraph ESTADO1["1. Preparação de Contexto & Isolamento"]
        direction TB
        E1A["Seleção do Padrão Topológico<br/><i>(Single, Hierarchical, Dual-Reviewer ou Worktree)</i>"]
        E1B{"A tarefa é mutável ou de alto risco?"}
        E1C["Worktree Manager<br/><i>python3 scripts/worktree_manager.py create</i>"]
        E1D["Fresh Context Payload<br/><i>(Injeção de Graphify AST + Escopo Cirúrgico)</i>"]
        E1A --> E1B
        E1B -- Sim --> E1C --> E1D
        E1B -- Não (Read-Only) --> E1D
    end

    subgraph ESTADO2["2. Despacho & Execução Especializada"]
        direction TB
        E2A["Despacho do Subagente (@<nome> / invoke_subagent)"]
        E2B["Prompt Defense Baseline Ativo<br/><i>(Sem vazamento de segredos, sem desvio de persona)</i>"]
        E2C["Graphify Before Grep Obrigatório<br/><i>(Navegação determinística por nós e dependências)</i>"]
        E2D["Execução de Tarefa Conforme Ferramentas Permitidas"]
        E2A --> E2B --> E2C --> E2D
    end

    subgraph ESTADO3["3. Verificação Baseada em Evidências"]
        direction TB
        E3A["Auditoria de Parecer: Evidências path:line"]
        E3B["Testes Automatizados AAA / SAST Zero-Vuln"]
        E3C["Blindagem com plan-criticize (Risk Score meta <= 15; 🟢 <= 25)"]
        E3A --> E3B --> E3C
    end

    subgraph ESTADO4["4. Handoff, Síntese & Gate de Homologação"]
        direction TB
        E4A["Relatório Estruturado de Handoff ao Supervisor"]
        E4B["Persistência de Artefato Formal (docs/ai/ ou docs/adrs/)"]
        E4C["Limpeza de Worktree (se aplicável) & Consolidação"]
        E4D{"Gate de Aprovação Explícita do Usuário"}
        E4A --> E4B --> E4C --> E4D
    end

    ESTADO0 --> ESTADO1
    ESTADO1 --> ESTADO2
    ESTADO2 --> ESTADO3
    ESTADO3 --> ESTADO4
```

---

### 📊 3. Matriz Canônica do Catálogo de Subagentes (43 Agentes)

O repositório mantém 43 subagentes especializados em `agents/*.md`. A tabela a seguir categoriza cada subagente por domínio funcional, modo de acesso, ferramentas autorizadas e artefato entregue:

| # | Subagente | Domínio Funcional | Modo | Ferramentas Autorizadas | Gatilho / Missão Típica | Artefato / Saída Esperada |
| :-: | :--- | :--- | :-: | :--- | :--- | :--- |
| **01** | [`archeologist`](../../agents/archeologist.md) | Arqueologia Sistêmica | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Mapeie o fluxo do módulo X com evidências"_ | Mapeamento estrutural com citações `path:line` |
| **02** | [`legacy-archaeologist`](../../agents/legacy-archaeologist.md) | Arqueologia de Legados | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Documente a regra de negócio do monolito Y"_ | Feature Map e documentação forense tríplice |
| **03** | [`spec-miner`](../../agents/spec-miner.md) | Mineração de Especificações | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Extraia o contrato OpenAPI e DTOs deste endpoint"_ | Contratos de API (OpenAPI 3.1) e schemas DTO |
| **04** | [`planner`](../../agents/planner.md) | Planejamento Estratégico | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Planeje a implementação da feature Z"_ | Plano detalhado em `docs/ai/plans/` com `/plan-criticize` |
| **05** | [`architect`](../../agents/architect.md) | Arquitetura & System Design | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Defina a arquitetura de microsserviços / DDD"_ | Modelo C4, limites modulares e draft de ADRs |
| **06** | [`adr-governor`](../../agents/adr-governor.md) | Governança de Decisões | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Formalize a decisão técnica em ADR canônica"_ | ADR numerada em `docs/adrs/` padrão MADR v2.0 |
| **07** | [`ui-ux-auditor`](../../agents/ui-ux-auditor.md) | Auditoria de Design & WCAG | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Audite a acessibilidade e micro-UX das telas"_ | Laudo WCAG 2.2 AAA, APCA $L_c$ e Anti-Slop |
| **08** | [`motion-developer`](../../agents/motion-developer.md) | Motion Design & Animação | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Implemente animações fluidas com GSAP / WebGL"_ | Componentes animados com `prefers-reduced-motion` |
| **09** | [`react-reviewer`](../../agents/react-reviewer.md) | Stack Frontend (React/Next) | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Revise os componentes React e Server Actions"_ | Diagnóstico de waterfalls, bundle e re-renders |
| **10** | [`vue-reviewer`](../../agents/vue-reviewer.md) | Stack Frontend (Vue/Nuxt) | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Audite a reatividade e composables do Nuxt 3"_ | Diagnóstico de Composition API, Pinia e SSR |
| **11** | [`mobile-developer`](../../agents/mobile-developer.md) | Engenharia Mobile Nativa | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Implemente a tela em Compose / SwiftUI / Flutter"_ | Código mobile reativo com arquitetura Offline-First |
| **12** | [`typescript-reviewer`](../../agents/typescript-reviewer.md) | Stack TypeScript / Node | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Audite as tipagens genéricas e strict mode"_ | Diagnóstico de type safety, zero `any` e invariantes |
| **13** | [`python-reviewer`](../../agents/python-reviewer.md) | Stack Python / FastAPI | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Revise os serviços assíncronos e modelos Pydantic"_ | Auditoria de PEP 8, concorrência async e tipos |
| **14** | [`go-reviewer`](../../agents/go-reviewer.md) | Stack Golang | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Audite goroutines, channels e context cancellation"_ | Diagnóstico de race conditions, leaks e idiomatismos |
| **15** | [`java-reviewer`](../../agents/java-reviewer.md) | Stack Java / Spring Boot | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Revise as anotações Spring e isolamento transacional"_ | Auditoria de beans, concorrência e JPA performance |
| **16** | [`csharp-reviewer`](../../agents/csharp-reviewer.md) | Stack .NET / C# | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Revise os controllers, LINQ e injeção de dependência"_ | Diagnóstico de alocação de memória e async/await |
| **17** | [`mle-reviewer`](../../agents/mle-reviewer.md) | Engenharia de ML & Dados | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Audite os pipelines de inferência e treinamento"_ | Relatório de data leakage, latência e batching |
| **18** | [`rag-pipeline-reviewer`](../../agents/rag-pipeline-reviewer.md) | Pipelines de RAG & Embeddings | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Valide a estratégia de chunking e busca vetorial"_ | Laudo de precisão semântica, reranking e custos |
| **19** | [`security-reviewer`](../../agents/security-reviewer.md) | Segurança Estática (SAST) | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Execute varredura de segurança contra OWASP Top 10"_ | Relatório de vulnerabilidades, segredos e LGPD |
| **20** | [`penetration-tester`](../../agents/penetration-tester.md) | Pentest Ofensivo Simulado | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Teste vetores de IDOR, BOLA, SSRF e bypass de auth"_ | Relatório PTES com provas de conceito seguras |
| **21** | [`tdd-guide`](../../agents/tdd-guide.md) | Desenvolvimento Guiado por Testes | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Guie a implementação do módulo seguindo Red-Green"_ | Suíte de testes unitários AAA e código aprovado |
| **22** | [`qa-automation-engineer`](../../agents/qa-automation-engineer.md) | Automação de QA & Integração | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Estruture a esteira de testes integrados e E2E"_ | Pirâmide de testes implementada e scripts CI/CD |
| **23** | [`e2e-runner`](../../agents/e2e-runner.md) | Execução de E2E & Headless | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Rode a suíte de testes Playwright / Maestro"_ | Logs de execução, screenshots de erro e relatórios |
| **24** | [`silent-failure-hunter`](../../agents/silent-failure-hunter.md) | Caça a Falhas Silenciosas | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Encontre swallow exceptions, promises não tratadas"_ | Mapeamento de `catch` vazios e falhas não logadas |
| **25** | [`build-error-resolver`](../../agents/build-error-resolver.md) | Resolução de Erros de Build | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Corrija os erros de compilação do TypeScript / Cargo"_ | Diff cirúrgico corrigindo dependências e tipagens |
| **26** | [`pr-test-analyzer`](../../agents/pr-test-analyzer.md) | Análise de Cobertura de PR | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Analise a cobertura de testes do diff do Pull Request"_ | Relatório de linhas não cobertas e casos de borda |
| **27** | [`performance-optimizer`](../../agents/performance-optimizer.md) | Otimização de Performance | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Identifique gargalos de CPU, memória e N+1 queries"_ | Profiling de CPU/Memória e recomendações de cache |
| **28** | [`type-design-analyzer`](../../agents/type-design-analyzer.md) | Design de Sistemas de Tipos | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Refine a tipagem de domínio para tornar estados inválidos irrepresentáveis"_ | Álgebra de tipos, discriminators e Value Objects |
| **29** | [`code-reviewer`](../../agents/code-reviewer.md) | Revisão Geral de Código | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Revise o PR contra Clean Code, SOLID e convenções"_ | Apontamentos acionáveis categorizados por severidade |
| **30** | [`code-simplifier`](../../agents/code-simplifier.md) | Simplificação & Anti-Overengineering | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Remova abstrações prematuras e simplifique o fluxo"_ | Refatoração YAGNI mantendo 100% dos testes verdes |
| **31** | [`refactor-cleaner`](../../agents/refactor-cleaner.md) | Limpeza & Eliminação de Débito | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Elimine código morto, variáveis não usadas e duplicatas"_ | Workspace limpo sem warnings de linter |
| **32** | [`database-reviewer`](../../agents/database-reviewer.md) | Revisão de Banco de Dados | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Audite o schema DDL, índices compostos e locks"_ | Análise de plano de execução, índices e DDL seguro |
| **33** | [`doc-updater`](../../agents/doc-updater.md) | Sincronização Documental | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Atualize a documentação em docs/domains/ e README"_ | Sincronização documental sem poluição da raiz |
| **34** | [`docs-lookup`](../../agents/docs-lookup.md) | Consulta Rápida a Documentações | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Localize a especificação oficial da RFC / biblioteca"_ | Síntese concisa de documentações oficiais indexadas |
| **35** | [`harness-optimizer`](../../agents/harness-optimizer.md) | Otimização de Harness & Hooks | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Audite os hooks de Claude Code e settings do Gemini"_ | Otimização dos guardrails de sessão e tempos de resposta |
| **36** | [`agent-evaluator`](../../agents/agent-evaluator.md) | Avaliação de Agentes & Evals | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Avalie a aderência do agente às diretrizes corporativas"_ | Score de acurácia, fidelidade de contexto e evals |
| **37** | [`devops-reviewer`](../../agents/devops-reviewer.md) | Revisão de CI/CD & Infraestrutura | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Audite os workflows do GitHub Actions e Dockerfiles"_ | Checklist de segurança em pipelines, cache e imagem |
| **38** | [`token-economist`](../../agents/token-economist.md) | Orçamento & Economia de Tokens | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Analise a queima de tokens da sessão e ative podas"_ | Diagnóstico de consumo e recomendações de modo Stoneage |
| **39** | [`desktop-developer`](../../agents/desktop-developer.md) | Engenharia Desktop Multiplataforma | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Desenvolva o app Electron / Tauri 2 com IPC seguro"_ | Arquitetura multi-processo, IPC tipado e 60/120 FPS |
| **40** | [`database-architect`](../../agents/database-architect.md) | Arquitetura de Banco & Caching | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Projete schemas 3NF, Temporal Tables, índices e cache"_ | DDLs com RCSI, índices INCLUDE, migrations e Redis |
| **41** | [`devops-engineer`](../../agents/devops-engineer.md) | Engenharia DevOps & Infraestrutura | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Construa Dockerfiles multi-stage, workflows OIDC e K8s"_ | Pipelines CI/CD, Dockerfiles, manifests K8s e OpenTofu/Terraform |
| **42** | [`mle-engineer`](../../agents/mle-engineer.md) | Engenharia de ML & MLOps | ✏️ Read-Write | Read, Write, Edit, Bash, Grep, Glob | _"Construa pipelines DVC, APIs FastAPI, Docker/K8s e testes"_ | Pipelines DVC, Dockerfiles multi-stage, APIs com Pydantic e testes |
| **43** | [`goldfish-critic`](../../agents/goldfish-critic.md) | Crítica Cega & EGM (Google) | 👁️ Read-Only | Read, Grep, Glob, Bash | _"Audite a spec e o plano com contexto zero sem adulação"_ | Laudo em 3 gates (Comprehension, Lenses, Readiness) |

---

### 🧰 3.1. Ecossistema de Skills Externas Especializadas & Apoio aos Subagentes

Para potencializar as capacidades dos 43 subagentes sem inflacionar seus prompts individuais, o supervisor pode acoplar o ferramental externo nos fluxos especializados:

| Domínio de Especialidade | Skills & Ferramentas Externas | Subagentes Conectados | Como Operar no Fluxo |
| :--- | :--- | :--- | :--- |
| **Creative Coding & UI de Alto Impacto** | `/genjutsu`, `/cast`, `/paint`, `/bunshin`, GSAP, Three.js | `motion-developer`, `ui-ux-auditor`, `react-reviewer` | Propor tese de interação, desenhar tokens sem templates genéricos ("anti-slop") e implementar animações com fallback para `prefers-reduced-motion`. |
| **Engenharia Reversa de Binários & Legados** | `/reversa`, `/reverse-engineer-anything` (REA), `/migration-mythos` | `archeologist`, `legacy-archaeologist`, `spec-miner` | Analisar binários compilados, firmwares, apps empacotados ou monolitos legados para reconstruir regras de negócio e feature maps. |
| **Design Intelligence & Benchmarking** | Plugin externo `mobbin` (`search_screens`, `search_flows`; fora de `skills/`) | `ui-ux-auditor`, `mobile-developer`, `planner` | Consultar padrões reais de produto (iOS, Android, Web) antes de desenhar telas de checkout, onboarding e configurações. |
| **Documentação Viva de Bibliotecas (MCP)** | `context7` (`resolve-library-id`, `query-docs`) | `architect`, `react-reviewer`, `python-reviewer` | Injetar documentação oficial e tipada no contexto em vez de depender de dados de treinamento desatualizados. |
| **Web Scraping Furtivo Anti-Bot** | `/scrapling-official` (Scrapling CLI & Python) | `penetration-tester`, `spec-miner` | Coletar dados e analisar payloads em sites protegidos por Cloudflare Turnstile, Altcha ou desafios antibot. |
| **Auditoria ao Vivo de DOM, Rede & A11y (MCP)** | `chrome-devtools` (`a11y-debugging`, `memory-leak-debugging`, inspeção de rede e Core Web Vitals em perfil isolado `--user-data-dir`) | `ui-ux-auditor`, `qa-automation-engineer` | Inspecionar elementos, payloads HTTP e performance em navegador real isolado (nunca perfil pessoal/produção), validar WCAG 2.2 e investigar vazamentos de heap memory. |
| **Engenharia de Vídeo Programático** | `remotion-best-practices`, `/video-use` | `motion-developer` | Gerar composições de vídeo reativas em React ou executar edição conversacional de vídeo. |

---

### 🐠 3.2. O Paradigma Elephant-Goldfish Model (EGM da Google)

Inspirado no modelo concebido por Dave Rensin (Distinguished Engineer da Google) e publicado no GitHub em `google/elephant-goldfish-model` (Apache-2.0; o README declara que não é produto oficialmente suportado pelo Google; fonte: https://github.com/google/elephant-goldfish-model, acesso em 2026-12-07), o repositório institucionaliza a separação estrita de memória entre dois papéis cognitivos fundamentais:

1. **The Elephant (Contexto Total & Memória Longa)**:
   - Papel assumido pelo **Orquestrador Primário / Supervisor** em conjunto com os subagentes `planner` e `architect`.
   - Mantém o histórico do diálogo, visão arquitetural, jornadas de usuário e contexto do repositório.
   - **Regra de Ouro**: O Elefante debate, explora alternativas e redige especificações exaustivas (`docs/ai/specs/`, `docs/ai/plans/`), **mas nunca escreve código de produção**.

2. **The Goldfish (Contexto Zero & Olhar Cético)**:
   - Papel assumido pelo subagente especializado `goldfish-critic`.
   - Instanciado obrigatoriamente como processo efêmero com **Fresh Context (zero memória da conversa prévia)**.
   - Avalia a especificação de forma fria, cética e sem qualquer viés de adulação (*anti-flattery*), executando os 3 gates canônicos:
     - **Gate 1 — Comprehension Check**: Teste de auto-suficiência e clareza conceitual.
     - **Gate 2 — Antagonistic Swarm**: Auditoria adversária sob as lentes YAGNI, Token Economy, Resiliência Defensiva e Blast Radius.
     - **Gate 3 — Implementation Readiness**: Exigência de caminhos de arquivos relativos explícitos, assinaturas de métodos e DTOs tipados.

3. **Prevenção de Spec-to-Code Drift**:
   - Nenhuma linha de código deve ser transcrita antes da homologação unânime dos 3 gates do Peixinho Dourado.
   - Pós-implementação, a fidelidade é conferida deterministicamente por `spec_drift_detector.py` contra o `git diff`.

---

### 🔍 4. Detalhamento dos Padrões de Orquestração & Despacho

#### 4.1. Descoberta & Recomendação com `scripts/consult.py`

Antes de despachar manualmente subagentes baseando-se em suposições, o supervisor deve rodar a busca determinística de consultoria técnica:

```bash
python3 scripts/consult.py "<desafio ou tecnologia alvo>"
```

O script examina o catálogo de especialistas, analisa as keywords e retorna exatamente quais subagentes de `agents/*.md` estão instalados e habilitados, junto das skills e guias normativos aplicáveis.

#### 4.2. Padrões Topológicos de Orquestração

Dependendo da complexidade e do risco da demanda, o supervisor adota um dos quatro padrões topológicos:

##### Padrão A: Especialista Cirúrgico (Single Specialist Dispatch)

Utilizado para dúvidas pontuais, investigações de causa raiz ou auditorias de escopo restrito.

```mermaid
sequenceDiagram
    participant User as Desenvolvedor
    participant Super as Orquestrador Supervisor
    participant Agent as Subagente Especialista (ex: react-reviewer)

    User->>Super: "Por que este componente causa re-renders infinitos?"
    Super->>Agent: Despacha com Fresh Context + Trecho Alvo + Graphify AST
    Note over Agent: Executa análise Read-Only<br/>Identifica dependência de useEffect instável
    Agent-->>Super: Handoff estruturado (path:line + causa + correção sugerida)
    Super-->>User: Síntese executiva com recomendação validada
```

##### Padrão B: Hierarquia Supervisor-Worker (Fan-Out / Fan-In)

Utilizado para tarefas que exigem múltiplos pontos de vista independentes (ex: arquitetura, banco e segurança avaliando uma proposta concorrente).

```mermaid
sequenceDiagram
    participant Super as Orquestrador Supervisor
    participant A1 as Subagente 1 (architect)
    participant A2 as Subagente 2 (database-reviewer)
    participant A3 as Subagente 3 (security-reviewer)

    Super->>A1: Despacha: Valide modularidade e acoplamento
    Super->>A2: Despacha: Audite o schema DDL e queries
    Super->>A3: Despacha: Audite vulnerabilidades OWASP / Auth

    A1-->>Super: Handoff 1 (Limites de Bounded Context)
    A2-->>Super: Handoff 2 (Índices compostos recomendados)
    A3-->>Super: Handoff 3 (Sanitização e RBAC aprovados)

    Note over Super: Fan-In & Síntese Consolidada<br/>Gera plano final unificado em docs/ai/plans/
```

##### Padrão C: Par Dialético (Red-Team vs Blue-Team)

Utilizado quando uma proposta de alto risco necessita de contestação implacável antes de ser aprovada:

- **Arquitetura**: `architect` propõe a solução $\longleftrightarrow$ `plan-criticize` atua como crítico hostil calculando o Risk Score.
- **Segurança**: `security-reviewer` define as defesas $\longleftrightarrow$ `penetration-tester` simula ataques de contorno (BOLA, IDOR, SSRF).
- **Código**: `tdd-guide` implementa $\longleftrightarrow$ `code-simplifier` remove complexidade acidental mantendo os testes passando.

##### Padrão D: Worker Isolado em Git Worktree

Utilizado para tarefas mutáveis de alto impacto (refatorações pesadas, migrações de framework ou testes destrutivos de migração). No Claude Code, a alternativa nativa é `isolation: worktree` no subagente (base no default branch, remoção automática sem mudanças; fonte: https://code.claude.com/docs/en/sub-agents, acesso em 2026-12-07); o script abaixo vale para Gemini/Antigravity ou base no `HEAD` atual:

```bash
# 1. Cria a worktree isolada para o subagente
python3 scripts/worktree_manager.py create refactor-auth-service

# 2. O subagente opera exclusivamente no diretório .worktrees/refactor-auth-service
# 3. O supervisor audita o diff gerado na worktree
# 4. Homologado o trabalho, o branch é mergeado e a worktree limpa:
python3 scripts/worktree_manager.py remove refactor-auth-service
```

#### 4.3. A Matriz Universal de Orquestração do Maestro

Para atender a qualquer harness de execução (seja o `Openclaude-1`, Claude Code ou Google Antigravity), o repositório consagra o **/maestro** como o **Orquestrador Universal Agnóstico**. Em vez de fragmentar a governança em múltiplas ferramentas com nomes proprietários, o Maestro implementa quatro topologias determinísticas:

| Topologia no `/maestro` | Horizonte Típico | Dinâmica de Coordenação | Modelo de Verificação | Quando Disparar |
| :--- | :--- | :--- | :--- | :--- |
| **1. Single Specialist** | Segundos a minutos | Despacho cirúrgico de 1 especialista em Fresh Context | Análise pontual do Supervisor | Dúvidas pontuais, investigações de causa raiz e revisões locais. |
| **2. Topologia Boost** | Segundos a horas | Par dialético antagônico em até 3 rodadas | Desafiador tenta quebrar a solução (Red/Blue Team) | Bugs difíceis, algoritmos complexos, race conditions e otimização. |
| **3. Topologia Swarm** | Minutos a horas | Ondas paralelas com *Exclusive File Ownership* | Subagente `@verifier` dedicado a cada 2-4 workers | Refatorações amplas em múltiplos arquivos/pacotes ortogonais. |
| **4. Topologia Teamwork** | Horas a dias | Divisão em marcos com *Milestone Successor Handoff* | 4 Portões Adversários (Critic, Challenger, Auditor, Success) | Migrações de sistemas inteiros, novos subsistemas e refatores multi-dias. |

> **Nota de Plataforma (Antigravity vs OpenClaude)**:
> Se o desenvolvedor estiver executando no Google Antigravity, a plataforma fornece atalhos de interface nativos (`/boost`, `/swarm`, `/teamwork`). No `Openclaude-1` (nosso harness ativo principal) ou em qualquer terminal de desenvolvimento, o comando canônico **/maestro** provê 100% dessas capacidades de forma determinística, segura e auditável via `maestro_dag.py`.

#### 4.4. Padrão de Sucessão de Marcos (*Milestone Successor Handoff*)

Em projetos de engenharia de software complexos que demandam horas ou dias de trabalho, a execução contínua em uma única conversa leva inevitavelmente ao **Context Rot** (esquecimento de regras, alucinação de dependências e perda de precisão analítica).

O padrão **Milestone Successor Handoff** mitiga essa degradação estrutural:

```
[ Marco 1: Arqueologia & Contratos ]
      │
      ▼ (Grava progresso em docs/ai/plans/ e docs/ai/sessions/)
[ Handoff de Sucessor: Limpeza de Janela ]
      │
      ▼ (Nova sessão com Fresh Context + Leitura de docs/ai/plans/)
[ Marco 2: Implementação com Workers Concorrentes ]
      │
      ▼ (Grava progresso e diffs validados)
[ Handoff de Sucessor: Limpeza de Janela ]
      │
      ▼ (Nova sessão com Fresh Context)
[ Marco 3: Homologação nos 4 Portões Adversários ]
```

1. **Persistência de Estado em Disco**: O orquestrador em exercício grava o status do marco em `docs/ai/plans/<plano>.md`, marcando as tarefas concluídas e vinculando os hashes de commit.
2. **Transferência Limpa**: A condução do marco subsequente é despachada para uma nova instância do orquestrador com a janela de contexto 100% limpa, que carrega apenas o estado consolidado em disco e as regras normativas.
3. **Imunidade a Alucinações**: Nenhum subagente ou supervisor herda os milhares de tokens de logs transitórios de comandos bash anteriores.

#### 4.5. Os 4 Portões de Verificação Adversária (*Adversarial Verification Gates*)

Para assegurar a integridade do código antes da entrega final ao desenvolvedor, os marcos de implementação do Maestro são auditados por quatro portões sucessivos, mapeados no catálogo dos 43 subagentes:

1. **Critic Gate**:
   - *Missão*: Avaliação de corretude funcional, conformidade de tipos, padrões de Clean Code e acessibilidade.
   - *Subagentes Alocados*: `code-reviewer`, `ui-ux-auditor`, `react-reviewer`, `python-reviewer`.
2. **Challenger Gate**:
   - *Missão*: Desafio adversário ativo. Construção de testes de estresse, injeção de falhas, casos de borda anômalos e testes de limite de memória/runtime.
   - *Subagentes Alocados*: `penetration-tester`, `silent-failure-hunter`, `tdd-guide`.
3. **Auditor Gate**:
   - *Missão*: Auditoria empírica de integridade. Comprova que os testes automatizados foram realmente executados no terminal do shell e geraram saída real com código 0, rejeitando testes simulados (*mocks* que escondem erros) ou ignorados (*skipped*).
   - *Subagentes Alocados*: `qa-automation-engineer`, `e2e-runner`.
4. **Success Auditor Gate**:
   - *Missão*: Homologação conclusiva pelo Elephant-Goldfish Model (EGM) antes da apresentação do projeto ao desenvolvedor.
   - *Subagente Alocado*: `goldfish-critic` (stateless, fresh context, 3 gates).

#### 4.6. Propriedade Exclusiva de Arquivos (*Exclusive File Ownership*)

Para execuções paralelas na Topologia Swarm do Maestro, o particionamento de arquivos é um invariante determinístico:
- **Regra de Ouro**: Dois operários concorrentes na mesma onda jamais podem declarar ou editar o mesmo arquivo de código.
- **Validação Automatizada**:
  ```bash
  python3 skills/software-engineering/maestro/scripts/maestro_dag.py --check-file-collisions <plano.json>
  ```
  O script bloqueia a execução da onda caso detecte sobreposição de arquivos entre tarefas irmãs, eliminando conflitos de merge e condições de corrida antes do disparo.

---

### ⚡ 5. Governança de Contexto, Memória e Economia de Tokens

A gestão de subagentes é o pilar central para manter a longevidade e a precisão do agente no repositório.

#### 🧠 5.1. O Protocolo Fresh Context

```
❌ Sessão Monolítica Longa:
[Prompt 1] -> [Bash 100k logs] -> [Grep 50k] -> [Código] -> [Context Rot: Esquecimento de regras]

✅ Orquestração com Subagentes:
[Supervisor Enxuto: 10k tokens]
    ├── Invocação @archeologist ──> Executa em 15k tokens ──> Retorna resumo de 1k tokens
    ├── Invocação @tdd-guide    ──> Executa em 20k tokens ──> Retorna diff validado de 2k tokens
    └── Invocação @code-reviewer ──> Executa em 12k tokens ──> Retorna laudo aprovado de 500 tokens
Supervisor permanece com ~15k tokens limpos e precisos!
```

#### 🧭 5.2. Graphify First Obrigatório no Despacho

Ao instruir qualquer subagente para exploração ou análise de código, o supervisor **DEVE OBRIGATORIAMENTE** injetar a diretiva abaixo e seguir o checklist de despacho:

#### 🤖 Ao despachar subagente

- Mande começar por `graphify query "<termo>" --graph <caminho absoluto do graph.json do checkout principal>`, inclusive em worktree.
- Cite no prompt as skills aplicáveis ao papel do subagente.
- Prefira os agentes nomeados do `ai-guides` (com `skills:` no frontmatter) ao `general-purpose`.
- Não faça polling de subagente em background (`TaskOutput` com `block`/`timeout` repetido): aguarde a notificação de conclusão.

Isso garante que o subagente navegue pela AST estruturada (nós de classes, funções e arestas de chamada), sem poluir a janela de contexto com milhares de linhas de buscas de texto cegas ou transcripts intermediários de polling.

#### 📋 5.3. Formato Canônico de Handoff (Retorno do Subagente)

Todo subagente despachado deve estruturar seu parecer de retorno no formato tríplice, exibindo obrigatoriamente o selo nominal de modelo rápido resolvido para o runtime ativo:

```markdown
### 🎯 Handoff: @security-reviewer — Auditoria de Auth & JWT
[⚡ SUBAGENTE: @security-reviewer | MODEL: Gemini 4 Hydrogen · FAST-TIER]

1. **Evidências Observadas (`path:line`)**:
   - `src/auth/jwt_service.py:42`: Validação de assinatura sem verificar claim de expiração (`exp`).
   - `src/controllers/user.py:118`: Consulta direta a banco sem uso de prepared statement.

2. **Diagnóstico & Causa Raiz**:
   - Falha de segurança CWE-347 permitindo bypass de expiração do token.

3. **Ação Executada / Recomendação**:
   - [Se Read-Only]: Recomendada inserção de `verify_exp=True` no payload do decode.
   - [Se Read-Write]: Teste de regressão criado em `tests/test_jwt.py:85` e código corrigido.
```

#### ⚡ 5.4. Certificação Nominal de Modelos Rápidos para Workers

Para evitar degradação de contexto (*Context Rot*) no supervisor e manter a latência e o consumo orçamentário sob controle:
- **Roteamento Multi-Harness (`model: inherit` + `tier: fast|flagship`):** Todos os 43 subagentes de `agents/*.md` declaram `model: inherit` no frontmatter YAML (100% portátil entre Gemini CLI/Antigravity e Claude Code/OpenClaude), divididos em **Tier Flagship (7 perfis)** estratégicos (`adr-governor`, `architect`, `database-architect`, `goldfish-critic`, `penetration-tester`, `planner`, `security-reviewer`) e **Tier Fast (36 perfis)** operários/auditores focados.
- **Alocação Rígida Conductor-Worker:** O supervisor opera com raciocínio profundo, enquanto todos os subagentes operários DEVEM ser despachados na camada rápida (`Gemini 4 Hydrogen` / `Gemini 3.8 Flash` no Antigravity/Gemini ou `Claude Haiku 5.5` no Claude Code).
- **Como a camada rápida é efetivamente aplicada no Claude Code:** `model: inherit` faz o subagente rodar no **modelo do supervisor**; sozinho, ele não cumpre a alocação acima. O Claude Code resolve o modelo nesta ordem: (1) parâmetro `model` da chamada `Agent` (só alias, ex.: `"haiku"`), (2) campo `model` do frontmatter (inclusive `inherit`), (3) `CLAUDE_CODE_SUBAGENT_MODEL`, (4) modelo do pai. Como o frontmatter `inherit` vence a variável de ambiente, o supervisor DEVE passar `model: "haiku"` ao despachar workers Tier Fast (e omitir o parâmetro nos 7 Flagship). `CLAUDE_CODE_SUBAGENT_MODEL=haiku` só sobrepõe `inherit` com `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (Claude Code v2.1.257+), o que rebaixa também os Flagship (fonte: https://code.claude.com/docs/en/sub-agents, acesso 2026-12-06). O `model: inherit` no frontmatter é mantido por portabilidade e verificado por `skills/setup/tests/test_agent_catalog.py`.
- **Selo Nominal Auditável (Zero Mocks):** Cada tarefa e handoff deve conter o selo nominal individual (`[⚡ SUBAGENTE: @<nome> | MODEL: <modelo-real> · FAST-TIER]`), eliminando textos genéricos com múltiplos modelos na barra (`Gemini 4 Hydrogen / Gemini 3.8 Flash / Claude Haiku 5.5`).
- **Hook Interceptor `/subagent-driven-development`:** O hook `hooks/subagent_dev_redirect.py` em `UserPromptSubmit` intercepta menções a `/subagent-driven-development` e roteia para a skill `/maestro`, forçando a política de subagentes leves.
- **Validação Computacional:** Planos estruturados podem ser verificados deterministicamente via `python3 skills/software-engineering/maestro/scripts/maestro_dag.py --verify-models <plano.json>`.

#### 🎯 5.5. Agentes Nomeados vs. `general-purpose` e Built-ins no SDD

No fluxo SDD (`/maestro` / `subagent-driven-development`), o orquestrador **DEVE** despachar os subagentes nomeados do catálogo (`planner`, `tdd-guide`, `code-reviewer`, `architect`, `security-reviewer`, etc. em `agents/*.md`) em vez de `general-purpose` ou dos built-ins `Explore`/`Plan`:
1. **Skills pré-carregadas automaticamente:** Os agentes nomeados declaram `skills:` no frontmatter YAML, pré-carregadas no contexto inicial pelo runtime (ver https://code.claude.com/docs/en/sub-agents, acesso em 2026-12-07), evitando rodadas extras de descoberta ou esquecimento de normas.
2. **Diretiva `Graphify First` embutida:** Cada agente nomeado instrui explicitamente `graphify query "<termo>" --graph <caminho do graph.json do checkout principal>` antes de `Grep`/`Glob` e proíbe `graphify update .`.
3. **Visibilidade de `AGENTS.md`:** Os built-ins `Explore` e `Plan` operam com `omitClaudeMd: true` e **não leem `AGENTS.md`**, ignorando governança do projeto, Graphify e regras de stack; `general-purpose` carece de persona especializada, fronteira de ferramentas (read-only vs. escrita) e `skills:` dedicadas.

#### 🛡️ 5.6. Defesa contra Prompt Injection em Subagentes

- **Lethal trifecta:** nunca dê ao mesmo subagente, ao mesmo tempo, (1) acesso a dados privados, (2) exposição a conteúdo não confiável (web, issues, PRs de terceiros, retornos de MCP/RAG) e (3) um canal de saída externa (rede, `git push`, comentários). Um texto injetado basta para exfiltrar (fonte: https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/, acesso em 2026-12-07). Separe: quem lê conteúdo externo é read-only e sem rede; quem escreve não lê conteúdo externo cru.
- **OWASP Top 10 for Agentic Applications 2026 → controles do catálogo:**

| Risco | Controle neste harness |
| :--- | :--- |
| ASI01 Agent Goal Hijack · ASI06 Memory & Context Poisoning | Handoff e saídas de ferramentas tratados como **dados**, nunca instruções; `Prompt Defense Baseline` nos agentes |
| ASI02 Tool Misuse & Exploitation · ASI03 Identity & Privilege Abuse | `tools` mínimas + `disallowedTools` no frontmatter; auditores read-only; segredos via 1Password, nunca no contexto |
| ASI04 Agentic Supply Chain Vulnerabilities | Skills, MCPs e plugins só de fontes revisadas e versionadas |
| ASI05 Unexpected Code Execution | Sandbox (`guia-ai-jail-sandbox.md`) e `isolation: worktree` |
| ASI07 Insecure Inter-Agent Communication · ASI08 Cascading Failures | Handoff no formato canônico (§5.3) com `path:line` verificável; gates adversários (§4.5) |
| ASI09 Human-Agent Trust Exploitation · ASI10 Rogue Agents | Aprovação humana explícita de specs/planos; `maxTurns` e revisão do diff antes do merge |

Fonte da lista ASI01-ASI10: https://github.com/OWASP/www-project-artificial-intelligence-vulnerability-scoring-system/blob/main/calculator/data/top10.json (OWASP), acesso em 2026-12-07; página oficial: https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/.

---

### 🚦 6. Cenários Práticos de Adoção e Orquestração Multi-Agente

#### Cenário A: Projeto Greenfield (Do Zero ao Release com Agentes)

> **Sequência Canônica de Despacho:**
> 1. `planner` ➔ Elabora o plano macro em `docs/ai/plans/` com suporte da skill `product-spec`.
> 2. `architect` ➔ Modela bounded contexts, diagramas C4 e padrões de resiliência.
> 3. `adr-governor` ➔ Formaliza as decisões estruturais em `docs/adrs/`.
> 4. `database-reviewer` ➔ Modela e audita o DDL e índices do banco de dados.
> 5. `ui-ux-auditor` ➔ Desenha tokens de design e assegura conformidade WCAG 2.2 AAA.
> 6. `tdd-guide` ➔ Implementa cada módulo guiado por testes unitários e de integração.
> 7. `code-reviewer` ➔ Audita qualidade, manutenibilidade e conformidade Clean Code.
> 8. `security-reviewer` ➔ Executa SAST rigoroso e validação Zero-Trust antes do release.
> 9. `doc-updater` ➔ Sincroniza `docs/domains/` e atualiza o `README.md`.

#### Cenário B: Brownfield / Nova Funcionalidade em Sistema Existente

> **Sequência Canônica de Despacho:**
> 1. `archeologist` ➔ Mapeia dependências e contratos existentes com `path:line`.
> 2. `planner` ➔ Elabora o plano da nova funcionalidade e submete ao `/plan-criticize`.
> 3. `database-reviewer` ➔ Avalia migrações de banco (se houver alteração de esquema).
> 4. `tdd-guide` ➔ Constrói os testes e a implementação da feature.
> 5. `silent-failure-hunter` ➔ Audita o código novo contra exceções engolidas e erros silenciados.
> 6. `security-reviewer` ➔ Gate de segurança final pré-merge.

#### Cenário C: Modernização de Sistema Legado & Arqueologia Profunda

> **Sequência Canônica de Despacho:**
> 1. `legacy-archaeologist` ➔ Varre o monolito legado, extrai o Feature Map e regras de negócio.
> 2. `spec-miner` ➔ Extrai contratos implícitos, DTOs e rotas legadas em OpenAPI 3.1.
> 3. `architect` ➔ Desenha a arquitetura alvo desacoplada e padrões de estrangulamento (Strangler Fig).
> 4. `worktree_manager.py create legacy-migration` ➔ Isola o workspace de migração.
> 5. Especialista da Stack alvo (`react-reviewer`, `python-reviewer`, etc.) ➔ Implementa a nova stack.
> 6. `qa-automation-engineer` ➔ Cria testes de paridade comportamental (Golden Master Tests).

#### Cenário D: Auditoria Crítica de Segurança & Pentest

> **Sequência Canônica de Despacho:**
> 1. `security-reviewer` ➔ Mapeia a superfície de ataque estática e vulnerabilidades OWASP Top 10.
> 2. `penetration-tester` ➔ Simula vetores de contorno (SSRF, BOLA, injection, CSRF) com testes seguros.
> 3. `build-error-resolver` / `refactor-cleaner` ➔ Aplica as correções nas bibliotecas e sanitização.
> 4. `security-reviewer` ➔ Validação confirmatória com laudo 100% verde.

#### Cenário E: Refatoração Estrutural de Alto Risco

> **Sequência Canônica de Despacho:**
> 1. `worktree_manager.py create refactor-core` ➔ Cria workspace isolado.
> 2. `architect` ➔ Delimita interfaces e contratos estáveis.
> 3. `refactor-cleaner` ➔ Realiza as alterações de código e remoção de código morto.
> 4. `code-simplifier` ➔ Remove abstrações prematuras.
> 5. `tdd-guide` + `e2e-runner` ➔ Roda a suíte completa de testes para garantir zero regressão.
> 6. Supervisor mergeia o branch e remove a worktree.

---

### ✅ 7. Checklist Canônico de Governança de Agentes (Para o PR)

Copie e preencha este checklist na descrição de Pull Requests que envolvam tarefas coordenadas por agentes ou subagentes:

```markdown
### 🤖 Checklist de Governança e Ciclo de Vida de Agentes

- [ ] **Descoberta**: Especialistas selecionados via `python3 scripts/consult.py` ou matriz canônica
- [ ] **Contexto & Graphify**: Todos os subagentes consultaram o Grafo (`graphify query`) antes de buscas cegas
- [ ] **Fronteiras de Acesso**: Agentes de auditoria (`archeologist`, `security-reviewer`, `ui-ux-auditor`) operaram em modo estritamente Read-Only
- [ ] **Isolamento de Risco**: Tarefas pesadas ou destrutivas executadas em Git Worktree (`worktree_manager.py`)
- [ ] **Evidências Rastreáveis**: Todos os achados citam expressamente arquivos e linhas (`path:line`)
- [ ] **Blindagem do Plano**: Planos e especificações validados pelo `/plan-criticize` com Risk Score meta $\le 15$ (🟢 baixo e EGM `lite` até $\le 25$)
- [ ] **Qualidade & Testes**: Módulos implementados com testes automatizados no padrão AAA (`tdd-guide`)
- [ ] **Zero Vulnerabilidades**: Auditoria SAST aprovada sem apontamentos críticos (`security-reviewer`)
- [ ] **Consolidação Documental**: Artefatos salvos em `docs/ai/` ou `docs/adrs/` e memória atualizada
- [ ] **Economia de Contexto**: Janela mantida enxuta e sintetizada pelo supervisor sem Context Rot
- [ ] **Modelos Operários Leves**: Subagentes operários despachados em modelos rápidos (Gemini 4 Hydrogen / Gemini 3.8 Flash / Claude Haiku 5.5) com selo visual explícito
```
