<!--
================================================================================
LOG DE MANUTENÇÃO DE DOCUMENTAÇÃO
--------------------------------------------------------------------------------
Data       | Autor          | Descrição
--------------------------------------------------------------------------------
2026-12-08 | mat-dgruber    | Criação da ADR 0001 detalhando adesão ao DDD pragmático
                              (backend_style=enxuto, use_cases+uow) no novo Lamed.
2026-12-08 | devops-engineer| Nota de prevalências Lamed v2: tipografia Caecilia e erros RFC 9457.
================================================================================
-->

# ADR 0001: Adoção do DDD pragmático como estilo de arquitetura do backend do Lamed

| Metadado | Detalhe |
| :--- | :--- |
| **Status** | **Aceita** (2026-12-08) |
| **Decisores** | mat-dgruber |
| **Consultados** | N/A |
| **Informados** | N/A |
| **Tags** | `architecture`, `ddd`, `backend`, `greenfield` |
| **Impacto Sistêmico** | Alto (todo o backend da reescrita) |
| **ADRs Relacionadas** | N/A |

## Contexto

O site do Lamed será reescrito do zero (branch `reestruturacao`, greenfield) com
Angular + FastAPI + Firestore. O repo anterior (`Lamed-old`, ADR 0003) adotou DDD
pragmático. Neste repo o manifesto de setup declara `backend_style: enxuto`,
`backend_blocks: [use_cases, uow]` e `stores: [documentos]`, escolha confirmada
pelo usuário em 2026-12-08 durante o `/setup`.

### Riscos Identificados e Problemas a Resolver:
1. **Ritualismo de DDD**: modelo de domínio completo sem necessidade atrasa entrega.
2. **Ausência de fronteiras**: sem limites modulares, o código vira um monolito acoplado.
3. **Persistência transacional**: Firestore não oferece transações multi-documento como SQL.

---

## 1. Fundamentação Jurídica & Fontes Normativas Diretas

| Diploma Legal / Normativo | Artigos / Dispositivos Principais | Aplicação Prática no Sistema |
| :--- | :--- | :--- |
| N/A | — | Decisão puramente técnica |

---

## 2. Decisão de Arquitetura

Adotar **DDD pragmático enxuto**: modelar apenas os conceitos que carregam regra de
negócio (bundles, artigos, vídeos, teen-bases), com Use Cases em todos os módulos e
Unit of Work aplicado somente onde houver store transacional. Repositórios e
entidades ricas só onde a regra de negócio exigir; o resto é serviço fino.

### Direcionadores da Decisão
- Entrega rápida com fronteiras claras de módulo
- Menor superfície de código para manter

### Opções Consideradas
- Opção A: Clean/Hexagonal purista (descartada — over-engineering para o escopo)
- **Opção B: DDD pragmático enxuto (eleita)**
- Opção C: Services sem modelo de domínio (descartada — perde regras de negócio no framework)

### Matriz de Avaliação de Alternativas (Trade-off Matrix)

| Critério de Avaliação | Opção A: Purista | Opção B: Pragmático (Eleita) | Opção C: Sem DDD |
| :--- | :--- | :--- | :--- |
| **Custo / Esforço** | Alto | Médio | Baixo |
| **Latência / Performance** | Baixo impacto | Baixo impacto | Baixo impacto |
| **Segurança & Privacidade** | Alta | Alta | Média |
| **Complexidade Operacional** | Alta | Baixa | Média |
| **Curva de Aprendizado** | Longa | Rápida | Rápida |

---

## 3. Matriz de Implementação Técnica (*IN-CODE*)

### 3.1 Camada de Backend / API Gateway
- **Use Cases**: um caso de uso por fluxo de negócio em cada módulo, orquestrando repositórios e serviços.
- **Unit of Work**: aplicado apenas nos stores transacionais; no Firestore, granularidade por lote de escrita.
- **Prevalência Lamed (Contratos HTTP)**: erros de API e validação em todos os módulos são padronizados em **RFC 9457 (`application/problem+json`)**.

### 3.2 Camada de Frontend / Client
- Angular standalone com Signals; contratos de API espelhados em tipos gerados.
- **Prevalência Lamed (Identidade Editorial)**: tipografia oficial **Caecilia** (`use.typekit.net/wub6ikz.css`, pesos `300`, `400`, `700`, `800`) com fallback `"caecilia", Georgia, serif`.

### 3.3 Camada de Persistência e Banco de Dados
- Firestore (documentos) como store principal; schemas documentados em `FIRESTORE_SCHEMA` / `docs/domains/`.

---

## Escopo do Unit of Work

- **Aplicável**: stores transacionais reais (lotes Firestore com commit atômico, futuros stores SQL).
- **Não aplicável**: leituras simples, chamadas individuais sem atomicidade, integrações externas (GA/GSC).

---

## 4. Matriz de Governança & Ações Institucionais (*OFF-CODE*)

N/A — decisão técnica sem ação institucional.

---

## 5. Prazos Legais de Guarda e Políticas de Retenção

N/A.

---

## 6. Matriz de Conformidade e Mitigação de Riscos

| Risco Mapeado no Contexto | Impacto Potencial | Mitigação Arquitetural e Técnica Adotada |
| :--- | :--- | :--- |
| Ritualismo de DDD | Médio | Checklist do guia ddd-pragmatico + review de arquitetura |
| Monolito sem fronteiras | Alto | Módulos por domínio + import-linter/fitness functions no CI |

---

## 7. Consequências e Resultados

### Positivas
- **Alinhamento com o legado**: mesma mentalidade da ADR 0003 do Lamed-old, curva de aprendizado zero.
- **Entrega mais rápida**: menos abstração que Clean purista.

### Mitigações e Desafios Gerenciados
- **Disciplina necessária**: o time deve resistir a adicionar camadas sem regra de negócio.

### Confirmação
- Review de arquitetura por módulo (`grill-me-architecture`) + testes de contrato na fronteira dos Use Cases.
