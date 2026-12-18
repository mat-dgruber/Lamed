<!--
================================================================================
LOG DE MANUTENÇÃO DE DOCUMENTAÇÃO
--------------------------------------------------------------------------------
Data       | Autor           | Descrição
--------------------------------------------------------------------------------
2026-12-10 | backend-engineer | Criação da ADR 0005 definindo aprovação transacional de abraços no store Firestore de teen-bases.
================================================================================
-->

# ADR 0005: Aprovação Transacional de Abraços com Store Firestore Enxuto

| Metadado | Detalhe |
| :--- | :--- |
| **Status** | **Aceita** (2026-12-10) |
| **Decisores** | Arquitetura Lamed v2, Backend |
| **Consultados** | Editorial, Segurança |
| **Informados** | Equipe Lamed |
| **Tags** | `firestore`, `teen-bases`, `transactions`, `audit`, `kpi` |
| **Impacto Sistêmico** | Alto (coleções `teen_bases`, `hug_requests`, `audit_logs`, `meta/abracos_kpis`, rotas `/admin/teen-bases/*`) |
| **ADRs Relacionadas** | Extends ADR-0001; Complementa ADR-0003 e ADR-0004 |

## Contexto

O fluxo de Abraços permite a um adolescente pedir um abraço por um formulário público e a um membro da equipe aprová-lo (`used`) ou arquivá-lo (`archive`). Historicamente a aprovação não tinha efeito no contador da base: o admin gravava o pedido como `used`, mas o total de abraços de `teen_bases` só mudava quando alguém incrementava manualmente a base. O store de conteúdo do admin (`AdminContentStore`) roda em memória e não escala para produção, e nenhuma operação era atômica — ler o contador, somar e gravar em passos separados perdia incrementos sob concorrência.

### Riscos Identificados e Problemas a Resolver:
1. **Aprovação sem efeito no contador**: o operador acreditava que o abraço contabilizou, mas `hugs_count` não mudava — perda de confiança na métrica pública.
2. **Corrida leia-escreva no contador**: dois aprovadores incrementando a mesma base em paralelo perdiam uma unidade (read-modify-write sem transação).
3. **Store em memória em produção**: `get_admin_store()` devolve um singleton em memória mesmo com `use_firestore=true`, então nenhuma escrita de teen-bases sobrevivia a um restart.

---

## 1. Fundamentação Jurídica & Fontes Normativas Diretas

| Diploma Legal / Normativo | Artigos / Dispositivos Principais | Aplicação Prática no Sistema |
| :--- | :--- | :--- |
| **LGPD (Lei nº 13.709/2018)** | Art. 6º (necessidade e segurança) | Nenhum dado do solicitante é copiado para `teen_bases` ou para o audit log; `base_id` é a única ligação |
| **LGPD (Lei nº 13.709/2018)** | Art. 16 (eliminação) | `hug_requests` usa TTL Policy: `expire_at` = `+90d` na criação, `+30d` após resolução |

---

## 2. Decisão de Arquitetura

Criar um store de admin dedicado ao domínio (`TeenBasesAdminStore`) com duas implementações do mesmo Protocolo: `InMemoryTeenBasesAdminStore` (dev/teste) e `FirestoreTeenBasesAdminStore` (produção, sob `should_use_firestore()`). A aprovação vira **uma única transação Firestore** (`change_request_status`) que lê o pedido, valida a transição de estado, incrementa `hugs_count` de `teen_bases` com `firestore.Increment(1)` e grava `base_id` no pedido — tudo ou nada. Bases criadas por aprovação recebem **ID determinístico** `tb-<sha256(normalized_key)[:12]>`, e a transação registra a leitura desse documento para serializar aprovadores concorrentes.

### Direcionadores da Decisão
- Nenhuma escrita de teen-bases pode sobreviver a um restart só em memória.
- Contadores nunca podem perder incrementos sob concorrência.
- A aprovação não pode duplicar uma base nem sobrescrever uma base inativa fundida.

