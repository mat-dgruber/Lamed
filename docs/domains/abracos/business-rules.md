# Domínio de Abraços: Regras de Negócio (Business Rules)

---

## 1. Regras de Validação e Formatação

### 1.1. Tabela de Validações

| Campo / Entrada | Regra | Erro |
| :--- | :--- | :--- |
| `state_code` (import/merge/pedido) | UF válida na lista `BRAZILIAN_UFS` (`_` se não for Brasil) | `422` Problem Details |
| `country_code` | ISO 3166-1 alfa-2 normalizado (lowercase) | normalização silenciosa |
| `normalized_key` | `country\|state\|city\|name` normalizados (lowercase, `NFD` + strip de acentos, espaços → `-`) | normalização silenciosa |
| `POST /admin/teen-bases/import` | `items` com `<= 400` operações por batch; ou `csv_content` com cabeçalho válido | `422` |
| `limit` (ranking e fila admin) | `ge=1, le=500` | `422` |
| `q` (ranking) | `max_length=60` | `422` |
| `merge` com `source_id == target_id` | rejeitado na validação do schema | `422` |
| `increment` com `delta` | inteiro arbitrável no corpo (`delta=1` padrão) | `422` |
| `honeypot` no pedido público | se preenchido → resposta fake `201`, nada é persistido | — |

---

## 2. Máquina de Estados e Ciclo de Vida

```
              ┌─────────────┐
   criação →  │  pending    │  expire_at = +90d
              └──────┬──────┘
         ┌───────────┴───────────┐
         ▼                       ▼
┌─────────────────┐      ┌─────────────────┐
│     used        │      │    archived     │  expire_at = +30d
│   (terminal)    │      │                 │
└─────────────────┘      └────────┬────────┘
                                  │ pode voltar para
                                  ▼
                            ┌──────────┐
                            │ pending  │  expire_at = +90d
                            └──────────┘
```

| De | Para | Efeito colateral |
| :--- | :--- | :--- |
| `pending` | `used` | **Transação única**: `hugs_count += 1` da base ativa pela `normalized_key` (ou cria `tb-<hash>` nova), grava `base_id`, `resolved_at = now`, `expire_at = +30d`, recalcula KPIs e invalida cache |
| `pending` | `archived` | `resolved_at = now`, `expire_at = +30d`; sem efeito no contador |
| `archived` | `pending` | `resolved_at = None`, `expire_at = +90d` |
| `used` | qualquer | **Rejeitado** → `409 problems/invalid-status-transition` |
| mesmo valor | mesmo valor | No-op: `changed=false`, sem audit log, sem recálculo de KPIs |

**Idempotência:** repetir a mesma aprovação não duplica o incremento (`change_request_status` detecta o estado igual e retorna `changed=false`).

---

## 3. Matriz de Permissões e Acessos (RBAC)

| Rota | Sem sessão | `viewer` | `editor` | `admin` |
| :--- | :---: | :---: | :---: | :---: |
| `GET /teen-bases/kpis` | 200 | 200 | 200 | 200 |
| `GET /teen-bases/ranking` | 200 | 200 | 200 | 200 |
| `POST /teen-bases/requests` | 201 | 201 | 201 | 201 |
| `GET /admin/teen-bases/requests` | 401 | 403 | 403 | 200 |
| `POST /admin/teen-bases/import` | 401 | 403 | 403 | 200 |
| `POST /admin/teen-bases/merge` | 401 | 403 | 403 | 200 |
| `POST /admin/teen-bases/{id}/increment` | 401 | 403 | 200 | 200 |
| `PATCH /admin/teen-bases/requests/{id}` | 401 | 403 | 200 | 200 |

Toda rota exige CSRF (`X-CSRF-Token` + cookie `csrf_token`); sem o header, `403` para qualquer papel autenticado. O pedido público exige App Check (`X-Firebase-AppCheck`) e `Origin` permitido.

---

## 4. Auditoria, Rastreabilidade e Privacidade (LGPD)

- Ações auditadas: `increment_teen_base`, `import_teen_bases`, `merge_teen_bases`, `update_hug_request_status`.
- Metadados gravados: `delta`, `hugs_count`, `status`, `base_id`, `source_id`, `merged_hugs`, `created_count`, `updated_count`, `batches`.
- **Blocklist de PII** aplicada em `_record_audit`: chaves `email`, `telefone`, `whatsapp`, `phone`, `cpf`, `rg`, `birth_date`, `full_name`, `address`, `zip`, `cep`, `message` são descartadas; qualquer valor contendo `@` é mascarado como `***` (inclusive `resource_id`).
- O formulário público **não coleta nome, e-mail ou telefone**; a razão é texto livre tratado como `message` e bloqueado do audit log.
- `hug_requests` expira por TTL Policy do Firestore (`expire_at`).
