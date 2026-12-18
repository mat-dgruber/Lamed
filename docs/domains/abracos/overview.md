# Domínio de Abraços: Visão Geral (Overview)

---

## 1. Propósito e Contexto de Negócio

O domínio **Abraços** conecta adolescentes de bases Teen da Lamed a adultos da equipe que podem oferecer um abraço presencial. Um adolescente envia um pedido pelo formulário público (`POST /teen-bases/requests`), a fila é triada no painel admin e, quando alguém topa, o pedido vira `used` — o que **incrementa o contador da base** e registra quem aprovou. O total de abraços por base alimenta o ranking público e os KPIs institucionais exibidos na home.

Bounded Context: separado de conteúdo editorial (`articles`, `bundles`, `videos`) e de gestão de equipe. Só o aggregate `teen_bases` e o aggregate `hug_requests` pertencem a este contexto; `audit_logs` e `meta/abracos_kpis` são de suporte.

Atores principais:
- **Adolescente / visitante** — envia pedido (público, sem sessão, protegido por App Check + honeypot).
- **Editor** — vê a fila e aprova/arquiva pedidos; incrementa contadores de bases.
- **Admin** — importa bases em lote, faz merge de bases duplicadas e gerencia tudo.
- **Público geral** — lê KPIs e ranking (cache público, sem PII).

---

## 2. Entidades Principais e Relacionamentos

```mermaid
erDiagram
    teen_bases ||--o{ hug_requests : "1-base-N-pedidos (via base_id)"
    hug_requests }o--|| audit_logs : "registrado em"
    teen_bases ||--o{ audit_logs : "incrementos registrados"
```

### 2.1. `teen_bases` (aggregate raiz)
*   **Papel:** Base Teen (congregação local) com contagem de abraços.
*   **Atributos de Destaque:** `id` (`tb-<sha256(normalized_key)[:12]>`), `normalized_key` (chave canônica `country|state|city|name`, normalizada), `hugs_count`, `last_hug_at`, `first_hug_at`, `is_active`.

### 2.2. `hug_requests` (aggregate raiz)
*   **Papel:** Pedido de abraço enviado por um adolescente e sua triagem.
*   **Atributos de Destaque:** `id` (UUID), `status` (`pending | used | archived`), `base_id` (preenchida na aprovação), `created_at`, `resolved_at`, `expire_at` (TTL Firestore). Sem nome, e-mail ou telefone do solicitante.

### 2.3. `meta/abracos_kpis` (projeção derivada)
*   **Papel:** Documento único com `total_bases`, `active_bases`, `countries_reached`, `total_hugs`, `updated_at`. Recalculado lendo todas as bases ativas após cada escrita.

---

## 3. Fluxo de Trabalho Geral (Workflow)

1. **Envio** — adolescente envia o pedido → `pending`, `expire_at = +90d`, honeypot silencioso, PII não é coletada.
2. **Fila** — editor/admin lista `/admin/teen-bases/requests?status=...&limit=...` (sem PII).
3. **Aprovação** — `PATCH .../requests/{id}` com `used` → **transação única**: incrementa `hugs_count` da base ativa correspondente, grava `base_id`, move `expire_at` para `+30d`, regrava `meta/abracos_kpis`, invalida o cache `teen_bases:`.
4. **Arquivamento** — `PATCH .../requests/{id}` com `archived` → muda status; `used` é terminal.
5. **Manutenção** — admin importa bases em CSV/JSON (`<= 400 ops/batch`) ou funde duplicatas (`POST /teen-bases/merge`), com recálculo de KPIs.
6. **Leitura pública** — `/teen-bases/kpis` e `/teen-bases/ranking` servem com `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600`.