### Opções Consideradas
- Opção A: implementar o `AdminContentStore` inteiro para Firestore (expandir todos os métodos do content store).
- Opção B (Eleita): store enxuto dedicado ao Protocolo de teen-bases, só com os 8 métodos usados pelas rotas.
- Opção C: manter o incremento manual do contador pela UI do admin.

### Matriz de Avaliação de Alternativas (Trade-off Matrix)

| Critério de Avaliação | Opção A: content store completo | Opção B: store enxuto (Eleita) | Opção C: incremento manual |
| :--- | :--- | :--- | :--- |
| **Custo / Esforço** | Alto | Baixo | Baixo |
| **Latência / Performance** | Médio (leituras de mais) | Baixo (só o que a rota usa) | Baixo |
| **Segurança & Privacidade** | Alto | Alto | Baixo (erro humano) |
| **Complexidade Operacional** | Alto | Baixo | Médio (procedimento manual) |
| **Curva de Aprendizado** | Longa | Rápida | Rápida |

```text
POST /admin/teen-bases/{id}/increment
        │
        ▼
┌─────────────────────────── transação Firestore ───────────────────────────┐
│ tx.get(hug_requests/{rid})          → valida existência e estado          │
│ tx.get(teen_bases?normalized_key    → base ativa pela chave               │
│        .is_active == true)                                              │
│ tx.get(teen_bases/{tb-<hash>})      → registra leitura (trava concorrência)│
│ tx.update(teen_bases, Increment(1), last_hug_at)                         │
│ tx.update(hug_requests, status, base_id, expire_at = +30d)               │
└──────────────────────────────────────────────────────────────────────────┘
        │  (após commit)
        ▼
recalculate_abracos_kpis → meta/abracos_kpis + invalida cache `teen_bases:`
        │
        ▼
audit_logs (sem PII) com status, base_id e delta
```

---

## 3. Matriz de Implementação Técnica (*IN-CODE*)

### 3.1 Camada de Backend / API Gateway
- **`app/modules/teen_bases/admin_store.py`**: Protocolo `TeenBasesAdminStore` + `InMemoryTeenBasesAdminStore` + `FirestoreTeenBasesAdminStore` com `_call` (timeout 10 s → `StoreUnavailableError`), `_run_tx` (transação) e `DEFAULT_IN_MEMORY_STORE` (instância única em dev).
- **`app/modules/admin/use_cases.py`**: `AdminTeenBasesUseCase` traduz erros de domínio em Problem Details RFC 9457 (`404 teen-base-not-found`, `404 hug-request-not-found`, `409 invalid-status-transition`, `409 teen-base-inactive`, `503 store-unavailable` + `Retry-After: 30`) e recalcula KPIs via `_refresh` (obrigatório em increment/import/merge, best-effort na aprovação — D5).
- **`app/modules/admin/router.py`**: `get_teen_bases_admin_store()` decide entre o store Firestore e o in-memory; as 5 rotas `/admin/teen-bases/*` passam a usá-lo em vez de `get_admin_store()`. `GET /admin/teen-bases/requests` exige `require_admin`; `POST /admin/teen-bases/{id}/increment` aceita `idempotency_key` (body ou header `Idempotency-Key`); `POST /admin/teen-bases/import` sobrescreve `hugs_count` em bases existentes (semântica de carga).
- **`app/modules/admin/use_cases.py::_record_audit`**: blocklist LGPD de chaves de PII (`email`, `telefone`, `whatsapp`, `phone`, `cpf`, `rg`, `birth_date`, `full_name`, `address`, `zip`, `cep`, `message`) e máscara via `contains_pii` (e-mail/telefone) preservando `resource_id` limpos.

### 3.2 Camada de Frontend / Client
- Fora do escopo desta ADR (Fatias 1–4 são backend); o front continua lendo os KPIs públicos de `GET /teen-bases/kpis` com `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600`.

