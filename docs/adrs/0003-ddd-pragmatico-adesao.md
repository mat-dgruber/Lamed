<!--
================================================================================
LOG DE MANUTENÇÃO DE DOCUMENTAÇÃO
--------------------------------------------------------------------------------
Data       | Autor          | Descrição
--------------------------------------------------------------------------------
2026-11-17 | OpenClaude     | Criação da ADR 0003 registrando a adoção gradual de DDD pragmático enxuto.
2026-11-19 | OpenClaude     | Alinhar o texto à adoção incremental observada no backend.
================================================================================
-->

# ADR 0003: Adoção Gradual de `ddd-pragmatico` Enxuto no Backend

| Metadado | Detalhe |
| :--- | :--- |
| **Status** | **Implementada** (2026-11-17) |
| **Decisores** | Equipe de engenharia |
| **Tags** | `[architecture]`, `[backend]`, `[ddd]` |
| **Impacto Sistêmico** | **Médio** (backend e módulos de persistência) |
| **ADRs Relacionadas** | Complementa as decisões arquiteturais existentes sobre backend. |

## Contexto

O backend adota uma organização pragmática por módulos/vertical slices, em vez de impor camadas Clean/Hexagonal puristas a todos os fluxos. O manifesto de setup declara `backend_style: enxuto`, `backend_blocks: [use_cases]` e `stores: [documentos]`, mas a presença dessa configuração não significa que todos os handlers já estejam migrados para Use Cases. A adoção deve ocorrer gradualmente, conforme novos fluxos ou refatorações justificadas.

## 2. Decisão de Arquitetura

Adotar DDD pragmático enxuto e incremental. Cada módulo mantém responsabilidades coesas e dependências direcionadas para o núcleo. Use Cases podem ser introduzidos onde a orquestração do fluxo de aplicação justificar uma fronteira explícita; handlers simples podem continuar diretos. Unit of Work não é adotado enquanto o backend usar somente store de documentos sem requisito de transação multi-documento; operações transacionais específicas podem usar o mecanismo nativo do store, sem uma abstração genérica.

## Escopo do Unit of Work

| Store | UoW cobre? | Por quê | Consistência entre stores |
| :--- | :--- | :--- | :--- |
| Documentos | Não adotado | Store documental; a opção de arquitetura não declara Unit of Work. Usar transação nativa apenas quando uma invariante exigir atomicidade multi-documento. | Se uma escrita atravessar stores, usar evento, saga ou reconciliação idempotente; nunca UoW distribuído. |

## 7. Consequências e Resultados

### Positivas
- Mantém baixa cerimônia e permite organizar fluxos complexos em Use Cases explícitos.
- Evita abstração Unit of Work genérica enquanto o store documental não justificar esse custo.
- Permite adoção incremental sem alegar migração de handlers ainda não executada.

### Mitigações e Desafios Gerenciados
- Cada operação transacional específica deve respeitar o escopo de atomicidade oferecido pelo store e manter a transação curta.
- Revisões devem fiscalizar transações e dependências entre módulos; a fiscalização automatizada é condicional aos blocos adotados.
- Adoção de outro store transacional, invariantes entre entidades ou necessidade de testar domínio sem banco acionam avaliação e ADR de graduação para Clean/Hexagonal purista.