### 3.3 Camada de Persistência e Banco de Dados (Firestore)
```text
teen_bases/{tb-<sha256(normalized_key)[:12]>}
  id, normalized_key, name, church_or_district, city, state_code, country_code,
  hugs_count (Increment em aprovação), last_hug_at, is_active, first_hug_at

hug_requests/{request-id}
  status ∈ {pending, used, archived}, base_id (preenchida na aprovação),
  created_at, resolved_at, expire_at (TTL Policy: +90d / +30d)

meta/abracos_kpis
  total_bases, active_bases, countries_reached, total_hugs, updated_at
  (regravado a cada escrita lendo todas as bases ativas)
```

---

## 4. Matriz de Governança & Ações Institucionais (*OFF-CODE*)

| Ref | Ação Institucional Mandatória | Área Responsável | Base Legal / Normativa | Entregável / Evidência |
| :--- | :--- | :--- | :--- | :--- |
| **OFF-01** | Manter a TTL Policy do Firestore habilitada em `hug_requests` | Infra/DPO | LGPD art. 16 | Configuração `firestore.indexes.json` + política de TTL |

---

## 5. Prazos Legais de Guarda e Políticas de Retenção

| Categoria Documental / Dado | Prazo de Guarda | Fundamento Legal | Política no Storage / Banco |
| :--- | :--- | :--- | :--- |
| **Pedido de abraço (`hug_requests`)** | 90 dias (pendente) / 30 dias (resolvido) | LGPD art. 15, II | Firestore TTL Policy em `expire_at` |
| **Auditoria (`audit_logs`)** | Conforme ADR-0004 | LGPD art. 37 | Coleção `audit_logs`, sem PII |

---

## 6. Matriz de Conformidade e Mitigação de Riscos

| Risco Mapeado no Contexto | Impacto Potencial | Mitigação Arquitetural e Técnica Adotada |
| :--- | :--- | :--- |
| Corrida leia-escreva no contador | Alto | `firestore.Increment(1)` + leitura registrada na transação (`tx.get` no documento) |
| Base inativa fundida sobrescrita pela aprovação | Médio | Aprovação só grava em base **ativa**; colisão de ID gera sufixo novo em vez de sobrescrever |
| Falha de KPIs após a escrita (R4) | Médio | `_refresh` best-effort na aprovação; 503 com `Retry-After` em increment/import/merge; `recalculate_all_meta` como mitigação |
| Query `in` limitada a 30 valores no import (R5) | Baixo | Lotes de 30 por consulta, 14 consultas por chunk de 400; timeout 10 s |
| PII no audit log | Alto | Blocklist de chaves + máscara de valores com `@` em `_record_audit` |

---

## 7. Consequências e Resultados

### Positivas
- **Aprovação passa a alimentar o contador**: `used` incrementa `hugs_count` atomicamente e devolve `base_id` no corpo da resposta.
- **Zero perda sob concorrência**: o SDK reexecuta a transação em conflito e `Increment` é atômico no servidor.
- **Instância única em dev**: `DEFAULT_IN_MEMORY_STORE` compartilhado entre as rotas públicas e as de admin.

### Mitigações e Desafios Gerenciados
- **`used` é terminal na UI**: a partir de `used` não há transição de volta; reversão só via script a partir do `audit_logs`.
- **Contadores já incrementados só voltam por script**: não há endpoint de estorno.
- **KPIs recalculados lendo todas as bases ativas**: ok até alguns milhares de bases; upgrade futuro = contadores incrementais.
- **ID determinístico para bases criadas por aprovação**: se a base existir inativa, um sufixo é gerado para não sobrescrever o documento fundido.

### Confirmação
- `uv run pytest tests/unit -q` (suíte backend ≥ 80% de cobertura) e `ruff check .` limpo no CI.
- Testes dedicados: `test_abracos_admin_store.py`, `test_abracos_firestore_store.py`, `test_abracos_admin_routes.py`, `test_abracos_approval_flow.py`.
- `docs/api/openapi.json` regenerado; o job `openapi-diff` do CI valida o contrato.

---

## Referências

- Especificação: `docs/ai/specs/2026-12-10-abracos-feature-design.md`
- ADR relacionada: [ADR-0003](0003-firestore-expand-contract-e-storage-zips.md), [ADR-0004](0004-seguranca-zero-trust-rbac-admin.md)
